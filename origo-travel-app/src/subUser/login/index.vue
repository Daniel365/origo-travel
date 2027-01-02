<script setup lang="ts">
import { Apis } from '@/api'
import { ApiError, errorText } from '@/api/core/handlers'
import { useSiteConfigStore } from '@/store/siteConfigStore'
import {
  EMAIL_CODE_MAX_LENGTH,
  getWechatCode,
  NICKNAME_MAX_LENGTH,
  openAgreementPage,
  validateEmail,
  validateEmailCode,
  validateIdentifierPassword,
  validateNewPassword,
  validateRegistration,
} from '@/utils/accountAuth'

definePage({
  name: 'login',
})

type AuthView = 'login' | 'register' | 'reset'
type LoginMode = 'password' | 'code'
type ResetMode = 'email' | 'wechat'
type CodeScene = 'login' | 'register' | 'reset_password'

const user = useUserStore()
const siteConfig = useSiteConfigStore()
const toast = useGlobalToast()

const view = ref<AuthView>('login')
const loginMode = ref<LoginMode>('password')
const resetMode = ref<ResetMode>('email')
const agreed = ref(false)
const showRecoveryHelp = ref(false)
const submitting = ref(false)
const resettingWechat = ref(false)

const loginForm = reactive({ identifier: '', password: '' })
const emailCodeForm = reactive({ email: '', code: '' })
const registerForm = reactive({ email: '', code: '', nickname: '', password: '', confirmPassword: '' })
const resetForm = reactive({ email: '', code: '', password: '', confirmPassword: '' })

const emailStatus = ref({ register: false, reset_password: false, bind_email: false, login: false })
const sendingCode = ref(false)
const cooldown = ref(0)
const devCode = ref('')
let cooldownTimer: ReturnType<typeof setInterval> | null = null

const canUseEmailCode = computed(() => emailStatus.value.login)
const emailRegisterEnabled = computed(() => emailStatus.value.register)
const canUseEmailReset = computed(() => emailStatus.value.reset_password)
const emailCodeMaxLength = EMAIL_CODE_MAX_LENGTH

const statusBarHeight = uni.getSystemInfoSync().statusBarHeight || 0
const topPadding = `${Math.max(statusBarHeight, 10) + 10}px`

const heroTitle = computed(() => {
  if (view.value === 'register')
    return i18nText('auth.heroTitleRegister')
  if (view.value === 'reset')
    return i18nText('auth.heroTitleReset')
  return i18nText('auth.heroTitleLogin')
})

const heroSubtitle = computed(() => {
  if (view.value === 'register')
    return i18nText('auth.heroSubtitleRegister')
  if (view.value === 'reset')
    return i18nText('auth.heroSubtitleReset')
  return i18nText('auth.heroSubtitleLogin')
})

const sheetTitle = computed(() => {
  if (view.value === 'login')
    return i18nText('auth.loginTitle')
  if (view.value === 'register')
    return i18nText('auth.createAccount')
  return i18nText('auth.forgotTitle')
})

const submitText = computed(() => {
  if (submitting.value) {
    if (view.value === 'login')
      return i18nText('auth.loginSubmitting')
    return view.value === 'register' ? i18nText('auth.registerSubmitting') : i18nText('auth.resetSubmitting')
  }
  if (view.value === 'login')
    return i18nText('auth.login')
  if (view.value === 'register')
    return i18nText('auth.createAccount')
  return resetMode.value === 'wechat' ? i18nText('auth.wechatResetSubmit') : i18nText('auth.forgotSubmit')
})

function stopCooldown() {
  if (cooldownTimer) {
    clearInterval(cooldownTimer)
    cooldownTimer = null
  }
  cooldown.value = 0
}

onUnmounted(stopCooldown)

onLoad((query) => {
  const mode = String(query?.mode || '')
  if (mode === 'register' || mode === 'reset') {
    view.value = mode
  }
  Apis.email.getEmailStatus({ meta: { public: true, silent: true, noAuthRedirect: true } })
    .then((status) => {
      emailStatus.value = status
      if (!status.login)
        loginMode.value = 'password'
      if (!status.reset_password)
        resetMode.value = 'wechat'
    })
    .catch(() => {})
})

function resetTransientState() {
  showRecoveryHelp.value = false
  devCode.value = ''
  stopCooldown()
}

function switchView(next: AuthView) {
  if (submitting.value || next === view.value)
    return
  view.value = next
  resetTransientState()
}

function switchLoginMode(next: LoginMode) {
  if (submitting.value || next === loginMode.value)
    return
  if (next === 'code' && !canUseEmailCode.value)
    return
  loginMode.value = next
  resetTransientState()
}

function switchResetMode(next: ResetMode) {
  if (submitting.value || next === resetMode.value)
    return
  if (next === 'email' && !canUseEmailReset.value)
    return
  resetMode.value = next
  resetTransientState()
}

function goBack() {
  if (getCurrentPages().length > 1) {
    uni.navigateBack()
  }
  else {
    uni.switchTab({ url: '/pages/mine/index' })
  }
}

function onLoginSuccess() {
  if (getCurrentPages().length > 1) {
    uni.navigateBack()
  }
  else {
    uni.switchTab({ url: '/pages/mine/index' })
  }
}

function showAuthError(err: unknown) {
  const text = err instanceof ApiError ? errorText(err.code) : errorText('NETWORK_ERROR')
  toast.error(text)
}

async function sendCode(type: CodeScene) {
  if (sendingCode.value || cooldown.value > 0)
    return
  const email = type === 'register'
    ? registerForm.email
    : type === 'reset_password' ? resetForm.email : emailCodeForm.email
  const invalid = validateEmail(email)
  if (invalid) {
    toast.warning(invalid)
    return
  }
  sendingCode.value = true
  try {
    const result = await Apis.email.sendCode({
      data: { email: email.trim().toLowerCase(), type },
      meta: { public: true, silent: true, noAuthRedirect: true },
    })
    devCode.value = result.dev_code || ''
    cooldown.value = 60
    stopCooldown()
    cooldown.value = 60
    cooldownTimer = setInterval(() => {
      cooldown.value -= 1
      if (cooldown.value <= 0) {
        clearInterval(cooldownTimer!)
        cooldownTimer = null
        cooldown.value = 0
      }
    }, 1000)
    toast.success(result.local_mode
      ? i18nText('auth.localCodeSent', { code: devCode.value || '—' })
      : i18nText('auth.codeSent'))
  }
  catch (err) {
    showAuthError(err)
  }
  finally {
    sendingCode.value = false
  }
}

async function submitEmailReset() {
  const invalid = validateEmail(resetForm.email) || validateEmailCode(resetForm.code) || validateNewPassword(resetForm.password, resetForm.confirmPassword)
  if (invalid) {
    toast.warning(invalid)
    return
  }
  if (!canUseEmailReset.value) {
    toast.warning(i18nText('auth.emailResetDisabled'))
    return
  }
  submitting.value = true
  try {
    await Apis.auth.forgotPassword({
      data: {
        email: resetForm.email.trim().toLowerCase(),
        code: resetForm.code.trim(),
        new_password: resetForm.password,
      },
      meta: { public: true, silent: true, noAuthRedirect: true },
    })
    toast.success(i18nText('auth.forgotSuccess'))
    const email = resetForm.email.trim().toLowerCase()
    resetForm.code = ''
    resetForm.password = ''
    resetForm.confirmPassword = ''
    view.value = 'login'
    loginMode.value = 'password'
    resetTransientState()
    loginForm.identifier = email
    emailCodeForm.email = email
  }
  catch (err) {
    showAuthError(err)
  }
  finally {
    submitting.value = false
  }
}

/** 微信验证身份后设置新密码并直接登录（已绑定微信的账号） */
async function submitWechatReset() {
  if (resettingWechat.value)
    return
  const invalid = validateNewPassword(resetForm.password, resetForm.confirmPassword)
  if (invalid) {
    toast.warning(invalid)
    return
  }
  resettingWechat.value = true
  submitting.value = true
  try {
    const code = await getWechatCode()
    const session = await Apis.auth.wechatResetPassword({
      data: { code, new_password: resetForm.password },
      meta: { public: true, silent: true, noAuthRedirect: true },
    })
    user.setSession(session)
    toast.success(i18nText('auth.wechatResetSuccess'))
    resetForm.password = ''
    resetForm.confirmPassword = ''
    onLoginSuccess()
  }
  catch (err) {
    if (err instanceof Error && !(err instanceof ApiError) && err.message) {
      toast.warning(err.message)
    }
    else {
      showAuthError(err)
    }
  }
  finally {
    resettingWechat.value = false
    submitting.value = false
  }
}

async function submit() {
  if (submitting.value)
    return

  if (view.value === 'reset') {
    if (resetMode.value === 'wechat') {
      await submitWechatReset()
    }
    else {
      await submitEmailReset()
    }
    return
  }

  if (!agreed.value) {
    toast.warning(i18nText('auth.agreementRequired'))
    return
  }

  if (view.value === 'login') {
    if (loginMode.value === 'code') {
      const invalid = validateEmail(emailCodeForm.email) || validateEmailCode(emailCodeForm.code)
      if (invalid) {
        toast.warning(invalid)
        return
      }
    }
    else {
      const invalid = validateIdentifierPassword({ identifier: loginForm.identifier, password: loginForm.password })
      if (invalid) {
        toast.warning(invalid)
        return
      }
    }
    submitting.value = true
    try {
      const session = loginMode.value === 'code'
        ? await Apis.auth.emailLogin({
            data: {
              email: emailCodeForm.email.trim().toLowerCase(),
              code: emailCodeForm.code.trim(),
              ...(user.guestToken ? { guestToken: user.guestToken } : {}),
            },
            meta: { public: true, silent: true, noAuthRedirect: true },
          })
        : await Apis.auth.login({
            data: {
              identifier: loginForm.identifier.trim(),
              password: loginForm.password,
              ...(user.guestToken ? { guestToken: user.guestToken } : {}),
            },
            meta: { public: true, silent: true, noAuthRedirect: true },
          })
      user.setSession(session)
      onLoginSuccess()
    }
    catch (err) {
      showAuthError(err)
    }
    finally {
      submitting.value = false
    }
    return
  }

  // register：沅弈游账号以邮箱为主体，验证码开关打开时带验证码，昵称选填
  const invalid = validateRegistration({
    email: registerForm.email,
    password: registerForm.password,
    confirmPassword: registerForm.confirmPassword,
    code: registerForm.code,
    codeRequired: emailRegisterEnabled.value,
    privacy_accepted: agreed.value,
  })
  if (invalid) {
    toast.warning(invalid)
    return
  }
  if (registerForm.nickname.trim().length > NICKNAME_MAX_LENGTH) {
    toast.warning(i18nText('profile.nicknameTooLong'))
    return
  }
  submitting.value = true
  try {
    const session = await Apis.auth.register({
      data: {
        email: registerForm.email.trim().toLowerCase(),
        password: registerForm.password,
        nickname: registerForm.nickname.trim() || undefined,
        ...(emailRegisterEnabled.value ? { code: registerForm.code.trim() } : {}),
        privacyAccepted: true,
        ...(user.guestToken ? { guestToken: user.guestToken } : {}),
      },
      meta: { public: true, silent: true, noAuthRedirect: true },
    })
    user.setSession(session)
    onLoginSuccess()
  }
  catch (err) {
    showAuthError(err)
  }
  finally {
    submitting.value = false
  }
}

/** 仅限已绑定微信的账号登录，不自动创建新账号（照 trek loginWithBoundWechat） */
async function loginByWechat() {
  if (submitting.value)
    return
  if (!agreed.value) {
    toast.warning(i18nText('auth.agreementRequired'))
    return
  }
  submitting.value = true
  try {
    const code = await getWechatCode()
    const session = await Apis.auth.wechatLogin({
      data: {
        code,
        ...(user.guestToken ? { guestToken: user.guestToken } : {}),
      },
      meta: { public: true, silent: true, noAuthRedirect: true },
    })
    user.setSession(session)
    onLoginSuccess()
  }
  catch (err) {
    if (err instanceof Error && !(err instanceof ApiError) && err.message) {
      toast.info(err.message)
    }
    else {
      showAuthError(err)
    }
  }
  finally {
    submitting.value = false
  }
}

function onForgotClick() {
  if (canUseEmailReset.value) {
    resetMode.value = 'email'
    switchView('reset')
  }
  else {
    showRecoveryHelp.value = !showRecoveryHelp.value
  }
}

function goWechatReset() {
  showRecoveryHelp.value = false
  resetMode.value = 'wechat'
  if (view.value !== 'reset') {
    view.value = 'reset'
  }
  resetTransientState()
}
</script>

<template>
  <view class="login">
    <view class="login__stage">
      <image class="login__photo" :src="siteConfig.cover('loginHero')" mode="aspectFill" />
      <view class="login__scrim" />
      <view class="login__glow login__glow--warm" />
      <view class="login__glow login__glow--cool" />
      <text class="login__ghost">
        Wander
      </text>

      <view class="login__top" :style="{ paddingTop: topPadding }">
        <view class="login__back" @click="goBack">
          <wd-icon name="arrow-left" size="19px" />
        </view>
        <nc-brand dark :tagline="false" />
      </view>

      <view class="login__copy">
        <text class="login__eyebrow">
          {{ i18nText('auth.heroEyebrow') }}
        </text>
        <text class="login__title">
          {{ heroTitle }}
        </text>
        <text class="login__subtitle">
          {{ heroSubtitle }}
        </text>
      </view>
    </view>

    <view class="login__sheet">
      <view v-if="view === 'login' && canUseEmailCode" class="login__mode">
        <view
          class="login__mode-item"
          :class="{ 'login__mode-item--active': loginMode === 'password' }"
          @click="switchLoginMode('password')"
        >
          {{ i18nText('auth.passwordLogin') }}
        </view>
        <view
          class="login__mode-item"
          :class="{ 'login__mode-item--active': loginMode === 'code' }"
          @click="switchLoginMode('code')"
        >
          {{ i18nText('auth.codeLogin') }}
        </view>
      </view>

      <view v-else class="login__forgot-head">
        <text class="login__forgot-title">
          {{ sheetTitle }}
        </text>
        <view
          v-if="view !== 'login'"
          class="login__forgot-back"
          hover-class="is-pressed"
          @click="switchView('login')"
        >
          <wd-icon name="arrow-left" size="13px" />
          <text>{{ i18nText('auth.backToLogin') }}</text>
        </view>
      </view>

      <!-- 登录视图 -->
      <view v-if="view === 'login'" key="login" class="login__fields">
        <template v-if="loginMode === 'code'">
          <view class="login__field">
            <wd-input
              v-model="emailCodeForm.email"
              custom-class="login__input"
              inputmode="email"
              :maxlength="254"
              :placeholder="i18nText('auth.emailLoginPlaceholder')"
              confirm-type="next"
            />
          </view>
          <view class="login__field">
            <view class="login__code-row">
              <wd-input
                v-model="emailCodeForm.code"
                custom-class="login__input"
                inputmode="numeric"
                :maxlength="emailCodeMaxLength"
                :placeholder="i18nText('auth.codePlaceholder')"
                confirm-type="done"
                @confirm="submit"
              />
              <view
                class="login__code-btn"
                :class="{ 'login__code-btn--disabled': sendingCode || cooldown > 0 }"
                @click="sendCode('login')"
              >
                {{ cooldown > 0 ? i18nText('auth.codeResendIn', { seconds: cooldown }) : sendingCode ? i18nText('auth.sendingCode') : i18nText('auth.sendCode') }}
              </view>
            </view>
          </view>
        </template>

        <template v-else>
          <view class="login__field">
            <wd-input
              v-model="loginForm.identifier"
              custom-class="login__input"
              :maxlength="254"
              :placeholder="i18nText('auth.loginAccountPlaceholder')"
              confirm-type="next"
            />
          </view>
          <view class="login__field">
            <wd-input
              v-model="loginForm.password"
              custom-class="login__input"
              show-password
              :maxlength="72"
              :placeholder="i18nText('auth.passwordPlaceholderLogin')"
              confirm-type="done"
              @confirm="submit"
            />
          </view>
        </template>

        <view class="login__utility">
          <text class="login__utility-link" hover-class="is-pressed" @click="onForgotClick">
            {{ i18nText('auth.forgotLink') }}
          </text>
          <text class="login__utility-link login__utility-link--muted" hover-class="is-pressed" @click="showRecoveryHelp = !showRecoveryHelp">
            {{ showRecoveryHelp ? i18nText('auth.hideWechatRecovery') : i18nText('auth.wechatRecovery') }}
          </text>
        </view>

        <view v-if="showRecoveryHelp" class="login__recovery">
          <text class="login__recovery-body">
            {{ i18nText('auth.recoveryHelp') }}
          </text>
          <text class="login__recovery-action" hover-class="is-pressed" @click="goWechatReset">
            {{ i18nText('auth.wechatResetSubmit') }} →
          </text>
        </view>
      </view>

      <!-- 找回密码视图 -->
      <view v-else-if="view === 'reset'" key="reset" class="login__fields">
        <view v-if="canUseEmailReset" class="login__mode login__mode--compact">
          <view
            class="login__mode-item"
            :class="{ 'login__mode-item--active': resetMode === 'email' }"
            @click="switchResetMode('email')"
          >
            {{ i18nText('auth.resetModeEmail') }}
          </view>
          <view
            class="login__mode-item"
            :class="{ 'login__mode-item--active': resetMode === 'wechat' }"
            @click="switchResetMode('wechat')"
          >
            {{ i18nText('auth.resetModeWechat') }}
          </view>
        </view>

        <view v-if="resetMode === 'email' && canUseEmailReset" class="login__sub-fields">
          <view class="login__field">
            <wd-input
              v-model="resetForm.email"
              custom-class="login__input"
              inputmode="email"
              :maxlength="254"
              :placeholder="i18nText('auth.emailLoginPlaceholder')"
              confirm-type="next"
            />
          </view>
          <view class="login__field">
            <view class="login__code-row">
              <wd-input
                v-model="resetForm.code"
                custom-class="login__input"
                inputmode="numeric"
                :maxlength="emailCodeMaxLength"
                :placeholder="i18nText('auth.codePlaceholder')"
                confirm-type="next"
              />
              <view
                class="login__code-btn"
                :class="{ 'login__code-btn--disabled': sendingCode || cooldown > 0 }"
                @click="sendCode('reset_password')"
              >
                {{ cooldown > 0 ? i18nText('auth.codeResendIn', { seconds: cooldown }) : sendingCode ? i18nText('auth.sendingCode') : i18nText('auth.sendCode') }}
              </view>
            </view>
          </view>
          <view class="login__field">
            <wd-input
              v-model="resetForm.password"
              custom-class="login__input"
              show-password
              :maxlength="72"
              :placeholder="i18nText('auth.newPasswordSetPlaceholder')"
              confirm-type="next"
            />
          </view>
          <view class="login__field">
            <wd-input
              v-model="resetForm.confirmPassword"
              custom-class="login__input"
              show-password
              :maxlength="72"
              :placeholder="i18nText('auth.confirmNewPasswordPlaceholder')"
              confirm-type="done"
              @confirm="submit"
            />
          </view>
        </view>

        <view v-else class="login__sub-fields">
          <view class="login__recovery">
            <text class="login__recovery-body">
              {{ i18nText('auth.wechatResetHelp') }}
            </text>
          </view>
          <view class="login__field">
            <wd-input
              v-model="resetForm.password"
              custom-class="login__input"
              show-password
              :maxlength="72"
              :placeholder="i18nText('auth.newPasswordSetPlaceholder')"
              confirm-type="next"
            />
          </view>
          <view class="login__field">
            <wd-input
              v-model="resetForm.confirmPassword"
              custom-class="login__input"
              show-password
              :maxlength="72"
              :placeholder="i18nText('auth.confirmNewPasswordPlaceholder')"
              confirm-type="done"
              @confirm="submit"
            />
          </view>
        </view>
      </view>

      <!-- 注册视图 -->
      <view v-else key="register" class="login__fields">
        <view class="login__field">
          <wd-input
            v-model="registerForm.email"
            custom-class="login__input"
            inputmode="email"
            :maxlength="254"
            :placeholder="i18nText('auth.emailRegisterPlaceholder')"
            confirm-type="next"
          />
        </view>
        <view v-if="emailRegisterEnabled" class="login__field">
          <view class="login__code-row">
            <wd-input
              v-model="registerForm.code"
              custom-class="login__input"
              inputmode="numeric"
              :maxlength="emailCodeMaxLength"
              :placeholder="i18nText('auth.codePlaceholder')"
              confirm-type="next"
            />
            <view
              class="login__code-btn"
              :class="{ 'login__code-btn--disabled': sendingCode || cooldown > 0 }"
              @click="sendCode('register')"
            >
              {{ cooldown > 0 ? i18nText('auth.codeResendIn', { seconds: cooldown }) : sendingCode ? i18nText('auth.sendingCode') : i18nText('auth.sendCode') }}
            </view>
          </view>
        </view>
        <view class="login__field">
          <wd-input
            v-model="registerForm.nickname"
            custom-class="login__input"
            :maxlength="NICKNAME_MAX_LENGTH"
            :placeholder="i18nText('auth.nicknameOptionalPlaceholder')"
            confirm-type="next"
          />
        </view>
        <view class="login__field">
          <wd-input
            v-model="registerForm.password"
            custom-class="login__input"
            show-password
            :maxlength="72"
            :placeholder="i18nText('auth.registerPasswordPlaceholder')"
            confirm-type="next"
          />
        </view>
        <view class="login__field">
          <wd-input
            v-model="registerForm.confirmPassword"
            custom-class="login__input"
            show-password
            :maxlength="72"
            :placeholder="i18nText('auth.confirmNewPasswordPlaceholder')"
            confirm-type="done"
            @confirm="submit"
          />
        </view>
      </view>

      <view v-if="view !== 'reset'" class="login__agreement">
        <wd-checkbox v-model="agreed" type="square" custom-class="login__agreement-checkbox">
          <text>{{ i18nText('auth.agreementPrefix') }}</text><text class="login__agreement-link" @click.stop="openAgreementPage('userAgreement')">{{ i18nText('auth.userAgreement') }}</text><text>{{ i18nText('auth.agreementAnd') }}</text><text class="login__agreement-link" @click.stop="openAgreementPage('privacyPolicy')">{{ i18nText('auth.privacyPolicy') }}</text><text>{{ i18nText('auth.agreementSuffix') }}</text>
        </wd-checkbox>
      </view>

      <view class="login__submit">
        <nc-button block :loading="submitting" :disabled="submitting" @click="submit">
          {{ submitText }}
        </nc-button>
      </view>

      <view class="login__switch">
        <text class="login__switch-hint">
          {{ view === 'login' ? i18nText('auth.noAccount') : view === 'register' ? i18nText('auth.haveAccount') : i18nText('auth.rememberPassword') }}
        </text>
        <text
          class="login__switch-link"
          hover-class="is-pressed"
          @click="switchView(view === 'login' ? 'register' : 'login')"
        >
          {{ view === 'login' ? i18nText('auth.createAccount') : view === 'register' ? i18nText('auth.directLogin') : i18nText('auth.backToLogin') }}
        </text>
      </view>
    </view>

    <view class="login__other">
      <view class="login__other-rule" />
      <text class="login__other-label">
        {{ i18nText('auth.otherMethods') }}
      </text>
      <view class="login__other-rule" />
    </view>

    <view class="login__social">
      <view
        class="login__social-btn"
        :class="{ 'is-busy': submitting }"
        hover-class="login__social-btn--pressed"
        aria-role="button"
        :aria-label="i18nText('auth.wechatQuickLogin')"
        @click="loginByWechat"
      >
        <view class="i-carbon-logo-wechat login__social-icon" />
      </view>
    </view>

    <text class="login__footnote">
      {{ i18nText('auth.wechatLoginNote') }}
    </text>
  </view>
</template>

<style lang="scss" scoped>
.login {
  position: relative;
  min-height: 100vh;
  padding-bottom: 36px;
  background: #F5F4F1;

  &__stage {
    position: relative;
    height: 268px;
    overflow: hidden;
    background: #111;
  }

  &__photo {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  &__scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(17, 17, 17, 0.32) 0%, rgba(17, 17, 17, 0.58) 62%, rgba(17, 17, 17, 0.92) 100%);
  }

  &__glow {
    position: absolute;
    border-radius: 50%;
    filter: blur(52px);
    opacity: 0.55;
    pointer-events: none;

    &--warm { top: 40px; left: -40px; width: 170px; height: 170px; background: rgba(214, 158, 92, 0.4); }
    &--cool { top: 90px; right: -30px; width: 160px; height: 160px; background: rgba(96, 126, 168, 0.35); }
  }

  &__ghost {
    position: absolute;
    right: 14px;
    bottom: 38px;
    font-family: Georgia, serif;
    font-size: 58px;
    font-style: italic;
    line-height: 1;
    color: rgba(255, 255, 255, 0.07);
    pointer-events: none;
  }

  &__top {
    position: absolute;
    top: 0;
    right: 20px;
    left: 20px;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__back {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    color: #fff;
    background: rgba(255, 255, 255, 0.16);
    border: 1px solid rgba(255, 255, 255, 0.26);
    border-radius: 50%;
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
  }

  &__copy {
    position: absolute;
    right: 22px;
    bottom: 60px;
    left: 22px;
    z-index: 2;
    display: flex;
    flex-direction: column;
  }

  &__eyebrow {
    font-family: Inter, sans-serif;
    font-size: 9.5px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.72);
    letter-spacing: 0.16em;
    text-transform: uppercase;
  }

  &__title {
    margin-top: 6px;
    font-family: 'Noto Serif SC', 'Songti SC', serif;
    font-size: 28px;
    font-weight: 700;
    line-height: 1.25;
    color: #fff;
    white-space: pre-line;
  }

  &__subtitle {
    margin-top: 6px;
    font-size: 12px;
    line-height: 1.5;
    color: rgba(255, 255, 255, 0.8);
  }

  &__sheet {
    position: relative;
    z-index: 3;
    padding: 16px 18px 14px;
    margin: -40px 20px 0;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: 0 18px 40px rgba(17, 17, 17, 0.16);
  }

  &__mode {
    display: flex;
    gap: 3px;
    padding: 3px;
    margin-bottom: 14px;
    background: var(--nc-mist);
    border-radius: 999px;

    &--compact { margin-bottom: 0; }
  }

  &__mode-item {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    height: 34px;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--nc-fog);
    border-radius: 999px;
    transition: background-color 0.2s ease, color 0.2s ease;

    &--active {
      font-weight: 600;
      color: #fff;
      background: linear-gradient(135deg, #2B2B2D 0%, #111111 80%);
      box-shadow: 0 4px 12px rgba(17, 17, 17, 0.2);
    }
  }

  &__forgot-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 34px;
    margin-bottom: 4px;
  }

  &__forgot-back {
    display: inline-flex;
    gap: 2px;
    align-items: center;
    height: 30px;
    padding: 0 11px 0 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border: 1px solid var(--nc-line);
    border-radius: 999px;
  }

  &__forgot-title {
    font-family: var(--nc-font-serif);
    font-size: 17px;
    font-weight: 700;
    color: var(--nc-ink);
  }

  &__fields { display: flex; flex-direction: column; gap: 12px; margin-top: 14px; }
  &__sub-fields { display: flex; flex-direction: column; gap: 12px; }

  &__field { display: flex; flex-direction: column; }

  :deep(.login__input) {
    --wot-input-padding: 0 14px;
    --wot-input-bg: #F7F7F8;
    --wot-input-inner-height: 46px;
    --wot-input-inner-font-size: 14px;
    --wot-input-inner-color: #111111;
    --wot-input-inner-placeholder-color: #8A8A8F;
    --wot-input-icon-color: #5E5F63;

    background: var(--nc-mist);
    border-radius: 12px;
  }

  &__code-row { display: flex; gap: 8px; align-items: center; }
  &__code-row :deep(.login__input) { flex: 1; min-width: 0; }

  &__code-btn {
    flex-shrink: 0;
    height: 46px;
    padding: 0 14px;
    font-size: 12px;
    font-weight: 600;
    line-height: 46px;
    text-align: center;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border: 1px solid var(--nc-line);
    border-radius: 12px;

    &--disabled { opacity: 0.5; }
  }

  &__utility {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 26px;
    margin-top: -4px;
  }

  &__utility-link {
    padding: 4px 0;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--nc-ink);

    &--muted { font-weight: 500; color: var(--nc-fog); }
  }

  &__recovery {
    padding: 10px 12px;
    background: #F7F6F3;
    border: 1px dashed var(--nc-line);
    border-radius: 10px;
  }

  &__recovery-body {
    display: block;
    font-size: 11.5px;
    line-height: 1.6;
    color: var(--nc-fog);
  }

  &__recovery-action {
    display: inline-block;
    margin-top: 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--nc-ink);
  }

  &__agreement {
    margin-top: 14px;
    font-size: 11.5px;
    line-height: 1.6;
    color: var(--nc-fog);

    :deep(.login__agreement-checkbox) {
      --wot-checkbox-color-checked: #111111;
      --wot-checkbox-icon-size: 15px;
      --wot-checkbox-label-font-size: 11.5px;
      --wot-checkbox-label-color: #5E5F63;
      --wot-checkbox-label-line-height: 1.6;

      align-items: flex-start;
    }
  }

  &__agreement-link {
    font-weight: 600;
    color: var(--nc-ink);
  }

  &__submit { margin-top: 16px; }

  &__switch {
    display: flex;
    gap: 4px;
    align-items: center;
    justify-content: center;
    min-height: 38px;
    margin-top: 4px;
    font-size: 12.5px;
  }

  &__switch-hint { color: var(--nc-fog); }
  &__switch-link { font-weight: 600; color: var(--nc-ink); }

  &__other {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: center;
    max-width: 300px;
    margin: 26px auto 0;
  }

  &__other-rule { flex: 1; height: 1px; background: var(--nc-line); }
  &__other-label { font-size: 11px; color: var(--nc-fog); }

  &__social { display: flex; justify-content: center; margin-top: 14px; }

  &__social-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 50px;
    height: 50px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 50%;
    box-shadow: 0 6px 16px rgba(17, 17, 17, 0.06);

    &--pressed { transform: scale(0.95); background: #F0EFEA; }
    &.is-busy { opacity: 0.5; }
  }

  &__social-icon { font-size: 25px; color: #1AAD19; }

  &__footnote {
    display: block;
    margin-top: 10px;
    padding: 0 28px;
    font-size: 10.5px;
    line-height: 1.5;
    color: #85858A;
    text-align: center;
  }
}
</style>
