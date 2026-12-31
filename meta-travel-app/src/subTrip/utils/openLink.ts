/** 打开第三方页面。小程序不能跳任意外链，退化为复制链接 */
export function openLink(url: string) {
  // #ifdef H5
  window.open(url, '_blank', 'noopener,noreferrer')
  // #endif
  // #ifdef APP-PLUS
  plus.runtime.openURL(url)
  // #endif
  // #ifdef MP
  copyText(url, i18nText('common.linkCopied'))
  // #endif
}

export function copyText(data: string, message = i18nText('common.copied')) {
  uni.setClipboardData({
    data,
    showToast: false,
    success: () => useGlobalToast().success(message),
  })
}
