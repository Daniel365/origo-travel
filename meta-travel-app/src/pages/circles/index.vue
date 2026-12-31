<script setup lang="ts">
import type { CirclePost } from '@/api/types'
import { circleApi } from '@/api'
import CirclePostCard from '@/components/CirclePostCard.vue'

type Tab = 'all' | 'plan' | 'photo' | 'favorites'

const router = useRouter()
const tab = ref<Tab>('all')
const keyword = ref('')
const posts = ref<CirclePost[]>([])
const page = ref(1)
const hasMore = ref(false)
const loading = ref(false)
const failed = ref(false)

const tabs: { key: Tab, labelKey: string }[] = [
  { key: 'all', labelKey: 'circles.tabs.all' },
  { key: 'plan', labelKey: 'circles.tabs.plan' },
  { key: 'photo', labelKey: 'circles.tabs.photo' },
  { key: 'favorites', labelKey: 'circles.tabs.favorites' },
]

async function load(reset = true) {
  if (loading.value)
    return
  if (reset) {
    page.value = 1
    posts.value = []
  }
  loading.value = true
  failed.value = false
  try {
    if (tab.value === 'favorites') {
      const result = await circleApi.favorites({ page: page.value, pageSize: 12 })
      posts.value = reset ? result.items : [...posts.value, ...result.items]
      hasMore.value = result.page * result.pageSize < result.total
      return
    }
    const result = await circleApi.posts({
      type: tab.value === 'all' ? undefined : tab.value,
      keyword: keyword.value.trim() || undefined,
      page: page.value,
      pageSize: 12,
      sort: 'latest',
    })
    posts.value = reset ? result.items : [...posts.value, ...result.items]
    hasMore.value = result.page * result.pageSize < result.total
  }
  catch {
    failed.value = true
  }
  finally {
    loading.value = false
  }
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
  try {
    await circleApi.like(post.id, prev.likedByMe)
    syncPost({ ...post })
  }
  catch {
    Object.assign(post, prev)
  }
}

async function toggleFavorite(post: CirclePost) {
  const prev = { ...post }
  post.favoritedByMe = !post.favoritedByMe
  post.favoriteCount += post.favoritedByMe ? 1 : -1
  try {
    await circleApi.favorite(post.id, prev.favoritedByMe)
    if (tab.value === 'favorites' && !post.favoritedByMe) {
      posts.value = posts.value.filter(item => item.id !== post.id)
    }
  }
  catch {
    Object.assign(post, prev)
  }
}

async function remove(post: CirclePost) {
  const confirmed = await uni.showModal({ content: i18nText('circles.deleteConfirm') })
  if (!confirmed.confirm)
    return
  try {
    await circleApi.remove(post.id)
    posts.value = posts.value.filter(item => item.id !== post.id)
  }
  catch {
    uni.showToast({ title: i18nText('circles.loadFailed'), icon: 'none' })
  }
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
      :subtitle="i18nText('circles.subtitle')"
      eyebrow="TRAVEL MOMENTS"
      ghost="Share"
      media="/static/nocturne/beach.jpg"
    />

    <view class="nc-wrap circles__body">
      <view class="circles__top">
        <view class="circles__search">
          <wd-icon name="search" size="16px" />
          <input
            v-model="keyword"
            :placeholder="i18nText('circles.searchPlaceholder')"
            confirm-type="search"
            @confirm="load()"
          >
          <text v-if="keyword" class="circles__search-clear" @click="keyword = ''; load()">
            ×
          </text>
        </view>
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
            {{ i18nText(item.labelKey) }}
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
    display: flex;
    flex: 1;
    gap: 8px;
    align-items: center;
    height: 38px;
    padding: 0 12px;
    color: var(--nc-fog);
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 999px;
    input { flex: 1; min-width: 0; font-size: 12.5px; color: var(--nc-ink); }
  }
  &__search-clear { font-size: 18px; color: var(--nc-fog); padding: 0 4px; }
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
