import AdapterUniapp from '@alova/adapter-uniapp'
import { createAlova } from 'alova'
import vueHook from 'alova/vue'
import { handleError, handleResponse } from './handlers'

let baseURL = import.meta.env.VITE_API_BASE_URL
// #ifdef H5
baseURL = import.meta.env.VITE_H5_API_BASE_URL || '/api/v1'
// #endif

export const alovaInstance = createAlova({
  baseURL,
  ...AdapterUniapp(),
  statesHook: vueHook,
  timeout: 30000,
  cacheFor: null,
  beforeRequest: (method) => {
    const { token } = useUserStore()
    if (token) {
      method.config.headers.Authorization = `Bearer ${token}`
    }
  },
  responded: {
    onSuccess: handleResponse,
    onError: handleError,
  },
})
