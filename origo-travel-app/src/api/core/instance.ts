import AdapterUniapp from '@alova/adapter-uniapp'
import { createAlova } from 'alova'
import vueHook from 'alova/vue'
import { getDeviceFingerprint, getOrCreateDeviceId } from '@/utils/deviceFingerprint'
import { handleError, handleResponse } from './handlers'

let baseURL = import.meta.env.VITE_API_BASE_URL
// #ifdef H5
baseURL = import.meta.env.VITE_H5_API_BASE_URL || '/api/v1'
// #endif

/** 将后端返回的 /api/v1/... 资源路径补全为小程序/App 可用的绝对地址 */
export function assetUrl(url: string) {
  if (url.startsWith('/api/') && /^https?:\/\//.test(baseURL)) {
    return baseURL.replace(/\/api\/v1\/?$/, '') + url
  }
  return url
}

export const alovaInstance = createAlova({
  baseURL,
  ...AdapterUniapp(),
  statesHook: vueHook,
  timeout: 30000,
  cacheFor: null,
  beforeRequest: (method) => {
    const { token, guestToken } = useUserStore()
    method.config.headers = method.config.headers || {}
    method.config.headers['X-Device-Id'] = getOrCreateDeviceId()
    method.config.headers['X-Device-Fingerprint'] = getDeviceFingerprint()
    const bearer = token || guestToken
    if (bearer && !method.url.includes('/guest/create')) {
      method.config.headers.Authorization = `Bearer ${bearer}`
    }
  },
  responded: {
    onSuccess: handleResponse,
    onError: handleError,
  },
})
