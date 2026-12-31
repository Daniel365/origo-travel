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
  <view class="panel visa">
    <view class="visa__card">
      <view class="visa__head">
        <text class="visa__eyebrow">01 · ENTRY</text>
        <text class="visa__title">{{ i18nText('visa.materials') }}</text>
      </view>
      <view v-for="row in trip.kb.visa" :key="row.label" class="visa__row">
        <text class="visa__label">{{ row.label }}</text>
        <text class="visa__value">{{ row.value }}</text>
      </view>
    </view>

    <view class="visa__card">
      <view class="visa__head">
        <text class="visa__eyebrow">02 · ARRIVAL</text>
        <text class="visa__title">{{ i18nText('visa.landing') }}</text>
      </view>
      <view v-for="(step, i) in trip.kb.landing" :key="step" class="visa__step">
        <text class="visa__index">{{ i + 1 }}</text>
        <text class="visa__step-text">{{ step }}</text>
      </view>
    </view>

    <view class="visa__card">
      <view class="visa__head">
        <text class="visa__eyebrow">03 · NOTES</text>
        <text class="visa__title">{{ i18nText('visa.tips') }}</text>
      </view>
      <view v-for="row in trip.kb.tips" :key="row.label" class="visa__row">
        <text class="visa__label">{{ row.label }}</text>
        <text class="visa__value">{{ row.value }}</text>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.visa {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 20px 6px;

  &__card {
    padding: 16px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: 0 8px 22px rgba(17, 17, 17, 0.07);
  }

  &__head { display: flex; flex-direction: column; gap: 3px; padding-bottom: 10px; }

  &__eyebrow {
    font-family: Inter, sans-serif;
    font-size: 9.5px;
    font-weight: 600;
    color: var(--nc-fog);
    letter-spacing: 0.14em;
  }

  &__title {
    font-family: 'Noto Serif SC', 'Songti SC', serif;
    font-size: 18px;
    font-weight: 700;
    line-height: 1.35;
    color: var(--nc-ink);
  }

  &__row {
    display: flex;
    gap: 14px;
    padding: 11px 0;
    border-top: 1px solid var(--nc-line);
  }

  &__label {
    flex: 0 0 86px;
    font-size: 11.5px;
    line-height: 1.65;
    color: var(--nc-fog);
  }

  &__value {
    flex: 1;
    min-width: 0;
    font-size: 12.5px;
    line-height: 1.65;
    color: var(--nc-ink);
  }

  &__step {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    padding: 10px 0;
    border-top: 1px solid var(--nc-line);
  }

  &__index {
    display: flex;
    flex: 0 0 24px;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    margin-top: 1px;
    font-family: Inter, sans-serif;
    font-size: 11px;
    font-weight: 700;
    color: #fff;
    background: var(--nc-ink);
    border-radius: 50%;
  }

  &__step-text {
    flex: 1;
    min-width: 0;
    font-size: 12.5px;
    line-height: 1.65;
    color: var(--nc-ink);
  }
}
</style>
