<script setup lang="ts">
import type { TripSummary } from '@/api/types'
import { Apis } from '@/api'
import { useSiteConfigStore } from '@/store/siteConfigStore'

definePage({
  name: 'trips',
  layout: 'tabbar',
  style: {
    enablePullDownRefresh: true,
  },
})

const QUICK_STARTS = [
  { query: '7天马来西亚旅行结婚', labelKey: 'trips.quick1', metaKey: 'trips.quickMeta1', icon: 'heart' },
  { query: '5天马来西亚情侣轻松游', labelKey: 'trips.quick2', metaKey: 'trips.quickMeta2', icon: 'sun' },
  { query: '7天吉隆坡+仙本那', labelKey: 'trips.quick3', metaKey: 'trips.quickMeta3', icon: 'compass' },
]

const router = useRouter()
const siteConfig = useSiteConfigStore()
const user = useUserStore()
const dialog = useGlobalDialog()
const toast = useGlobalToast()

const list = ref<TripSummary[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const failed = ref(false)
const loaded = ref(false)

const featured = computed(() => list.value[0] || null)
const rest = computed(() => list.value.slice(1))

async function load(reset: boolean) {
  if (!user.isLoggedIn && !user.guestToken) {
    await user.ensureGuestSession()
  }
  if (!user.authToken) {
    list.value = []
    loaded.value = false
    return
  }
  if (loading.value) {
    return
  }
  loading.value = true
  failed.value = false
  const next = reset ? 1 : page.value + 1
  try {
    const result = await Apis.trips.list({ params: { page: next } })
    list.value = reset ? result.list : [...list.value, ...result.list]
    total.value = result.page_info.total
    page.value = next
    loaded.value = true
  }
  catch {
    failed.value = true
  }
  finally {
    loading.value = false
  }
}

onShow(() => load(true))

onPullDownRefresh(async () => {
  await load(true)
  uni.stopPullDownRefresh()
})

onReachBottom(() => {
  if (list.value.length < total.value) {
    load(false)
  }
})

function open(trip: TripSummary) {
  router.push({ name: 'trip', params: { id: trip.id } })
}

function remove(trip: TripSummary) {
  dialog.confirm({
    title: i18nText('common.delete'),
    msg: i18nText('trips.deleteConfirm', { title: trip.title }),
    success: async () => {
      try {
        await Apis.trips.delete({ pathParams: { id: trip.id } })
        list.value = list.value.filter(item => item.id !== trip.id)
        total.value -= 1
        toast.success(i18nText('trips.deleted'))
      }
      catch {
        // 错误提示由请求层统一处理
      }
    },
  })
}

function goHome() {
  router.pushTab({ name: 'home' })
}

function startWith(query: string) {
  uni.setStorageSync('tc:home-draft', query)
  goHome()
}

function goLogin() {
  router.push({ name: 'login' })
}
</script>

<template>
  <view class="nc-page trips">
    <nc-hero
      size="page"
      :title="user.isLoggedIn ? i18nText('trips.heroTitle') : i18nText('trips.heroTitle')"
      :subtitle="user.isLoggedIn ? i18nText('trips.heroSubtitle') : i18nText('guest.tripsSubtitle')"
      :eyebrow="user.isLoggedIn ? i18nText('trips.eyebrow') : i18nText('trips.eyebrow')"
      :ghost="user.isLoggedIn ? 'Trips' : 'Start'"
      :media="siteConfig.cover('tripsHero')"
      :right-icon="user.isLoggedIn ? 'plus' : ''"
      @right="goHome"
    />

    <view class="nc-wrap trips__body">
      <view v-if="!user.isLoggedIn" class="trips__guest-bar">
        <view class="trips__guest-text">
          <text class="trips__guest-title">
            {{ user.guest?.nickname || i18nText('guest.defaultTitle') }}
          </text>
          <text class="trips__guest-desc">
            {{ i18nText('guest.trialLeft', { count: user.guest?.trial_remaining ?? 0 }) }}
          </text>
        </view>
        <nc-button size="small" variant="secondary" @click="goLogin">
          {{ i18nText('mine.loginOrRegister') }}
        </nc-button>
      </view>

      <nc-empty
        v-if="failed && !list.length"
        icon="no-wifi"
        :title="i18nText('trips.failedTitle')"
        :description="i18nText('errors.NETWORK_ERROR')"
        :action="i18nText('common.retry')"
        @action="load(true)"
      />

      <view v-else-if="loading && !loaded" class="trips__loading">
        <wd-loading :text="i18nText('common.loading')" />
      </view>

      <template v-else-if="loaded && !list.length">
        <nc-empty
          dark
          icon="compass"
          :title="i18nText('trips.emptyCardTitle')"
          :description="i18nText('trips.emptyCardDesc')"
          :action="i18nText('trips.emptyStart')"
          @action="goHome"
        />

        <view class="nc-section trips__quick">
          <view class="nc-section__head">
            <text class="nc-section__title">
              {{ i18nText('trips.quickTitle') }}
            </text>
            <text class="nc-section__meta">
              {{ i18nText('trips.quickMeta') }}
            </text>
          </view>
          <view class="trips__quick-list">
            <view
              v-for="item in QUICK_STARTS"
              :key="item.query"
              class="trips__quick-item"
              @click="startWith(item.query)"
            >
              <view class="trips__quick-icon">
                <wd-icon :name="item.icon" size="18px" />
              </view>
              <view class="trips__quick-text">
                <text class="trips__quick-label">
                  {{ i18nText(item.labelKey) }}
                </text>
                <text class="trips__quick-meta">
                  {{ i18nText(item.metaKey) }}
                </text>
              </view>
              <wd-icon name="arrow-right" size="17px" />
            </view>
          </view>
        </view>
      </template>

      <template v-else-if="featured">
        <view class="trips__feature" @click="open(featured)">
          <image class="trips__feature-img" :src="siteConfig.coverOr('tripCardCover', tripCover(featured.destination_code))" mode="aspectFill" />
          <view class="trips__feature-shade" />
          <view class="trips__feature-glow" />
          <view class="trips__feature-top">
            <text class="trips__feature-eyebrow">
              {{ i18nText('trips.featureLabel') }}
            </text>
            <text v-if="featured.wedding" class="trips__feature-badge">
              {{ i18nText('trip.wedding') }}
            </text>
          </view>
          <view class="trips__feature-bottom">
            <view class="trips__feature-texts">
              <text class="trips__feature-title">
                {{ featured.title }}
              </text>
              <text class="trips__feature-meta">
                {{ tripDateRange(featured.start_date, featured.days) }} · {{ i18nText('common.dayCount', { n: featured.days }) }}
              </text>
              <view class="trips__feature-pills">
                <text class="trips__feature-status">
                  {{ tripStatusText(featured.start_date, featured.days) }}
                </text>
                <text class="trips__feature-budget">
                  {{ i18nText('trips.budget', { amount: formatCny(featured.total_cny) }) }}
                </text>
              </view>
            </view>
            <view class="trips__feature-arrow">
              <wd-icon name="arrow-right" size="20px" />
            </view>
          </view>
        </view>

        <view v-if="rest.length" class="nc-section">
          <view class="nc-section__head">
            <text class="nc-section__title">
              {{ i18nText('trips.allTitle') }}
            </text>
            <text class="nc-section__meta">
              {{ i18nText('trips.totalLabel', { n: total }) }}
            </text>
          </view>
          <view class="trips__list">
            <view v-for="trip in rest" :key="trip.id" class="trips__card" @click="open(trip)">
              <image class="trips__card-img" :src="siteConfig.coverOr('tripCardCover', tripCover(trip.destination_code))" mode="aspectFill" />
              <view class="trips__card-body">
                <text class="trips__name">
                  {{ trip.title }}
                </text>
                <text class="trips__meta">
                  {{ tripDateRange(trip.start_date, trip.days) }} · {{ i18nText('common.dayCount', { n: trip.days }) }}
                </text>
                <view class="trips__card-foot">
                  <text class="trips__status">
                    {{ tripStatusText(trip.start_date, trip.days) }}
                  </text>
                  <text class="trips__budget">
                    {{ i18nText('trips.budget', { amount: formatCny(trip.total_cny) }) }}
                  </text>
                </view>
              </view>
              <view class="trips__delete" @click.stop="remove(trip)">
                <wd-icon name="delete" size="18px" />
              </view>
            </view>
          </view>
        </view>

        <view v-else class="trips__only-one">
          <text class="trips__only-hint">
            {{ i18nText('trips.onlyOneHint') }}
          </text>
          <nc-button size="small" icon="arrow-right" @click="goHome">
            {{ i18nText('trips.onlyOneAction') }}
          </nc-button>
        </view>

        <wd-loadmore v-if="loading && list.length" state="loading" />
      </template>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.trips {
  &__body { position: relative; z-index: 2; margin-top: -58px; }

  &__loading {
    display: flex;
    justify-content: center;
    padding: 70px 0 30px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);
  }

  &__feature {
    position: relative;
    min-height: 252px;
    padding: 18px;
    overflow: hidden;
    color: #fff;
    background: var(--nc-dusk);
    border-radius: 24px;
    box-shadow: 0 20px 40px rgba(17, 17, 17, 0.22);
  }

  &__feature-img { position: absolute; inset: 0; width: 100%; height: 100%; }

  &__feature-shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(8, 8, 10, 0.28) 0%, rgba(8, 8, 10, 0.16) 34%, rgba(8, 8, 10, 0.86) 100%);
  }

  &__feature-glow {
    position: absolute;
    right: -34px;
    bottom: -60px;
    width: 200px;
    height: 200px;
    background: rgba(255, 155, 111, 0.34);
    border-radius: 50%;
    filter: blur(56px);
  }

  &__feature-top { position: relative; display: flex; align-items: center; justify-content: space-between; }

  &__feature-eyebrow {
    font-family: var(--nc-font-num);
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 1.6px;
    color: rgba(255, 255, 255, 0.76);
    text-transform: uppercase;
  }

  &__feature-badge {
    padding: 4px 10px;
    font-size: 10.5px;
    color: #fff;
    background: rgba(255, 255, 255, 0.16);
    border: 1px solid rgba(255, 255, 255, 0.3);
    border-radius: 999px;
    backdrop-filter: blur(10px);
  }

  &__feature-bottom {
    position: absolute;
    right: 18px;
    bottom: 18px;
    left: 18px;
    display: flex;
    gap: 12px;
    align-items: flex-end;
    justify-content: space-between;
  }

  &__feature-texts { display: flex; flex: 1; flex-direction: column; min-width: 0; }

  &__feature-title {
    font-family: var(--nc-font-serif);
    font-size: 22px;
    font-weight: 700;
    line-height: 1.36;
    letter-spacing: -0.2px;
    color: #fff;
  }

  &__feature-meta { margin-top: 6px; font-family: var(--nc-font-num); font-size: 11.5px; color: rgba(255, 255, 255, 0.72); }

  &__feature-pills { display: flex; flex-wrap: wrap; gap: 7px; align-items: center; margin-top: 10px; }

  &__feature-status {
    padding: 4px 10px;
    font-size: 10.5px;
    font-weight: 600;
    color: var(--nc-ink);
    background: rgba(255, 255, 255, 0.92);
    border-radius: 999px;
  }

  &__feature-budget { font-family: var(--nc-font-num); font-size: 10.5px; color: rgba(255, 255, 255, 0.7); }

  &__feature-arrow {
    display: flex;
    flex: 0 0 44px;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    color: var(--nc-ink);
    background: #fff;
    border-radius: 50%;
    box-shadow: 0 8px 18px rgba(0, 0, 0, 0.22);
  }

  &__list { display: flex; flex-direction: column; gap: 10px; }

  &__card {
    display: flex;
    gap: 12px;
    align-items: center;
    padding: 12px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);
  }

  &__card-img { flex: 0 0 68px; width: 68px; height: 68px; border-radius: 12px; }

  &__card-body { display: flex; flex: 1; flex-direction: column; min-width: 0; }

  &__name {
    overflow: hidden;
    font-family: var(--nc-font-serif);
    font-size: 16.5px;
    font-weight: 700;
    line-height: 1.35;
    color: var(--nc-ink);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__meta { margin-top: 3px; font-family: var(--nc-font-num); font-size: 10.5px; color: var(--nc-fog); }

  &__card-foot { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 7px; }
  &__status { font-size: 10.5px; font-weight: 600; color: var(--nc-ink); }
  &__budget { font-family: var(--nc-font-num); font-size: 10.5px; color: var(--nc-fog); }

  &__delete {
    display: flex;
    flex: 0 0 36px;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    color: #8A8A8F;
    border-radius: 50%;
  }

  &__only-one {
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: flex-start;
    padding: 14px 2px 0;
  }

  &__only-hint { font-size: 12px; line-height: 1.55; color: var(--nc-fog); }

  &__quick-list { display: flex; flex-direction: column; gap: 10px; }

  &__quick-item {
    display: flex;
    gap: 12px;
    align-items: center;
    min-height: 62px;
    padding: 10px 14px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);
  }

  &__quick-icon {
    display: flex;
    flex: 0 0 38px;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border-radius: 50%;
  }

  &__quick-text { display: flex; flex: 1; flex-direction: column; min-width: 0; }
  &__quick-label { font-size: 14px; font-weight: 600; color: var(--nc-ink); }
  &__quick-meta { margin-top: 2px; font-size: 11px; color: var(--nc-fog); }
}
</style>

<style scoped lang="scss">
.trips__guest-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  margin-bottom: 12px;
  border-radius: 14px;
  background: var(--nc-surface, #f7f6f2);
}
.trips__guest-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.trips__guest-title {
  font-size: 14px;
  font-weight: 600;
}
.trips__guest-desc {
  font-size: 12px;
  opacity: 0.72;
}
</style>
