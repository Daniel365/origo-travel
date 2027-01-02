<script setup lang="ts">
import type { Hotel, Trip } from '@/api/types'
import { openLink } from '../utils/openLink'

const props = defineProps<{ trip: Trip }>()
const emit = defineEmits<{ choose: [city: string, index: number] }>()

const DETAILS = ['pros', 'cons', 'breakfast', 'checkin', 'deposit'] as const

function picked(city: string): number {
  return props.trip.hotel_pick[city] ?? 0
}

function search(site: 'ctrip' | 'fliggy', city: string, hotel: Hotel) {
  const keyword = encodeURIComponent(`${city} ${hotel.name}`)
  openLink(site === 'ctrip'
    ? `https://hotels.ctrip.com/hotels/list?keyword=${keyword}`
    : `https://s.fliggy.com/?q=${keyword}`)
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
  <view class="panel hotel">
    <view v-for="(group, gi) in trip.kb.hotels" :key="group.city" class="hotel__group">
      <view class="hotel__group-head">
        <view class="hotel__group-title">
          <text class="hotel__eyebrow">STAY {{ String(gi + 1).padStart(2, '0') }}</text>
          <text class="hotel__city">{{ group.city }}</text>
        </view>
        <text class="hotel__nights">{{ i18nText('hotel.nights', { n: group.nights_used }) }}</text>
      </view>

      <view
        v-for="(hotelItem, index) in group.list"
        :key="hotelItem.name"
        class="hotel__item"
        :class="{ 'hotel__item--on': picked(group.city) === index }"
      >
        <view class="hotel__item-head">
          <text class="hotel__name">{{ hotelItem.name }}</text>
          <text class="hotel__price">{{ i18nText('hotel.perNight', { price: hotelItem.price_cny }) }}</text>
        </view>
        <text class="hotel__dist">{{ hotelItem.dist }}</text>

        <view class="hotel__details">
          <view v-for="field in DETAILS" :key="field" class="hotel__row">
            <text class="hotel__label">{{ i18nText(`hotel.${field}`) }}</text>
            <text class="hotel__value">{{ hotelItem[field] }}</text>
          </view>
        </view>

        <view class="hotel__foot">
          <view v-if="picked(group.city) === index" class="hotel__chosen">
            <wd-icon name="check" size="12px" />
            <text>{{ i18nText('hotel.chosen') }}</text>
          </view>
          <nc-button v-else variant="secondary" size="small" @click="emit('choose', group.city, index)">
            {{ i18nText('hotel.choose') }}
          </nc-button>
          <view class="hotel__links">
            <text class="hotel__link" @click="search('ctrip', group.city, hotelItem)">
              {{ i18nText('hotel.ctrip') }}
            </text>
            <text class="hotel__link" @click="search('fliggy', group.city, hotelItem)">
              {{ i18nText('hotel.fliggy') }}
            </text>
          </view>
        </view>
      </view>
    </view>
    <text class="hotel__note">{{ i18nText('hotel.priceNote') }}</text>
  </view>
</template>

<style lang="scss" scoped>
.hotel {
  display: flex;
  flex-direction: column;
  gap: 22px;
  padding: 18px 20px 6px;

  &__group { display: flex; flex-direction: column; gap: 10px; }

  &__group-head { display: flex; gap: 10px; align-items: flex-end; justify-content: space-between; padding: 0 2px; }

  &__group-title { display: flex; flex-direction: column; gap: 2px; }

  &__eyebrow {
    font-family: Inter, sans-serif;
    font-size: 9.5px;
    font-weight: 700;
    color: var(--nc-fog);
    letter-spacing: 0.14em;
  }

  &__city {
    font-family: 'Noto Serif SC', 'Songti SC', serif;
    font-size: 21px;
    font-weight: 700;
    line-height: 1.3;
    color: var(--nc-ink);
  }

  &__nights {
    flex-shrink: 0;
    padding: 4px 9px;
    font-size: 10.5px;
    font-weight: 500;
    color: var(--nc-fog);
    background: var(--nc-mist);
    border-radius: 999px;
  }

  &__item {
    padding: 15px 14px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: 0 8px 22px rgba(17, 17, 17, 0.07);
    transition: border-color 0.2s ease, box-shadow 0.2s ease;

    &--on {
      border-color: var(--nc-ink);
      box-shadow: 0 10px 26px rgba(17, 17, 17, 0.13);
    }
  }

  &__item-head { display: flex; gap: 10px; align-items: baseline; justify-content: space-between; }

  &__name { flex: 1; min-width: 0; font-size: 15px; font-weight: 600; line-height: 1.45; color: var(--nc-ink); }

  &__price {
    flex-shrink: 0;
    font-family: Inter, 'PingFang SC', sans-serif;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--nc-ink);
    font-variant-numeric: tabular-nums;
  }

  &__dist { display: block; margin-top: 2px; font-size: 11.5px; line-height: 1.5; color: var(--nc-fog); }

  &__details { padding-top: 10px; margin-top: 11px; border-top: 1px solid var(--nc-line); }

  &__row { display: flex; gap: 10px; padding: 4px 0; }

  &__label { flex: 0 0 44px; font-size: 11px; line-height: 1.65; color: var(--nc-fog); }

  &__value { flex: 1; min-width: 0; font-size: 11.5px; line-height: 1.65; color: var(--nc-ink); }

  &__foot {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
    padding-top: 12px;
    margin-top: 12px;
    border-top: 1px solid var(--nc-line);
  }

  &__chosen {
    display: inline-flex;
    gap: 5px;
    align-items: center;
    height: 30px;
    padding: 0 12px;
    font-size: 11.5px;
    font-weight: 600;
    color: #fff;
    background: var(--nc-ink);
    border-radius: 999px;
  }

  &__links { display: flex; gap: 14px; margin-left: auto; }

  &__link {
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    font-size: 11px;
    color: var(--nc-fog);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  &__note { padding: 0 2px; font-size: 10.5px; line-height: 1.6; color: #85858A; }
}
</style>
