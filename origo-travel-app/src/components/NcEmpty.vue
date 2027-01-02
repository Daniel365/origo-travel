<script setup lang="ts">
withDefaults(defineProps<{
  title: string
  description?: string
  icon?: string
  action?: string
  secondary?: string
  dark?: boolean
}>(), {
  description: '',
  icon: 'compass',
  action: '',
  secondary: '',
  dark: false,
})

const emit = defineEmits<{ action: [], secondary: [] }>()
</script>

<template>
  <view class="nc-empty" :class="{ 'nc-empty--dark': dark }">
    <view class="nc-empty__icon">
      <wd-icon :name="icon" size="26px" />
    </view>
    <text class="nc-empty__title">{{ title }}</text>
    <text v-if="description" class="nc-empty__desc">{{ description }}</text>
    <view v-if="action" class="nc-empty__action">
      <nc-button :variant="dark ? 'ghost' : 'primary'" block @click="emit('action')">
        {{ action }}
      </nc-button>
    </view>
    <view v-if="secondary" class="nc-empty__secondary">
      <nc-button variant="text" size="small" @click="emit('secondary')">
        {{ secondary }}
      </nc-button>
    </view>
  </view>
</template>
