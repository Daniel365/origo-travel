<script setup lang="ts">
withDefaults(defineProps<{
  modelValue: boolean
  title?: string
  eyebrow?: string
  description?: string
}>(), {
  title: '',
  eyebrow: '',
  description: '',
})

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

function close() {
  emit('update:modelValue', false)
}

function onVisibleChange(value: boolean) {
  emit('update:modelValue', value)
}
</script>

<template>
  <wd-popup
    :model-value="modelValue"
    position="bottom"
    :round="true"
    :safe-area-inset-bottom="true"
    @update:model-value="onVisibleChange"
  >
    <view class="nc-sheet">
      <view class="nc-sheet__grip" />
      <view class="nc-sheet__head">
        <view class="nc-sheet__titles">
          <text v-if="eyebrow" class="nc-sheet__eyebrow">{{ eyebrow }}</text>
          <text v-if="title" class="nc-sheet__title">{{ title }}</text>
          <text v-if="description" class="nc-sheet__desc">{{ description }}</text>
        </view>
        <view class="nc-sheet__close" @click="close">
          <wd-icon name="close" size="17px" />
        </view>
      </view>
      <slot />
    </view>
  </wd-popup>
</template>
