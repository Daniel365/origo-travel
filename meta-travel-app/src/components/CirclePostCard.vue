<script setup lang="ts">
import type { CirclePost } from '@/api/types'
import { assetUrl } from '@/api/core/instance'
import { localeManager } from '@/locales'
import { useSiteConfigStore } from '@/store/siteConfigStore'
import { useUserStore } from '@/store/userStore'

const props = defineProps<{
  post: CirclePost
  showActions?: boolean
  maxImages?: number
}>()
const emit = defineEmits<{
  open: [id: string]
  like: [post: CirclePost]
  favorite: [post: CirclePost]
  comment: [id: string]
  remove: [post: CirclePost]
  trip: [tripId: string]
  topic: [tag: string]
}>()
const userStore = useUserStore()
const siteConfig = useSiteConfigStore()
const isGuest = computed(() => !userStore.isLoggedIn)
const canOpenTrip = computed(() => !isGuest.value && Boolean(props.post.tripId) && (props.post.tripPublic || props.post.mine))
const tripLockLabel = computed(() => isGuest.value ? i18nText('circles.tripLoginRequired') : i18nText('circles.tripPrivate'))
const typeLabel = computed(() => {
  const option = siteConfig.circleTypes.find(item => item.code === props.post.type)
  return option ? option.label[localeManager.current] || option.code : ''
})
// 图片统一走 assetUrl 补全绝对地址
</script>

<script lang="ts">
export default {
  options: { addGlobalClass: true, virtualHost: true },
}
</script>

<template>
  <view class="cp-card" @click="emit('open', post.id)">
    <view class="cp-card__head">
      <view class="cp-card__avatar">
        <text>{{ (post.author?.nickname || 'T').slice(0, 1).toUpperCase() }}</text>
      </view>
      <view class="cp-card__id">
        <text class="cp-card__author">
          {{ post.author?.nickname || i18nText('mine.profileFallback') }}
        </text>
        <text class="cp-card__meta">
          {{ typeLabel ? `${typeLabel} · ` : '' }}{{ post.createdAt.slice(0, 10) }}
        </text>
      </view>
      <view
        v-if="post.mine || post.userId === userStore?.profile?.id"
        class="cp-card__delete"
        @click.stop="emit('remove', post)"
      >
        <wd-icon name="delete" size="16px" />
      </view>
    </view>

    <text v-if="post.title" class="cp-card__title">
      {{ post.title }}
    </text>
    <text class="cp-card__content">
      {{ post.content }}
    </text>

    <view v-if="post.tags?.length" class="cp-card__topics">
      <wd-tag
        v-for="tag in post.tags"
        :key="tag"
        round
        variant="light"
        size="small"
        @click.stop="emit('topic', tag.replace(/^#/, ''))"
      >
        #{{ tag.replace(/^#/, '') }}
      </wd-tag>
    </view>

    <view v-if="post.images.length" class="cp-card__images" :class="{ 'cp-card__images--single': post.images.length === 1 }">
      <image
        v-for="(image, index) in post.images.slice(0, props.maxImages ?? 3)"
        :key="index"
        :src="assetUrl(image)"
        mode="aspectFill"
        class="cp-card__img"
        @click.stop="emit('open', post.id)"
      />
    </view>

    <view
      v-if="post.planSnapshot"
      class="cp-card__plan"
      :class="{ 'cp-card__plan--locked': post.tripId && !canOpenTrip }"
      @click.stop="canOpenTrip ? emit('trip', post.tripId!) : emit('open', post.id)"
    >
      <view class="cp-card__plan-body">
        <text class="cp-card__plan-label">
          {{ i18nText('circles.fromTrip') }}
        </text>
        <text class="cp-card__plan-title">
          {{ post.planSnapshot.title }}
        </text>
        <text class="cp-card__plan-meta">
          {{ post.planSnapshot.destinationCode }} · {{ i18nText('content.days', { n: post.planSnapshot.days }) }}
          <template v-if="post.tripId && !canOpenTrip">
            · {{ tripLockLabel }}
          </template>
        </text>
      </view>
      <wd-icon v-if="canOpenTrip" name="arrow-right" size="16px" />
      <wd-icon v-else name="lock-on" size="15px" />
    </view>

    <view v-if="showActions" class="cp-card__actions">
      <view class="cp-card__action" :class="{ 'cp-card__action--on': post.likedByMe }" @click.stop="emit('like', post)">
        <wd-icon :name="post.likedByMe ? 'heart-fill' : 'heart'" size="16px" />
        <text>{{ post.likeCount }}</text>
      </view>
      <view class="cp-card__action" @click.stop="emit('comment', post.id)">
        <wd-icon name="message" size="16px" />
        <text>{{ post.commentCount }}</text>
      </view>
      <view class="cp-card__action" :class="{ 'cp-card__action--on': post.favoritedByMe }" @click.stop="emit('favorite', post)">
        <wd-icon :name="post.favoritedByMe ? 'star-fill' : 'star'" size="16px" />
        <text>{{ post.favoriteCount }}</text>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.cp-card {
  padding: 14px;
  background: #fff;
  border: 1px solid var(--nc-line);
  border-radius: 8px;
  box-shadow: var(--nc-shadow-card);

  &__head { display: flex; gap: 10px; align-items: center; }
  &__avatar {
    display: flex;
    flex: 0 0 36px;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    font-family: var(--nc-font-serif);
    font-size: 15px;
    font-weight: 700;
    color: #fff;
    background: var(--nc-ink);
    border-radius: 50%;
  }
  &__id { display: flex; flex: 1; flex-direction: column; min-width: 0; }
  &__author { font-size: 13.5px; font-weight: 600; color: var(--nc-ink); }
  &__meta { margin-top: 2px; font-size: 10.5px; color: var(--nc-fog); }
  &__delete { color: #8A8A8F; padding: 4px; }
  &__title {
    display: block;
    margin-top: 12px;
    font-family: var(--nc-font-serif);
    font-size: 17px;
    font-weight: 700;
    line-height: 1.4;
    color: var(--nc-ink);
  }
  &__content {
    display: block;
    margin-top: 6px;
    font-size: 13px;
    line-height: 1.65;
    color: var(--nc-ink);
    white-space: pre-wrap;
  }
  &__topics { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  &__images { display: flex; gap: 6px; margin-top: 10px; }
  &__images--single .cp-card__img { flex: 0 0 100%; width: 100%; height: 190px; }
  &__img { flex: 1; width: 33%; height: 96px; border-radius: 8px; }
  &__plan--locked { opacity: 0.62; }

  &__plan {
    display: flex;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
    margin-top: 10px;
    padding: 10px 12px;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border-radius: 8px;
  }
  &__plan-body { display: flex; flex: 1; flex-direction: column; min-width: 0; }
  &__plan-label { font-size: 9.5px; font-weight: 600; letter-spacing: 1px; color: var(--nc-fog); }
  &__plan-title {
    margin-top: 3px;
    overflow: hidden;
    font-family: var(--nc-font-serif);
    font-size: 14px;
    font-weight: 700;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  &__plan-meta { margin-top: 2px; font-size: 10.5px; color: var(--nc-fog); }
  &__actions {
    display: flex;
    gap: 24px;
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid var(--nc-line);
  }
  &__action {
    display: inline-flex;
    gap: 5px;
    align-items: center;
    font-size: 12px;
    color: var(--nc-fog);
  }
  &__action--on { color: var(--nc-ink); font-weight: 600; }
}
</style>
