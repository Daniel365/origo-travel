export enum EmailProvider {
  local = 'local',
  smtp = 'smtp',
}

export interface EmailConfig {
  provider: EmailProvider;
  smtp_host: string;
  smtp_port: number;
  smtp_secure: boolean;
  smtp_user: string;
  smtp_pass: string;
  from_name: string;
}

export interface EmailVerificationFlags {
  register: boolean;
  reset_password: boolean;
  bind_email: boolean;
}

export const DEFAULT_EMAIL_CONFIG: EmailConfig = {
  provider: EmailProvider.local,
  smtp_host: '',
  smtp_port: 465,
  smtp_secure: true,
  smtp_user: '',
  smtp_pass: '',
  from_name: '沅弈游 OrigoTravel',
};

export const DEFAULT_EMAIL_VERIFICATION_FLAGS: EmailVerificationFlags = {
  register: true,
  reset_password: true,
  bind_email: true,
};

export const SYSTEM_CONFIG_KEYS = {
  emailConfig: 'email_config',
  emailVerification: 'email_verification',
  circleAccess: 'circle_access',
} as const;

export interface CircleAccessConfig {
  guestPostLimit: number;
}

export const DEFAULT_CIRCLE_ACCESS_CONFIG: CircleAccessConfig = {
  guestPostLimit: 3,
};

/** Clamp guest post visibility to [1, 50]; invalid values fall back to the default (3). */
export function buildCircleAccessConfigFromDb({ stored }: { stored: unknown }): CircleAccessConfig {
  const raw = stored && typeof stored === 'object' && !Array.isArray(stored)
    ? (stored as Record<string, unknown>)
    : {};
  const limit = Number(raw.guestPostLimit);
  return {
    guestPostLimit:
      Number.isFinite(limit) && limit >= 1
        ? Math.min(50, Math.floor(limit))
        : DEFAULT_CIRCLE_ACCESS_CONFIG.guestPostLimit,
  };
}

/** Public whitelist exposed to the C-end app; never carries secrets. */
export const PUBLIC_SYSTEM_CONFIG_KEYS = [SYSTEM_CONFIG_KEYS.emailVerification] as const;

export function buildEmailConfigFromDb({
  stored,
}: {
  stored: unknown;
}): EmailConfig {
  const raw = stored && typeof stored === 'object' && !Array.isArray(stored)
    ? (stored as Record<string, unknown>)
    : {};
  const provider =
    raw.provider === EmailProvider.smtp ? EmailProvider.smtp : EmailProvider.local;
  const port = Number(raw.smtp_port);
  return {
    provider,
    smtp_host: typeof raw.smtp_host === 'string' ? raw.smtp_host.trim() : '',
    smtp_port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : 465,
    smtp_secure: typeof raw.smtp_secure === 'boolean' ? raw.smtp_secure : true,
    smtp_user: typeof raw.smtp_user === 'string' ? raw.smtp_user.trim() : '',
    smtp_pass: typeof raw.smtp_pass === 'string' ? raw.smtp_pass : '',
    from_name:
      typeof raw.from_name === 'string' && raw.from_name.trim()
        ? raw.from_name.trim()
        : DEFAULT_EMAIL_CONFIG.from_name,
  };
}

export function isLocalEmailMode({
  config,
  nodeEnv,
}: {
  config: EmailConfig;
  nodeEnv: string;
}): boolean {
  return nodeEnv === 'development' || config.provider === EmailProvider.local;
}

export function buildVerificationFlagsFromDb({ stored }: { stored: unknown }): EmailVerificationFlags {
  const raw = stored && typeof stored === 'object' && !Array.isArray(stored)
    ? (stored as Record<string, unknown>)
    : {};
  return {
    register: typeof raw.register === 'boolean' ? raw.register : DEFAULT_EMAIL_VERIFICATION_FLAGS.register,
    reset_password:
      typeof raw.reset_password === 'boolean'
        ? raw.reset_password
        : DEFAULT_EMAIL_VERIFICATION_FLAGS.reset_password,
    bind_email:
      typeof raw.bind_email === 'boolean' ? raw.bind_email : DEFAULT_EMAIL_VERIFICATION_FLAGS.bind_email,
  };
}
