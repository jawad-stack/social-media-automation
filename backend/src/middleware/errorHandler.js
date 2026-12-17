import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

function mapPrismaError(err) {
  if (!err || typeof err.code !== 'string') {
    return null;
  }
  switch (err.code) {
    case 'P2002':
      return { statusCode: 409, code: 'UNIQUE_CONSTRAINT', message: 'Record already exists' };
    case 'P2025':
      return { statusCode: 404, code: 'RECORD_NOT_FOUND', message: 'Requested record was not found' };
    case 'P1001':
    case 'P1002':
    case 'P1017':
      return { statusCode: 503, code: 'DATABASE_UNAVAILABLE', message: 'Database connection unavailable' };
    default:
      return null;
  }
}

/**
 * Centralized Express error handler that sanitizes internal failures.
 */
export function errorHandler(err, req, res, _next) {
  const requestId = req.requestId;

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request input',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      requestId,
    });
  }

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error('Operational error', { requestId, code: err.code, message: err.message });
    }
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
      requestId,
    });
  }

  const prismaMapped = mapPrismaError(err);
  if (prismaMapped) {
    logger.warn('Database error mapped', { requestId, prismaCode: err.code, path: req.originalUrl });
    return res.status(prismaMapped.statusCode).json({
      success: false,
      error: {
        code: prismaMapped.code,
        message: prismaMapped.message,
      },
      requestId,
    });
  }

  logger.error('Unhandled error', {
    requestId,
    path: req.originalUrl,
    method: req.method,
    error: err,
  });

  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected internal error occurred',
    },
    requestId,
  });
}
