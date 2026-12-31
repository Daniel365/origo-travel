<script setup lang="ts">
import type { Trip } from '@/api/types'
import { riskText } from '../utils/risks'

const props = defineProps<{ trip: Trip }>()
const risks = computed(() => props.trip.risks.map(risk => ({ level: risk.level, text: riskText(risk, props.trip) })))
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
  <view class="risks" :class="{ 'risks--clear': !risks.length }">
    <template v-if="risks.length">
      <view class="risks__head">
        <text class="risks__eyebrow">{{ i18nText('risk.title') }}</text>
        <text class="risks__count">{{ risks.length }}</text>
      </view>
      <view v-for="risk in risks" :key="risk.text" class="risks__item" :class="`risks__item--${risk.level}`">
        <wd-icon :name="risk.level === 'error' ? 'exclamation-circle-fill' : 'info-circle'" size="14px" custom-class="risks__icon" />
        <text class="risks__text">{{ risk.text }}</text>
      </view>
    </template>
    <view v-else class="risks__clear-row">
      <wd-icon name="check-circle" size="15px" custom-class="risks__clear-icon" />
      <text>{{ i18nText('risk.allClear') }}</text>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.risks {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 14px 20px 0;

  &--clear { padding-top: 12px; }

  &__head { display: flex; gap: 6px; align-items: center; padding: 0 2px 2px; }

  &__eyebrow {
    font-size: 10.5px;
    font-weight: 600;
    color: var(--nc-fog);
    letter-spacing: 0.09em;
    text-transform: uppercase;
  }

  &__count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 17px;
    height: 17px;
    padding: 0 5px;
    font-family: Inter, sans-serif;
    font-size: 10px;
    font-weight: 600;
    color: var(--nc-fog);
    background: var(--nc-mist);
    border-radius: 999px;
  }

  &__item {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    padding: 9px 11px;
    font-size: 12px;
    line-height: 1.55;
    color: var(--nc-ink);
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;

    &--error,
    &--warn {
      color: var(--nc-warn);
      background: rgba(165, 65, 43, 0.06);
      border-color: rgba(165, 65, 43, 0.16);
    }
  }

  :deep(.risks__icon) { flex-shrink: 0; margin-top: 2px; }

  &__text { flex: 1; min-width: 0; }

  &__clear-row {
    display: flex;
    gap: 7px;
    align-items: center;
    padding: 0 2px;
    font-size: 11.5px;
    line-height: 1.5;
    color: var(--nc-fog);
  }

  :deep(.risks__clear-icon) { flex-shrink: 0; color: var(--nc-ink); }
}
</style>
