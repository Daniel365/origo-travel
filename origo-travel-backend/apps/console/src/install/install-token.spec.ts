import { hasUsableInstallToken, verifyInstallToken } from './install-token';

describe('install-token', () => {
  const token = 'a'.repeat(32) + '-secret-install-token-value';

  it('rejects missing or short INSTALL_TOKEN', () => {
    expect(hasUsableInstallToken(undefined)).toBe(false);
    expect(hasUsableInstallToken('')).toBe(false);
    expect(hasUsableInstallToken('   ')).toBe(false);
    expect(hasUsableInstallToken('short-token-1234567890')).toBe(false);
    expect(hasUsableInstallToken(token)).toBe(true);
  });

  it('verifies exact trimmed token in constant time and rejects mismatches', () => {
    expect(verifyInstallToken({ expected: `  ${token}\n`, provided: token })).toBe(true);
    expect(verifyInstallToken({ expected: token, provided: `${token}0` })).toBe(false);
    expect(verifyInstallToken({ expected: token, provided: token.slice(0, -1) })).toBe(false);
    expect(verifyInstallToken({ expected: token, provided: '' })).toBe(false);
    expect(verifyInstallToken({ expected: 'too-short', provided: 'too-short' })).toBe(false);
  });
});
