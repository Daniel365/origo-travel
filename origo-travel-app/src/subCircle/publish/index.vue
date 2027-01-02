<script setup lang="ts">
import type { UploadFile, UploadFileItem, UploadMethod } from '@wot-ui/ui/components/wd-upload/types'
import type { TripSummary } from '@/api/types'
import { Apis } from '@/api'
import { useGlobalToast } from '@/composables/useGlobalToast'
import { handleApiResults } from '@/utils/pluginMethod/apiUtils'
import { circleAuditReasonText } from '../auditReason'

definePage({
  name: 'circlePublish',
})

const router = useRouter()
const userStore = useUserStore()

const title = ref('')
const content = ref('')
const tripId = ref('')
const tripPublic = ref(false)
const destinationCode = ref('')
const fileList = ref<UploadFile[]>([])
const trips = ref<TripSummary[]>([])
const destinations = ref<{ code: string, name: string }[]>([])
const submitting = ref(false)
const tripPickerVisible = ref(false)
const destPickerVisible = ref(false)

const MAX_TOPICS = 10

/** 正文里的 #话题 语法：中英文、数字、下划线、连字符，1–24 位 */
const topics = computed<string[]>(() => {
  const result: string[] = []
  const text = content.value
  const pattern = /#([\w\u4E00-\u9FA5-]{1,24})/g
  let match = pattern.exec(text)
  while (match && result.length < MAX_TOPICS) {
    const topic = match[1]
    if (topic && !result.includes(topic)) {
      result.push(topic)
    }
    match = pattern.exec(text)
  }
  return result
})

const uploading = computed(() => fileList.value.some(item => item.status === 'pending' || item.status === 'loading'))

const images = computed<string[]>(() => fileList.value
  .filter(item => item.status === 'success')
  .map(item => (item.response as { url?: string } | undefined)?.url || '')
  .filter(Boolean))

const tripOptions = computed(() => trips.value.map(trip => ({ value: trip.id, label: trip.title })))
const tripLabel = computed(() => trips.value.find(trip => trip.id === tripId.value)?.title || '')
const destinationOptions = computed(() => destinations.value.map(item => ({ value: item.code, label: item.name })))
const destinationLabel = computed(() => destinations.value.find(item => item.code === destinationCode.value)?.name || '')

watch(tripId, (id) => {
  const trip = trips.value.find(item => item.id === id)
  // 行程目的地必须在可选目的地列表里才回填，否则选择器会出现「无文案但有值」
  if (trip?.destination_code && destinations.value.some(item => item.code === trip.destination_code)) {
    destinationCode.value = trip.destination_code
  }
})

onShow(async () => {
  await Promise.all([
    userStore.isLoggedIn
      ? handleApiResults({
          api: () => Apis.trips.list({ params: { page: 1, page_size: 50 }, meta: { silent: true } }),
          showErrorToast: false,
          onSuccess: res => (trips.value = res.data?.list ?? []),
        })
      : Promise.resolve(),
    handleApiResults({
      api: () => Apis.destinations.list({ params: {}, meta: { silent: true } }),
      showErrorToast: false,
      onSuccess: res => (destinations.value = res.data ?? []),
    }),
  ])
})

function readAsDataUrl(filePath: string): Promise<string> {
  // #ifdef H5
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('read failed'))
    fetch(filePath)
      .then(res => res.blob())
      .then(blob => reader.readAsDataURL(blob))
      .catch(reject)
  })
  // #endif
  // #ifndef H5
  return new Promise((resolve, reject) => {
    uni.getFileSystemManager().readFile({
      filePath,
      encoding: 'base64',
      success: res => resolve(`data:image/jpeg;base64,${res.data}`),
      fail: reject,
    })
  })
  // #endif
}

/** wd-upload 自定义上传：先把本地图片读成 dataUrl，再走既有上传接口 */
const uploadPhoto: UploadMethod = async (file, formData, options) => {
  try {
    const dataUrl = await readAsDataUrl(file.url)
    const result = await Apis.circleUpload.upload({ data: { data_url: dataUrl } })
    options.onSuccess({ statusCode: 200, data: result } as unknown as UniApp.UploadFileSuccessCallbackResult, file as UploadFileItem, formData)
  }
  catch (error) {
    options.onError({ errMsg: (error as Error)?.message || 'upload failed' } as UniApp.GeneralCallbackResult, file as UploadFileItem, formData)
  }
}

function onUploadFail() {
  useGlobalToast().show(i18nText('circles.uploadFailed'))
}

function onUploadOversize() {
  useGlobalToast().show(i18nText('circles.uploadOversize'))
}

async function submit() {
  const text = content.value.trim()
  if (!text) {
    useGlobalToast().show(i18nText('circles.contentRequired'))
    return
  }
  if (uploading.value) {
    useGlobalToast().show(i18nText('circles.uploadingPhotos'))
    return
  }
  if (submitting.value)
    return
  submitting.value = true
  await handleApiResults({
    api: () => Apis.circle.createPost({
      data: {
        title: title.value.trim() || undefined,
        content: text,
        images: images.value,
        tags: topics.value,
        destinationCode: destinationCode.value || undefined,
        tripId: tripId.value || undefined,
        tripPublic: tripId.value ? tripPublic.value : undefined,
      },
    }),
    onSuccess: (result) => {
      const post = result.data
      if (post?.status === 'rejected') {
        // 机器拒绝：保留表单内容，用户可修改后重新提交
        useGlobalToast().error(i18nText('circles.auditRejected', { reason: circleAuditReasonText(post.audit_reason) }))
        return
      }
      if (post?.status === 'pending')
        useGlobalToast().info(i18nText('circles.auditPending'))
      else
        useGlobalToast().success(i18nText('circles.published'))
      fileList.value = []
      void router.pushTab({ name: 'circles' })
    },
  })
  submitting.value = false
}
</script>

<template>
  <view class="nc-page publish">
    <view class="nc-wrap publish__body">
      <view class="publish__back nc-link" @click="router.back()">
        <wd-icon name="arrow-left" size="14px" />
        <text>{{ i18nText('common.back') }}</text>
      </view>

      <view class="publish__card">
        <view class="publish__eyebrow">
          SHARE TO CIRCLE
        </view>
        <text class="publish__title">
          {{ i18nText('circles.publishTitle') }}
        </text>
        <text class="publish__sub">
          {{ i18nText('circles.publishSubtitle') }}
        </text>

        <view class="publish__field">
          <text class="publish__label">
            {{ i18nText('circles.titleLabel') }}
          </text>
          <wd-input
            v-model="title"
            no-border
            clearable
            show-word-limit
            :maxlength="80"
            :placeholder="i18nText('circles.titlePlaceholder')"
            custom-class="publish__input"
          />
        </view>

        <view class="publish__field">
          <text class="publish__label">
            {{ i18nText('circles.contentLabel') }}
          </text>
          <wd-textarea
            v-model="content"
            no-border
            clearable
            auto-height
            show-word-limit
            :maxlength="2000"
            :placeholder="i18nText('circles.contentPlaceholder')"
            custom-class="publish__textarea"
          />
        </view>

        <view class="publish__topics">
          <text class="publish__topic-hint">
            {{ i18nText('circles.topicHint') }}
          </text>
          <view v-if="topics.length" class="publish__topic-list">
            <wd-tag
              v-for="topic in topics"
              :key="topic"
              round
              variant="light"
              size="small"
            >
              #{{ topic }}
            </wd-tag>
          </view>
        </view>

        <view v-if="trips.length" class="publish__picker">
          <view class="publish__picker-head">
            <text class="publish__label">
              {{ i18nText('circles.selectTrip') }}
            </text>
            <text v-if="tripId" class="publish__clear" @click="tripId = ''">
              {{ i18nText('circles.clear') }}
            </text>
          </view>
          <wd-cell
            :value="tripLabel || i18nText('circles.tripOptional')"
            is-link
            value-align="right"
            custom-class="publish__cell"
            @click="tripPickerVisible = true"
          />
          <wd-select-picker
            v-model="tripId"
            v-model:visible="tripPickerVisible"
            type="radio"
            :title="i18nText('circles.selectTrip')"
            :columns="tripOptions"
            value-key="value"
            label-key="label"
          />
          <view v-if="tripId" class="publish__toggle">
            <view class="publish__toggle-texts">
              <text class="publish__label">
                {{ i18nText('circles.tripPublicLabel') }}
              </text>
              <text class="publish__toggle-hint">
                {{ i18nText('circles.tripPublicHint') }}
              </text>
            </view>
            <wd-switch v-model="tripPublic" size="20px" />
          </view>
        </view>

        <view v-if="destinations.length" class="publish__picker">
          <view class="publish__picker-head">
            <text class="publish__label">
              {{ i18nText('circles.selectDestination') }}
            </text>
            <text v-if="destinationCode" class="publish__clear" @click="destinationCode = ''">
              {{ i18nText('circles.clear') }}
            </text>
          </view>
          <wd-cell
            :value="destinationLabel || i18nText('circles.destinationOptional')"
            is-link
            value-align="right"
            custom-class="publish__cell"
            @click="destPickerVisible = true"
          />
          <wd-select-picker
            v-model="destinationCode"
            v-model:visible="destPickerVisible"
            type="radio"
            :title="i18nText('circles.selectDestination')"
            :columns="destinationOptions"
            value-key="value"
            label-key="label"
          />
        </view>

        <view class="publish__picker">
          <view class="publish__picker-head">
            <text class="publish__label">
              {{ i18nText('circles.photos') }} · {{ i18nText('circles.photoLimit') }}
            </text>
          </view>
          <wd-upload
            v-model:file-list="fileList"
            accept="image"
            :limit="9"
            multiple
            :max-size="10 * 1024 * 1024"
            :upload-method="uploadPhoto"
            custom-class="publish__upload"
            @fail="onUploadFail"
            @oversize="onUploadOversize"
          />
        </view>

        <view class="publish__submit">
          <nc-button
            variant="primary"
            size="large"
            block
            :loading="submitting"
            :disabled="!content.trim() || uploading || submitting"
            @click="submit"
          >
            {{ submitting ? i18nText('circles.publishing') : i18nText('circles.publish') }}
          </nc-button>
        </view>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.publish {
  &__body { padding-top: 24px; padding-bottom: 40px; }
  &__back { display: inline-flex; gap: 4px; align-items: center; margin-bottom: 14px; font-size: 12px; }
  &__card {
    padding: 20px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);
  }
  &__eyebrow { font-size: 10px; font-weight: 700; letter-spacing: 2px; color: var(--nc-fog); }
  &__title {
    display: block;
    margin-top: 6px;
    font-family: var(--nc-font-serif);
    font-size: 22px;
    font-weight: 700;
    color: var(--nc-ink);
  }
  &__sub { display: block; margin-top: 4px; font-size: 12px; color: var(--nc-fog); }
  &__field { margin-top: 16px; }
  &__label { display: block; margin-bottom: 6px; font-size: 11.5px; font-weight: 600; color: var(--nc-fog); }
  &__input {
    --wot-input-padding: 0 14px;
    --wot-input-bg: var(--nc-mist);
    --wot-input-inner-height: 44px;
    --wot-input-inner-font-size: 13.5px;
    --wot-input-inner-color: var(--nc-ink);
    --wot-input-inner-placeholder-color: var(--nc-fog);
    --wot-input-icon-color: var(--nc-fog);
    --wot-input-count-color: var(--nc-fog);
    background: var(--nc-mist);
    border-radius: 8px;
  }
  &__textarea {
    --wot-textarea-padding: 12px 14px;
    --wot-textarea-bg: var(--nc-mist);
    --wot-textarea-inner-min-height: 108px;
    --wot-textarea-inner-font-size: 13.5px;
    --wot-textarea-inner-line-height: 1.65;
    --wot-textarea-inner-color: var(--nc-ink);
    --wot-textarea-inner-placeholder-color: var(--nc-fog);
    --wot-textarea-icon-color: var(--nc-fog);
    --wot-textarea-count-color: var(--nc-fog);
    background: var(--nc-mist);
    border-radius: 8px;
  }
  &__topics { margin-top: 14px; }
  &__topic-hint { display: block; font-size: 11.5px; line-height: 1.5; color: var(--nc-fog); }
  &__topic-list { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  &__picker { margin-top: 16px; }
  &__picker-head { display: flex; align-items: center; justify-content: space-between; }
  &__clear { padding: 2px 4px; font-size: 11.5px; color: var(--nc-fog); }
  &__cell {
    --wot-cell-bg: var(--nc-mist);
    --wot-cell-title-color: var(--nc-fog);
    --wot-cell-value-color: var(--nc-ink);
    --wot-cell-arrow-color: var(--nc-fog);
    --wot-cell-value-font-size: 12.5px;
    --wot-cell-value-line-height: 1.4;
    border-radius: 8px;
  }
  &__upload {
    --wot-upload-size: 76px;
    --wot-upload-evoke-bg: var(--nc-mist);
    --wot-upload-evoke-color: var(--nc-fog);
    --wot-upload-border-color: var(--nc-line);
  }
  &__submit { margin-top: 22px; }

  &__toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 0 2px;
  }

  &__toggle-texts { display: flex; flex-direction: column; gap: 3px; }

  &__toggle-hint { font-size: 12px; line-height: 1.5; color: var(--nc-ink-3); }
}
</style>
