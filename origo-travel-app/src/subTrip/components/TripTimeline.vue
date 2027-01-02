<script setup lang="ts">
import type { Trip, TripItem } from '@/api/types'
import { checkKey } from '../composables/useTripDetail'
import { riskText } from '../utils/risks'

const props = defineProps<{ trip: Trip }>()
const emit = defineEmits<{ toggle: [key: string], remove: [item: TripItem] }>()

/** 按条目归集闭馆 / 超时提示 */
const warnings = computed(() => {
  const map: Record<string, string[]> = {}
  props.trip.risks.forEach((risk) => {
    if (risk.item_id) {
      (map[risk.item_id] ||= []).push(riskText(risk, props.trip))
    }
  })
  return map
})

const days = computed(() => props.trip.days.map((day, index) => {
  const date = addDays(parseDate(props.trip.start_date), index)
  return { ...day, number: index + 1, dateText: `${monthDay(date)} ${weekdayName(date)}` }
}))

function isChecked(id: string) {
  return !!props.trip.checklist[checkKey('item', id)]
}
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
  <view class="timeline">
    <view v-for="day in days" :key="day.index" class="day">
      <view class="day__head">
        <view class="day__headline">
          <text class="day__index">DAY {{ String(day.number).padStart(2, '0') }}</text>
          <text class="day__city">{{ day.city }}</text>
        </view>
        <text class="day__date">{{ day.dateText }}</text>
      </view>

      <view class="day__title-row">
        <text class="day__title">{{ day.title }}</text>
        <text v-if="day.ceremony" class="day__ceremony">{{ i18nText('trip.ceremonyDay') }}</text>
      </view>

      <view v-if="day.remind" class="day__remind">
        <text class="day__remind-label">{{ i18nText('trip.remind') }}</text>
        <text class="day__remind-text">{{ day.remind }}</text>
      </view>

      <view class="day__card">
        <view
          v-for="(item, i) in day.items"
          :key="item.id"
          class="slot"
          :class="{ 'slot--done': isChecked(item.id), 'slot--bad': warnings[item.id]?.length }"
        >
          <text class="slot__time">{{ item.start_time }}</text>
          <view class="slot__body">
            <view class="slot__head">
              <text class="slot__type">{{ i18nText(`itemType.${item.type}`) }}</text>
              <text v-if="item.cost_cny" class="slot__cost">{{ formatCny(item.cost_cny) }}</text>
            </view>
            <text class="slot__title">{{ item.title }}</text>
            <text v-if="item.note" class="slot__note">{{ item.note }}</text>
            <view v-for="text in warnings[item.id]" :key="text" class="slot__warn">
              <wd-icon name="exclamation-circle-fill" size="13px" custom-class="slot__warn-icon" />
              <text>{{ text }}</text>
            </view>
            <view class="slot__foot">
              <text class="slot__stay">{{ i18nText('trip.stay', { n: item.duration_min }) }}</text>
              <view class="slot__actions">
                <view
                  class="slot__action"
                  :class="{ 'slot__action--on': isChecked(item.id) }"
                  @click="emit('toggle', checkKey('item', item.id))"
                >
                  <wd-icon :name="isChecked(item.id) ? 'check-circle-fill' : 'check-circle'" size="14px" />
                  <text>{{ i18nText(isChecked(item.id) ? 'trip.verified' : 'trip.verify') }}</text>
                </view>
                <view class="slot__action" @click="emit('remove', item)">
                  <wd-icon name="delete" size="14px" />
                  <text>{{ i18nText('common.delete') }}</text>
                </view>
              </view>
            </view>
            <text v-if="i < day.items.length - 1 && item.transit.mode !== 'none' && item.transit.minutes > 0" class="slot__transit">
              {{ i18nText('trip.transit', { mode: i18nText(`transit.${item.transit.mode}`), n: item.transit.minutes }) }}
            </text>
          </view>
        </view>
      </view>

      <view v-if="day.plan_b" class="day__planb">
        <text class="day__planb-label">{{ i18nText('trip.planB') }}</text>
        <text class="day__planb-text">{{ day.plan_b }}</text>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.timeline {
  display: flex;
  flex-direction: column;
  gap: 26px;
  padding: 18px 20px 4px;
}

.day {
  &__head { display: flex; gap: 10px; align-items: baseline; justify-content: space-between; }

  &__headline { display: flex; gap: 8px; align-items: baseline; min-width: 0; }

  &__index {
    font-family: Inter, sans-serif;
    font-size: 10px;
    font-weight: 700;
    color: var(--nc-fog);
    letter-spacing: 0.13em;
  }

  &__city {
    font-family: 'Noto Serif SC', 'Songti SC', serif;
    font-size: 21px;
    font-weight: 700;
    line-height: 1.25;
    color: var(--nc-ink);
  }

  &__date { flex-shrink: 0; font-size: 11px; color: var(--nc-fog); }

  &__title-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 5px; }

  &__title { font-size: 16px; font-weight: 600; line-height: 1.4; color: var(--nc-ink); }

  &__ceremony {
    display: inline-flex;
    align-items: center;
    height: 21px;
    padding: 0 9px;
    font-size: 10.5px;
    font-weight: 600;
    color: #fff;
    background: var(--nc-ink);
    border-radius: 999px;
  }

  &__remind,
  &__planb {
    display: flex;
    gap: 8px;
    padding: 9px 11px;
    margin-top: 10px;
    font-size: 11.5px;
    line-height: 1.55;
    border-radius: 8px;
  }

  &__remind { color: var(--nc-ink); background: #fff; border: 1px solid var(--nc-line); }

  &__planb {
    color: var(--nc-warn);
    background: rgba(165, 65, 43, 0.06);
    border: 1px solid rgba(165, 65, 43, 0.14);
  }

  &__remind-label,
  &__planb-label { flex-shrink: 0; font-weight: 600; }

  &__remind-text,
  &__planb-text { flex: 1; min-width: 0; }

  &__card {
    margin-top: 12px;
    overflow: hidden;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: 0 8px 22px rgba(17, 17, 17, 0.08);
  }
}

.slot {
  display: flex;
  gap: 12px;
  padding: 14px;

  & + & { border-top: 1px solid var(--nc-line); }

  &--bad { background: rgba(165, 65, 43, 0.04); }

  &--done {
    .slot__title { color: #8E8E93; }
    .slot__type { color: #8E8E93; }
  }

  &__time {
    flex: 0 0 42px;
    padding-top: 1px;
    font-family: Inter, sans-serif;
    font-size: 14px;
    font-weight: 700;
    line-height: 20px;
    color: var(--nc-ink);
    font-variant-numeric: tabular-nums;
  }

  &__body { flex: 1; min-width: 0; }

  &__head { display: flex; gap: 8px; align-items: center; justify-content: space-between; }

  &__type {
    display: inline-flex;
    align-items: center;
    height: 19px;
    padding: 0 7px;
    font-size: 10px;
    font-weight: 600;
    color: var(--nc-fog);
    letter-spacing: 0.04em;
    background: var(--nc-mist);
    border-radius: 999px;
  }

  &__cost {
    font-family: Inter, sans-serif;
    font-size: 11px;
    font-weight: 600;
    color: var(--nc-fog);
    font-variant-numeric: tabular-nums;
  }

  &__title { display: block; margin-top: 5px; font-size: 15px; font-weight: 600; line-height: 1.45; color: var(--nc-ink); }

  &__note { display: block; margin-top: 3px; font-size: 12px; line-height: 1.6; color: var(--nc-fog); }

  &__warn {
    display: flex;
    gap: 6px;
    align-items: flex-start;
    margin-top: 6px;
    font-size: 11.5px;
    line-height: 1.55;
    color: var(--nc-warn);
  }

  :deep(.slot__warn-icon) { flex-shrink: 0; margin-top: 2px; }

  &__foot { display: flex; gap: 8px; align-items: center; justify-content: space-between; margin-top: 10px; }

  &__stay { flex-shrink: 0; font-size: 10.5px; color: var(--nc-fog); }

  &__actions { display: flex; gap: 10px; align-items: center; }

  &__action {
    display: flex;
    gap: 4px;
    align-items: center;
    min-height: 32px;
    padding: 0 2px;
    font-size: 11px;
    color: var(--nc-fog);

    &--on { font-weight: 600; color: var(--nc-ink); }
  }

  &__transit {
    display: block;
    padding-top: 8px;
    margin-top: 9px;
    font-size: 10.5px;
    line-height: 1.5;
    color: var(--nc-fog);
    border-top: 1px dashed var(--nc-line);
  }
}
</style>
