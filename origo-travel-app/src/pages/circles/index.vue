<script setup lang="ts">
import type { CirclePost } from '@/api/types'
import { Apis } from '@/api'
import CirclePostCard from '@/components/CirclePostCard.vue'
import { localeManager } from '@/locales'
import { useSiteConfigStore } from '@/store/siteConfigStore'
import { useUserStore } from '@/store/userStore'
import { handleApiResults } from '@/utils/pluginMethod/apiUtils'

definePage({
  name: 'circles',
  layout: 'tabbar',
})

type Tab = 'all' | 'favorites' | string

const router = useRouter()
const siteConfig = useSiteConfigStore()
const user = useUserStore()
const isGuest = computed(() => !user.isLoggedIn)
const guestLimit = ref(3)
const tab = ref<Tab>('all')
const keyword = ref('')
const posts = ref<CirclePost[]>([])
const page = ref(1)
const hasMore = ref(false)
const loading = ref(false)
const failed = ref(false)

const tabs = computed(() => [
  { key: 'all' as Tab, label: i18nText('circles.tabs.all') },
  ...siteConfig.circleTypes.map(option => ({
    key: option.code as Tab,
    label: option.label[localeManager.current] || option.code,
  })),
  ...(isGuest.value ? [] : [{ key: 'favorites' as Tab, label: i18nText('circles.tabs.favorites') }]),
])

async function load(reset = true) {
  if (loading.value)
    return
  if (reset) {
    page.value = 1
    posts.value = []
  }
  // 未登录不请求收藏等需登录接口，只展示后端限流后的公开动态
  if (isGuest.value && tab.value === 'favorites') {
    loading.value = false
    failed.value = false
    hasMore.value = false
    return
  }
  loading.value = true
  failed.value = false
  await handleApiResults({
    api: () => tab.value === 'favorites'
      ? Apis.circle.listFavorites({ params: { page: page.value, page_size: 12 }, meta: { silent: true } })
      : Apis.circle.listPosts({
          params: {
            type: tab.value === 'all' ? undefined : tab.value,
            keyword: keyword.value.trim() || undefined,
            page: page.value,
            page_size: 12,
            sort: 'latest',
          },
          meta: { silent: true },
        }),
    showLoading: (val: boolean) => (loading.value = val),
    onSuccess: (res) => {
      const result = res.data
      if (!result)
        return
      posts.value = reset ? result.items : [...posts.value, ...result.items]
      if (result.guest_limit)
        guestLimit.value = result.guest_limit
      hasMore.value = !isGuest.value && result.page * result.page_size < result.total
    },
    onError: () => (failed.value = true),
  })
}

function loadMore() {
  if (isGuest.value || !hasMore.value || loading.value)
    return
  page.value += 1
  void load(false)
}

onShow(() => {
  // 详情页点击话题后，带回列表按该话题筛选
  const pendingTopic = uni.getStorageSync('circlePendingTopic')
  if (pendingTopic) {
    uni.removeStorageSync('circlePendingTopic')
    keyword.value = String(pendingTopic).replace(/^#/, '')
    tab.value = 'all'
  }
  void load()
})

function searchTopic(tag: string) {
  // 查询串里的 # 会被当成 URL fragment 截掉，关键词只带话题文字；正文里含 #话题 仍能命中
  keyword.value = tag.replace(/^#/, '')
  tab.value = 'all'
  void load()
}

function syncPost(updated: CirclePost) {
  const index = posts.value.findIndex(item => item.id === updated.id)
  if (index !== -1)
    posts.value[index] = updated
}

async function toggleLike(post: CirclePost) {
  const prev = { ...post }
  post.liked_by_me = !post.liked_by_me
  post.like_count += post.liked_by_me ? 1 : -1
  await handleApiResults({
    api: () => (prev.liked_by_me
      ? Apis.circle.unlike({ pathParams: { id: post.id } })
      : Apis.circle.like({ pathParams: { id: post.id } })),
    onSuccess: () => syncPost({ ...post }),
    onError: () => Object.assign(post, prev),
  })
}

async function toggleFavorite(post: CirclePost) {
  const prev = { ...post }
  post.favorited_by_me = !post.favorited_by_me
  post.favorite_count += post.favorited_by_me ? 1 : -1
  await handleApiResults({
    api: () => (prev.favorited_by_me
      ? Apis.circle.unfavorite({ pathParams: { id: post.id } })
      : Apis.circle.favorite({ pathParams: { id: post.id } })),
    onSuccess: () => {
      if (tab.value === 'favorites' && !post.favorited_by_me)
        posts.value = posts.value.filter(item => item.id !== post.id)
    },
    onError: () => Object.assign(post, prev),
  })
}

async function remove(post: CirclePost) {
  useGlobalDialog().confirm({
    title: i18nText('common.delete'),
    msg: i18nText('circles.deleteConfirm'),
    confirmButtonText: i18nText('common.delete'),
    cancelButtonText: i18nText('common.cancel'),
    success: () => {
      void handleApiResults({
        api: () => Apis.circle.deletePost({ pathParams: { id: post.id } }),
        onSuccess: () => (posts.value = posts.value.filter(item => item.id !== post.id)),
      })
    },
  })
}

function goTrip(tripId: string) {
  if (isGuest.value) {
    goLogin()
    return
  }
  router.push({ name: 'trip', params: { id: tripId } })
}

function goLogin() {
  router.push({ name: 'login' })
}

function goPublish() {
  if (isGuest.value) {
    goLogin()
    return
  }
  router.push({ name: 'circlePublish' })
}
</script>

<template>
  <view class="nc-page circles">
    <nc-hero
      size="page"
      :title="i18nText('tabbar.circles')"
      :subtitle="i18nText('circles.heroSubtitle')"
      :eyebrow="i18nText('circles.heroEyebrow')"
      ghost="Share"
      :media="siteConfig.cover('circlesHero')"
    />

    <view class="nc-wrap circles__body">
      <view class="circles__top">
        <wd-search
          v-model="keyword"
          class="circles__search"
          custom-class="circles__search-box"
          hide-cancel
          variant="filled"
          :placeholder="i18nText('circles.searchPlaceholder')"
          @search="load()"
          @clear="load()"
        />
        <view class="circles__publish" @click="goPublish">
          <wd-icon name="plus" size="16px" />
          <text>{{ i18nText('circles.publish') }}</text>
        </view>
      </view>

      <scroll-view scroll-x class="circles__tabs" :show-scrollbar="false" enable-flex>
        <view class="circles__tabs-track">
          <view
            v-for="item in tabs"
            :key="item.key"
            class="circles__tab"
            :class="{ 'circles__tab--active': tab === item.key }"
            @click="tab = item.key; load()"
          >
            {{ item.label }}
          </view>
        </view>
      </scroll-view>

      <view v-if="failed" class="circles__state">
        <text>{{ i18nText('circles.loadFailed') }}</text>
        <view class="nc-link" @click="load()">
          <text>{{ i18nText('common.retry') }}</text>
        </view>
      </view>
      <view v-else-if="loading && !posts.length" class="circles__state">
        <wd-loading :text="i18nText('common.loading')" />
      </view>
      <view v-else-if="!posts.length" class="circles__state">
        <text>{{ i18nText('circles.empty') }}</text>
        <view class="nc-link" @click="goPublish">
          <text>{{ i18nText('circles.publish') }}</text>
        </view>
      </view>

      <template v-else>
        <view class="circles__list">
          <CirclePostCard
            v-for="post in posts"
            :key="post.id"
            :post="post"
            show-actions
            @open="id => router.push({ name: 'circleDetail', params: { id } })"
            @like="toggleLike"
            @favorite="toggleFavorite"
            @comment="id => router.push({ name: 'circleDetail', params: { id }, query: { comment: '1' } })"
            @remove="remove"
            @trip="goTrip"
            @topic="searchTopic"
          />
        </view>
        <view v-if="hasMore && !isGuest" class="circles__more nc-link" @click="loadMore">
          <text>{{ loading ? i18nText('common.loading') : i18nText('common.loadMore') }}</text>
        </view>
        <nc-empty
          v-if="isGuest"
          icon="user"
          :title="i18nText('circles.guestLimitTitle')"
          :description="i18nText('circles.guestLimitDesc', { n: guestLimit })"
          :action="i18nText('circles.goLogin')"
          @action="goLogin"
        />
      </template>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.circles {
  &__body { position: relative; z-index: 2; margin-top: -58px; }
  &__top { display: flex; gap: 8px; align-items: center; margin-bottom: 12px; }
  &__search {
    flex: 1;
    --wot-search-padding: 0;
    --wot-search-input-height: 38px;
    --wot-search-input-radius: 999px;
    --wot-search-input-bg: #fff;
    --wot-search-cover-bg: #fff;
    --wot-search-input-font-size: 12.5px;
    --wot-search-field-padding: 0 12px;
    --wot-search-block-margin-right: 0;
    min-width: 0;
  }
  &__search-box {
    border: 1px solid var(--nc-line);
    border-radius: 999px;
  }
  &__publish {
    display: inline-flex;
    flex: 0 0 auto;
    gap: 4px;
    align-items: center;
    height: 38px;
    padding: 0 14px;
    font-size: 12.5px;
    font-weight: 600;
    color: #fff;
    background: var(--nc-ink);
    border-radius: 999px;
  }
  &__tabs { width: 100%; margin-bottom: 12px; }
  &__tabs-track { display: flex; gap: 8px; width: max-content; padding-right: 20px; }
  &__tab {
    display: flex;
    align-items: center;
    height: 34px;
    padding: 0 16px;
    font-size: 12.5px;
    color: var(--nc-ink);
    white-space: nowrap;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 999px;
  }
  &__tab--active { color: #fff; background: var(--nc-ink); border-color: transparent; }
  &__list { display: flex; flex-direction: column; gap: 12px; }
  &__state {
    display: flex;
    flex-direction: column;
    gap: 12px;
    align-items: center;
    padding: 40px 16px;
    font-size: 12.5px;
    color: var(--nc-fog);
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
  }
  &__more { display: flex; justify-content: center; margin-top: 16px; }
}
</style>
