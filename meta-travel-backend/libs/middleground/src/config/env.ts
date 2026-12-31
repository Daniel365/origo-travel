/** Fail at boot instead of serving requests with an empty secret. */
export function assertEnv({ keys }: { keys: string[] }): void {
  const missing = keys.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}

export function envFiles(): string[] {
  return [`.env.${process.env.NODE_ENV || 'development'}`, '.env'];
}
