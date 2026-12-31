<script setup lang="ts">
const props = withDefaults(defineProps<{
  variant?: 'primary' | 'secondary' | 'ghost' | 'text' | 'danger'
  size?: 'small' | 'medium' | 'large'
  block?: boolean
  loading?: boolean
  disabled?: boolean
  icon?: string
  round?: boolean
}>(), {
  variant: 'primary',
  size: 'medium',
  block: false,
  loading: false,
  disabled: false,
  icon: '',
  round: true,
})

const emit = defineEmits<{ click: [] }>()

const buttonType = computed<'primary' | 'info'>(() => (props.variant === 'primary' ? 'primary' : 'info'))
const buttonVariant = computed<'base' | 'plain' | 'text'>(() => {
  if (props.variant === 'text') {
    return 'text'
  }
  return props.variant === 'primary' ? 'base' : 'plain'
})
const customClass = computed(() => [
  'nc-button',
  `nc-button--${props.variant}`,
  `nc-button--${props.size}`,
].join(' '))
</script>

<template>
  <wd-button
    :type="buttonType"
    :variant="buttonVariant"
    :size="size"
    :round="round"
    :block="block"
    :loading="loading"
    :disabled="disabled || loading"
    :icon="icon || undefined"
    :custom-class="customClass"
    @click="emit('click')"
  >
    <slot />
  </wd-button>
</template>
