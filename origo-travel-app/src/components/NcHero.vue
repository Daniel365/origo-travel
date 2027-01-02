<script setup lang="ts">
const props = withDefaults(defineProps<{
  title: string
  subtitle?: string
  eyebrow?: string
  ghost?: string
  media?: string
  size?: 'home' | 'page' | 'detail'
  back?: boolean
  rightIcon?: string
  rightBadge?: string
  brand?: boolean
  tagline?: boolean
}>(), {
  subtitle: '',
  eyebrow: '',
  ghost: '',
  media: '/static/nocturne/hill.jpg',
  size: 'page',
  back: false,
  rightIcon: '',
  rightBadge: '',
  brand: true,
  tagline: true,
})

const emit = defineEmits<{ right: [], back: [] }>()

const statusBarHeight = uni.getSystemInfoSync().statusBarHeight || 0
const topPadding = `${Math.max(statusBarHeight, 10) + 8}px`

const showBrand = computed(() => props.brand && !props.back)
</script>

<template>
  <view class="nc-hero" :class="`nc-hero--${size}`">
    <image class="nc-hero__photo" :src="media" mode="aspectFill" />
    <view class="nc-hero__shade" />
    <view class="nc-hero__glow nc-hero__glow--warm" />
    <view class="nc-hero__glow nc-hero__glow--cool" />
    <view class="nc-hero__ring nc-hero__ring--one" />
    <view class="nc-hero__ring nc-hero__ring--two" />
    <text v-if="ghost" class="nc-hero__ghost">{{ ghost }}</text>

    <view class="nc-hero__content" :style="{ paddingTop: topPadding }">
      <view class="nc-hero__bar">
        <view v-if="back" class="nc-hero__round" @click="emit('back')">
          <wd-icon name="arrow-left" size="20px" />
        </view>
        <nc-brand v-else-if="showBrand" :tagline="tagline" dark />
        <view class="nc-hero__spacer" />
        <view v-if="rightIcon" class="nc-hero__round nc-hero__round--action" @click="emit('right')">
          <wd-icon :name="rightIcon" size="19px" />
          <view v-if="rightBadge" class="nc-hero__badge">{{ rightBadge }}</view>
        </view>
      </view>

      <view class="nc-hero__titles">
        <text v-if="eyebrow" class="nc-hero__eyebrow">{{ eyebrow }}</text>
        <text class="nc-hero__title">{{ title }}</text>
        <text v-if="subtitle" class="nc-hero__subtitle">{{ subtitle }}</text>
      </view>

      <slot />
    </view>
  </view>
</template>

<style lang="scss" scoped>
.nc-hero {
  position: relative;
  min-height: 292px;
  overflow: hidden;
  color: #fff;
  background: var(--nc-abyss);
  border-radius: 0 0 34px 34px;

  &--home { min-height: 392px; padding-bottom: 56px; }
  &--page { min-height: 292px; padding-bottom: 76px; }
  &--detail { min-height: 352px; padding-bottom: 58px; }

  &__photo {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    animation: nc-drift 20s ease-in-out infinite alternate;
  }

  &__shade {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(180deg, rgba(8, 8, 10, 0.46) 0%, rgba(8, 8, 10, 0.14) 34%, rgba(8, 8, 10, 0.78) 100%),
      linear-gradient(90deg, rgba(8, 8, 10, 0.34) 0%, rgba(8, 8, 10, 0) 68%);
  }

  &--home &__shade {
    background:
      linear-gradient(180deg, rgba(8, 8, 10, 0.66) 0%, rgba(8, 8, 10, 0.50) 38%, rgba(10, 10, 12, 0.94) 100%),
      linear-gradient(90deg, rgba(8, 8, 10, 0.62) 0%, rgba(8, 8, 10, 0.08) 72%);
  }

  &--detail &__shade {
    background:
      linear-gradient(180deg, rgba(8, 8, 10, 0.34) 0%, rgba(8, 8, 10, 0.10) 32%, rgba(8, 8, 10, 0.80) 100%),
      linear-gradient(90deg, rgba(8, 8, 10, 0.46) 0%, rgba(8, 8, 10, 0) 72%);
  }

  &__glow {
    position: absolute;
    border-radius: 50%;
    filter: blur(68px);
    pointer-events: none;
    animation: nc-drift 16s ease-in-out infinite alternate;

    &--warm {
      top: 54px;
      right: -36px;
      width: 220px;
      height: 220px;
      background: rgba(255, 155, 111, 0.44);
    }

    &--cool {
      bottom: -72px;
      left: -46px;
      width: 260px;
      height: 260px;
      background: rgba(63, 196, 224, 0.36);
      animation-delay: -6s;
    }
  }

  &__ring {
    position: absolute;
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: 50%;
    pointer-events: none;

    &--one {
      top: 88px;
      left: -122px;
      width: 320px;
      height: 320px;
    }

    &--two {
      top: 126px;
      left: -64px;
      width: 170px;
      height: 170px;
      border-color: rgba(255, 255, 255, 0.11);
    }
  }

  &__ghost {
    position: absolute;
    top: 88px;
    right: -4px;
    z-index: 1;
    font-family: var(--nc-font-italic);
    font-size: 108px;
    font-style: italic;
    font-weight: 400;
    line-height: 1;
    color: rgba(255, 255, 255, 0.16);
    letter-spacing: -4px;
    pointer-events: none;
  }

  &__content {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    min-height: inherit;
    padding-right: 20px;
    padding-left: 20px;
  }

  &__bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 44px;
  }

  &__spacer { flex: 1; }

  &__round {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    color: #fff;
    background: rgba(255, 255, 255, 0.12);
    border: 1px solid rgba(255, 255, 255, 0.26);
    border-radius: 50%;
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
  }

  &__round--action { position: relative; }

  &__badge {
    position: absolute;
    top: -4px;
    right: -4px;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    font-size: 10px;
    font-weight: 700;
    line-height: 1;
    color: #fff;
    background: var(--nc-warn);
    border: 2px solid rgba(255, 255, 255, 0.9);
    border-radius: 999px;
  }

  &__titles {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    margin-top: 28px;
  }

  &__eyebrow {
    margin-bottom: 8px;
    font-family: var(--nc-font-num);
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 1.8px;
    color: rgba(255, 255, 255, 0.68);
    text-transform: uppercase;
  }

  &__title {
    max-width: 310px;
    font-family: var(--nc-font-serif);
    font-size: 48px;
    font-weight: 700;
    line-height: 1.16;
    color: #fff;
    letter-spacing: 0.4px;
    white-space: pre-line;
    text-shadow: 0 2px 18px rgba(0, 0, 0, 0.22);
  }

  &--home &__titles { padding-right: 112px; margin-top: 24px; }
  &--home &__title { max-width: none; font-size: 39px; line-height: 1.18; }
  &--detail &__title { max-width: 318px; font-size: 36px; line-height: 1.22; }
  &--detail &__titles { margin-top: 22px; }

  &__subtitle {
    max-width: 300px;
    margin-top: 12px;
    font-size: 13px;
    line-height: 1.55;
    color: rgba(255, 255, 255, 0.72);
  }
}
</style>
