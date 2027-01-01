<script setup lang="ts">
import { Apis } from '@/api'
import { useSiteConfigStore } from '@/store/siteConfigStore'

definePage({
  name: 'login',
})

const user = useUserStore()
const siteConfig = useSiteConfigStore()
const toast = useGlobalToast()

type Mode = 'login' | 'register' | 'forgot'

const mode = ref<Mode>('login')
const form = reactive({ email: '', password: '', nickname: '', code: '', newPassword: '' })
const submitting = ref(false)
const sendingCode = ref(false)
const devCode = ref('')
const cooldown = ref(0)
const emailStatus = ref({ register: false, reset_password: false, bind_email: false, login: false })
let cooldownTimer: ReturnType<typeof setInterval> | null = null
const isRegister = computed(() => mode.value === 'register')
const isForgot = computed(() => mode.value === 'forgot')
const needsCode = computed(() => (
  (mode.value === 'register' && emailStatus.value.register)
  || (mode.value === 'forgot' && emailStatus.value.reset_password)
))
const statusBarHeight = uni.getSystemInfoSync().statusBarHeight || 0
const topPadding = `${Math.max(statusBarHeight, 10) + 10}px`

const heroTitle = computed(() => i18nText(isRegister.value ? 'auth.heroTitleRegister' : 'auth.heroTitleLogin'))
const heroSubtitle = computed(() => i18nText(isRegister.value ? 'auth.heroSubtitleRegister' : 'auth.heroSubtitleLogin'))

function stopCooldown() {
  if (cooldownTimer) {
    clearInterval(cooldownTimer)
    cooldownTimer = null
  }
}

onUnmounted(stopCooldown)

onLoad(() => {
  Apis.email.getEmailStatus({ meta: { public: true } })
    .then((status) => {
      emailStatus.value = status
    })
    .catch(() => {
      emailStatus.value = { register: false, reset_password: false, bind_email: false, login: false }
    })
})

function switchMode(next: Mode) {
  mode.value = next
  form.code = ''
  form.newPassword = ''
  devCode.value = ''
  cooldown.value = 0
  stopCooldown()
}

function goBack() {
  if (getCurrentPages().length > 1) {
    uni.navigateBack()
  }
  else {
    uni.switchTab({ url: '/pages/index/index' })
  }
}

function invalidReason(): string {
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(form.email.trim())) {
    return i18nText('auth.emailInvalid')
  }
  if (isForgot.value) {
    if (form.newPassword.length < 8) {
      return i18nText('auth.passwordShort')
    }
    if (needsCode.value && form.code.trim().length < 4) {
      return i18nText('auth.codeRequired')
    }
    return ''
  }
  if (!form.password) {
    return i18nText('auth.passwordRequired')
  }
  if (isRegister.value && form.password.length < 8) {
    return i18nText('auth.passwordShort')
  }
  if (isRegister.value && needsCode.value && form.code.trim().length < 4) {
    return i18nText('auth.codeRequired')
  }
  return ''
}

async function sendCode() {
  if (sendingCode.value || cooldown.value > 0) {
    return
  }
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(form.email.trim())) {
    toast.warning(i18nText('auth.emailInvalid'))
    return
  }
  sendingCode.value = true
  try {
    const type = isRegister.value ? 'register' : 'reset_password'
    const result = await Apis.email.sendCode({
      data: { email: form.email.trim(), type },
      meta: { public: true },
    })
    devCode.value = result.devCode ?? ''
    cooldown.value = Math.min(60, Math.max(1, result.expiresIn))
    stopCooldown()
    cooldownTimer = setInterval(() => {
      cooldown.value = Math.max(0, cooldown.value - 1)
      if (cooldown.value === 0) {
        stopCooldown()
      }
    }, 1000)
  }
  catch {
    // 请求层已提示错误
  }
  finally {
    sendingCode.value = false
  }
}

async function submit() {
  const reason = invalidReason()
  if (reason) {
    toast.warning(reason)
    return
  }
  submitting.value = true
  try {
    const email = form.email.trim()
    if (isForgot.value) {
      await Apis.auth.forgotPassword({
        data: {
          email,
          code: form.code.trim(),
          newPassword: form.newPassword,
        },
        meta: { public: true },
      })
      toast.success(i18nText('auth.forgotSuccess'))
      switchMode('login')
      form.password = ''
      return
    }
    const session = isRegister.value
      ? await Apis.auth.register({
          data: {
            email,
            password: form.password,
            nickname: form.nickname.trim() || undefined,
            ...(needsCode.value ? { code: form.code.trim() } : {}),
          },
          meta: { public: true },
        })
      : await Apis.auth.login({
          data: { email, password: form.password },
          meta: { public: true },
        })
    user.setSession(session)
    if (getCurrentPages().length > 1) {
      uni.navigateBack()
    }
    else {
      uni.switchTab({ url: '/pages/index/index' })
    }
  }
  catch {
    // 错误提示由请求层统一处理
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <view class="login">
    <view class="login__stage">
      <image class="login__photo" :src="siteConfig.cover('loginHero')" mode="aspectFill" />
      <view class="login__scrim" />
      <view class="login__glow login__glow--warm" />
      <view class="login__glow login__glow--cool" />
      <text class="login__ghost">Wander</text>

      <view class="login__top" :style="{ paddingTop: topPadding }">
        <view class="login__back" @click="goBack">
          <wd-icon name="arrow-left" size="19px" />
        </view>
        <nc-brand dark :tagline="false" />
      </view>

      <view class="login__copy">
        <text class="login__eyebrow">{{ i18nText('auth.heroEyebrow') }}</text>
        <text class="login__title">{{ heroTitle }}</text>
        <text class="login__subtitle">{{ heroSubtitle }}</text>
      </view>
    </view>

    <view class="login__sheet">
      <!-- 找回密码是登录面板里的子流程：独立页头，带返回登录按钮 -->
      <view v-if="isForgot" class="login__forgot-head">
        <view class="login__forgot-back" @click="switchMode('login')">
          <wd-icon name="arrow-left" size="14px" />
          <text>{{ i18nText('auth.forgotBack') }}</text>
        </view>
        <text class="login__forgot-title">{{ i18nText('auth.forgotTitle') }}</text>
      </view>
      <view v-else class="login__mode">
        <view
          class="login__mode-item"
          :class="{ 'login__mode-item--active': !isRegister }"
          @click="switchMode('login')"
        >
          {{ i18nText('auth.login') }}
        </view>
        <view
          class="login__mode-item"
          :class="{ 'login__mode-item--active': isRegister }"
          @click="switchMode('register')"
        >
          {{ i18nText('auth.register') }}
        </view>
      </view>

      <view class="login__fields">
        <view class="login__field">
          <text class="login__label">{{ i18nText('auth.email') }}</text>
          <wd-input
            v-model="form.email"
            inputmode="email"
            no-border
            :placeholder="i18nText('auth.emailPlaceholder')"
            custom-class="login__input"
          />
        </view>
        <view v-if="!isForgot" class="login__field">
          <text class="login__label">{{ i18nText('auth.password') }}</text>
          <wd-input
            v-model="form.password"
            show-password
            no-border
            :placeholder="i18nText('auth.passwordPlaceholder')"
            custom-class="login__input"
          />
        </view>
        <view v-if="isForgot" class="login__field">
          <text class="login__label">{{ i18nText('auth.newPassword') }}</text>
          <wd-input
            v-model="form.newPassword"
            show-password
            no-border
            :placeholder="i18nText('auth.newPasswordPlaceholder')"
            custom-class="login__input"
          />
        </view>
        <view v-if="isRegister" class="login__field">
          <text class="login__label">{{ i18nText('auth.nickname') }}</text>
          <wd-input
            v-model="form.nickname"
            :maxlength="32"
            no-border
            :placeholder="i18nText('auth.nicknamePlaceholder')"
            custom-class="login__input"
          />
        </view>
        <view v-if="needsCode" class="login__field">
          <text class="login__label">{{ i18nText('auth.code') }}</text>
          <view class="login__code-row">
            <wd-input
              v-model="form.code"
              inputmode="numeric"
              :maxlength="6"
              no-border
              :placeholder="i18nText('auth.codePlaceholder')"
              custom-class="login__input"
            />
            <view
              class="login__code-btn"
              :class="{ 'login__code-btn--disabled': sendingCode || cooldown > 0 }"
              @click="sendCode"
            >
              {{ sendingCode
                ? i18nText('auth.sendingCode')
                : cooldown > 0
                  ? i18nText('auth.codeResendIn', { seconds: cooldown })
                  : i18nText('auth.sendCode') }}
            </view>
          </view>
          <text v-if="devCode" class="login__dev-code">
            {{ i18nText('auth.devCodeHint', { code: devCode }) }}
          </text>
        </view>
      </view>

      <view class="login__submit">
        <nc-button variant="primary" size="large" block :loading="submitting" @click="submit">
          {{ i18nText(isForgot ? 'auth.forgotSubmit' : isRegister ? 'auth.register' : 'auth.login') }}
        </nc-button>
      </view>
      <view v-if="!isForgot && !isRegister" class="login__forgot-row">
        <text class="login__forgot-btn" @click="switchMode('forgot')">{{ i18nText('auth.forgotTitle') }}</text>
      </view>
      <view v-if="!isForgot" class="login__switch" @click="switchMode(isRegister ? 'login' : 'register')">
        <text>{{ i18nText(isRegister ? 'auth.toLogin' : 'auth.toRegister') }}</text>
        <wd-icon name="arrow-right" size="13px" />
      </view>
      <text class="login__note" :class="{ 'login__note--forgot': isForgot }">{{ i18nText('auth.secureNote') }}</text>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.login {
  min-height: 100vh;
  padding-bottom: calc(32px + env(safe-area-inset-bottom));
  background: var(--nc-canvas);

  &__stage {
    position: relative;
    height: 306px;
    overflow: hidden;
    background: #111;
    border-radius: 0 0 28px 28px;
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
    background: linear-gradient(180deg, rgba(8, 11, 18, 0.62) 0%, rgba(8, 11, 18, 0.3) 42%, rgba(8, 11, 18, 0.88) 100%);
  }

  &__glow {
    position: absolute;
    border-radius: 50%;
    filter: blur(60px);
    pointer-events: none;

    &--warm { right: -46px; bottom: -30px; width: 220px; height: 180px; background: rgba(255, 155, 111, 0.38); }
    &--cool { top: 18%; left: -60px; width: 210px; height: 180px; background: rgba(63, 196, 224, 0.28); }
  }

  &__ghost {
    position: absolute;
    right: -4px;
    bottom: 54px;
    font-family: 'Playfair Display', Georgia, serif;
    font-size: 82px;
    font-style: italic;
    line-height: 1;
    color: rgba(255, 255, 255, 0.14);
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
    bottom: 66px;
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
    margin-top: 8px;
    font-family: 'Noto Serif SC', 'Songti SC', serif;
    font-size: 32px;
    font-weight: 700;
    line-height: 1.26;
    color: #fff;
    white-space: pre-line;
  }

  &__subtitle {
    margin-top: 8px;
    font-size: 12.5px;
    line-height: 1.6;
    color: rgba(255, 255, 255, 0.8);
  }

  &__sheet {
    position: relative;
    z-index: 3;
    padding: 16px 18px 18px;
    margin: -44px 20px 0;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: 0 18px 40px rgba(17, 17, 17, 0.16);
  }

  &__mode {
    display: flex;
    gap: 3px;
    padding: 3px;
    background: var(--nc-mist);
    border-radius: 999px;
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
    gap: 10px;
    align-items: center;
    justify-content: space-between;
    min-height: 40px;
  }

  &__forgot-back {
    display: inline-flex;
    gap: 2px;
    align-items: center;
    height: 32px;
    padding: 0 12px 0 6px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border: 1px solid var(--nc-line);
    border-radius: 999px;
  }

  &__forgot-title {
    font-family: var(--nc-font-serif);
    font-size: 16px;
    font-weight: 700;
    color: var(--nc-ink);
  }

  &__fields { display: flex; flex-direction: column; gap: 12px; margin-top: 18px; }

  &__field { display: flex; flex-direction: column; gap: 6px; }

  &__label {
    padding-left: 2px;
    font-size: 11px;
    font-weight: 600;
    color: var(--nc-fog);
    letter-spacing: 0.03em;
  }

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

  &__code-row :deep(.login__input) {
    flex: 1;
    min-width: 0;
  }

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

  &__dev-code {
    display: block;
    margin-top: 6px;
    padding-left: 2px;
    font-size: 11px;
    color: var(--nc-fog);
  }

  &__submit { margin-top: 20px; }

  &__forgot-row {
    display: flex;
    justify-content: flex-end;
    margin-top: 6px;
  }

  &__forgot-btn {
    padding: 6px 2px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--nc-ink);
  }

  &__switch {
    display: flex;
    gap: 4px;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    margin-top: 4px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--nc-ink);
  }

  &__note { display: block; font-size: 10.5px; line-height: 1.55; color: #85858A; text-align: center; }

  &__note--forgot { margin-top: 12px; }
}
</style>
