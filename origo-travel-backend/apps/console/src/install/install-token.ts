import { timingSafeEqual } from 'crypto';

/** Minimum length of a usable INSTALL_TOKEN (in characters). */
export const INSTALL_TOKEN_MIN_LENGTH = 32;

/** True when the server-side INSTALL_TOKEN env var is set and long enough to be meaningful. */
export function hasUsableInstallToken(raw?: string | null): boolean {
  if (typeof raw !== 'string') return false;
  return raw.trim().length >= INSTALL_TOKEN_MIN_LENGTH;
}

/**
 * Constant-time comparison between server INSTALL_TOKEN and operator-supplied token.
 * Returns false if the server token is not configured or below minimum length.
 */
export function verifyInstallToken({
  expected,
  provided,
}: {
  expected?: string | null;
  provided?: string | null;
}): boolean {
  if (!hasUsableInstallToken(expected)) return false;
  const a = Buffer.from(expected!.trim(), 'utf8');
  const b = Buffer.from((provided ?? '').trim(), 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
