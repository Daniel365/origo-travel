<script setup lang="ts">
import type { NotificationPreferencesResponseDto, UpdateNotificationPreferencesDto } from '@/api/globals'
import { Apis } from '@/api'
import { useSiteConfigStore } from '@/store/siteConfigStore'

definePage({
  name: 'notifySettings',
})

type PreferenceKey = keyof NotificationPreferencesResponseDto

interface PreferenceItem {
  key: PreferenceKey
  labelKey: string
  hintKey?: string
}

const PREFERENCE_ITEMS: PreferenceItem[] = [
  { key: 'like_enabled', labelKey: 'notify.like' },
  { key: 'favorite_enabled', labelKey: 'notify.favorite' },
  { key: 'comment_enabled', labelKey: 'notify.comment' },
  { key: 'system_enabled', labelKey: 'notify.system' },
  { key: 'wechat_enabled', labelKey: 'notify.wechat', hintKey: 'notify.wechatHint' },
]

function emptyPrefs(): NotificationPreferencesResponseDto {
  return {
    like_enabled: false,
    favorite_enabled: false,
    comment_enabled: false,
    system_enabled: false,
    wechat_enabled: false,
  }
}

function emptySaving(): Record<PreferenceKey, boolean> {
  return {
    like_enabled: false,
    favorite_enabled: false,
    comment_enabled: false,
    system_enabled: false,
    wechat_enabled: false,
  }
}

const router = useRouter()
const user = useUserStore()
const toast = useGlobalToast()
const siteConfig = useSiteConfigStore()

const prefs = ref<NotificationPreferencesResponseDto>(emptyPrefs())
const saving = ref<Record<PreferenceKey, boolean>>(emptySaving())
const loading = ref(false)
const failed = ref(false)
/** 加载代次：切账号/离开页面后丢弃过期响应 */
let loadSeq = 0

async function load() {
  if (!user.isLoggedIn) {
    loadSeq += 1
    prefs.value = emptyPrefs()
    saving.value = emptySaving()
    loading.value = false
    failed.value = false
    return
  }
  const seq = ++loadSeq
  loading.value = true
  failed.value = false
  try {
    const result = await Apis.notifications.getNotificationPreferences({ meta: { silent: true } })
    if (seq !== loadSeq) {
      return
    }
    prefs.value = { ...emptyPrefs(), ...result }
  }
  catch {
    if (seq !== loadSeq) {
      return
    }
    failed.value = true
  }
  finally {
    if (seq === loadSeq) {
      loading.value = false
    }
  }
}

async function toggle(key: PreferenceKey, rawValue: boolean | string | number) {
  if (!user.isLoggedIn || loading.value || failed.value) {
    return
  }
  const value = rawValue === true
  const current = prefs.value
  if (saving.value[key] || current[key] === value) {
    return
  }

  const previous = current[key]
  // 乐观更新：开关立即响应
  prefs.value = { ...current, [key]: value }
  saving.value = { ...saving.value, [key]: true }

  const data: UpdateNotificationPreferencesDto = {}
  data[key] = value

  try {
    const result = await Apis.notifications.updateNotificationPreferences({ data, meta: { silent: true } })
    if (result && typeof result[key] === 'boolean') {
      // 只合并本项：并发切换其他项时不被整体响应覆盖
      prefs.value = { ...prefs.value, [key]: result[key] }
    }
    toast.success(i18nText('notify.saved'))
  }
  catch {
    // 失败回滚到切换前的值
    prefs.value = { ...prefs.value, [key]: previous }
    toast.error(i18nText('notify.saveFailed'))
  }
  finally {
    saving.value = { ...saving.value, [key]: false }
  }
}

function handleSwitchChange(key: PreferenceKey, event: { value: boolean | string | number }) {
  void toggle(key, event.value)
}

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

onShow(() => {
  void load()
})

onUnload(() => {
  loadSeq += 1
})
</script>

<template>
  <view class="nc-page notify">
    <nc-hero
      size="page"
      :title="i18nText('notify.settingsTitle')"
      :subtitle="i18nText('notify.settings')"
      ghost="Settings"
      :media="siteConfig.cover('profileHero')"
      :back="true"
      @back="goBack"
    />

    <view class="nc-wrap notify__body">
      <template v-if="user.isLoggedIn">
        <view class="notify__desc">
          <wd-icon name="sound" size="15px" />
          <text class="notify__desc-text">
            {{ i18nText('notify.settingsDesc') }}
          </text>
        </view>

        <!-- 首屏加载 -->
        <view v-if="loading" class="notify__state">
          <wd-loading :text="i18nText('common.loading')" />
        </view>

        <!-- 加载失败 -->
        <view v-else-if="failed" class="notify__state">
          <nc-empty
            icon="info-circle"
            :title="i18nText('notify.loadFailed')"
            :action="i18nText('notify.retry')"
            @action="load"
          />
        </view>

        <!-- 五项开关 -->
        <view v-else class="notify__group">
          <wd-cell-group border>
            <wd-cell
              v-for="item in PREFERENCE_ITEMS"
              :key="item.key"
              :title="i18nText(item.labelKey)"
              center
              custom-class="notify__cell"
            >
              <view class="notify__control">
                <text v-if="item.hintKey" class="notify__hint">
                  {{ i18nText(item.hintKey) }}
                </text>
                <wd-switch
                  :model-value="prefs[item.key]"
                  :loading="saving[item.key]"
                  size="20px"
                  @change="handleSwitchChange(item.key, $event)"
                />
              </view>
            </wd-cell>
          </wd-cell-group>
        </view>

        <view class="notify__footnote">
          <wd-icon name="info-circle" size="14px" />
          <text>
            {{ i18nText('notify.wechatHint') }}
          </text>
        </view>
      </template>

      <!-- 未登录 -->
      <view v-else class="notify__state notify__state--guest">
        <nc-empty
          icon="settings"
          :title="i18nText('notify.settings')"
          :description="i18nText('notify.settingsDesc')"
          :action="i18nText('mine.loginOrRegister')"
          @action="goLogin"
        />
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.notify {
  &__body { position: relative; z-index: 2; margin-top: -64px; padding-bottom: 24px; }

  &__desc {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    padding: 12px 14px;
    margin-bottom: 10px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--nc-ink-800);
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);
  }

  &__desc-text { flex: 1; }

  &__state {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 260px;
    overflow: hidden;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);

    &--guest { padding: 8px 0; }
  }

  &__group {
    overflow: hidden;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);

    :deep(.wd-cell-group) { background: transparent; }
    :deep(.wd-cell) { background: transparent; }
    :deep(.wd-cell__title) {
      font-size: 14px;
      font-weight: 500;
      color: var(--nc-ink);
    }
    :deep(.wd-cell:last-child::after) { display: none; }
  }

  &__control {
    display: flex;
    flex: 1;
    gap: 10px;
    align-items: center;
    justify-content: flex-end;
    min-width: 0;
  }

  &__hint {
    flex: 1;
    max-width: 210px;
    font-size: 11px;
    line-height: 1.5;
    color: var(--nc-fog);
    text-align: right;
  }

  &__footnote {
    display: flex;
    gap: 6px;
    align-items: flex-start;
    padding: 12px 4px 0;
    font-size: 11px;
    line-height: 1.6;
    color: var(--nc-fog);
  }
}
</style>
