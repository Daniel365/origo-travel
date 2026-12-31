import { ApiError, errorText } from '@/api/core/handlers'

export interface InterfaceResult<T = unknown> {
  success: boolean
  data?: T
  statusCode: number
  message?: string
  code?: string
}

export interface ApiCallOptions<T = unknown> {
  api: () => Promise<T>
  successMessage?: string
  errorMessage?: string
  showErrorToast?: boolean
  showLoading?: boolean | ((loading: boolean) => void)
  onSuccess?: (result: InterfaceResult<T>) => void
  onError?: (error: any) => void
}

/**
 * 用户端业务请求唯一收口：永不 throw，成功和业务失败都返回 InterfaceResult。
 * 请求层 handlers.ts 已对非 silent 接口统一弹错与 401 跳登录，因此 ApiError 不再重复弹窗。
 */
export async function handleApiResults<T = unknown>({
  api,
  successMessage,
  errorMessage,
  showErrorToast = true,
  showLoading,
  onSuccess,
  onError,
}: ApiCallOptions<T>): Promise<InterfaceResult<T>> {
  if (typeof showLoading === 'function')
    showLoading(true)
  try {
    const data = await api()
    const result: InterfaceResult<T> = { success: true, data, statusCode: 200 }
    if (successMessage)
      useGlobalToast().success(successMessage)
    onSuccess?.(result)
    return result
  }
  catch (error) {
    const isApiError = error instanceof ApiError
    const code = isApiError ? error.code : 'NETWORK_ERROR'
    const statusCode = isApiError ? error.statusCode : 0
    const message = errorMessage ?? (isApiError ? errorText(code) : '网络异常')
    const result: InterfaceResult<T> = { success: false, statusCode, message, code }
    if (showErrorToast && !isApiError && statusCode !== 401)
      useGlobalToast().error(message)
    onError?.(error)
    return result
  }
  finally {
    if (typeof showLoading === 'function')
      showLoading(false)
  }
}
