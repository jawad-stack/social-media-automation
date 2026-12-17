import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getEnv } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { UnauthorizedError } from '../../utils/errors.js';
import { recordActivity } from '../logs/logs.service.js';

function sanitizeUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt,
  };
}

/**
 * Authenticate an operator using email and password.
 * @param {{ email: string, password: string }} credentials
 */
export async function loginWithPassword({ email, password }, prisma = getPrisma()) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  if (!user) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    await recordActivity(
      {
        userId: user.id,
        level: 'WARN',
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
      },
      prisma
    );
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const env = getEnv();
  const token = jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );

  await recordActivity(
    {
      userId: user.id,
      level: 'INFO',
      action: 'AUTH_LOGIN_SUCCESS',
      entityType: 'User',
      entityId: user.id,
    },
    prisma
  );

  return {
    token,
    user: sanitizeUser(user),
  };
}

/**
 * Fetch sanitized profile for the authenticated user.
 * @param {string} userId
 */
export async function getAuthenticatedProfile(userId, prisma = getPrisma()) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw new UnauthorizedError('User session no longer valid', 'INVALID_SESSION');
  }

  return user;
}
