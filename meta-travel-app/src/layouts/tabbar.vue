<script lang="ts" setup>
const router = useRouter()
const route = useRoute()
const { tabbarList, active } = useTabbar()

const activeIndex = computed(() => {
  const index = tabbarList.findIndex(item => item.name === active.value)
  return index < 0 ? 0 : index
})

const pillStyle = computed(() => `transform: translateX(${activeIndex.value * 100}%);`)

function handleChange(name: string) {
  if (active.value === name) {
    return
  }
  active.value = name
  router.pushTab({ name })
}

onShow(() => {
  // #ifdef APP
  uni.hideTabBar()
  // #endif
  nextTick(() => {
    if (route.name) {
      active.value = String(route.name)
    }
  })
})
</script>

<script lang="ts">
export default {
  options: {
    addGlobalClass: true,
    virtualHost: true,
    styleIsolation: 'shared',
  },
}
</script>

<template>
  <slot />
  <view class="nc-dock-wrap">
    <view class="nc-dock">
      <view class="nc-dock__pill" :style="pillStyle" />
      <view
        v-for="item in tabbarList"
        :key="item.name"
        class="nc-dock__item"
        :class="{ 'nc-dock__item--active': active === item.name }"
        @click="handleChange(item.name)"
      >
        <wd-icon :name="item.icon" size="20px" />
        <text class="nc-dock__label">{{ i18nText(`tabbar.${item.titleKey}`) }}</text>
      </view>
    </view>
  </view>
</template>
