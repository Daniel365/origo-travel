<script setup lang="ts">
import type { Trip } from '@/api/types'

defineProps<{ trip: Trip }>()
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
  <view class="panel budget">
    <view class="budget__card">
      <view class="budget__head">
        <text class="budget__eyebrow">{{ i18nText('trip.tabs.budget') }}</text>
        <text class="budget__title">{{ i18nText('budget.title') }}</text>
      </view>
      <view v-for="row in trip.budget.rows" :key="row.key" class="budget__row">
        <text class="budget__label">{{ i18nText(`budget.${row.key}`) }}</text>
        <text class="budget__amount">{{ formatCny(row.amount_cny) }}</text>
      </view>
      <view class="budget__row budget__row--total">
        <text>{{ i18nText('budget.total') }}</text>
        <text class="budget__total">{{ formatCny(trip.budget.total_cny) }}</text>
      </view>
      <text class="budget__note">{{ i18nText('budget.note') }}</text>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.budget {
  padding: 18px 20px 6px;

  &__card {
    padding: 16px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: 0 8px 22px rgba(17, 17, 17, 0.08);
  }

  &__head { display: flex; flex-direction: column; gap: 3px; padding-bottom: 12px; }

  &__eyebrow {
    font-size: 10px;
    font-weight: 600;
    color: var(--nc-fog);
    letter-spacing: 0.11em;
    text-transform: uppercase;
  }

  &__title {
    font-family: 'Noto Serif SC', 'Songti SC', serif;
    font-size: 19px;
    font-weight: 700;
    color: var(--nc-ink);
  }

  &__row {
    display: flex;
    gap: 12px;
    align-items: baseline;
    justify-content: space-between;
    padding: 11px 0;
    font-size: 13px;
    color: var(--nc-ink);
    border-top: 1px solid var(--nc-line);

    &--total { padding-top: 14px; font-size: 15px; font-weight: 600; border-top-color: var(--nc-ink); }
  }

  &__label { flex: 1; min-width: 0; color: var(--nc-fog); }

  &__amount {
    flex-shrink: 0;
    font-family: Inter, sans-serif;
    font-size: 13px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  &__total {
    flex-shrink: 0;
    font-family: Inter, sans-serif;
    font-size: 20px;
    font-weight: 700;
    color: var(--nc-ink);
    font-variant-numeric: tabular-nums;
  }

  &__note { display: block; padding-top: 12px; margin-top: 2px; font-size: 11px; line-height: 1.6; color: var(--nc-fog); border-top: 1px dashed var(--nc-line); }
}
</style>
