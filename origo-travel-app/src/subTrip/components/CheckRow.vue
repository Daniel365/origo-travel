<script setup lang="ts">
defineProps<{ checked: boolean, label: string }>()
const emit = defineEmits<{ toggle: [] }>()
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
  <view class="check-row" :class="{ 'check-row--done': checked }" @click="emit('toggle')">
    <view class="check-row__box">
      <wd-icon v-if="checked" name="check" size="13px" custom-class="check-row__tick" />
    </view>
    <text class="check-row__label">
      {{ label }}
    </text>
  </view>
</template>

<style lang="scss" scoped>
.check-row {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  min-height: 44px;
  padding: 11px 0;
  box-sizing: border-box;
  color: var(--nc-ink);

  &__box {
    display: flex;
    flex: 0 0 20px;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    margin-top: 1px;
    border: 1.5px solid #C6C6CC;
    border-radius: 50%;
    transition: background-color 0.18s ease, border-color 0.18s ease;
  }

  &__label { flex: 1; min-width: 0; font-size: 13.5px; line-height: 22px; }

  :deep(.check-row__tick) { color: #fff; }

  &--done {
    .check-row__box { background: var(--nc-ink); border-color: var(--nc-ink); }
    .check-row__label { color: #8E8E93; text-decoration: line-through; text-decoration-color: #C6C6CC; }
  }
}
</style>
