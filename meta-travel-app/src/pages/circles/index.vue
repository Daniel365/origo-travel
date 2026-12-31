<script setup lang="ts">
import type { CirclePost } from '@/api/types'
import { circleApi } from '@/api'
import CirclePostCard from '@/components/CirclePostCard.vue'
import { localeManager } from '@/locales'
import { useSiteConfigStore } from '@/store/siteConfigStore'
import { handleApiResults } from '@/utils/pluginMethod/apiUtils'

definePage({
  name: 'circles',
  layout: 'tabbar',
})

type Tab = 'all' | 'favorites' | string

const router = useRouter()
const siteConfig = useSiteConfigStore()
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
  { key: 'favorites' as Tab, label: i18nText('circles.tabs.favorites') },
])

async function load(reset = true) {
  if (loading.value)
    return
  if (reset) {
    page.value = 1
    posts.value = []
  }
  loading.value = true
  failed.value = false
  await handleApiResults({
    api: () => tab.value === 'favorites'
      ? circleApi.listFavorites({ page: page.value, pageSize: 12 })
      : circleApi.listPosts({
          type: tab.value === 'all' ? undefined : tab.value,
          keyword: keyword.value.trim() || undefined,
          page: page.value,
          pageSize: 12,
          sort: 'latest',
        }),
    showLoading: (val: boolean) => (loading.value = val),
    onSuccess: (res) => {
      const result = res.data
      if (!result)
        return
      posts.value = reset ? result.items : [...posts.value, ...result.items]
      hasMore.value = result.page * result.pageSize < result.total
    },
    onError: () => (failed.value = true),
  })
}

function loadMore() {
  if (!hasMore.value || loading.value)
    return
  page.value += 1
  void load(false)
}

onShow(() => {
  void load()
})

function syncPost(updated: CirclePost) {
  const index = posts.value.findIndex(item => item.id === updated.id)
  if (index !== -1)
    posts.value[index] = updated
}

async function toggleLike(post: CirclePost) {
  const prev = { ...post }
  post.likedByMe = !post.likedByMe
  post.likeCount += post.likedByMe ? 1 : -1
  await handleApiResults({
    api: () => circleApi.like(post.id, prev.likedByMe),
    onSuccess: (res) => {
      if (res.success)
        syncPost({ ...post })
    },
    onError: () => Object.assign(post, prev),
  })
}

async function toggleFavorite(post: CirclePost) {
  const prev = { ...post }
  post.favoritedByMe = !post.favoritedByMe
  post.favoriteCount += post.favoritedByMe ? 1 : -1
  await handleApiResults({
    api: () => circleApi.favorite(post.id, prev.favoritedByMe),
    onSuccess: (res) => {
      if (res.success && tab.value === 'favorites' && !post.favoritedByMe) {
        posts.value = posts.value.filter(item => item.id !== post.id)
      }
    },
    onError: () => Object.assign(post, prev),
  })
}

async function remove(post: CirclePost) {
  const confirmed = await uni.showModal({ content: i18nText('circles.deleteConfirm') })
  if (!confirmed.confirm)
    return
  await handleApiResults({
    api: () => circleApi.deletePost(post.id),
    onSuccess: (res) => {
      if (res.success)
        posts.value = posts.value.filter(item => item.id !== post.id)
    },
  })
}

function goTrip(tripId: string) {
  router.push({ name: 'tripDetail', params: { id: tripId } })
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
        <view class="circles__publish" @click="router.push({ name: 'circlePublish' })">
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
        <view class="nc-link" @click="router.push({ name: 'circlePublish' })">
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
          />
        </view>
        <view v-if="hasMore" class="circles__more nc-link" @click="loadMore">
          <text>{{ loading ? i18nText('common.loading') : i18nText('common.loadMore') }}</text>
        </view>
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
    --wot-search-input-font-size: 12.5px;
    --wot-search-field-padding: 0 12px;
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
