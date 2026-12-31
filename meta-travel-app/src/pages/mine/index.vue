<script setup lang="ts">
import type { TripSummary } from '@/api/types'
import { tripApi } from '@/api'
import { LanguageEnum } from '@/locales/languageEnum'
import { useSiteConfigStore } from '@/store/siteConfigStore'

definePage({
  name: 'mine',
  layout: 'tabbar',
})

const router = useRouter()
const user = useUserStore()
const siteConfig = useSiteConfigStore()
const dialog = useGlobalDialog()

const trips = ref<TripSummary[]>([])
const tripsLoading = ref(false)
const tripsFailed = ref(false)
const showLanguage = ref(false)

const languages = computed(() => Object.values(LanguageEnum).map(value => ({
  value,
  label: i18nText(`languages.${value}`),
})))

/** 正在进行中的那一趟优先，其次最近一趟 */
const current = computed<TripSummary | null>(() => {
  const ongoing = trips.value.find((trip) => {
    const left = daysFromToday(trip.startDate)
    return left <= 0 && -left < trip.days
  })
  return ongoing || trips.value[0] || null
})

const avatarText = computed(() => {
  const name = user.profile?.nickname || siteConfig.brandTitle
  return name.slice(0, 1).toUpperCase()
})

const planLabel = computed(() => (user.isMember ? i18nText('mine.member') : i18nText('mine.free')))

const usageLabel = computed(() => {
  const profile = user.profile
  if (!profile) {
    return '—'
  }
  return i18nText('mine.usageValue', { used: profile.generatedToday, limit: profile.dailyGenerateLimit })
})

const tripCount = computed(() => trips.value.length)
const dayCount = computed(() => trips.value.reduce((sum, trip) => sum + trip.days, 0))
const upcomingCount = computed(() => trips.value.filter(trip => daysFromToday(trip.startDate) >= 0).length)

const currentMeta = computed(() => {
  const trip = current.value
  if (!trip) {
    return ''
  }
  const left = daysFromToday(trip.startDate)
  if (left <= 0 && -left < trip.days) {
    return i18nText('mine.tripProgress', { day: -left + 1, total: trip.days })
  }
  return tripStatusText(trip.startDate, trip.days)
})

const currentEyebrow = computed(() => {
  const trip = current.value
  if (!trip) {
    return ''
  }
  const left = daysFromToday(trip.startDate)
  if (left <= 0 && -left < trip.days) {
    return `${i18nText('trip.day', { n: -left + 1 })} · ${i18nText('mine.inProgress')}`
  }
  return tripStatusText(trip.startDate, trip.days)
})

const profileSubtitle = computed(() => {
  const trip = current.value
  if (!trip) {
    return i18nText('mine.subtitleFallback')
  }
  const group = i18nText(`group.${user.profile?.prefs?.group || 'couple'}`)
  return `${group} · ${trip.title}`
})

onShow(async () => {
  if (!user.isLoggedIn) {
    trips.value = []
    return
  }
  await Promise.allSettled([user.refresh(), loadTrips()])
})

async function loadTrips() {
  if (!user.isLoggedIn || tripsLoading.value) {
    return
  }
  tripsLoading.value = true
  tripsFailed.value = false
  try {
    const result = await tripApi.list(1, 20)
    trips.value = result.list
  }
  catch {
    tripsFailed.value = true
  }
  finally {
    tripsLoading.value = false
  }
}

function openLanguage() {
  showLanguage.value = true
}

function selectLanguage(value: LanguageEnum) {
  setLocale(value)
  showLanguage.value = false
}

function logout() {
  dialog.confirm({
    title: i18nText('mine.logout'),
    msg: i18nText('mine.logoutConfirm'),
    success: () => {
      user.logout()
      trips.value = []
      showLanguage.value = false
    },
  })
}

function goProfile() {
  router.push({ name: 'profile' })
}

function goMembership() {
  router.push({ name: 'membership' })
}

function openCurrent() {
  if (current.value) {
    router.push({ name: 'trip', params: { id: current.value.id } })
  }
}

function goTrips() {
  router.pushTab({ name: 'trips' })
}

function goHome() {
  router.pushTab({ name: 'home' })
}

function goLogin() {
  router.push({ name: 'login' })
}
</script>

<template>
  <view class="nc-page mine">
    <nc-hero
      size="page"
      :title="i18nText('mine.heroTitle')"
      :subtitle="i18nText('mine.heroSubtitle')"
      ghost="Voyage"
      media="/static/nocturne/hill.jpg"
      right-icon="edit"
      @right="goProfile"
    />

    <view class="nc-wrap mine__body">
      <view class="mine__profile">
        <view class="mine__cover">
          <image class="mine__cover-img" src="/static/nocturne/street.jpg" mode="aspectFill" />
          <view class="mine__cover-fade" />
        </view>

        <view v-if="user.isLoggedIn" class="mine__profile-content" @click="goProfile">
          <view class="mine__id-row">
            <view class="mine__avatar mine__avatar--overlap">
              <text>{{ avatarText }}</text>
            </view>
            <view class="mine__id-text">
              <text class="mine__name">{{ user.profile?.nickname || i18nText('mine.profileFallback') }}</text>
              <text class="mine__sub">{{ profileSubtitle }}</text>
            </view>
            <view v-if="current" class="mine__state">
              <text class="nc-dot nc-dot--sunset" />
              <text>{{ tripStatusText(current.startDate, current.days) }}</text>
            </view>
          </view>

          <view class="mine__stats">
            <view class="mine__stat">
              <text class="mine__stat-num nc-num">{{ tripCount }}</text>
              <text class="mine__stat-label">{{ i18nText('mine.statTrips') }}</text>
            </view>
            <view class="mine__stat">
              <text class="mine__stat-num nc-num">{{ dayCount }}</text>
              <text class="mine__stat-label">{{ i18nText('mine.statDays') }}</text>
            </view>
            <view class="mine__stat">
              <text class="mine__stat-num nc-num">{{ upcomingCount }}</text>
              <text class="mine__stat-label">{{ i18nText('mine.statUpcoming') }}</text>
            </view>
          </view>
        </view>

        <view v-else class="mine__guest">
          <view class="mine__guest-head">
            <view class="mine__avatar mine__avatar--guest">
              <text>T</text>
            </view>
            <view class="mine__id-text">
              <text class="mine__name">{{ i18nText('mine.guestTitle') }}</text>
              <text class="mine__sub">{{ i18nText('mine.guestDesc') }}</text>
            </view>
          </view>
          <nc-button size="medium" block @click="goLogin">
            {{ i18nText('mine.loginOrRegister') }}
          </nc-button>
        </view>
      </view>

      <view v-if="user.isLoggedIn" class="nc-section">
        <view class="nc-section__head">
          <text class="nc-section__title">{{ i18nText('mine.traveling') }}</text>
          <view class="nc-link" @click="goTrips">
            <text>{{ i18nText('mine.allTrips') }}</text>
            <wd-icon name="arrow-right" size="14px" />
          </view>
        </view>

        <view v-if="current" class="mine__current" @click="openCurrent">
          <view class="mine__current-glow mine__current-glow--warm" />
          <view class="mine__current-glow mine__current-glow--cool" />
          <view class="mine__current-left">
            <view class="mine__current-eyebrow">
              <text class="nc-dot nc-dot--sunset" />
              <text>{{ currentEyebrow }}</text>
            </view>
            <text class="mine__current-title">{{ current.title }}</text>
            <text class="mine__current-meta">{{ currentMeta }} · {{ tripDateRange(current.startDate, current.days) }}</text>
          </view>
          <view class="mine__current-photo">
            <image class="mine__current-img" :src="tripCover(current.destinationCode)" mode="aspectFill" />
            <view class="mine__current-shade" />
            <text class="mine__current-day">DAY {{ String(Math.max(1, Math.min(current.days, -daysFromToday(current.startDate) + 1))).padStart(2, '0') }}</text>
          </view>
        </view>

        <view v-else-if="tripsFailed" class="mine__notice">
          <text>{{ i18nText('trips.failedTitle') }}</text>
          <view class="mine__notice-action" @click="loadTrips">
            <text>{{ i18nText('common.retry') }}</text>
          </view>
        </view>

        <view v-else-if="tripsLoading" class="mine__notice">
          <wd-loading :text="i18nText('common.loading')" />
        </view>

        <view v-else class="mine__notice mine__notice--action" @click="goHome">
          <view class="mine__notice-text">
            <text class="mine__notice-title">{{ i18nText('trips.empty') }}</text>
            <text class="mine__notice-desc">{{ i18nText('mine.noCurrentHint') }}</text>
          </view>
          <view class="mine__white-arrow">
            <wd-icon name="arrow-right" size="18px" />
          </view>
        </view>

      </view>

      <view v-else class="nc-section">
        <nc-empty
          dark
          icon="heart"
          :title="i18nText('mine.guestCardTitle')"
          :description="i18nText('mine.guestCardDesc')"
          :action="i18nText('mine.loginOrRegister')"
          @action="goLogin"
        />
      </view>

      <view v-if="user.isLoggedIn" class="nc-section">
        <view class="mine__guide" @click="goHome">
          <view class="mine__guide-glow mine__guide-glow--warm" />
          <view class="mine__guide-glow mine__guide-glow--cool" />
          <view class="mine__guide-text">
            <text class="mine__guide-title">{{ i18nText('mine.guideTitle') }}</text>
            <text class="mine__guide-desc">{{ i18nText('mine.guideDesc') }}</text>
          </view>
          <view class="mine__white-arrow mine__white-arrow--lg">
            <wd-icon name="arrow-right" size="20px" />
          </view>
        </view>

        <view class="mine__menu">
          <view class="mine__row" @click="goMembership">
            <view class="mine__row-icon"><wd-icon name="star" size="17px" /></view>
            <text class="mine__row-label">{{ i18nText('mine.membership') }}</text>
            <text class="mine__row-value">{{ planLabel }}</text>
            <wd-icon name="arrow-right" size="16px" />
          </view>
          <view class="mine__row" @click="goProfile">
            <view class="mine__row-icon"><wd-icon name="user" size="17px" /></view>
            <text class="mine__row-label">{{ i18nText('mine.profile') }}</text>
            <wd-icon name="arrow-right" size="16px" />
          </view>
          <view class="mine__row">
            <view class="mine__row-icon"><wd-icon name="thunderbolt" size="17px" /></view>
            <text class="mine__row-label">{{ i18nText('mine.usage') }}</text>
            <text class="mine__row-value nc-num">{{ usageLabel }}</text>
          </view>
          <view class="mine__row" @click="openLanguage">
            <view class="mine__row-icon"><wd-icon name="translate" size="17px" /></view>
            <text class="mine__row-label">{{ i18nText('mine.language') }}</text>
            <text class="mine__row-value">{{ i18nText(`languages.${getLocale()}`) }}</text>
            <wd-icon name="arrow-right" size="16px" />
          </view>
          <view class="mine__row mine__row--danger" @click="logout">
            <view class="mine__row-icon"><wd-icon name="poweroff" size="17px" /></view>
            <text class="mine__row-label">{{ i18nText('mine.logout') }}</text>
            <wd-icon name="arrow-right" size="16px" />
          </view>
        </view>
      </view>
    </view>

    <nc-sheet
      v-model="showLanguage"
      :eyebrow="i18nText('mine.languageEyebrow')"
      :title="i18nText('mine.selectLanguage')"
    >
      <view class="langs">
        <view
          v-for="item in languages"
          :key="item.value"
          class="langs__row"
          :class="{ 'langs__row--active': getLocale() === item.value }"
          @click="selectLanguage(item.value)"
        >
          <text>{{ item.label }}</text>
          <wd-icon v-if="getLocale() === item.value" name="check" size="18px" />
        </view>
      </view>
    </nc-sheet>
  </view>
</template>

<style lang="scss" scoped>
.mine {
  &__body { position: relative; z-index: 2; margin-top: -64px; }

  &__profile {
    overflow: hidden;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-raised);
    animation: nc-fade-up 0.55s cubic-bezier(0.22, 0.8, 0.26, 1) both;
  }

  &__cover { position: relative; height: 118px; overflow: hidden; background: var(--nc-mist); }
  &__cover-img { width: 100%; height: 100%; }

  &__cover-fade {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.02) 42%, #fff 96%);
  }

  &__profile-content,
  &__guest { position: relative; z-index: 1; padding: 0 18px 18px; }
  &__profile-content { cursor: pointer; }

  &__id-row { display: flex; gap: 12px; align-items: flex-start; }
  &__guest-head { display: flex; gap: 12px; align-items: center; margin-top: -30px; margin-bottom: 18px; }

  &__avatar {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 64px;
    height: 64px;
    font-family: var(--nc-font-italic);
    font-size: 31px;
    font-style: italic;
    font-weight: 400;
    color: #fff;
    background: linear-gradient(145deg, #2B2B2D 0%, #111111 78%);
    border: 4px solid #fff;
    border-radius: 50%;
    box-shadow: 0 10px 22px rgba(17, 17, 17, 0.22);

    &--overlap { margin-top: -32px; }
    &--guest { flex: 0 0 64px; }
  }

  &__id-text { display: flex; flex: 1; flex-direction: column; min-width: 0; }

  &__name {
    font-family: var(--nc-font-serif);
    font-size: 25px;
    font-weight: 700;
    line-height: 1.25;
    color: var(--nc-ink);
  }

  &__sub {
    margin-top: 5px;
    overflow: hidden;
    font-size: 12px;
    line-height: 1.5;
    color: var(--nc-fog);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__state {
    display: inline-flex;
    flex: 0 0 auto;
    gap: 5px;
    align-items: center;
    padding: 5px 11px;
    margin-top: 18px;
    font-size: 11px;
    font-weight: 500;
    color: var(--nc-fog);
    background: var(--nc-mist);
    border-radius: 999px;
  }

  &__stats {
    display: flex;
    justify-content: space-between;
    padding-top: 16px;
    margin-top: 16px;
    border-top: 1px solid var(--nc-line);
  }

  &__stat { display: flex; flex: 1; flex-direction: column; align-items: center; gap: 2px; }

  &__stat + &__stat { border-left: 1px solid var(--nc-line); }

  &__stat-num { font-size: 25px; font-weight: 700; line-height: 1.2; color: var(--nc-ink); }
  &__stat-label { font-size: 11px; color: var(--nc-fog); }

  &__guest {
    padding-top: 0;

    :deep(.nc-button.wd-button) { margin-top: 4px; }
  }

  &__current {
    position: relative;
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    min-height: 128px;
    padding: 18px 16px 18px 18px;
    overflow: hidden;
    color: #fff;
    background: linear-gradient(135deg, #2B2B2D 0%, #111111 62%, #17171A 100%);
    border-radius: 20px;
    box-shadow: 0 18px 36px rgba(17, 17, 17, 0.24);
  }

  &__current-glow {
    position: absolute;
    border-radius: 50%;
    filter: blur(38px);
    pointer-events: none;

    &--warm { top: -46px; left: -30px; width: 150px; height: 150px; background: rgba(255, 155, 111, 0.42); }
    &--cool { right: 20px; bottom: -64px; width: 170px; height: 170px; background: rgba(63, 196, 224, 0.26); }
  }

  &__current-left { position: relative; display: flex; flex: 1; flex-direction: column; min-width: 0; }

  &__current-eyebrow {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    font-size: 10.5px;
    font-weight: 500;
    color: rgba(255, 255, 255, 0.72);
  }

  &__current-title {
    margin-top: 8px;
    font-family: var(--nc-font-serif);
    font-size: 21px;
    font-weight: 700;
    line-height: 1.32;
    color: #fff;
  }

  &__current-meta { margin-top: 7px; font-family: var(--nc-font-num); font-size: 10.5px; color: rgba(255, 255, 255, 0.58); }

  &__current-photo {
    position: relative;
    flex: 0 0 92px;
    width: 92px;
    height: 72px;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 14px;
    box-shadow: 0 8px 18px rgba(0, 0, 0, 0.26);
  }

  &__current-img { width: 100%; height: 100%; }

  &__current-shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(8, 8, 10, 0.06), rgba(8, 8, 10, 0.52));
  }

  &__current-day {
    position: absolute;
    bottom: 7px;
    left: 0;
    width: 100%;
    font-family: var(--nc-font-num);
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: 0.7px;
    color: #fff;
    text-align: center;
  }

  &__notice {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 96px;
    padding: 18px;
    font-size: 13px;
    color: var(--nc-fog);
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);

    &--action { justify-content: space-between; cursor: pointer; }
  }

  &__notice-text { display: flex; flex-direction: column; }
  &__notice-title { font-family: var(--nc-font-serif); font-size: 18px; font-weight: 700; color: var(--nc-ink); }
  &__notice-desc { margin-top: 4px; font-size: 11.5px; color: var(--nc-fog); }
  &__notice-action { padding: 6px 2px; font-size: 12px; font-weight: 600; color: var(--nc-ink); }

  &__guide {
    position: relative;
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    min-height: 86px;
    padding: 16px 16px 16px 18px;
    overflow: hidden;
    color: #fff;
    background: linear-gradient(135deg, #2B2B2D 0%, #111111 68%);
    border-radius: 20px;
    box-shadow: 0 18px 34px rgba(17, 17, 17, 0.2);
  }

  &__guide-glow {
    position: absolute;
    border-radius: 50%;
    filter: blur(34px);
    pointer-events: none;
    &--warm { bottom: -52px; left: -18px; width: 140px; height: 140px; background: rgba(255, 155, 111, 0.42); }
    &--cool { top: -48px; right: -10px; width: 140px; height: 140px; background: rgba(63, 196, 224, 0.32); }
  }

  &__guide-text { position: relative; display: flex; flex: 1; flex-direction: column; min-width: 0; }

  &__guide-title {
    font-family: var(--nc-font-serif);
    font-size: 19px;
    font-weight: 700;
    line-height: 1.35;
    color: #fff;
  }

  &__guide-desc { margin-top: 5px; font-size: 11px; line-height: 1.5; color: rgba(255, 255, 255, 0.62); }

  &__white-arrow {
    position: relative;
    display: flex;
    flex: 0 0 38px;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    color: var(--nc-ink);
    background: #fff;
    border-radius: 50%;
    box-shadow: 0 8px 18px rgba(0, 0, 0, 0.22);

    &--lg { flex-basis: 44px; width: 44px; height: 44px; }
  }

  &__menu { margin-top: 10px; overflow: hidden; background: #fff; border: 1px solid var(--nc-line); border-radius: 8px; box-shadow: var(--nc-shadow-card); }

  &__row {
    display: flex;
    gap: 10px;
    align-items: center;
    min-height: 52px;
    padding: 0 14px;
    font-size: 13px;
    color: var(--nc-ink);

    & + & { border-top: 1px solid var(--nc-line); }
  }

  &__row-icon {
    display: flex;
    flex: 0 0 28px;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border-radius: 50%;
  }

  &__row-label { flex: 1; font-weight: 500; }
  &__row-value { font-size: 12px; color: var(--nc-fog); }

  &--danger {
    .mine__row-icon { color: var(--nc-warn); }
    .mine__row-label { color: var(--nc-warn); }
  }
}

.langs {
  &__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 52px;
    padding: 0 4px;
    font-size: 14px;
    color: var(--nc-ink);
    border-bottom: 1px solid var(--nc-line);

    &--active { font-weight: 600; }
  }
}
</style>
