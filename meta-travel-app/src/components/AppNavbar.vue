<script setup lang="ts">
const props = withDefaults(defineProps<{
  title: string
  back?: boolean
}>(), {
  back: false,
})

const statusBarHeight = uni.getSystemInfoSync().statusBarHeight || 0
const totalHeight = statusBarHeight + 48

function goBack() {
  // H5 刷新或直接打开链接时没有上一页
  if (getCurrentPages().length > 1) {
    uni.navigateBack()
  }
  else {
    uni.switchTab({ url: '/pages/index/index' })
  }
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
  <view class="nc-nav" :style="{ paddingTop: `${statusBarHeight}px` }">
    <view class="nc-nav__bar">
      <view v-if="props.back" class="nc-nav__side" @click="goBack">
        <view class="nc-nav__back">
          <wd-icon name="arrow-left" size="19px" />
        </view>
      </view>
      <view v-else class="nc-nav__side" />
      <text class="nc-nav__title">{{ title }}</text>
      <view class="nc-nav__side" />
    </view>
  </view>
  <view class="nc-nav__placeholder" :style="{ height: `${totalHeight}px` }" />
</template>

<style lang="scss" scoped>
.nc-nav {
  position: fixed;
  top: 0;
  right: 0;
  left: 0;
  z-index: 8;
  background: rgba(247, 247, 248, 0.94);
  border-bottom: 1px solid rgba(229, 229, 232, 0.72);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);

  &__bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 48px;
    padding: 0 12px;
  }

  &__side {
    display: flex;
    align-items: center;
    width: 48px;
    height: 44px;
  }

  &__back {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    color: var(--nc-ink);
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 50%;
    box-shadow: 0 4px 12px rgba(17, 17, 17, 0.06);
  }

  &__title {
    flex: 1;
    overflow: hidden;
    font-family: var(--nc-font-serif);
    font-size: 18px;
    font-weight: 700;
    line-height: 24px;
    color: var(--nc-ink);
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
</style>
