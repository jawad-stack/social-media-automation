import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const KEY_HEX_LENGTH = 64;
const PAYLOAD_VERSION = 'v1';

function parseHexKey(hexKey) {
  if (typeof hexKey !== 'string' || !/^[0-9a-fA-F]{64}$/.test(hexKey)) {
    throw new Error(`Encryption key must be a ${KEY_HEX_LENGTH}-character hex string`);
  }
  return Buffer.from(hexKey, 'hex');
}

/**
 * Encrypt sensitive text (e.g., OAuth tokens) using AES-256-GCM.
 * Format: v1:<ivHex>:<authTagHex>:<ciphertextHex>
 * @param {string} plaintext
 * @param {string} hexKey
 * @returns {string}
 */
export function encryptSecret(plaintext, hexKey) {
  if (typeof plaintext !== 'string' || plaintext.length === 0) {
    throw new Error('Plaintext secret must be a non-empty string');
  }
  const key = parseHexKey(hexKey);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    PAYLOAD_VERSION,
    iv.toString('hex'),
    authTag.toString('hex'),
    encrypted.toString('hex'),
  ].join(':');
}

/**
 * Decrypt an AES-256-GCM payload created by encryptSecret.
 * @param {string} payload
 * @param {string} hexKey
 * @returns {string}
 */
export function decryptSecret(payload, hexKey) {
  if (typeof payload !== 'string') {
    throw new Error('Encrypted payload must be a string');
  }
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== PAYLOAD_VERSION) {
    throw new Error('Unsupported encrypted payload format');
  }

  const [, ivHex, authTagHex, cipherHex] = parts;
  const key = parseHexKey(hexKey);
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const ciphertext = Buffer.from(cipherHex, 'hex');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Compute a hex SHA-256 digest.
 * @param {string} input
 * @returns {string}
 */
export function sha256Hex(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/**
 * Timing-safe string comparison for secrets and HMAC tokens.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function timingSafeEqualString(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}
