<script setup lang="ts">
import type { Trip } from '@/api/types'
import { checkKey } from '../composables/useTripDetail'
import CheckRow from './CheckRow.vue'

const props = defineProps<{ trip: Trip }>()
const emit = defineEmits<{ toggle: [key: string] }>()

const groups = computed(() => props.trip.kb.packing.map(group => ({
  code: group.code,
  label: group.label,
  warn: group.warn,
  items: group.items.map((text) => {
    const key = checkKey('pk', group.code, text)
    return { key, text, checked: !!props.trip.checklist[key] }
  }),
})))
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
  <view class="panel packing">
    <view v-for="group in groups" :key="group.code" class="packing__card">
      <view class="packing__head">
        <text class="packing__title">{{ group.label }}</text>
        <text class="packing__count">
          {{ group.items.filter(item => item.checked).length }}<text class="packing__slash">/</text>{{ group.items.length }}
        </text>
      </view>
      <check-row
        v-for="item in group.items"
        :key="item.key"
        :checked="item.checked"
        :label="item.text"
        @toggle="emit('toggle', item.key)"
      />
      <view v-if="group.warn" class="packing__warn">
        <wd-icon name="info-circle" size="14px" custom-class="packing__warn-icon" />
        <text>{{ i18nText('packing.customs', { text: group.warn }) }}</text>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 18px 20px 6px;
}

.packing {
  &__card {
    padding: 2px 14px 14px;
    overflow: hidden;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: 0 8px 22px rgba(17, 17, 17, 0.07);
  }

  &__head {
    display: flex;
    gap: 10px;
    align-items: baseline;
    justify-content: space-between;
    padding: 14px 0 6px;
  }

  &__title {
    font-family: 'Noto Serif SC', 'Songti SC', serif;
    font-size: 16px;
    font-weight: 700;
    color: var(--nc-ink);
  }

  &__count {
    flex-shrink: 0;
    font-family: Inter, sans-serif;
    font-size: 12px;
    font-weight: 600;
    color: var(--nc-ink);
    font-variant-numeric: tabular-nums;
  }

  &__slash { margin: 0 1px; font-weight: 400; color: #B0B0B5; }

  &__warn {
    display: flex;
    gap: 7px;
    align-items: flex-start;
    padding: 10px 11px;
    margin-top: 6px;
    font-size: 12px;
    line-height: 1.55;
    color: var(--nc-warn);
    background: rgba(165, 65, 43, 0.07);
    border-radius: 8px;
  }

  :deep(.packing__warn-icon) { flex-shrink: 0; margin-top: 2px; }

  :deep(.check-row + .check-row) { border-top: 1px solid var(--nc-line); }
}
</style>
