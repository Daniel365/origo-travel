<script setup lang="ts">
import type { NotificationItemResponseDto } from '@/api/globals'
import { ApiError, Apis, errorText } from '@/api'
import { useSiteConfigStore } from '@/store/siteConfigStore'
import { onSocketEvent } from '@/utils/socket'

type NotificationType = NotificationItemResponseDto['type']

definePage({
  name: 'messages',
  style: {
    enablePullDownRefresh: true,
  },
})

type FilterMode = 'all' | 'unread'

interface FilterTab {
  value: FilterMode
  labelKey: string
}

const PAGE_SIZE = 20
const REFRESH_DEBOUNCE_MS = 250

const FILTERS: FilterTab[] = [
  { value: 'all', labelKey: 'notify.all' },
  { value: 'unread', labelKey: 'notify.unreadOnly' },
]

const router = useRouter()
const user = useUserStore()
const toast = useGlobalToast()
const siteConfig = useSiteConfigStore()

const filter = ref<FilterMode>('all')
const list = ref<NotificationItemResponseDto[]>([])
const total = ref(0)
const page = ref(1)
const unreadTotal = ref(0)
const loading = ref(false)
const loadingMore = ref(false)
const failed = ref(false)
const loadMoreFailed = ref(false)
const markingAll = ref(false)

/** 列表请求代次：筛选切换/刷新后，旧请求的响应直接丢弃 */
let requestSeq = 0
/** 未读数版本：socket 推送 / 本地操作 / 接口响应乱序时只认最新值 */
let unreadEpoch = 0
let refreshTimer: ReturnType<typeof setTimeout> | null = null
let offNotification: (() => void) | null = null
let offUnread: (() => void) | null = null
let offEstablished: (() => void) | null = null

const heroSubtitle = computed(() => {
  if (!user.isLoggedIn) {
    return i18nText('notify.entry')
  }
  if (unreadTotal.value > 0) {
    return i18nText('notify.unread', { n: unreadTotal.value })
  }
  return i18nText('notify.allRead')
})

const emptyTitle = computed(() => (filter.value === 'unread' ? i18nText('notify.allRead') : i18nText('notify.empty')))
const emptyDesc = computed(() => (filter.value === 'unread' ? '' : i18nText('notify.emptyHint')))

/* --------------------------------- 数据加载 -------------------------------- */

function resetList() {
  requestSeq += 1
  unreadEpoch += 1
  list.value = []
  total.value = 0
  page.value = 1
  unreadTotal.value = 0
  loading.value = false
  loadingMore.value = false
  failed.value = false
  loadMoreFailed.value = false
}

function fetchPage(targetPage: number) {
  return Apis.notifications.listNotifications({
    params: {
      page: targetPage,
      pageSize: PAGE_SIZE,
      ...(filter.value === 'unread' ? { unreadOnly: true } : {}),
    },
    meta: { silent: true },
  })
}

async function load(reset: boolean) {
  if (!user.isLoggedIn) {
    resetList()
    return
  }

  if (reset) {
    const seq = ++requestSeq
    const epoch = unreadEpoch
    loading.value = true
    loadingMore.value = false
    failed.value = false
    loadMoreFailed.value = false
    try {
      const result = await fetchPage(1)
      if (seq !== requestSeq) {
        return
      }
      list.value = result.list
      total.value = result.total
      page.value = result.page || 1
      if (epoch === unreadEpoch) {
        setUnread(result.unread_count)
      }
      if (result.list.length === 0 && result.total > 0) {
        // 服务端数据不一致时避免“空列表但仍可加载更多”的死循环
        total.value = 0
      }
    }
    catch {
      if (seq !== requestSeq) {
        return
      }
      failed.value = true
    }
    finally {
      if (seq === requestSeq) {
        loading.value = false
      }
    }
    return
  }

  if (loading.value || loadingMore.value || list.value.length >= total.value) {
    return
  }
  const seq = requestSeq
  loadingMore.value = true
  loadMoreFailed.value = false
  try {
    const result = await fetchPage(page.value + 1)
    if (seq !== requestSeq) {
      return
    }
    const seen = new Set(list.value.map(item => item.id))
    const incoming = result.list.filter(item => !seen.has(item.id))
    list.value = [...list.value, ...incoming]
    page.value = result.page || (page.value + 1)
    total.value = incoming.length === 0 ? list.value.length : result.total
  }
  catch {
    if (seq !== requestSeq) {
      return
    }
    loadMoreFailed.value = true
  }
  finally {
    if (seq === requestSeq) {
      loadingMore.value = false
    }
  }
}

function reload() {
  return load(true)
}

function retryLoad() {
  void load(true)
}

function retryLoadMore() {
  void load(false)
}

function switchFilter(mode: FilterMode) {
  if (filter.value === mode) {
    return
  }
  filter.value = mode
  list.value = []
  total.value = 0
  page.value = 1
  loadMoreFailed.value = false
  void load(true)
}

/* --------------------------------- 未读数同步 -------------------------------- */

function setUnread(count: number) {
  unreadEpoch += 1
  unreadTotal.value = Math.max(0, Math.floor(count))
}

/* --------------------------------- 单条操作 -------------------------------- */

function applyLocalRead(id: string) {
  list.value = list.value
    .map(item => (item.id === id ? { ...item, read: true, readAt: item.read_at ?? new Date().toISOString() } : item))
    .filter(item => filter.value !== 'unread' || !item.read)
  unreadEpoch += 1
  unreadTotal.value = Math.max(0, unreadTotal.value - 1)
  if (filter.value === 'unread') {
    total.value = Math.max(0, total.value - 1)
  }
}

async function markReadRequest(id: string, epoch: number) {
  try {
    const result = await Apis.notifications.readNotification({ pathParams: { id }, meta: { silent: true } })
    if (epoch === unreadEpoch) {
      setUnread(result.unread_count)
    }
  }
  catch (error) {
    toast.error(errorText(error instanceof ApiError ? error.code : 'UNKNOWN'))
    // 标记失败：以服务端为准恢复未读状态
    void load(true)
  }
}

function handleOpen(item: NotificationItemResponseDto) {
  if (!item.read) {
    applyLocalRead(item.id)
    void markReadRequest(item.id, unreadEpoch)
  }
  if (item.post_id) {
    router.push({ name: 'circleDetail', params: { id: item.post_id } })
  }
}

async function markAllRead() {
  if (markingAll.value || !user.isLoggedIn) {
    return
  }
  if (unreadTotal.value <= 0) {
    return
  }
  markingAll.value = true
  try {
    await Apis.notifications.readAllNotifications({ meta: { silent: true } })
    setUnread(0)
    if (filter.value === 'unread') {
      list.value = []
      total.value = 0
      page.value = 1
    }
    else {
      const now = new Date().toISOString()
      list.value = list.value.map(item => (item.read ? item : { ...item, read: true, readAt: item.read_at ?? now }))
    }
    toast.success(i18nText('notify.allRead'))
  }
  catch (error) {
    toast.error(errorText(error instanceof ApiError ? error.code : 'UNKNOWN'))
  }
  finally {
    markingAll.value = false
  }
}

async function removeNotification(item: NotificationItemResponseDto) {
  if (!user.isLoggedIn) {
    return
  }
  const index = list.value.findIndex(entry => entry.id === item.id)
  const removed = index >= 0 ? list.value[index] : undefined
  if (!removed) {
    return
  }
  const wasUnread = !removed.read

  // 乐观删除：先从列表移除
  list.value = list.value.filter(entry => entry.id !== removed.id)
  total.value = Math.max(0, total.value - 1)
  if (wasUnread) {
    unreadEpoch += 1
    unreadTotal.value = Math.max(0, unreadTotal.value - 1)
  }

  try {
    await Apis.notifications.deleteNotification({ pathParams: { id: removed.id }, meta: { silent: true } })
    toast.success(i18nText('notify.deleted'))
  }
  catch (error) {
    // 失败回滚：按原位置插回
    if (!list.value.some(entry => entry.id === removed.id)) {
      const restored = [...list.value]
      restored.splice(Math.min(index, restored.length), 0, removed)
      list.value = restored
    }
    total.value += 1
    if (wasUnread) {
      unreadEpoch += 1
      unreadTotal.value += 1
    }
    toast.error(errorText(error instanceof ApiError ? error.code : 'UNKNOWN'))
  }
}

/* --------------------------------- 展示辅助 -------------------------------- */

function typeIcon(type: NotificationType): string {
  if (type === 'like') {
    return 'heart-fill'
  }
  if (type === 'favorite') {
    return 'star-fill'
  }
  if (type === 'comment') {
    return 'message'
  }
  return 'notification'
}

function typeLabelKey(type: NotificationType): string {
  if (type === 'like') {
    return 'notify.like'
  }
  if (type === 'favorite') {
    return 'notify.favorite'
  }
  if (type === 'comment') {
    return 'notify.comment'
  }
  return 'notify.systemNotice'
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** 相对时间：7 天内优先 Intl.RelativeTimeFormat（三语通用，不新增词条），否则绝对时间 */
function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000)
  if (diffSeconds >= 0 && diffSeconds < 7 * 86400) {
    try {
      const formatter = new Intl.RelativeTimeFormat(getLocale(), { numeric: 'auto' })
      if (diffSeconds < 60) {
        return formatter.format(0, 'second')
      }
      if (diffSeconds < 3600) {
        return formatter.format(-Math.floor(diffSeconds / 60), 'minute')
      }
      if (diffSeconds < 86400) {
        return formatter.format(-Math.floor(diffSeconds / 3600), 'hour')
      }
      return formatter.format(-Math.floor(diffSeconds / 86400), 'day')
    }
    catch {
      // 小程序引擎缺少 Intl 时回落到绝对时间
    }
  }
  const monthDayTime = `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  return date.getFullYear() === new Date().getFullYear()
    ? monthDayTime
    : `${date.getFullYear()}-${monthDayTime}`
}

/* --------------------------------- 页面与交互 -------------------------------- */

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

function scheduleReload() {
  if (!user.isLoggedIn) {
    return
  }
  if (refreshTimer) {
    clearTimeout(refreshTimer)
  }
  refreshTimer = setTimeout(() => {
    refreshTimer = null
    if (user.isLoggedIn) {
      void load(true)
    }
  }, REFRESH_DEBOUNCE_MS)
}

function releaseListeners() {
  offNotification?.()
  offUnread?.()
  offEstablished?.()
  offNotification = null
  offUnread = null
  offEstablished = null
  if (refreshTimer) {
    clearTimeout(refreshTimer)
    refreshTimer = null
  }
}

offNotification = onSocketEvent('notification', (payload) => {
  if (!user.isLoggedIn) {
    return
  }
  const count = payload?.data?.unread_count
  if (typeof count === 'number') {
    setUnread(count)
  }
  scheduleReload()
})

offUnread = onSocketEvent('notification:unread', (payload) => {
  if (!user.isLoggedIn) {
    return
  }
  const count = payload?.count
  if (typeof count === 'number') {
    setUnread(count)
  }
})

offEstablished = onSocketEvent('connection:established', () => {
  // 认证成功 / 断线重连成功：拉一次列表与未读数
  if (user.isLoggedIn) {
    scheduleReload()
  }
})

onShow(() => {
  if (!user.isLoggedIn) {
    resetList()
    return
  }
  void reload()
})

onPullDownRefresh(async () => {
  await load(true)
  uni.stopPullDownRefresh()
})

onReachBottom(() => {
  void load(false)
})

onUnload(() => {
  releaseListeners()
  requestSeq += 1
})
</script>

<template>
  <view class="nc-page messages">
    <nc-hero
      size="page"
      :title="i18nText('notify.title')"
      :subtitle="heroSubtitle"
      ghost="Inbox"
      :media="siteConfig.cover('mineHero')"
      :back="true"
      @back="goBack"
    />

    <view class="nc-wrap messages__body">
      <template v-if="user.isLoggedIn">
        <view class="messages__toolbar">
          <view class="messages__filters">
            <view
              v-for="tab in FILTERS"
              :key="tab.value"
              class="messages__filter"
              :class="{ 'messages__filter--active': filter === tab.value }"
              @click="switchFilter(tab.value)"
            >
              <text>{{ i18nText(tab.labelKey) }}</text>
            </view>
          </view>
          <view
            class="messages__readall"
            :class="{ 'messages__readall--disabled': unreadTotal <= 0 || markingAll }"
            @click="markAllRead"
          >
            <wd-icon name="doublecheck" size="15px" />
            <text>{{ i18nText('notify.markAllRead') }}</text>
          </view>
        </view>

        <!-- 首屏加载 -->
        <view v-if="loading && list.length === 0" class="messages__loading">
          <wd-loading :text="i18nText('common.loading')" />
        </view>

        <!-- 首屏失败 -->
        <view v-else-if="failed && list.length === 0" class="messages__state">
          <nc-empty
            icon="info-circle"
            :title="i18nText('notify.loadFailed')"
            :action="i18nText('notify.retry')"
            @action="retryLoad"
          />
        </view>

        <!-- 空态 -->
        <view v-else-if="list.length === 0" class="messages__state">
          <nc-empty
            icon="notification"
            :title="emptyTitle"
            :description="emptyDesc"
          />
        </view>

        <!-- 消息列表 -->
        <view v-else class="messages__list">
          <view
            v-for="item in list"
            :key="item.id"
            class="messages__item"
            :class="{ 'messages__item--unread': !item.read }"
            @click="handleOpen(item)"
          >
            <view class="messages__icon" :class="`messages__icon--${item.type}`">
              <wd-icon :name="typeIcon(item.type)" size="18px" />
            </view>
            <view class="messages__content">
              <view class="messages__title-row">
                <text class="messages__title">
                  {{ item.title }}
                </text>
                <view v-if="!item.read" class="messages__dot" />
              </view>
              <text class="messages__text">
                {{ item.content }}
              </text>
              <view class="messages__meta">
                <text class="messages__time">
                  {{ formatTime(item.created_at) }}
                </text>
                <text class="messages__type">
                  {{ i18nText(typeLabelKey(item.type)) }}
                </text>
              </view>
            </view>
            <view class="messages__delete" @click.stop="removeNotification(item)">
              <wd-icon name="delete" size="16px" />
            </view>
          </view>

          <!-- 加载更多 -->
          <view class="messages__more">
            <wd-loading v-if="loadingMore" :text="i18nText('common.loading')" />
            <nc-button v-else-if="loadMoreFailed" variant="ghost" size="small" @click="retryLoadMore">
              {{ i18nText('notify.retry') }}
            </nc-button>
            <text v-else-if="list.length < total" class="messages__more-text" @click="retryLoadMore">
              {{ i18nText('common.loadMore') }}
            </text>
            <text v-else class="messages__more-end">
              {{ i18nText('notify.noMore') }}
            </text>
          </view>
        </view>
      </template>

      <!-- 未登录 -->
      <view v-else class="messages__state">
        <nc-empty
          icon="notification"
          :title="i18nText('notify.empty')"
          :description="i18nText('notify.emptyHint')"
          :action="i18nText('mine.loginOrRegister')"
          @action="goLogin"
        />
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.messages {
  &__body { position: relative; z-index: 2; margin-top: -64px; padding-bottom: 24px; }

  &__toolbar {
    display: flex;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
    padding: 10px 12px;
    margin-bottom: 10px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);
  }

  &__filters { display: flex; gap: 6px; align-items: center; }

  &__filter {
    padding: 6px 12px;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.4;
    color: var(--nc-fog);
    background: var(--nc-mist);
    border-radius: 999px;

    &--active { color: #fff; background: var(--nc-ink); }
  }

  &__readall {
    display: flex;
    flex: 0 0 auto;
    gap: 4px;
    align-items: center;
    padding: 6px 4px;
    font-size: 12px;
    font-weight: 500;
    color: var(--nc-ink);

    &--disabled { color: var(--nc-fog); opacity: 0.55; }
  }

  &__state { min-height: 260px; }

  &__loading {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 260px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);
  }

  &__list {
    overflow: hidden;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);
  }

  &__item {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    padding: 14px 12px 14px 14px;

    & + & { border-top: 1px solid var(--nc-line); }
    &--unread { background: linear-gradient(90deg, rgba(242, 138, 78, 0.07) 0%, rgba(255, 255, 255, 0) 62%); }
  }

  &__icon {
    display: flex;
    flex: 0 0 34px;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border-radius: 50%;

    &--like { color: #b23a28; background: var(--nc-warn-soft); }
    &--favorite { color: #9a6a17; background: #fbf1dd; }
    &--comment { color: #1e6b8a; background: #e3f1f6; }
    &--system { color: var(--nc-ink); background: var(--nc-mist); }
  }

  &__content { display: flex; flex: 1; flex-direction: column; min-width: 0; }

  &__title-row { display: flex; gap: 6px; align-items: center; }

  &__title {
    overflow: hidden;
    font-size: 14px;
    font-weight: 600;
    line-height: 1.4;
    color: var(--nc-ink);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__dot {
    flex: 0 0 7px;
    width: 7px;
    height: 7px;
    background: var(--nc-warn);
    border-radius: 50%;
  }

  &__text {
    display: -webkit-box;
    margin-top: 3px;
    overflow: hidden;
    font-size: 12px;
    line-height: 1.55;
    color: var(--nc-ink-800);
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  &__meta {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-top: 5px;
    font-size: 11px;
    color: var(--nc-fog);
  }

  &__type {
    padding: 1px 6px;
    background: var(--nc-mist);
    border-radius: 4px;
  }

  &__delete {
    display: flex;
    flex: 0 0 28px;
    align-items: center;
    align-self: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    color: var(--nc-fog);
    border-radius: 50%;
  }

  &__more {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 52px;
    padding: 12px 0;
    font-size: 12px;
    color: var(--nc-fog);
    border-top: 1px solid var(--nc-line);
  }

  &__more-text { padding: 6px 14px; color: var(--nc-ink-800); }
}
</style>
