<script setup lang="ts">
import type { TripSummary } from '@/api/types'
import { circleApi, destinationApi, tripApi } from '@/api'
import { localeManager } from '@/locales'
import { handleApiResults } from '@/utils/pluginMethod/apiUtils'

definePage({
  name: 'circlePublish',
})

const router = useRouter()
const siteConfig = useSiteConfigStore()
const circleTypes = computed(() => siteConfig.circleTypes)
const type = ref(circleTypes.value[0]?.code || 'plan')
function circleTypeLabel(code: string) {
  return circleTypes.value.find(item => item.code === code)?.label[localeManager.current] || code
}
const title = ref('')
const content = ref('')
const tripId = ref('')
const destinationCode = ref('')
const images = ref<string[]>([])
const trips = ref<TripSummary[]>([])
const destinations = ref<{ code: string, name: string }[]>([])
const uploading = ref(false)
const submitting = ref(false)

onShow(async () => {
  await Promise.all([
    handleApiResults({
      api: () => tripApi.list(1, 50),
      showErrorToast: false,
      onSuccess: res => (trips.value = res.data?.list ?? []),
    }),
    handleApiResults({
      api: () => destinationApi.list(),
      showErrorToast: false,
      onSuccess: res => (destinations.value = res.data ?? []),
    }),
  ])
})

function onTripPick(e: { detail: { value: string | number } }) {
  const trip = trips.value[Number(e.detail.value)]
  tripId.value = trip?.id || ''
  destinationCode.value = trip?.destinationCode || ''
}

function onDestinationPick(e: { detail: { value: string | number } }) {
  destinationCode.value = destinations.value[Number(e.detail.value)]?.code || ''
}

async function choosePhotos() {
  if (uploading.value || images.value.length >= 9)
    return
  try {
    const picked = await uni.chooseImage({ count: 9 - images.value.length, sizeType: ['compressed'] })
    const paths = Array.isArray(picked.tempFilePaths) ? picked.tempFilePaths : []
    uploading.value = true
    for (const filePath of paths) {
      if (images.value.length >= 9)
        break
      const dataUrl = await readAsDataUrl(filePath)
      const result = await circleApi.upload(dataUrl)
      images.value.push(result.url)
    }
  }
  catch {
    uni.showToast({ title: i18nText('circles.uploadFailed'), icon: 'none' })
  }
  finally {
    uploading.value = false
  }
}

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

async function submit() {
  const text = content.value.trim()
  if (!text) {
    uni.showToast({ title: i18nText('circles.contentRequired'), icon: 'none' })
    return
  }
  if (submitting.value)
    return
  submitting.value = true
  await handleApiResults({
    api: () => circleApi.createPost({
      type: type.value,
      title: title.value.trim() || undefined,
      content: text,
      images: images.value,
      destinationCode: destinationCode.value || undefined,
      tripId: tripId.value || undefined,
    }),
    successMessage: i18nText('circles.published'),
    showLoading: (val: boolean) => (submitting.value = val),
    onSuccess: (res) => {
      if (res.success)
        router.pushTab({ name: 'circles' })
    },
  })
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

        <view class="publish__types">
          <view
            v-for="option in circleTypes"
            :key="option.code"
            class="publish__type"
            :class="{ 'publish__type--active': type === option.code }"
            @click="type = option.code"
          >
            {{ circleTypeLabel(option.code) }}
          </view>
        </view>

        <input
          v-model="title"
          class="publish__input"
          :placeholder="i18nText('circles.titlePlaceholder')"
          :maxlength="80"
        >
        <textarea
          v-model="content"
          class="publish__textarea"
          :placeholder="i18nText('circles.contentPlaceholder')"
          :maxlength="2000"
          :auto-height="true"
        />

        <view v-if="trips.length" class="publish__picker">
          <text class="publish__label">
            {{ i18nText('circles.selectTrip') }}
          </text>
          <picker :range="trips.map(t => t.title)" @change="onTripPick">
            <view class="publish__picker-value">
              <text>{{ trips.find(t => t.id === tripId)?.title || i18nText('circles.noTrip') }}</text>
              <wd-icon name="arrow-down" size="14px" />
            </view>
          </picker>
        </view>

        <view v-if="destinations.length" class="publish__picker">
          <text class="publish__label">
            {{ i18nText('circles.selectDestination') }}
          </text>
          <picker :range="destinations.map(d => d.name)" @change="onDestinationPick">
            <view class="publish__picker-value">
              <text>{{ destinations.find(d => d.code === destinationCode)?.name || i18nText('circles.selectDestination') }}</text>
              <wd-icon name="arrow-down" size="14px" />
            </view>
          </picker>
        </view>

        <view class="publish__picker">
          <text class="publish__label">
            {{ i18nText('circles.photos') }} · {{ i18nText('circles.photoLimit') }}
          </text>
          <view class="publish__photos">
            <image
              v-for="(image, index) in images"
              :key="index"
              :src="image"
              mode="aspectFill"
              class="publish__photo"
            />
            <view v-if="images.length < 9" class="publish__photo publish__photo--add" @click="choosePhotos">
              <wd-icon :name="uploading ? 'loading' : 'camera'" size="20px" />
            </view>
          </view>
        </view>

        <view
          class="publish__submit"
          :class="{ 'publish__submit--disabled': submitting }"
          @click="submit"
        >
          {{ i18nText('circles.publish') }}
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
  &__types { display: flex; gap: 8px; margin: 18px 0 14px; }
  &__type {
    padding: 8px 14px;
    font-size: 12.5px;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border: 1px solid transparent;
    border-radius: 999px;
  }
  &__type--active { color: #fff; background: var(--nc-ink); }
  &__input, &__textarea {
    width: 100%;
    padding: 12px;
    font-size: 13.5px;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border-radius: 8px;
  }
  &__textarea { min-height: 108px; margin-top: 10px; line-height: 1.65; }
  &__picker { margin-top: 16px; }
  &__label { display: block; margin-bottom: 6px; font-size: 11.5px; font-weight: 600; color: var(--nc-fog); }
  &__picker-value {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    padding: 10px 12px;
    font-size: 12.5px;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border-radius: 8px;
  }
  &__photos { display: flex; flex-wrap: wrap; gap: 8px; }
  &__photo {
    width: 76px;
    height: 76px;
    border-radius: 8px;
  }
  &__photo--add {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--nc-fog);
    background: var(--nc-mist);
    border: 1px dashed var(--nc-line);
  }
  &__submit {
    margin-top: 22px;
    padding: 13px;
    font-size: 14px;
    font-weight: 600;
    color: #fff;
    text-align: center;
    background: var(--nc-ink);
    border-radius: 999px;
  }
  &__submit--disabled { opacity: 0.5; }
}
</style>
