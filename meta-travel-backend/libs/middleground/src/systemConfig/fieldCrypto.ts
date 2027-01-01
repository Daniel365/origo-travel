import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import type { ValueTransformer } from 'typeorm';

const PREFIX = 'v1:';
const ALGORITHM = 'aes-256-gcm';

function masterKey(): Buffer {
  const secret = process.env.FIELD_CRYPTO_MASTER_KEY || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('Missing FIELD_CRYPTO_MASTER_KEY / JWT_SECRET for system_config encryption');
  }
  return createHash('sha256').update(secret).digest();
}

/** AES-256-GCM envelope: v1:<iv>:<authTag>:<ciphertext>, all base64url. */
export function encryptField(plain: string): string {
  if (typeof plain !== 'string') {
    return plain;
  }
  if (plain.startsWith(PREFIX)) {
    return plain;
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, masterKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [
    PREFIX + iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url'),
  ].join(':');
}

export function decryptField(stored: string): string {
  if (typeof stored !== 'string') {
    return stored;
  }
  // Single v1 format shared by the transformer and revealSecret (shen-quan v1/v2 mismatch avoided).
  if (!stored.startsWith(PREFIX)) {
    return stored;
  }
  const parts = stored.slice(PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted field envelope');
  }
  const [iv, tag, data] = parts.map((part) => Buffer.from(part, 'base64url'));
  const decipher = createDecipheriv(ALGORITHM, masterKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

export function createFieldCryptoTransformer(): ValueTransformer {
  return { to: encryptField, from: decryptField };
}
