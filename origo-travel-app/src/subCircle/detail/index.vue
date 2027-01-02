<script setup lang="ts">
import type { CirclePostDetail } from '@/api/types'
import { Apis } from '@/api'
import CirclePostCard from '@/components/CirclePostCard.vue'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { circleAuditReasonText } from '../auditReason'

definePage({
  name: 'circleDetail',
})

const router = useRouter()
const route = useRoute()
const postId = ref(String(route.query.id || ''))
const detail = ref<CirclePostDetail | null>(null)
const commentText = ref('')
const sending = ref(false)
const loading = ref(false)
const failed = ref(false)
const focusComment = ref(false)

async function load() {
  const id = postId.value
  if (!id)
    return
  loading.value = true
  failed.value = false
  try {
    detail.value = await Apis.circle.details({ pathParams: { id } })
  }
  catch {
    failed.value = true
  }
  finally {
    loading.value = false
  }
}

onLoad((query) => {
  // H5 下路由参数在 query 里，route.params 取不到
  postId.value = String(query?.id || route.query.id || '')
})

onShow(() => {
  void load()
  focusComment.value = route.query.comment === '1'
})

async function toggleLike() {
  const post = detail.value
  if (!post)
    return
  const liked = post.liked_by_me
  post.liked_by_me = !liked
  post.like_count += liked ? -1 : 1
  try {
    await (liked ? Apis.circle.unlike({ pathParams: { id: post.id } }) : Apis.circle.like({ pathParams: { id: post.id } }))
  }
  catch {
    post.liked_by_me = liked
    post.like_count += liked ? 1 : -1
  }
}

async function toggleFavorite() {
  const post = detail.value
  if (!post)
    return
  const favorited = post.favorited_by_me
  post.favorited_by_me = !favorited
  post.favorite_count += favorited ? -1 : 1
  try {
    await (favorited ? Apis.circle.unfavorite({ pathParams: { id: post.id } }) : Apis.circle.favorite({ pathParams: { id: post.id } }))
  }
  catch {
    post.favorited_by_me = favorited
    post.favorite_count += favorited ? 1 : -1
  }
}

async function sendComment() {
  const content = commentText.value.trim()
  if (!content || sending.value || !detail.value)
    return
  sending.value = true
  try {
    const result = await Apis.circle.addComment({ pathParams: { id: detail.value.id }, data: { content } })
    const comment = result.comment
    if (comment?.status === 'rejected') {
      // 机器拒绝：不清空输入，方便用户修改后重新发送
      useGlobalToast().error(i18nText('circles.commentRejected', { reason: circleAuditReasonText(comment.audit_reason) }))
      return
    }
    detail.value = result.detail
    commentText.value = ''
    if (comment?.status === 'pending')
      useGlobalToast().info(i18nText('circles.commentPending'))
  }
  catch {
    useGlobalToast().show(i18nText('circles.loadFailed'))
  }
  finally {
    sending.value = false
  }
}

async function removeComment(commentId: string) {
  useGlobalDialog().confirm({
    title: i18nText('common.delete'),
    msg: i18nText('circles.deleteConfirm'),
    confirmButtonText: i18nText('common.delete'),
    cancelButtonText: i18nText('common.cancel'),
    success: async () => {
      try {
        await Apis.circle.deleteComment({ pathParams: { id: commentId } })
        if (detail.value) {
          detail.value = await Apis.circle.details({ pathParams: { id: detail.value.id } })
        }
      }
      catch {
        useGlobalToast().show(i18nText('circles.loadFailed'))
      }
    },
  })
}

async function removePost() {
  if (!detail.value)
    return
  const id = detail.value.id
  useGlobalDialog().confirm({
    title: i18nText('common.delete'),
    msg: i18nText('circles.deleteConfirm'),
    confirmButtonText: i18nText('common.delete'),
    cancelButtonText: i18nText('common.cancel'),
    success: async () => {
      try {
        await Apis.circle.deletePost({ pathParams: { id } })
        router.back()
      }
      catch {
        useGlobalToast().show(i18nText('circles.loadFailed'))
      }
    },
  })
}

function goTrip(tripId: string) {
  router.push({ name: 'trip', params: { id: tripId } })
}

function goTopic(tag: string) {
  uni.setStorageSync('circlePendingTopic', tag.replace(/^#/, ''))
  router.pushTab({ name: 'circles' })
}
</script>

<template>
  <view class="nc-page circle-detail">
    <view class="nc-wrap circle-detail__body">
      <view class="circle-detail__back nc-link" @click="router.back()">
        <wd-icon name="arrow-left" size="14px" />
        <text>{{ i18nText('common.back') }}</text>
      </view>

      <view v-if="failed" class="circle-detail__state">
        <text>{{ i18nText('circles.loadFailed') }}</text>
        <view class="nc-link" @click="load">
          <text>{{ i18nText('common.retry') }}</text>
        </view>
      </view>
      <view v-else-if="loading && !detail" class="circle-detail__state">
        <wd-loading :text="i18nText('common.loading')" />
      </view>
      <template v-else-if="detail">
        <CirclePostCard
          :post="detail"
          :max-images="9"
          show-actions
          @like="toggleLike"
          @favorite="toggleFavorite"
          @remove="removePost"
          @trip="goTrip"
          @topic="goTopic"
        />

        <view class="circle-detail__comments">
          <view class="circle-detail__section-title">
            {{ i18nText('circles.comments', { n: detail.comments.length }) }}
          </view>
          <view v-if="!detail.comments.length" class="circle-detail__empty">
            {{ i18nText('circles.noComments') }}
          </view>
          <view v-for="item in detail.comments" :key="item.id" class="circle-detail__comment">
            <view class="circle-detail__avatar">
              {{ (item.author?.nickname || 'T').slice(0, 1).toUpperCase() }}
            </view>
            <view class="circle-detail__comment-body">
              <view class="circle-detail__comment-head">
                <text>{{ item.author?.nickname || i18nText('mine.profileFallback') }}</text>
                <text class="circle-detail__comment-time">
                  {{ item.created_at.slice(0, 10) }}
                </text>
                <text v-if="item.mine" class="circle-detail__comment-del" @click="removeComment(item.id)">
                  {{ i18nText('common.delete') }}
                </text>
              </view>
              <text class="circle-detail__comment-text">
                {{ item.content }}
              </text>
            </view>
          </view>
        </view>
      </template>
    </view>

    <view v-if="detail" class="circle-detail__composer">
      <input
        v-model="commentText"
        :focus="focusComment"
        :placeholder="i18nText('circles.commentPlaceholder')"
        confirm-type="send"
        @confirm="sendComment"
      >
      <view
        class="circle-detail__send"
        :class="{ 'circle-detail__send--disabled': !commentText.trim() || sending }"
        @click="sendComment"
      >
        {{ i18nText('circles.send') }}
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.circle-detail {
  &__body { padding-top: 24px; padding-bottom: 96px; }
  &__back { display: inline-flex; gap: 4px; align-items: center; margin-bottom: 14px; font-size: 12px; }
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
  &__comments {
    margin-top: 14px;
    padding: 14px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
  }
  &__section-title { font-family: var(--nc-font-serif); font-size: 15px; font-weight: 700; color: var(--nc-ink); }
  &__empty { margin-top: 14px; font-size: 12px; color: var(--nc-fog); }
  &__comment { display: flex; gap: 10px; margin-top: 14px; }
  &__avatar {
    display: flex;
    flex: 0 0 28px;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    font-size: 12px;
    font-weight: 700;
    color: #fff;
    background: var(--nc-ink);
    border-radius: 50%;
  }
  &__comment-body { flex: 1; min-width: 0; }
  &__comment-head { display: flex; gap: 8px; align-items: center; font-size: 12px; font-weight: 600; color: var(--nc-ink); }
  &__comment-time { font-size: 10px; font-weight: 400; color: var(--nc-fog); }
  &__comment-del { margin-left: auto; font-size: 10.5px; font-weight: 400; color: #8A8A8F; }
  &__comment-text { display: block; margin-top: 4px; font-size: 12.5px; line-height: 1.6; color: var(--nc-ink); }
  &__composer {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 30;
    display: flex;
    gap: 10px;
    align-items: center;
    height: 64px;
    padding: 10px 20px calc(10px + env(safe-area-inset-bottom));
    background: #fff;
    border-top: 1px solid var(--nc-line);
    input {
      flex: 1;
      min-width: 0;
      height: 38px;
      padding: 0 12px;
      font-size: 12.5px;
      color: var(--nc-ink);
      background: var(--nc-mist);
      border-radius: 999px;
    }
  }
  &__send {
    padding: 9px 16px;
    font-size: 12.5px;
    font-weight: 600;
    color: #fff;
    background: var(--nc-ink);
    border-radius: 999px;
  }
  &__send--disabled { opacity: 0.4; }
}
</style>
