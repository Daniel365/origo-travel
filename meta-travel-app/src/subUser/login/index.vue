<script setup lang="ts">
import { authApi } from '@/api'
import { useSiteConfigStore } from '@/store/siteConfigStore'

definePage({
  name: 'login',
})

const user = useUserStore()
const siteConfig = useSiteConfigStore()
const toast = useGlobalToast()

const mode = ref<'login' | 'register'>('login')
const form = reactive({ email: '', password: '', nickname: '' })
const submitting = ref(false)
const isRegister = computed(() => mode.value === 'register')
const statusBarHeight = uni.getSystemInfoSync().statusBarHeight || 0
const topPadding = `${Math.max(statusBarHeight, 10) + 10}px`

const heroTitle = computed(() => i18nText(isRegister.value ? 'auth.heroTitleRegister' : 'auth.heroTitleLogin'))
const heroSubtitle = computed(() => i18nText(isRegister.value ? 'auth.heroSubtitleRegister' : 'auth.heroSubtitleLogin'))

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
  if (!form.password) {
    return i18nText('auth.passwordRequired')
  }
  if (isRegister.value && form.password.length < 8) {
    return i18nText('auth.passwordShort')
  }
  return ''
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
    const session = isRegister.value
      ? await authApi.register({ email, password: form.password, nickname: form.nickname.trim() || undefined })
      : await authApi.login({ email, password: form.password })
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
      <view class="login__mode">
        <view
          class="login__mode-item"
          :class="{ 'login__mode-item--active': !isRegister }"
          @click="mode = 'login'"
        >
          {{ i18nText('auth.login') }}
        </view>
        <view
          class="login__mode-item"
          :class="{ 'login__mode-item--active': isRegister }"
          @click="mode = 'register'"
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
        <view class="login__field">
          <text class="login__label">{{ i18nText('auth.password') }}</text>
          <wd-input
            v-model="form.password"
            show-password
            no-border
            :placeholder="i18nText('auth.passwordPlaceholder')"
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
      </view>

      <view class="login__submit">
        <nc-button variant="primary" size="large" block :loading="submitting" @click="submit">
          {{ i18nText(isRegister ? 'auth.register' : 'auth.login') }}
        </nc-button>
      </view>
      <view class="login__switch" @click="mode = isRegister ? 'login' : 'register'">
        <text>{{ i18nText(isRegister ? 'auth.toLogin' : 'auth.toRegister') }}</text>
        <wd-icon name="arrow-right" size="13px" />
      </view>
      <text class="login__note">{{ i18nText('auth.secureNote') }}</text>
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

  &__submit { margin-top: 20px; }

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
}
</style>
