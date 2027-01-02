<script setup lang="ts">
import type { Trip } from '@/api/types'
import { checkKey } from '../composables/useTripDetail'
import CheckRow from './CheckRow.vue'

const props = defineProps<{ trip: Trip }>()
const emit = defineEmits<{ toggle: [key: string] }>()

const groups = computed(() => {
  const left = daysFromToday(props.trip.start_date)
  return props.trip.kb.countdown.map((group) => {
    const items = group.items.map((item) => {
      const key = checkKey('cd', group.before, item.text)
      return { key, text: item.text, checked: !!props.trip.checklist[key] }
    })
    return {
      before: group.before,
      due: monthDay(addDays(parseDate(props.trip.start_date), -group.before)),
      overdue: left < group.before && items.some(item => !item.checked),
      items,
    }
  })
})

const progress = computed(() => {
  const items = groups.value.flatMap(group => group.items)
  const done = items.filter(item => item.checked).length
  return { done, total: items.length, percentage: items.length ? Math.round((done / items.length) * 100) : 0 }
})
</script>

<script lang="ts">
export default {
  options: {
    virtualHost: true,
    addGlobalClass: true,
    styleIsolation: 'shared',
  },
}
</script>

<template>
  <view class="panel countdown">
    <view class="countdown__hero">
      <view class="countdown__top">
        <text class="countdown__status">{{ tripStatusText(trip.start_date, trip.days.length) }}</text>
        <text class="countdown__percent">{{ progress.percentage }}%</text>
      </view>
      <text class="countdown__progress">
        {{ i18nText('countdown.progress', { done: progress.done, total: progress.total }) }}
      </text>
      <view class="countdown__bar">
        <view class="countdown__fill" :style="{ width: `${progress.percentage}%` }" />
      </view>
    </view>

    <view v-for="group in groups" :key="group.before" class="countdown__group">
      <view class="countdown__head" :class="{ 'countdown__head--overdue': group.overdue }">
        <view class="countdown__when">
          <text class="countdown__before">{{ i18nText('countdown.before', { n: group.before }) }}</text>
          <text class="countdown__due">{{ i18nText('countdown.due', { date: group.due }) }}</text>
        </view>
        <text v-if="group.overdue" class="countdown__badge">{{ i18nText('countdown.overdue') }}</text>
      </view>
      <view class="countdown__card">
        <check-row
          v-for="item in group.items"
          :key="item.key"
          :checked="item.checked"
          :label="item.text"
          @toggle="emit('toggle', item.key)"
        />
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 18px 20px 6px;
}

.countdown {
  &__hero {
    padding: 16px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: 0 8px 22px rgba(17, 17, 17, 0.08);
  }

  &__top { display: flex; gap: 10px; align-items: baseline; justify-content: space-between; }

  &__status {
    font-family: 'Noto Serif SC', 'Songti SC', serif;
    font-size: 20px;
    font-weight: 700;
    line-height: 1.35;
    color: var(--nc-ink);
  }

  &__percent {
    font-family: Inter, sans-serif;
    font-size: 15px;
    font-weight: 700;
    color: var(--nc-ink);
    font-variant-numeric: tabular-nums;
  }

  &__progress { display: block; margin-top: 4px; font-size: 11.5px; color: var(--nc-fog); }

  &__bar { height: 6px; margin-top: 12px; overflow: hidden; background: var(--nc-mist); border-radius: 999px; }

  &__fill {
    height: 100%;
    background: linear-gradient(90deg, #FF7A59 0%, #FFB36B 100%);
    border-radius: 999px;
    transition: width 0.35s ease;
  }

  &__group { display: flex; flex-direction: column; gap: 9px; }

  &__head { display: flex; gap: 10px; align-items: center; justify-content: space-between; padding: 0 2px; }

  &__when { display: flex; gap: 8px; align-items: baseline; min-width: 0; }

  &__before { font-size: 15px; font-weight: 600; color: var(--nc-ink); }

  &__due { font-size: 11px; color: var(--nc-fog); }

  &--overdue {
    .countdown__before,
    .countdown__due { color: var(--nc-warn); }
    .countdown__before { font-weight: 600; }
  }

  &__badge {
    flex-shrink: 0;
    padding: 3px 8px;
    font-size: 10px;
    font-weight: 600;
    color: var(--nc-warn);
    background: rgba(165, 65, 43, 0.08);
    border-radius: 999px;
  }

  &__card {
    padding: 2px 14px;
    overflow: hidden;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: 0 8px 22px rgba(17, 17, 17, 0.07);

    :deep(.check-row + .check-row) { border-top: 1px solid var(--nc-line); }
  }
}
</style>
