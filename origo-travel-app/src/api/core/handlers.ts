import type { Method } from 'alova'
import type { ApiEnvelope } from '../types'

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly statusCode: number,
    readonly data?: unknown,
  ) {
    super(code)
    this.name = 'ApiError'
  }
}

/** 错误码 → 本地化文案；未知错误码回落到通用提示 */
export function errorText(code: string): string {
  const key = `errors.${code}`
  const text = i18nText(key)
  return text === key ? i18nText('errors.UNKNOWN') : text
}

let redirecting = false

/** 并发请求会同时返回 401，只跳一次登录页 */
function toLogin() {
  if (redirecting || getCurrentPath() === 'subUser/login/index') {
    return
  }
  redirecting = true
  uni.navigateTo({ url: '/subUser/login/index', complete: () => redirecting = false })
}

function fail(error: ApiError, method: Method): never {
  // 登录、改密码、改邮箱等接口自己的 401 是「凭证错误」，不是登录过期
  if (error.statusCode === 401 && !method.meta?.public && !method.meta?.noAuthRedirect) {
    const store = useUserStore()
    if (store.token) {
      store.logout()
      toLogin()
    }
    else {
      store.clearGuest()
    }
  }
  if (!method.meta?.silent) {
    useGlobalToast().error(errorText(error.code))
  }
  throw error
}

export function handleResponse(response: unknown, method: Method) {
  const { statusCode, data } = response as UniApp.RequestSuccessCallbackResult
  const body = data as ApiEnvelope | undefined
  if (statusCode >= 200 && statusCode < 300 && body?.success) {
    return body.data
  }
  return fail(new ApiError(body?.code || 'UNKNOWN', statusCode, body?.data), method)
}

/** 请求层失败（断网、超时）；业务错误走 handleResponse */
export function handleError(_error: unknown, method: Method) {
  return fail(new ApiError('NETWORK_ERROR', 0), method)
}
