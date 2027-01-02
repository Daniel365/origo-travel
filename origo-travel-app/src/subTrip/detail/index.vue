<script setup lang="ts">
import type { OptimizeAction, TripItem } from '@/api/types'
import { Apis } from '@/api'
import { useSiteConfigStore } from '@/store/siteConfigStore'
import BudgetPanel from '../components/BudgetPanel.vue'
import CountdownPanel from '../components/CountdownPanel.vue'
import HotelPanel from '../components/HotelPanel.vue'
import PackingPanel from '../components/PackingPanel.vue'
import RiskList from '../components/RiskList.vue'
import TripSummary from '../components/TripSummary.vue'
import TripTimeline from '../components/TripTimeline.vue'
import VisaPanel from '../components/VisaPanel.vue'
import { useTripDetail } from '../composables/useTripDetail'
import { copyText } from '../utils/openLink'
import { buildSections, downloadMarkdown, printSections, toMarkdown } from '../utils/tripExport'

definePage({
  name: 'trip',
})

const TABS = ['timeline', 'visa', 'countdown', 'packing', 'hotel', 'budget'] as const

type ExportKind = 'copyBasic' | 'copyFull' | 'download' | 'print' | 'video'

const router = useRouter()
const user = useUserStore()
const siteConfig = useSiteConfigStore()
const dialog = useGlobalDialog()
const toast = useGlobalToast()
const { trip, loading, failed, load, apply, toggle } = useTripDetail()
/** /trips/details/{id} 仅本人可访问；公开行程在圈子详情内以快照展示 */
const readOnly = computed(() => false)

const tripId = ref('')
const tab = ref<string>('timeline')
const showOptimize = ref(false)
const showExport = ref(false)

onLoad((query) => {
  tripId.value = String(query?.id || '')
})

// 排序页保存后返回时需要重新拉取
onShow(() => {
  load(tripId.value)
  user.refresh()
})

const heroMedia = computed(() => {
  const current = trip.value
  if (!current) {
    return siteConfig.coverOr('tripDetailHero', '/static/nocturne/hill.jpg')
  }
  if (siteConfig.covers.tripDetailHero?.trim()) {
    return siteConfig.cover('tripDetailHero')
  }
  return current.parsed.wedding ? '/static/nocturne/hill.jpg' : tripCover(current.destination.code)
})

const heroGhost = computed(() => {
  const current = trip.value
  if (!current) {
    return ''
  }
  const left = daysFromToday(current.start_date)
  if (left <= 0 && -left < current.days.length) {
    return String(-left + 1).padStart(2, '0')
  }
  return String(current.days.length).padStart(2, '0')
})

const heroSubtitle = computed(() => {
  const current = trip.value
  if (!current) {
    return ''
  }
  const range = tripDateRange(current.start_date, current.days.length)
  return `${tripStatusText(current.start_date, current.days.length)} · ${range} · ${i18nText('common.dayCount', { n: current.days.length })}`
})

function goBack() {
  if (getCurrentPages().length > 1) {
    uni.navigateBack()
  }
  else {
    uni.switchTab({ url: '/pages/index/index' })
  }
}

function removeItem(item: TripItem) {
  if (readOnly.value) {
    return
  }
  const day = trip.value?.days.find(d => d.items.some(i => i.id === item.id))
  if (!day || day.items.length === 1) {
    toast.warning(i18nText('trip.keepOneItem'))
    return
  }
  dialog.confirm({
    title: i18nText('common.delete'),
    msg: i18nText('trip.removeConfirm', { title: item.title }),
    success: async () => {
      const ok = await apply(current => Apis.trips.updateItinerary({
        pathParams: { id: current.id },
        data: {
          days: current.days.map(d => ({
            item_ids: d.items.filter(i => i.id !== item.id).map(i => i.id),
          })),
        },
      }))
      if (ok) {
        toast.success(i18nText('trip.removed'))
      }
    },
  })
}

async function chooseHotel(city: string, index: number) {
  if (readOnly.value) {
    return
  }
  if (await apply(current => Apis.trips.updateHotels({
    pathParams: { id: current.id },
    data: { pick: { [city]: index } },
  }))) {
    toast.success(i18nText('hotel.switched'))
  }
}

const optimizeActions = computed(() => ([
  { name: i18nText('trip.optimizeSlow'), desc: i18nText('trip.optimizeSlowDesc'), value: 'slowDown' as OptimizeAction, icon: 'sun' },
  { name: i18nText('trip.optimizeSave'), desc: i18nText('trip.optimizeSaveDesc'), value: 'saveMoney' as OptimizeAction, icon: 'star' },
  { name: i18nText('trip.optimizeComfort'), desc: i18nText('trip.optimizeComfortDesc'), value: 'comfort' as OptimizeAction, icon: 'heart' },
]))

async function optimize(action: { value: OptimizeAction }) {
  showOptimize.value = false
  if (await apply(current => Apis.trips.optimize({
    pathParams: { id: current.id },
    data: { action: action.value },
  }))) {
    toast.success(i18nText('trip.optimized'))
  }
}

const exportActions = computed(() => {
  // 会员项对免费用户可见但标注出来
  const description = user.isMember ? undefined : i18nText('export.memberTag')
  const actions: { name: string, value: ExportKind, description?: string, icon: string }[] = [
    { name: i18nText('export.copyBasic'), value: 'copyBasic', icon: 'copy' },
    { name: i18nText('export.copyFull'), value: 'copyFull', description, icon: 'file' },
  ]
  // #ifdef H5
  actions.push(
    { name: i18nText('export.download'), value: 'download', description, icon: 'download' },
    { name: i18nText('export.print'), value: 'print', description, icon: 'printer' },
  )
  // #endif
  actions.push({ name: i18nText('export.video'), value: 'video', icon: 'video-camera' })
  return actions
})

function runExport(action: { value: ExportKind }) {
  showExport.value = false
  const current = trip.value
  if (!current) {
    return
  }
  if (action.value === 'video') {
    toast.info(i18nText('export.videoSoon'))
    return
  }
  if (action.value === 'copyBasic') {
    copyText(toMarkdown(current, buildSections(current, false)))
    return
  }
  if (!user.isMember) {
    toast.warning(i18nText('export.memberOnly'))
    return
  }
  const sections = buildSections(current, true)
  if (action.value === 'copyFull') {
    copyText(toMarkdown(current, sections))
  }
  if (action.value === 'download') {
    downloadMarkdown(current, sections)
  }
  if (action.value === 'print') {
    printSections(current, sections)
  }
}

function onToggle(key: string) {
  if (!readOnly.value) {
    void toggle(key)
  }
}

function goSort() {
  if (readOnly.value) {
    return
  }
  if (trip.value) {
    router.push({ name: 'tripSort', params: { id: trip.value.id } })
  }
}
</script>

<template>
  <view v-if="!trip" class="detail-state">
    <app-navbar :title="i18nText('trip.title')" back />
    <view class="detail-state__body">
      <wd-loading v-if="loading" :text="i18nText('common.loading')" />
      <nc-empty
        v-else-if="failed"
        icon="no-wifi"
        :title="i18nText('errors.TRIP_NOT_FOUND')"
        :description="i18nText('trip.loadFailedDesc')"
        :action="i18nText('common.retry')"
        @action="load(tripId)"
      />
      <view v-else class="detail-state__filler" />
    </view>
  </view>

  <view v-else class="detail">
    <nc-hero
      size="detail"
      back
      :title="trip.title"
      :subtitle="heroSubtitle"
      :eyebrow="trip.destination.name"
      :ghost="heroGhost"
      :media="heroMedia"
      @back="goBack"
    />

    <view class="detail__body">
      <view v-if="!user.isLoggedIn" class="detail__readonly">
        <text>{{ i18nText('guest.detailBanner') }}</text>
      </view>
      <view v-if="readOnly" class="detail__readonly">
        <wd-icon name="view" size="15px" />
        <text>{{ i18nText('trip.readOnlyBanner') }}</text>
      </view>
      <trip-summary :trip="trip" />
      <risk-list :trip="trip" />

      <view class="detail__tabs">
        <scroll-view scroll-x :show-scrollbar="false" enable-flex>
          <view class="detail__tabs-track">
            <view
              v-for="key in TABS"
              :key="key"
              class="detail__tab"
              :class="{ 'detail__tab--active': tab === key }"
              @click="tab = key"
            >
              {{ i18nText(`trip.tabs.${key}`) }}
            </view>
          </view>
        </scroll-view>
      </view>

      <view class="detail__content">
        <trip-timeline v-if="tab === 'timeline'" :trip="trip" @toggle="onToggle" @remove="removeItem" />
        <visa-panel v-else-if="tab === 'visa'" :trip="trip" />
        <countdown-panel v-else-if="tab === 'countdown'" :trip="trip" @toggle="onToggle" />
        <packing-panel v-else-if="tab === 'packing'" :trip="trip" @toggle="onToggle" />
        <hotel-panel v-else-if="tab === 'hotel'" :trip="trip" @choose="chooseHotel" />
        <budget-panel v-else :trip="trip" />
      </view>

      <view class="detail__disclaimer">
        {{ i18nText('trip.disclaimer') }}
      </view>
    </view>

    <view v-if="!readOnly && user.isLoggedIn" class="detail__bar-wrap">
      <view class="detail__bar">
        <view class="detail__bar-btn detail__bar-btn--primary" @click="showOptimize = true">
          <wd-icon name="sync" size="17px" />
          <text>{{ i18nText('trip.optimize') }}</text>
        </view>
        <view class="detail__bar-btn" @click="goSort">
          <wd-icon name="sort" size="17px" />
          <text>{{ i18nText('trip.sort') }}</text>
        </view>
        <view class="detail__bar-btn" @click="showExport = true">
          <wd-icon name="share-external" size="17px" />
          <text>{{ i18nText('trip.export') }}</text>
        </view>
      </view>
    </view>
  </view>

  <nc-sheet
    v-model="showOptimize"
    :eyebrow="i18nText('trip.toolsEyebrow')"
    :title="i18nText('trip.optimize')"
    :description="i18nText('trip.optimizeDesc')"
  >
    <view class="options">
      <view
        v-for="action in optimizeActions"
        :key="action.value"
        class="options__row"
        @click="optimize(action)"
      >
        <view class="options__icon">
          <wd-icon :name="action.icon" size="18px" />
        </view>
        <view class="options__texts">
          <text class="options__name">
            {{ action.name }}
          </text>
          <text class="options__desc">
            {{ action.desc }}
          </text>
        </view>
        <wd-icon name="arrow-right" size="16px" />
      </view>
    </view>
  </nc-sheet>

  <nc-sheet
    v-model="showExport"
    :eyebrow="i18nText('export.eyebrow')"
    :title="i18nText('export.title')"
    :description="i18nText('export.desc')"
  >
    <view class="options">
      <view
        v-for="action in exportActions"
        :key="action.value"
        class="options__row"
        @click="runExport(action)"
      >
        <view class="options__icon">
          <wd-icon :name="action.icon" size="18px" />
        </view>
        <view class="options__texts">
          <text class="options__name">
            {{ action.name }}
          </text>
          <text v-if="action.description" class="options__desc">
            {{ action.description }}
          </text>
        </view>
        <wd-icon name="arrow-right" size="16px" />
      </view>
    </view>
  </nc-sheet>
</template>

<style lang="scss" scoped>
.detail {
  min-height: 100vh;
  padding-bottom: calc(106px + env(safe-area-inset-bottom));
  background: var(--nc-canvas);

  &-state {
    min-height: 100vh;
    background: var(--nc-canvas);

    &__body { padding: 64px 20px 20px; }

    &__filler { min-height: 50vh; }
  }

  &__body { position: relative; z-index: 2; margin-top: -46px; }

  &__readonly {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 12px;
    padding: 10px 14px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--nc-ink-2);
    background: var(--nc-paper);
    border: 1px solid var(--nc-line);
    border-radius: var(--nc-radius-md, 14px);
  }

  &__tabs {
    position: sticky;
    top: 0;
    z-index: 7;
    padding: 12px 0 10px;
    margin-top: 20px;
    background: rgba(247, 247, 248, 0.94);
    border-bottom: 1px solid rgba(229, 229, 232, 0.72);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
  }

  &__tabs-track { display: flex; gap: 8px; width: max-content; padding: 0 20px; }

  &__tab {
    display: flex;
    align-items: center;
    height: 34px;
    padding: 0 14px;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--nc-fog);
    white-space: nowrap;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 999px;

    &--active {
      font-weight: 600;
      color: #fff;
      background: linear-gradient(135deg, #2B2B2D 0%, #111111 80%);
      border-color: transparent;
      box-shadow: 0 6px 14px rgba(17, 17, 17, 0.18);
    }
  }

  &__disclaimer {
    padding: 22px 20px 0;
    font-size: 11px;
    line-height: 1.65;
    color: #85858A;
  }

  &__bar-wrap {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 9;
    display: flex;
    justify-content: center;
    padding: 0 20px calc(10px + env(safe-area-inset-bottom));
    pointer-events: none;
  }

  &__bar {
    display: flex;
    align-items: center;
    width: 100%;
    max-width: 390px;
    height: 62px;
    padding: 0 8px;
    background: rgba(255, 255, 255, 0.92);
    border: 1px solid rgba(255, 255, 255, 0.95);
    border-radius: 31px;
    box-shadow: 0 14px 34px rgba(17, 17, 17, 0.16), 0 4px 14px rgba(17, 17, 17, 0.06);
    backdrop-filter: blur(26px) saturate(150%);
    -webkit-backdrop-filter: blur(26px) saturate(150%);
    pointer-events: auto;
  }

  &__bar-btn {
    display: flex;
    flex: 1;
    gap: 6px;
    align-items: center;
    justify-content: center;
    height: 46px;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--nc-fog);
    border-radius: 23px;

    &--primary {
      flex: 1.3;
      font-weight: 600;
      color: #fff;
      background: linear-gradient(135deg, #2B2B2D 0%, #111111 80%);
      box-shadow: 0 8px 18px rgba(17, 17, 17, 0.24);
    }
  }
}

.options {
  &__row {
    display: flex;
    gap: 12px;
    align-items: center;
    min-height: 60px;
    padding: 10px 2px;
    border-bottom: 1px solid var(--nc-line);
  }

  &__icon {
    display: flex;
    flex: 0 0 36px;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border-radius: 50%;
  }

  &__texts { display: flex; flex: 1; flex-direction: column; min-width: 0; }
  &__name { font-size: 14px; font-weight: 600; color: var(--nc-ink); }
  &__desc { margin-top: 2px; font-size: 11.5px; line-height: 1.5; color: var(--nc-fog); }
}
</style>
