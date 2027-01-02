/**
 * 账号认证纯规则：照抄 origo-trek `utils/account/auth.ts` 的校验口径，
 * 文案统一走 i18nText，便于在登录/找回/个人中心共用。
 */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/
export const EMAIL_CODE_LENGTH = 6
export const EMAIL_CODE_MAX_LENGTH = 8
export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 72
export const NICKNAME_MAX_LENGTH = 32

export function validateEmail(email: string): string {
  const value = email.trim()
  if (!value)
    return i18nText('auth.emailRequired')
  if (!EMAIL_PATTERN.test(value) || value.length > 254)
    return i18nText('auth.emailInvalid')
  return ''
}

export function validateEmailCode(code: string): string {
  if (!/^\d{4,8}$/.test(code.trim()))
    return i18nText('auth.codeInvalid')
  return ''
}

/** 登录只检查必填，不把新注册规则套到服务端已有的账号上 */
export function validateIdentifierPassword(input: { identifier: string, password: string }): string {
  if (!input.identifier.trim())
    return i18nText('auth.accountRequired')
  if (!input.password)
    return i18nText('auth.passwordRequired')
  return ''
}

export function validateRegistration(input: {
  email: string
  password: string
  confirmPassword: string
  code: string
  codeRequired: boolean
  privacy_accepted: boolean
}): string {
  const emailInvalid = validateEmail(input.email)
  if (emailInvalid)
    return emailInvalid
  if (input.codeRequired) {
    const codeInvalid = validateEmailCode(input.code)
    if (codeInvalid)
      return codeInvalid
  }
  if (!input.password)
    return i18nText('auth.passwordRequired')
  if (input.password.length < PASSWORD_MIN_LENGTH)
    return i18nText('auth.passwordShort')
  if (input.password.length > PASSWORD_MAX_LENGTH)
    return i18nText('auth.passwordLong')
  if (input.password !== input.confirmPassword)
    return i18nText('auth.passwordMismatch')
  if (!input.privacy_accepted)
    return i18nText('auth.agreementRequired')
  return ''
}

export function validateNewPassword(password: string, confirmPassword?: string): string {
  if (!password)
    return i18nText('auth.newPasswordRequired')
  if (password.length < PASSWORD_MIN_LENGTH)
    return i18nText('auth.passwordShort')
  if (password.length > PASSWORD_MAX_LENGTH)
    return i18nText('auth.passwordLong')
  if (confirmPassword !== undefined && password !== confirmPassword)
    return i18nText('auth.passwordMismatch')
  return ''
}

/** 微信小程序 jscode2session 取 code；非小程序端拒绝并给出明确提示 */
export function getWechatCode(): Promise<string> {
  return new Promise((resolve, reject) => {
    // #ifdef MP-WEIXIN
    uni.login({
      provider: 'weixin',
      success: (res) => {
        if (res.code) {
          resolve(res.code)
        }
        else {
          reject(new Error(i18nText('auth.wechatBindFailed')))
        }
      },
      fail: () => reject(new Error(i18nText('auth.wechatBindFailed'))),
    })
    // #endif
    // #ifndef MP-WEIXIN
    reject(new Error(i18nText('auth.wechatOnlyMiniProgram')))
    // #endif
  })
}

export type AgreementType = 'userAgreement' | 'privacyPolicy'

export function openAgreementPage(type: AgreementType) {
  uni.navigateTo({ url: `/subUser/agreement/index?type=${type}` })
}
