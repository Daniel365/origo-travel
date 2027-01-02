export interface LoginQueryCredentials {
  username: string;
  password: string;
  /** Both username and password are non-empty: eligible for dev auto-submit. */
  complete: boolean;
}

/**
 * 站内回跳路径白名单（对齐 origo-trek safeRedirectPath）：
 * 只接受 `/` 开头且非 `//` 的相对路径，拒绝反斜杠、`/login` 自身和 `/_next` 资源路径。
 */
export function safeRedirectPath(value: string | null | undefined, fallback = "/"): string {
  const safeFallback =
    typeof fallback === "string" &&
    fallback.startsWith("/") &&
    !fallback.startsWith("//") &&
    !fallback.includes("\\")
      ? fallback
      : "/";
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return safeFallback;
  }
  if (value.includes("\\")) {
    return safeFallback;
  }
  const pathname = value.split(/[?#]/, 1)[0] || "/";
  if (pathname === "/login" || pathname.startsWith("/login/") || pathname.startsWith("/_next")) {
    return safeFallback;
  }
  return value;
}

/** 读取登录后回跳地址：优先 console 的 `next`，兼容 origo-trek 风格的 `redirect`。 */
export function resolveLoginRedirect(
  search: string | URLSearchParams,
  fallback = "/",
): string {
  const params = toParams(search);
  return safeRedirectPath(params.get("next") ?? params.get("redirect"), fallback);
}

/**
 * 开发态免输入登录参数（对齐 origo-trek readLoginQueryCredentials）：
 * 仅当 `enabled`（非生产环境）为 true 时生效；username 去首尾空格，password 原样保留空格。
 */
export function readLoginQueryCredentials(
  search: string | URLSearchParams,
  enabled: boolean,
): LoginQueryCredentials {
  if (!enabled) {
    return { username: "", password: "", complete: false };
  }
  const params = toParams(search);
  const rawUsername = params.get("username");
  const rawPassword = params.get("password");
  const username = typeof rawUsername === "string" ? rawUsername.trim() : "";
  const password = typeof rawPassword === "string" ? rawPassword : "";
  return { username, password, complete: username.length > 0 && password.length > 0 };
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email.trim());
}

/** 返回 i18n key；校验通过返回 null。 */
export function validatePasswordLogin(input: {
  username: string;
  password: string;
}): string | null {
  if (!input.username.trim()) return "auth.validation.usernameRequired";
  if (!input.password) return "auth.validation.passwordRequired";
  return null;
}

export function validateEmailCodeLogin(input: {
  email: string;
  code: string;
}): string | null {
  const email = input.email.trim();
  if (!email) return "auth.validation.emailRequired";
  if (!isValidEmailFormat(email)) return "auth.emailInvalid";
  if (!/^\d{6}$/.test(input.code.trim())) return "auth.validation.codeInvalid";
  return null;
}

export function validateForgotPassword(input: {
  email: string;
  code: string;
  new_password: string;
}): string | null {
  const email = input.email.trim();
  if (!email) return "auth.validation.emailRequired";
  if (!isValidEmailFormat(email)) return "auth.emailInvalid";
  if (!/^\d{6}$/.test(input.code.trim())) return "auth.validation.codeInvalid";
  if (input.new_password.length < 8 || input.new_password.length > 72) {
    return "auth.validation.newPasswordInvalid";
  }
  return null;
}

function toParams(search: string | URLSearchParams): URLSearchParams {
  if (typeof search !== "string") return new URLSearchParams(search.toString());
  return new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
}
