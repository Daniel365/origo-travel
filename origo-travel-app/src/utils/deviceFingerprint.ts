const DEVICE_ID_KEY = 'origo_guest_device_id'
const FP_CACHE_KEY = 'origo_device_fp_v1'

function fnv1a(input: string): string {
  let h1 = 0x811C9DC5
  let h2 = 0x01000193
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i)
    h1 ^= c
    h1 = Math.imul(h1, 0x01000193) >>> 0
    h2 = (Math.imul(h2, 31) + c) >>> 0
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')
}

export function getOrCreateDeviceId(): string {
  try {
    const cached = uni.getStorageSync(DEVICE_ID_KEY)
    if (cached && typeof cached === 'string' && cached.length >= 16) {
      return cached
    }
    const created = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}_${Math.random().toString(36).slice(2, 10)}`
    uni.setStorageSync(DEVICE_ID_KEY, created)
    return created
  }
  catch {
    return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`
  }
}

/**
 * 非侵入式设备指纹（跨平台，不含隐私字段，输出固定长度哈希串）。
 * H5 取 UA/分辨率/时区/CPU 核数/语言；小程序/App 取 uni.getSystemInfoSync 机型系统。
 * 指纹仅作服务端防薅信号之一，清除本地存储也不变（真实硬件/浏览器特征）。
 */
export function getDeviceFingerprint(): string {
  try {
    const cached = uni.getStorageSync(FP_CACHE_KEY)
    if (cached && typeof cached === 'string' && cached.length >= 24) {
      return cached
    }
    const parts: string[] = []
    // #ifdef H5
    if (typeof window !== 'undefined' && typeof navigator !== 'undefined') {
      parts.push(navigator.userAgent || '')
      parts.push(navigator.language || '')
      parts.push(String(navigator.hardwareConcurrency || 0))
      try {
        parts.push(Intl.DateTimeFormat().resolvedOptions().timeZone || '')
      }
      catch {
        parts.push('')
      }
      parts.push(`${window.screen?.width || 0}x${window.screen?.height || 0}x${window.screen?.colorDepth || 0}`)
      parts.push(navigator.platform || '')
    }
    // #endif
    // #ifndef H5
    try {
      const info = uni.getSystemInfoSync() as unknown as Record<string, unknown>
      parts.push(String(info.brand || ''), String(info.model || ''), String(info.system || ''), String(info.platform || ''))
    }
    catch {
      parts.push('sys-unknown')
    }
    // #endif
    const base = parts.join('|')
    const fp = `fp_${fnv1a(base)}${fnv1a(`${base}::v2`)}${fnv1a(`${base}::v3`)}`
    uni.setStorageSync(FP_CACHE_KEY, fp)
    return fp
  }
  catch {
    return 'fp_fallback_unknown_00000000'
  }
}
