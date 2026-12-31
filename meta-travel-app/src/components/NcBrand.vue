<script setup lang="ts">
withDefaults(defineProps<{
  tagline?: boolean
  dark?: boolean
}>(), {
  tagline: true,
  dark: false,
})
</script>

<template>
  <view class="nc-brand" :class="{ 'nc-brand--dark': dark }">
    <view class="nc-brand__word-wrap">
      <text class="nc-brand__word">TravelJ<text class="nc-brand__dot">.</text></text>
      <view class="nc-brand__smile" />
    </view>
    <text v-if="tagline" class="nc-brand__tagline">The art of wandering</text>
  </view>
</template>

<style lang="scss" scoped>
.nc-brand {
  display: flex;
  gap: 14px;
  align-items: center;
  color: var(--nc-ink);

  &--dark { color: #fff; }

  &__word-wrap {
    position: relative;
    display: inline-flex;
    flex-direction: column;
    align-items: flex-start;
  }

  &__word {
    font-family: var(--nc-font-num);
    font-size: 21px;
    font-weight: 700;
    line-height: 1;
    letter-spacing: -0.6px;
    color: currentColor;
  }

  &__dot { color: currentColor; }

  &__smile {
    width: 18px;
    height: 5px;
    margin-top: 3px;
    margin-left: 1px;
    border-bottom: 2px solid currentColor;
    border-radius: 0 0 50% 50%;
    opacity: 0.9;
  }

  &__tagline {
    padding-top: 2px;
    font-family: var(--nc-font-italic);
    font-size: 12px;
    font-style: italic;
    line-height: 1.2;
    color: currentColor;
    opacity: 0.64;
  }
}
</style>
