<script setup lang="ts">
import type { Trip } from '@/api/types'

const props = defineProps<{ trip: Trip }>()

/** 连续同城的天合并为一段：示意动线（代替需要地图密钥的地图） */
const legs = computed(() => {
  const list: { city: string, from: number, to: number }[] = []
  props.trip.days.forEach((day, index) => {
    const last = list[list.length - 1]
    if (last?.city === day.city) {
      last.to = index + 1
    }
    else {
      list.push({ city: day.city, from: index + 1, to: index + 1 })
    }
  })
  return list
})

const tags = computed(() => [
  i18nText(`group.${props.trip.prefs.group}`),
  i18nText(`pace.${props.trip.prefs.pace}`),
  i18nText(`level.${props.trip.prefs.level}`),
])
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
  <view class="summary">
    <view class="summary__top">
      <view class="summary__when">
        <text class="summary__eyebrow">
          {{ trip.destination.name }} · {{ i18nText('common.dayCount', { n: trip.days.length }) }}
        </text>
        <text class="summary__dates">
          {{ tripDateRange(trip.start_date, trip.days.length) }}
        </text>
      </view>
      <view class="summary__status">
        <view class="summary__dot" />
        <text>{{ tripStatusText(trip.start_date, trip.days.length) }}</text>
      </view>
    </view>

    <view class="summary__meta">
      <view class="summary__tags">
        <text v-if="trip.parsed.wedding" class="summary__tag summary__tag--ink">
          {{ i18nText('trip.wedding') }}
        </text>
        <text v-for="tag in tags" :key="tag" class="summary__tag">
          {{ tag }}
        </text>
      </view>
      <view class="summary__budget">
        <text class="summary__budget-label">
          {{ i18nText('trip.budgetPerPerson') }}
        </text>
        <text class="summary__budget-value">
          {{ formatCny(trip.budget.total_cny) }}
        </text>
      </view>
    </view>

    <view class="summary__legs">
      <template v-for="(leg, index) in legs" :key="leg.city + leg.from">
        <view class="summary__leg">
          <text class="summary__leg-city">
            {{ leg.city }}
          </text>
          <text class="summary__leg-days">
            {{ i18nText('common.dayCount', { n: leg.to - leg.from + 1 }) }}
          </text>
        </view>
        <wd-icon v-if="index < legs.length - 1" name="arrow-right" size="11px" custom-class="summary__arrow" />
      </template>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.summary {
  padding: 16px;
  margin: 0 20px;
  background: #fff;
  border: 1px solid var(--nc-line);
  border-radius: 8px;
  box-shadow: 0 12px 28px rgba(17, 17, 17, 0.14);

  &__top { display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }

  &__when { display: flex; flex-direction: column; min-width: 0; }

  &__eyebrow {
    font-size: 10.5px;
    font-weight: 600;
    color: var(--nc-fog);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  &__dates {
    margin-top: 4px;
    font-family: 'Noto Serif SC', 'Songti SC', serif;
    font-size: 20px;
    font-weight: 700;
    line-height: 1.3;
    color: var(--nc-ink);
  }

  &__status {
    display: flex;
    flex: 0 0 auto;
    gap: 6px;
    align-items: center;
    height: 24px;
    padding: 0 10px;
    font-size: 11px;
    font-weight: 600;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border-radius: 999px;
  }

  &__dot { width: 6px; height: 6px; background: var(--nc-ink); border-radius: 50%; }

  &__meta {
    display: flex;
    gap: 12px;
    align-items: flex-end;
    justify-content: space-between;
    padding-top: 12px;
    margin-top: 12px;
    border-top: 1px solid var(--nc-line);
  }

  &__tags { display: flex; flex: 1; flex-wrap: wrap; gap: 5px; min-width: 0; }

  &__tag {
    display: inline-flex;
    align-items: center;
    height: 21px;
    padding: 0 8px;
    font-size: 10.5px;
    font-weight: 500;
    color: var(--nc-fog);
    background: var(--nc-mist);
    border-radius: 999px;

    &--ink { font-weight: 600; color: #fff; background: var(--nc-ink); }
  }

  &__budget { display: flex; flex: 0 0 auto; flex-direction: column; align-items: flex-end; }

  &__budget-label { font-size: 10px; color: var(--nc-fog); }

  &__budget-value {
    margin-top: 1px;
    font-family: Inter, 'PingFang SC', sans-serif;
    font-size: 17px;
    font-weight: 700;
    color: var(--nc-ink);
    font-variant-numeric: tabular-nums;
  }

  &__legs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    padding-top: 10px;
    margin-top: 12px;
    border-top: 1px dashed var(--nc-line);
  }

  &__leg { display: flex; gap: 5px; align-items: baseline; }

  &__leg-city { font-size: 12px; font-weight: 600; color: var(--nc-ink); }

  &__leg-days { font-size: 10.5px; color: var(--nc-fog); }

  :deep(.summary__arrow) { color: #B9B9BF; }
}
</style>
