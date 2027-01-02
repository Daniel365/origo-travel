<script setup lang="ts">
import type { Group, Level, Pace, Prefs } from '@/api/types'
import { Apis } from '@/api'
import { ApiError, errorText } from '@/api/core/handlers'
import { useSiteConfigStore } from '@/store/siteConfigStore'
import { getWechatCode } from '@/utils/accountAuth'

definePage({ name: 'profile' })

type EditMode = '' | 'nickname' | 'email' | 'password' | 'wechatBind' | 'wechatUnbind'

const DEFAULT_PREFS: Prefs = { group: 'couple', pace: 'normal', level: 'mid' }
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/

const GROUPS: { value: Group, labelKey: string }[] = [
  { value: 'solo', labelKey: 'group.solo' },
  { value: 'couple', labelKey: 'group.couple' },
  { value: 'family', labelKey: 'group.family' },
]
const PACES: { value: Pace, labelKey: string }[] = [
  { value: 'slow', labelKey: 'pace.slow' },
  { value: 'normal', labelKey: 'pace.normal' },
  { value: 'dense', labelKey: 'pace.dense' },
]
const LEVELS: { value: Level, labelKey: string }[] = [
  { value: 'low', labelKey: 'level.low' },
  { value: 'mid', labelKey: 'level.mid' },
  { value: 'high', labelKey: 'level.high' },
]

const router = useRouter()
const user = useUserStore()
const siteConfig = useSiteConfigStore()
const toast = useGlobalToast()
const dialog = useGlobalDialog()

/* ------------------------------- 身份与偏好 ------------------------------- */

const prefsForm = reactive<Prefs>({ ...DEFAULT_PREFS })
const prefsSaving = ref(false)

const avatarText = computed(() => {
  const name = user.profile?.nickname || siteConfig.brandTitle
  return name.slice(0, 1).toUpperCase()
})

const planLabel = computed(() => (user.isMember ? i18nText('mine.member') : i18nText('mine.free')))

const prefsDirty = computed(() => {
  const saved = user.profile?.prefs
  if (!saved) {
    return true
  }
  return saved.group !== prefsForm.group || saved.pace !== prefsForm.pace || saved.level !== prefsForm.level
})

function syncPrefsForm() {
  Object.assign(prefsForm, user.profile?.prefs ?? DEFAULT_PREFS)
}

onShow(() => {
  if (!user.isLoggedIn) {
    return
  }
  // 先用本地缓存填充，再用服务端最新档案校正
  syncPrefsForm()
  user.refresh().then(() => {
    if (!prefsSaving.value) {
      syncPrefsForm()
    }
  })
})

async function savePrefs() {
  if (prefsSaving.value) {
    return
  }
  prefsSaving.value = true
  try {
    const updated = await Apis.auth.updatePreferences({
      data: {
        group: prefsForm.group,
        pace: prefsForm.pace,
        level: prefsForm.level,
      },
    })
    user.setProfile(updated)
    syncPrefsForm()
    toast.success(i18nText('profile.savedPrefs'))
  }
  catch {
    // 请求层已提示错误，保留当前选择供重试
  }
  finally {
    prefsSaving.value = false
  }
}

/* --------------------------------- 资料编辑 -------------------------------- */

const editOpen = ref(false)
const editMode = ref<EditMode>('')
const saving = ref(false)
const formError = ref('')
const form = reactive({
  nickname: '',
  email: '',
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
  code: '',
})

const emailBindEnabled = ref(false)
const emailDevCode = ref('')
const emailCooldown = ref(0)
let cooldownTimer: ReturnType<typeof setInterval> | null = null

function stopCooldown() {
  if (cooldownTimer) {
    clearInterval(cooldownTimer)
    cooldownTimer = null
  }
}

onUnmounted(stopCooldown)

async function loadEmailStatus() {
  try {
    const status = await Apis.email.getEmailStatus({ meta: { public: true } })
    emailBindEnabled.value = status.bind_email
  }
  catch {
    emailBindEnabled.value = false
  }
}

const emailCodeRequired = computed(() => (
  emailBindEnabled.value
  && form.email.trim().toLowerCase() !== (user.profile?.email ?? '').toLowerCase()
))

async function sendEmailCode() {
  if (!EMAIL_RE.test(form.email.trim()) || emailCooldown.value > 0) {
    return
  }
  formError.value = ''
  try {
    const result = await Apis.email.sendCode({
      data: { email: form.email.trim(), type: 'bind_email' },
    })
    emailDevCode.value = result.dev_code ?? ''
    emailCooldown.value = Math.min(60, Math.max(1, result.expires_in))
    stopCooldown()
    cooldownTimer = setInterval(() => {
      emailCooldown.value = Math.max(0, emailCooldown.value - 1)
      if (emailCooldown.value === 0) {
        stopCooldown()
      }
    }, 1000)
  }
  catch {
    // 请求层已提示错误
  }
}

const sheetTitle = computed(() => {
  if (editMode.value === 'nickname') {
    return i18nText('profile.nicknameSheetTitle')
  }
  if (editMode.value === 'email') {
    return i18nText('profile.emailSheetTitle')
  }
  if (editMode.value === 'password') {
    return i18nText('profile.passwordSheetTitle')
  }
  if (editMode.value === 'wechatBind') {
    return i18nText('auth.wechatBindSheetTitle')
  }
  if (editMode.value === 'wechatUnbind') {
    return i18nText('auth.wechatUnbindSheetTitle')
  }
  return ''
})

const sheetDesc = computed(() => {
  if (editMode.value === 'nickname') {
    return i18nText('profile.nicknameSheetDesc')
  }
  if (editMode.value === 'email') {
    return i18nText('profile.emailSheetDesc')
  }
  if (editMode.value === 'password') {
    return i18nText('profile.passwordSheetDesc')
  }
  if (editMode.value === 'wechatBind') {
    return i18nText('auth.wechatBindSheetDesc')
  }
  if (editMode.value === 'wechatUnbind') {
    return i18nText('auth.wechatUnbindSheetDesc')
  }
  return ''
})

function wechatAllowedHere() {
  let allowed = false
  // #ifdef MP-WEIXIN
  allowed = true
  // #endif
  return allowed
}

function openEdit(mode: Exclude<EditMode, ''>) {
  if (!user.isLoggedIn) {
    goLogin()
    return
  }
  if ((mode === 'wechatBind' || mode === 'wechatUnbind') && !wechatAllowedHere()) {
    toast.info(i18nText('auth.wechatOnlyMiniProgram'))
    return
  }
  form.nickname = user.profile?.nickname ?? ''
  form.email = user.profile?.email ?? ''
  form.currentPassword = ''
  form.newPassword = ''
  form.confirmPassword = ''
  form.code = ''
  emailDevCode.value = ''
  emailCooldown.value = 0
  stopCooldown()
  formError.value = ''
  editMode.value = mode
  editOpen.value = true
  if (mode === 'email') {
    void loadEmailStatus()
  }
}

function closeEdit() {
  if (saving.value) {
    return
  }
  editOpen.value = false
  formError.value = ''
  form.currentPassword = ''
  form.newPassword = ''
  form.confirmPassword = ''
  form.code = ''
  emailDevCode.value = ''
  emailCooldown.value = 0
  stopCooldown()
}

/** 返回错误文案 key；空串表示通过 */
function validate(mode: EditMode): string {
  if (mode === 'nickname') {
    const nickname = form.nickname.trim()
    if (!nickname) {
      return 'profile.nicknameRequired'
    }
    if (nickname.length > 32) {
      return 'profile.nicknameTooLong'
    }
    return ''
  }
  if (mode === 'email') {
    if (!EMAIL_RE.test(form.email.trim())) {
      return 'auth.emailInvalid'
    }
    if (!form.currentPassword) {
      return 'auth.currentPasswordRequired'
    }
    if (emailCodeRequired.value && form.code.trim().length < 4) {
      return 'auth.codeRequired'
    }
    return ''
  }
  if (mode === 'password') {
    if (!form.currentPassword) {
      return 'auth.currentPasswordRequired'
    }
    if (form.newPassword.length < 8) {
      return 'auth.passwordShort'
    }
    if (form.newPassword.length > 72) {
      return 'auth.passwordLong'
    }
    if (form.newPassword !== form.confirmPassword) {
      return 'auth.passwordMismatch'
    }
    return ''
  }
  if (mode === 'wechatBind' || mode === 'wechatUnbind') {
    if (!form.currentPassword) {
      return 'auth.currentPasswordRequired'
    }
    return ''
  }
  return ''
}

function failValidation(key: string) {
  formError.value = i18nText(key)
  toast.warning(formError.value)
}

function failRequest(err: unknown) {
  formError.value = err instanceof ApiError ? errorText(err.code) : errorText('NETWORK_ERROR')
  toast.error(formError.value)
}

async function submitEdit() {
  if (saving.value || !editMode.value) {
    return
  }
  const mode = editMode.value
  const errorKey = validate(mode)
  if (errorKey) {
    failValidation(errorKey)
    return
  }
  saving.value = true
  formError.value = ''
  try {
    if (mode === 'nickname') {
      const updated = await Apis.auth.updateProfile({
        data: { nickname: form.nickname.trim() },
        meta: { noAuthRedirect: true, silent: true },
      })
      user.setProfile(updated)
      toast.success(i18nText('profile.nicknameUpdated'))
    }
    else if (mode === 'email') {
      const updated = await Apis.auth.updateEmail({
        data: {
          email: form.email.trim(),
          current_password: form.currentPassword,
          ...(emailCodeRequired.value ? { code: form.code.trim() } : {}),
        },
        meta: { noAuthRedirect: true, silent: true },
      })
      user.setProfile(updated)
      toast.success(i18nText('profile.emailUpdated'))
    }
    else if (mode === 'password') {
      const res = await Apis.auth.updatePassword({
        data: {
          current_password: form.currentPassword,
          new_password: form.newPassword,
        },
        meta: { noAuthRedirect: true, silent: true },
      })
      if (res?.token) {
        user.token = res.token
      }
      toast.success(i18nText('profile.passwordUpdated'))
    }
    else if (mode === 'wechatBind') {
      const code = await getWechatCode()
      const updated = await Apis.auth.bindWechat({
        data: { code, password: form.currentPassword },
        meta: { noAuthRedirect: true, silent: true },
      })
      user.setProfile(updated)
      toast.success(i18nText('auth.wechatBindSuccess'))
    }
    else if (mode === 'wechatUnbind') {
      const updated = await Apis.auth.unbindWechat({
        data: { password: form.currentPassword },
        meta: { noAuthRedirect: true, silent: true },
      })
      user.setProfile(updated)
      toast.success(i18nText('auth.wechatUnbound'))
    }
    editOpen.value = false
    form.currentPassword = ''
    form.newPassword = ''
    form.confirmPassword = ''
    form.code = ''
    emailDevCode.value = ''
  }
  catch (err) {
    if (err instanceof Error && !(err instanceof ApiError) && err.message) {
      formError.value = err.message
      toast.info(err.message)
    }
    else {
      failRequest(err)
    }
  }
  finally {
    saving.value = false
  }
}

/* --------------------------------- 微信绑定 -------------------------------- */

const wechatBusy = ref(false)
const wechatBound = computed(() => !!user.profile?.wechat_bound)

const wechatValue = computed(() => {
  return wechatBound.value ? i18nText('auth.wechatBound') : i18nText('auth.wechatBind')
})

function onWechatRow() {
  if (!user.isLoggedIn || wechatBusy.value) {
    return
  }
  openEdit(wechatBound.value ? 'wechatUnbind' : 'wechatBind')
}

/* --------------------------------- 导航与退出 ------------------------------- */

function goBack() {
  if (getCurrentPages().length > 1) {
    uni.navigateBack()
  }
  else {
    uni.switchTab({ url: '/pages/mine/index' })
  }
}

function goLogin() {
  router.push({ name: 'login' })
}

function logout() {
  dialog.confirm({
    title: i18nText('profile.logout'),
    msg: i18nText('profile.logoutConfirm'),
    success: () => {
      user.logout()
      if (getCurrentPages().length > 1) {
        uni.navigateBack()
      }
      else {
        uni.switchTab({ url: '/pages/mine/index' })
      }
    },
  })
}
</script>

<template>
  <view class="nc-page profile">
    <nc-hero
      size="page"
      :title="i18nText('profile.heroTitle')"
      :subtitle="i18nText('profile.heroSubtitle')"
      ghost="Profile"
      :media="siteConfig.cover('profileHero')"
      :back="true"
      @back="goBack"
    />

    <view class="nc-wrap profile__body">
      <template v-if="user.isLoggedIn">
        <!-- 身份卡 -->
        <view class="profile__identity nc-card">
          <view class="profile__avatar">
            <text>{{ avatarText }}</text>
          </view>
          <view class="profile__identity-text">
            <text class="profile__eyebrow nc-uppercase">{{ i18nText('profile.heroEyebrow') }}</text>
            <text class="profile__name nc-serif">{{ user.profile?.nickname || i18nText('mine.profileFallback') }}</text>
            <text class="profile__email">{{ user.profile?.email || '—' }}</text>
          </view>
          <view class="profile__plan" :class="{ 'profile__plan--member': user.isMember }">
            <wd-icon :name="user.isMember ? 'star-fill' : 'star'" size="12px" />
            <text>{{ planLabel }}</text>
          </view>
        </view>

        <!-- 账户资料 -->
        <view class="nc-section">
          <view class="nc-section__head">
            <text class="nc-section__title">{{ i18nText('profile.accountTitle') }}</text>
            <text class="nc-section__meta">{{ i18nText('profile.accountEyebrow') }}</text>
          </view>
          <text class="profile__desc">{{ i18nText('profile.accountDesc') }}</text>

          <view class="profile__card">
            <view class="profile__row" @click="openEdit('nickname')">
              <view class="profile__row-icon"><wd-icon name="edit" size="16px" /></view>
              <text class="profile__row-label">{{ i18nText('profile.nickname') }}</text>
              <text class="profile__row-value profile__row-value--ellipsis">{{ user.profile?.nickname || i18nText('profile.nicknameEmpty') }}</text>
              <wd-icon name="arrow-right" size="15px" />
            </view>

            <view class="profile__row" @click="openEdit('email')">
              <view class="profile__row-icon"><wd-icon name="email" size="16px" /></view>
              <text class="profile__row-label">{{ i18nText('profile.email') }}</text>
              <text class="profile__row-value profile__row-value--ellipsis">{{ user.profile?.email || '—' }}</text>
              <wd-icon name="arrow-right" size="15px" />
            </view>

            <view class="profile__row" @click="openEdit('password')">
              <view class="profile__row-icon"><wd-icon name="lock" size="16px" /></view>
              <text class="profile__row-label">{{ i18nText('profile.password') }}</text>
              <text class="profile__row-value">{{ i18nText('profile.passwordValue') }}</text>
              <wd-icon name="arrow-right" size="15px" />
            </view>

            <view class="profile__row" :class="{ 'profile__row--busy': wechatBusy }" @click="onWechatRow">
              <view class="profile__row-icon"><wd-icon name="message" size="16px" /></view>
              <text class="profile__row-label">{{ i18nText('profile.wechat') }}</text>
              <text class="profile__row-value" :class="{ 'profile__row-value--bound': wechatBound }">{{ wechatValue }}</text>
              <wd-icon name="arrow-right" size="15px" />
            </view>

            <view class="profile__row profile__row--disabled">
              <view class="profile__row-icon"><wd-icon name="phone" size="16px" /></view>
              <text class="profile__row-label">{{ i18nText('profile.phone') }}</text>
              <text class="profile__row-value">{{ i18nText('profile.phoneSoon') }}</text>
              <wd-icon name="lock" size="14px" />
            </view>
          </view>
        </view>

        <!-- 旅行偏好 -->
        <view class="nc-section">
          <view class="nc-section__head">
            <text class="nc-section__title">{{ i18nText('profile.prefsTitle') }}</text>
            <text class="nc-section__meta">{{ i18nText('profile.prefsEyebrow') }}</text>
          </view>
          <text class="profile__desc">{{ i18nText('profile.prefsDesc') }}</text>

          <view class="profile__card profile__prefs">
            <view class="profile__group">
              <text class="profile__group-label">{{ i18nText('questions.group') }}</text>
              <view class="profile__chips">
                <view
                  v-for="opt in GROUPS"
                  :key="opt.value"
                  class="profile__chip"
                  :class="{ 'profile__chip--active': prefsForm.group === opt.value }"
                  @click="prefsForm.group = opt.value"
                >
                  <text>{{ i18nText(opt.labelKey) }}</text>
                </view>
              </view>
            </view>

            <view class="profile__group">
              <text class="profile__group-label">{{ i18nText('questions.pace') }}</text>
              <view class="profile__chips">
                <view
                  v-for="opt in PACES"
                  :key="opt.value"
                  class="profile__chip"
                  :class="{ 'profile__chip--active': prefsForm.pace === opt.value }"
                  @click="prefsForm.pace = opt.value"
                >
                  <text>{{ i18nText(opt.labelKey) }}</text>
                </view>
              </view>
            </view>

            <view class="profile__group">
              <text class="profile__group-label">{{ i18nText('questions.level') }}</text>
              <view class="profile__chips">
                <view
                  v-for="opt in LEVELS"
                  :key="opt.value"
                  class="profile__chip"
                  :class="{ 'profile__chip--active': prefsForm.level === opt.value }"
                  @click="prefsForm.level = opt.value"
                >
                  <text>{{ i18nText(opt.labelKey) }}</text>
                </view>
              </view>
            </view>
          </view>

          <view class="profile__save">
            <nc-button block :loading="prefsSaving" :disabled="!prefsDirty || prefsSaving" @click="savePrefs">
              {{ i18nText('profile.savePrefs') }}
            </nc-button>
          </view>
        </view>

        <view class="profile__logout">
          <nc-button variant="danger" block @click="logout">
            {{ i18nText('profile.logout') }}
          </nc-button>
        </view>
      </template>

      <view v-else class="nc-section">
        <nc-empty
          icon="user"
          :title="i18nText('profile.identityGuest')"
          :description="i18nText('profile.identityGuestDesc')"
          :action="i18nText('mine.loginOrRegister')"
          @action="goLogin"
        />
      </view>
    </view>

    <nc-sheet
      v-model="editOpen"
      :eyebrow="i18nText('profile.editEyebrow')"
      :title="sheetTitle"
      :description="sheetDesc"
    >
      <view v-if="editMode === 'nickname'" class="form">
        <text class="form__label">{{ i18nText('profile.nickname') }}</text>
        <input
          v-model="form.nickname"
          class="form__input"
          type="text"
          :placeholder="i18nText('profile.nicknamePlaceholder')"
          placeholder-style="color: #8A8A8F"
          :maxlength="32"
          confirm-type="done"
          @input="formError = ''"
        >
      </view>

      <view v-else-if="editMode === 'email'" class="form">
        <text class="form__label">{{ i18nText('profile.email') }}</text>
        <input
          v-model="form.email"
          class="form__input"
          type="text"
          :placeholder="i18nText('profile.emailPlaceholder')"
          placeholder-style="color: #8A8A8F"
          :maxlength="120"
          confirm-type="next"
          @input="formError = ''"
        >
        <text class="form__label form__label--gap">{{ i18nText('auth.currentPassword') }}</text>
        <input
          v-model="form.currentPassword"
          class="form__input"
          :password="true"
          :placeholder="i18nText('auth.currentPasswordPlaceholder')"
          placeholder-style="color: #8A8A8F"
          :maxlength="72"
          confirm-type="done"
          @input="formError = ''"
        >
        <template v-if="emailCodeRequired">
          <text class="form__label form__label--gap">{{ i18nText('auth.code') }}</text>
          <view class="form__code-row">
            <input
              v-model="form.code"
              class="form__input"
              type="number"
              :placeholder="i18nText('auth.codePlaceholder')"
              placeholder-style="color: #8A8A8F"
              :maxlength="6"
              confirm-type="done"
              @input="formError = ''"
            >
            <view
              class="form__code-btn"
              :class="{ 'form__code-btn--disabled': emailCooldown > 0 }"
              @click="sendEmailCode"
            >
              {{ emailCooldown > 0 ? i18nText('auth.codeResendIn', { seconds: emailCooldown }) : i18nText('auth.sendCode') }}
            </view>
          </view>
          <text v-if="emailDevCode" class="form__hint">
            {{ i18nText('auth.devCodeHint', { code: emailDevCode }) }}
          </text>
        </template>
      </view>

      <view v-else-if="editMode === 'password'" class="form">
        <text class="form__label">{{ i18nText('auth.currentPassword') }}</text>
        <input
          v-model="form.currentPassword"
          class="form__input"
          :password="true"
          :placeholder="i18nText('auth.currentPasswordPlaceholder')"
          placeholder-style="color: #8A8A8F"
          :maxlength="72"
          confirm-type="next"
          @input="formError = ''"
        >
        <text class="form__label form__label--gap">{{ i18nText('auth.newPassword') }}</text>
        <input
          v-model="form.newPassword"
          class="form__input"
          :password="true"
          :placeholder="i18nText('auth.newPasswordPlaceholder')"
          placeholder-style="color: #8A8A8F"
          :maxlength="72"
          confirm-type="next"
          @input="formError = ''"
        >
        <text class="form__label form__label--gap">{{ i18nText('auth.confirmPassword') }}</text>
        <input
          v-model="form.confirmPassword"
          class="form__input"
          :password="true"
          :placeholder="i18nText('auth.confirmPasswordPlaceholder')"
          placeholder-style="color: #8A8A8F"
          :maxlength="72"
          confirm-type="done"
          @input="formError = ''"
        >
      </view>

      <view v-else-if="editMode === 'wechatBind' || editMode === 'wechatUnbind'" class="form">
        <text class="form__label">{{ i18nText('auth.currentPassword') }}</text>
        <input
          v-model="form.currentPassword"
          class="form__input"
          :password="true"
          :placeholder="i18nText('auth.currentPasswordConfirmPlaceholder')"
          placeholder-style="color: #8A8A8F"
          :maxlength="72"
          confirm-type="done"
          @input="formError = ''"
        >
      </view>

      <text v-if="formError" class="form__error">{{ formError }}</text>

      <view class="nc-sheet__actions">
        <nc-button variant="secondary" :disabled="saving" @click="closeEdit">
          {{ i18nText('common.cancel') }}
        </nc-button>
        <nc-button :loading="saving" :disabled="saving" @click="submitEdit">
          {{ i18nText('profile.save') }}
        </nc-button>
      </view>
    </nc-sheet>
  </view>
</template>

<style lang="scss" scoped>
.profile {
  &__body { position: relative; z-index: 2; margin-top: -64px; padding-bottom: 24px; }

  &__identity {
    display: flex;
    gap: 14px;
    align-items: center;
    padding: 18px 16px;
    animation: nc-fade-up 0.55s cubic-bezier(0.22, 0.8, 0.26, 1) both;
  }

  &__avatar {
    display: flex;
    flex: 0 0 58px;
    align-items: center;
    justify-content: center;
    width: 58px;
    height: 58px;
    font-family: var(--nc-font-italic);
    font-size: 28px;
    font-style: italic;
    color: #fff;
    background: linear-gradient(145deg, #2B2B2D 0%, #111111 78%);
    border-radius: 50%;
    box-shadow: 0 10px 22px rgba(17, 17, 17, 0.22);
  }

  &__identity-text { display: flex; flex: 1; flex-direction: column; min-width: 0; }

  &__eyebrow {
    font-family: var(--nc-font-num);
    font-size: 9px;
    font-weight: 600;
    letter-spacing: 1.4px;
    color: var(--nc-fog);
  }

  &__name {
    margin-top: 4px;
    overflow: hidden;
    font-size: 23px;
    font-weight: 700;
    line-height: 1.25;
    color: var(--nc-ink);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__email {
    margin-top: 3px;
    overflow: hidden;
    font-size: 11.5px;
    color: var(--nc-fog);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__plan {
    display: inline-flex;
    flex: 0 0 auto;
    gap: 4px;
    align-items: center;
    align-self: flex-start;
    padding: 5px 10px;
    margin-top: 2px;
    font-size: 11px;
    font-weight: 500;
    color: var(--nc-fog);
    background: var(--nc-mist);
    border-radius: 999px;

    &--member {
      color: #fff;
      background: linear-gradient(135deg, #2B2B2D 0%, #111111 76%);
    }
  }

  &__desc {
    display: block;
    margin: 2px 0 12px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--nc-fog);
  }

  &__card {
    overflow: hidden;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);
  }

  &__row {
    display: flex;
    gap: 10px;
    align-items: center;
    min-height: 54px;
    padding: 0 14px;
    font-size: 13px;
    color: var(--nc-ink);

    & + & { border-top: 1px solid var(--nc-line); }

    &--busy { opacity: 0.6; }

    &--disabled {
      color: var(--nc-fog);

      .profile__row-icon { color: var(--nc-fog); background: var(--nc-canvas); }
      .profile__row-label { color: var(--nc-fog); }
      .profile__row-value { color: var(--nc-fog); }
      :deep(.wd-icon) { color: var(--nc-fog); opacity: 0.7; }
    }
  }

  &__row-icon {
    display: flex;
    flex: 0 0 28px;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border-radius: 50%;
  }

  &__row-label { flex: 0 0 auto; font-weight: 500; }

  &__row-value {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-size: 12px;
    color: var(--nc-fog);
    text-align: right;
    text-overflow: ellipsis;
    white-space: nowrap;

    &--bound { color: var(--nc-ink); font-weight: 500; }
  }

  &__prefs { padding: 16px 16px 4px; }

  &__group { padding-bottom: 14px; }

  &__group-label {
    display: block;
    margin-bottom: 9px;
    font-size: 12px;
    font-weight: 500;
    color: var(--nc-fog);
  }

  &__chips { display: flex; flex-wrap: wrap; gap: 8px; }

  &__chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 82px;
    min-height: 38px;
    padding: 0 16px;
    font-size: 13px;
    color: var(--nc-ink);
    background: var(--nc-canvas);
    border: 1px solid var(--nc-line);
    border-radius: 999px;
    transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease;

    &--active {
      font-weight: 600;
      color: #fff;
      background: linear-gradient(135deg, #2B2B2D 0%, #111111 76%);
      border-color: #111111;
      box-shadow: 0 8px 18px rgba(17, 17, 17, 0.18);
    }
  }

  &__save { margin-top: 12px; }

  &__logout { margin-top: 26px; }
}

.form {
  &__label {
    display: block;
    margin-bottom: 8px;
    font-size: 12px;
    font-weight: 500;
    color: var(--nc-fog);

    &--gap { margin-top: 16px; }
  }

  &__input {
    box-sizing: border-box;
    display: block;
    width: 100%;
    height: 48px;
    padding: 0 14px;
    font-family: var(--nc-font-ui);
    font-size: 15px;
    color: var(--nc-ink);
    background: var(--nc-canvas);
    border: 1px solid var(--nc-line);
    border-radius: 12px;
  }

  &__code-row {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  &__code-btn {
    flex-shrink: 0;
    padding: 0 12px;
    font-size: 12px;
    font-weight: 600;
    line-height: 46px;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border: 1px solid var(--nc-line);
    border-radius: 12px;

    &--disabled { opacity: 0.5; }
  }

  &__hint {
    display: block;
    margin-top: 6px;
    font-size: 11px;
    color: var(--nc-fog);
  }

  &__error {
    display: block;
    margin-top: 12px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--nc-warn);
  }
}
</style>
