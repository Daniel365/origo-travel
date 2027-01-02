<script setup lang="ts">
import type { Trip, TripItem } from '@/api/types'
import { Apis } from '@/api'

definePage({
  name: 'tripSort',
})

/**
 * 跨端拖拽排序：小程序没有 HTML5 拖放，这里用触摸事件 + 固定行高实现。
 * 天标题和条目排在一个列表里，条目拖过标题即移到那一天。
 */
type Row
  = | { kind: 'day', key: string, title: string }
    | { kind: 'item', key: string, item: TripItem }

const ROW_HEIGHT = 56
const EDGE = 100

const router = useRouter()
const toast = useGlobalToast()

const trip = ref<Trip | null>(null)
const rows = ref<Row[]>([])
const failed = ref(false)
const saving = ref(false)
const saved = ref(false)
let tripId = ''
const drag = reactive({ from: -1, to: -1, offset: 0, startY: 0, startScroll: 0 })
let scrollTop = 0

onPageScroll((event) => {
  scrollTop = event.scrollTop
})

onLoad((query) => {
  tripId = String(query?.id || '')
  load()
})

async function load() {
  failed.value = false
  try {
    const data = await Apis.trips.details({ pathParams: { id: tripId } })
    trip.value = data
    rows.value = data.days.flatMap((day, index): Row[] => [
      { kind: 'day', key: `day-${index}`, title: `${i18nText('trip.day', { n: index + 1 })} · ${day.city} · ${day.title}` },
      ...day.items.map((item): Row => ({ kind: 'item', key: item.id, item })),
    ])
  }
  catch {
    failed.value = true
  }
}

function touchY(event: any): number {
  return event.touches[0].clientY
}

function start(event: any, index: number) {
  Object.assign(drag, { from: index, to: index, offset: 0, startY: touchY(event), startScroll: scrollTop })
}

function move(event: any) {
  if (drag.from < 0) {
    return
  }
  const y = touchY(event)
  // 靠近上下边缘时带动页面滚动
  const { windowHeight } = uni.getSystemInfoSync()
  if (y > windowHeight - EDGE || y < EDGE + 44) {
    uni.pageScrollTo({ scrollTop: Math.max(0, scrollTop + (y > windowHeight / 2 ? 16 : -16)), duration: 0 })
  }
  drag.offset = y - drag.startY + (scrollTop - drag.startScroll)
  // 第 0 行是第一天的标题，条目不能放到它上面
  drag.to = Math.min(Math.max(drag.from + Math.round(drag.offset / ROW_HEIGHT), 1), rows.value.length - 1)
}

function end() {
  if (drag.from >= 0 && drag.to !== drag.from) {
    const next = [...rows.value]
    const [moved] = next.splice(drag.from, 1)
    next.splice(drag.to, 0, moved)
    if (hasEmptyDay(next)) {
      toast.warning(i18nText('trip.keepOneItem'))
    }
    else {
      rows.value = next
    }
  }
  drag.from = -1
  drag.to = -1
  drag.offset = 0
}

function hasEmptyDay(list: Row[]): boolean {
  return list.some((row, i) => row.kind === 'day' && list[i + 1]?.kind !== 'item')
}

/** 拖动中：被拖行跟手，途经行让位 */
function rowStyle(index: number) {
  if (drag.from < 0) {
    return ''
  }
  if (index === drag.from) {
    return `transform: translateY(${drag.offset}px); z-index: 2;`
  }
  let shift = 0
  if (drag.from < drag.to && index > drag.from && index <= drag.to) {
    shift = -ROW_HEIGHT
  }
  else if (drag.to < drag.from && index >= drag.to && index < drag.from) {
    shift = ROW_HEIGHT
  }
  return `transform: translateY(${shift}px); transition: transform 0.15s;`
}

async function save() {
  if (!trip.value) {
    return
  }
  const days: { item_ids: string[] }[] = []
  rows.value.forEach((row) => {
    if (row.kind === 'day') {
      days.push({ item_ids: [] })
    }
    else {
      days[days.length - 1].item_ids.push(row.item.id)
    }
  })
  saving.value = true
  try {
    await Apis.trips.updateItinerary({ pathParams: { id: trip.value.id }, data: { days } })
    saved.value = true
    toast.success(i18nText('sort.saved'))
    // 轻提示挂在当前页上，停留片刻再返回
    setTimeout(() => router.back(), 800)
  }
  catch {
    // 错误提示由请求层统一处理
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <app-navbar :title="i18nText('sort.title')" back />
  <view v-if="!trip" class="sort-state">
    <wd-loading v-if="!failed" :text="i18nText('common.loading')" />
    <nc-empty
      v-else
      icon="no-wifi"
      :title="i18nText('errors.TRIP_NOT_FOUND')"
      :description="i18nText('sort.loadFailedDesc')"
      :action="i18nText('common.retry')"
      @action="load"
    />
  </view>
  <view v-else class="sort">
    <view class="sort__intro">
      <text class="sort__eyebrow">DRAG TO REORDER</text>
      <text class="sort__hint">{{ i18nText('sort.hint') }}</text>
    </view>
    <view v-for="(row, index) in rows" :key="row.key" class="sort__slot" :style="rowStyle(index)">
      <view v-if="row.kind === 'day'" class="sort__day">
        <view class="sort__day-mark" />
        <text class="sort__day-text">{{ row.title }}</text>
      </view>
      <view v-else class="sort__item" :class="{ 'sort__item--dragging': drag.from === index }">
        <text class="sort__time">{{ row.item.start_time }}</text>
        <text class="sort__title">{{ row.item.title }}</text>
        <view
          class="sort__handle"
          @touchstart.stop="start($event, index)"
          @touchmove.stop.prevent="move"
          @touchend.stop="end"
          @touchcancel.stop="end"
        >
          <wd-icon name="drag-dot-vertical" size="19px" />
        </view>
      </view>
    </view>
    <view class="sort__footer">
      <view class="sort__footer-inner">
        <nc-button variant="primary" size="large" block :loading="saving" :disabled="saved" @click="save">
          {{ i18nText('sort.save') }}
        </nc-button>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.sort-state {
  display: flex;
  justify-content: center;
  padding: 68px 20px 20px;
}

.sort {
  padding: 14px 20px calc(104px + env(safe-area-inset-bottom));

  &__intro { display: flex; flex-direction: column; gap: 4px; padding: 2px 2px 12px; }

  &__eyebrow {
    font-family: Inter, sans-serif;
    font-size: 9.5px;
    font-weight: 700;
    color: var(--nc-fog);
    letter-spacing: 0.14em;
  }

  &__hint { font-size: 12px; line-height: 1.6; color: var(--nc-fog); }

  &__slot { position: relative; height: 56px; }

  &__day {
    display: flex;
    gap: 8px;
    align-items: center;
    height: 56px;
    padding: 0 2px;
  }

  &__day-mark { flex: 0 0 3px; width: 3px; height: 15px; background: var(--nc-ink); border-radius: 2px; }

  &__day-text {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-family: 'Noto Serif SC', 'Songti SC', serif;
    font-size: 13.5px;
    font-weight: 700;
    color: var(--nc-ink);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__item {
    display: flex;
    gap: 10px;
    align-items: center;
    height: 50px;
    box-sizing: border-box;
    padding-left: 12px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(17, 17, 17, 0.05);

    &--dragging {
      z-index: 3;
      border-color: var(--nc-ink);
      box-shadow: 0 14px 32px rgba(17, 17, 17, 0.2);
    }
  }

  &__time {
    flex: 0 0 40px;
    font-family: Inter, sans-serif;
    font-size: 13px;
    font-weight: 700;
    color: var(--nc-ink);
    font-variant-numeric: tabular-nums;
  }

  &__title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-size: 13.5px;
    font-weight: 500;
    color: var(--nc-ink);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__handle {
    display: flex;
    flex: 0 0 44px;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 100%;
    color: var(--nc-fog);
    // H5 上阻止浏览器把手势当作滚动
    touch-action: none;
  }

  &__footer {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 8;
    display: flex;
    justify-content: center;
    padding: 14px 20px calc(12px + env(safe-area-inset-bottom));
    background: linear-gradient(to top, rgba(247, 247, 248, 0.98) 55%, rgba(247, 247, 248, 0));
    pointer-events: none;
  }

  &__footer-inner { width: 100%; max-width: 390px; pointer-events: auto; }
}
</style>
