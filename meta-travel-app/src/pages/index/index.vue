<script setup lang="ts">
import type { DestinationBrief, Group, Level, Pace, Prefs, TripSummary } from '@/api/types'
import { destinationApi, tripApi } from '@/api'
import { LanguageEnum } from '@/locales/languageEnum'

definePage({
  name: 'home',
  layout: 'tabbar',
})

// 示例保持中文：解析器按中文关键词识别天数、场景和城市
const EXAMPLES = ['7天马来西亚旅行结婚', '5天马来西亚情侣轻松游', '7天吉隆坡+仙本那']
const INSPIRATIONS = [
  { query: EXAMPLES[0], image: '/static/nocturne/beach.jpg', titleKey: 'home.inspTitle1', metaKey: 'home.inspMeta1', pillKey: 'home.inspPill1', badge: '7' },
  { query: EXAMPLES[2], image: '/static/nocturne/street.jpg', titleKey: 'home.inspTitle2', metaKey: 'home.inspMeta2', pillKey: 'home.inspPill2', badge: '7' },
  { query: EXAMPLES[1], image: '/static/nocturne/cenang.jpg', titleKey: 'home.inspTitle3', metaKey: 'home.inspMeta3', pillKey: 'home.inspPill3', badge: '5' },
]
const GROUPS: Group[] = ['solo', 'couple', 'family']
const PACES: Pace[] = ['slow', 'normal', 'dense']
const LEVELS: Level[] = ['low', 'mid', 'high']
const DEFAULT_PREFS: Prefs = { group: 'couple', pace: 'normal', level: 'mid' }

const router = useRouter()
const user = useUserStore()
const loading = useGlobalLoading()
const toast = useGlobalToast()

const query = ref('')
const today = new Date(new Date().setHours(0, 0, 0, 0)).getTime()
const startDate = ref(addDays(new Date(today), 30).getTime())
const showDate = ref(false)
const showQuestions = ref(false)
const focusComposer = ref(false)
const prefs = reactive<Prefs>({ ...DEFAULT_PREFS })
const destinations = ref<DestinationBrief[]>([])
const generating = ref(false)
const recent = ref<TripSummary | null>(null)

const supported = computed(() => destinations.value.map(item => item.name).join('、'))
const startLabel = computed(() => {
  const date = new Date(startDate.value)
  return `${monthDay(date)} ${weekdayName(date)}`
})
const travelersLabel = computed(() => {
  if (prefs.group === 'solo') {
    return i18nText('home.travelersSolo')
  }
  return prefs.group === 'family' ? i18nText('home.travelersFamily') : i18nText('home.travelersCouple')
})
const activePill = computed(() => {
  const match = INSPIRATIONS.find(item => item.query === query.value)
  return match?.pillKey || ''
})

onShow(async () => {
  syncPrefs()
  const draft = uni.getStorageSync('tc:home-draft')
  if (draft) {
    query.value = String(draft)
    uni.removeStorageSync('tc:home-draft')
  }
  if (user.isLoggedIn) {
    user.refresh().then(() => {
      if (!showQuestions.value) {
        syncPrefs()
      }
    })
    tripApi.list(1, 1).then((result) => {
      recent.value = result.list[0] || null
    }).catch(() => {
      // 最近行程只是快捷入口，失败不影响首页
    })
  }
  else {
    recent.value = null
  }
  if (destinations.value.length) {
    return
  }
  try {
    destinations.value = await destinationApi.list()
  }
  catch {
    // 列表只用于提示，失败不影响生成
  }
})

function syncPrefs() {
  Object.assign(prefs, user.profile?.prefs ?? DEFAULT_PREFS)
}

function focusInput() {
  uni.pageScrollTo({ scrollTop: 0, duration: 180 })
  focusComposer.value = false
  nextTick(() => {
    focusComposer.value = true
  })
}

function fillExample(value: string) {
  query.value = value
  focusInput()
}

function openQuestions() {
  if (!query.value.trim()) {
    toast.warning(i18nText('home.queryRequired'))
    return
  }
  if (!user.isLoggedIn) {
    router.push({ name: 'login' })
    return
  }
  // 基于已保存偏好（或默认值），按输入内容预选，仍可修改
  syncPrefs()
  if (/轻松|慢/.test(query.value)) {
    prefs.pace = 'slow'
  }
  showQuestions.value = true
}

function useDefaults() {
  syncPrefs()
  generate()
}

async function generate() {
  if (generating.value) {
    return
  }
  showQuestions.value = false
  generating.value = true
  loading.loading({ msg: i18nText('home.generating') })
  try {
    const trip = await tripApi.generate({
      query: query.value.trim(),
      startDate: toDateString(new Date(startDate.value)),
      prefs: { ...prefs },
    })
    router.push({ name: 'trip', params: { id: trip.id } })
  }
  catch {
    // 错误提示由请求层统一处理
  }
  finally {
    loading.close()
    generating.value = false
  }
}

function openRecent() {
  if (recent.value) {
    router.push({ name: 'trip', params: { id: recent.value.id } })
  }
}

function goTrips() {
  router.pushTab({ name: 'trips' })
}

function goMine() {
  if (user.isLoggedIn) {
    router.pushTab({ name: 'mine' })
  }
  else {
    router.push({ name: 'login' })
  }
}
</script>

<template>
  <view class="nc-page home">
    <nc-hero
      size="home"
      :title="i18nText('home.heroTitle')"
      :subtitle="i18nText('home.heroSubtitle')"
      media="/static/nocturne/beach.jpg"
      right-icon="user"
      @right="goMine"
    >
      <view class="home__memory" @click="fillExample(EXAMPLES[0])">
        <image class="home__memory-img" src="/static/nocturne/batu.jpg" mode="aspectFill" />
        <view class="home__memory-shade" />
        <view class="home__memory-text">
          <text class="home__memory-label">{{ i18nText('home.memoryLabel') }}</text>
          <text class="home__memory-place">{{ i18nText('home.memoryPlace') }}</text>
        </view>
      </view>
    </nc-hero>

    <view class="home__composer">
      <view class="home__composer-top">
        <view class="home__ai-badge">
          <wd-icon name="star" size="17px" />
        </view>
        <text class="home__ai-label">{{ i18nText('home.aiLabel') }}</text>
      </view>
      <textarea
        v-model="query"
        class="home__input"
        :focus="focusComposer"
        :maxlength="200"
        auto-height
        :placeholder="i18nText('home.queryPlaceholder')"
        placeholder-class="home__placeholder"
        @blur="focusComposer = false"
      />
      <view class="home__composer-meta">
        <view class="home__meta-chip" @click="showDate = true">
          <wd-icon name="calendar-line" size="15px" />
          <text>{{ startLabel }}</text>
        </view>
        <view class="home__meta-chip" @click="openQuestions">
          <wd-icon name="user" size="15px" />
          <text>{{ travelersLabel }}</text>
        </view>
        <view class="home__cta">
          <nc-button size="small" :loading="generating" @click="openQuestions">
            {{ i18nText('home.generateCta') }}
          </nc-button>
        </view>
      </view>
    </view>
    <wd-datetime-picker v-model="startDate" v-model:visible="showDate" type="date" :min-date="today" />

    <view class="nc-wrap">
      <view class="nc-section">
        <view class="nc-section__head">
          <text class="nc-section__title">{{ i18nText('home.continue') }}</text>
          <view class="nc-link" @click="goTrips">
            <text>{{ i18nText('home.viewTrips') }}</text>
          </view>
        </view>
        <view v-if="recent" class="home__recent" @click="openRecent">
          <image class="home__recent-img" :src="tripCover(recent.destinationCode)" mode="aspectFill" />
          <view class="home__recent-body">
            <text class="home__recent-title">{{ recent.title }}</text>
            <text class="home__recent-date">{{ tripDateRange(recent.startDate, recent.days) }}</text>
            <view class="home__recent-pills">
              <text class="home__recent-status">{{ tripStatusText(recent.startDate, recent.days) }}</text>
              <text class="home__recent-budget">{{ i18nText('trips.budget', { amount: formatCny(recent.totalCny) }) }}</text>
            </view>
          </view>
          <view class="home__round-arrow">
            <wd-icon name="arrow-right" size="18px" />
          </view>
        </view>
        <view v-else class="home__recent home__recent--empty" @click="focusInput">
          <view class="home__recent-empty-icon">
            <wd-icon name="compass" size="21px" />
          </view>
          <view class="home__recent-body">
            <text class="home__recent-title">{{ i18nText('home.noTrip') }}</text>
            <text class="home__recent-date">{{ i18nText('home.noTripHint') }}</text>
          </view>
          <view class="home__round-arrow home__round-arrow--light">
            <wd-icon name="arrow-right" size="17px" />
          </view>
        </view>
      </view>

      <view class="nc-section">
        <view class="nc-section__head">
          <text class="nc-section__title">{{ i18nText('home.inspirations') }}</text>
          <view class="nc-link" @click="fillExample(EXAMPLES[0])">
            <text>{{ i18nText('home.allInspirations') }}</text>
          </view>
        </view>
        <scroll-view scroll-x class="home__pills" :show-scrollbar="false" enable-flex>
          <view class="home__pills-track">
            <view
              v-for="item in INSPIRATIONS"
              :key="item.pillKey"
              class="home__pill"
              :class="{ 'home__pill--active': activePill === item.pillKey }"
              @click="fillExample(item.query)"
            >
              <text>{{ i18nText(item.pillKey) }}</text>
            </view>
          </view>
        </scroll-view>
      </view>
    </view>

    <scroll-view scroll-x class="home__insp-scroll" :show-scrollbar="false" enable-flex>
      <view class="home__insp-track">
        <view
          v-for="item in INSPIRATIONS"
          :key="item.titleKey"
          class="home__insp-card"
          @click="fillExample(item.query)"
        >
          <image class="home__insp-img" :src="item.image" mode="aspectFill" />
          <view class="home__insp-shade" />
          <text class="home__insp-badge">{{ i18nText('common.dayCount', { n: item.badge }) }}</text>
          <view class="home__insp-bottom">
            <view class="home__insp-texts">
              <text class="home__insp-title">{{ i18nText(item.titleKey) }}</text>
              <text class="home__insp-meta">{{ i18nText(item.metaKey) }}</text>
            </view>
            <view class="home__insp-arrow">
              <wd-icon name="arrow-right" size="17px" />
            </view>
          </view>
        </view>
      </view>
    </scroll-view>

    <view class="nc-wrap home__notes">
      <text v-if="supported">
        {{ i18nText('home.supported', { names: supported }) }}
      </text>
      <text v-if="getLocale() !== LanguageEnum.ZH_HANS">
        {{ i18nText('home.contentNote') }}
      </text>
    </view>

    <nc-sheet
      v-model="showQuestions"
      :eyebrow="i18nText('home.prefsEyebrow')"
      :title="i18nText('questions.title')"
      :description="i18nText('home.prefsDesc')"
    >
      <view class="prefs">
        <view class="prefs__row">
          <text class="prefs__label">{{ i18nText('questions.group') }}</text>
          <view class="prefs__chips">
            <view
              v-for="value in GROUPS"
              :key="value"
              class="prefs__chip"
              :class="{ 'prefs__chip--active': prefs.group === value }"
              @click="prefs.group = value"
            >
              {{ i18nText(`group.${value}`) }}
            </view>
          </view>
        </view>
        <view class="prefs__row">
          <text class="prefs__label">{{ i18nText('questions.pace') }}</text>
          <view class="prefs__chips">
            <view
              v-for="value in PACES"
              :key="value"
              class="prefs__chip"
              :class="{ 'prefs__chip--active': prefs.pace === value }"
              @click="prefs.pace = value"
            >
              {{ i18nText(`pace.${value}`) }}
            </view>
          </view>
        </view>
        <view class="prefs__row">
          <text class="prefs__label">{{ i18nText('questions.level') }}</text>
          <view class="prefs__chips">
            <view
              v-for="value in LEVELS"
              :key="value"
              class="prefs__chip"
              :class="{ 'prefs__chip--active': prefs.level === value }"
              @click="prefs.level = value"
            >
              {{ i18nText(`level.${value}`) }}
            </view>
          </view>
        </view>
        <view class="nc-sheet__actions">
          <nc-button variant="secondary" @click="useDefaults">
            {{ i18nText('questions.useDefault') }}
          </nc-button>
          <nc-button @click="generate">
            {{ i18nText('questions.confirm') }}
          </nc-button>
        </view>
      </view>
    </nc-sheet>
  </view>
</template>

<style lang="scss" scoped>
.home {
  &__memory {
    position: absolute;
    top: 140px;
    right: 12px;
    width: 112px;
    height: 162px;
    overflow: hidden;
    background: var(--nc-dusk);
    border: 1px solid rgba(255, 255, 255, 0.22);
    border-radius: 20px;
    box-shadow: 0 18px 34px rgba(0, 0, 0, 0.34);
    transform: rotate(1.6deg);
  }

  &__memory-img { width: 100%; height: 100%; }

  &__memory-shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(8, 8, 10, 0.06) 20%, rgba(8, 8, 10, 0.78) 100%);
  }

  &__memory-text {
    position: absolute;
    right: 12px;
    bottom: 14px;
    left: 12px;
    display: flex;
    flex-direction: column;
  }

  &__memory-label {
    font-family: var(--nc-font-num);
    font-size: 7px;
    font-weight: 600;
    letter-spacing: 1.1px;
    color: rgba(255, 255, 255, 0.72);
  }

  &__memory-place {
    margin-top: 4px;
    font-family: var(--nc-font-serif);
    font-size: 19px;
    font-weight: 700;
    line-height: 1.2;
    color: #fff;
  }

  &__composer {
    position: relative;
    z-index: 3;
    padding: 15px 15px 14px;
    margin: -76px 20px 0;
    background: linear-gradient(160deg, #FFFFFF 0%, #FBFBFD 58%, #F4F4F6 100%);
    border: 1px solid rgba(255, 255, 255, 0.9);
    border-radius: 28px;
    box-shadow: 0 22px 48px rgba(17, 17, 17, 0.15), 0 4px 14px rgba(17, 17, 17, 0.06);
    animation: nc-fade-up 0.55s cubic-bezier(0.22, 0.8, 0.26, 1) both;
  }

  &__composer-top { display: flex; gap: 10px; align-items: center; }

  &__ai-badge {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    color: #fff;
    background: linear-gradient(140deg, #2B2B2D, #111111);
    border-radius: 50%;
    box-shadow: 0 6px 14px rgba(17, 17, 17, 0.22);
  }

  &__ai-label { font-size: 12px; font-weight: 600; letter-spacing: 0.4px; color: var(--nc-fog); }

  &__input {
    display: block;
    width: 100%;
    min-height: 36px;
    padding: 10px 2px 6px;
    margin: 0;
    font-family: var(--nc-font-serif);
    font-size: 21px;
    font-weight: 700;
    line-height: 1.45;
    color: var(--nc-ink);
    background: transparent;
    border: none;
    outline: none;
    resize: none;
  }

  &__placeholder { color: #9A9AA0; font-weight: 500; }

  &__composer-meta {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-top: 6px;
  }

  &__meta-chip {
    display: inline-flex;
    gap: 5px;
    align-items: center;
    height: 32px;
    padding: 0 10px;
    font-family: var(--nc-font-num);
    font-size: 11.5px;
    color: var(--nc-fog);
    background: var(--nc-mist);
    border-radius: 999px;
  }

  &__cta { margin-left: auto; }
  &__cta :deep(.nc-button.wd-button) { min-width: 116px; height: 38px; padding: 0 15px; font-size: 13px; }

  &__recent {
    display: flex;
    gap: 12px;
    align-items: center;
    padding: 12px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);
  }

  &__recent-img {
    flex: 0 0 56px;
    width: 56px;
    height: 56px;
    border: 3px solid #fff;
    border-radius: 50%;
    box-shadow: 0 0 0 1px var(--nc-line), 0 6px 14px rgba(17, 17, 17, 0.12);
  }

  &__recent-body { display: flex; flex: 1; flex-direction: column; min-width: 0; }

  &__recent-title {
    overflow: hidden;
    font-family: var(--nc-font-serif);
    font-size: 17px;
    font-weight: 700;
    line-height: 1.35;
    color: var(--nc-ink);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__recent-date { margin-top: 3px; font-family: var(--nc-font-num); font-size: 11px; color: var(--nc-fog); }

  &__recent-pills { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 7px; }

  &__recent-status {
    padding: 3px 8px;
    font-size: 10.5px;
    font-weight: 600;
    color: #fff;
    background: var(--nc-ink);
    border-radius: 999px;
  }

  &__recent-budget { font-family: var(--nc-font-num); font-size: 10.5px; color: var(--nc-fog); }

  &__round-arrow {
    display: flex;
    flex: 0 0 40px;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    color: #fff;
    background: linear-gradient(140deg, #2B2B2D, #111111);
    border-radius: 50%;
    box-shadow: 0 8px 16px rgba(17, 17, 17, 0.2);
  }

  &__round-arrow--light {
    color: var(--nc-ink);
    background: var(--nc-mist);
    box-shadow: none;
  }

  &__recent--empty { background: linear-gradient(135deg, #FFFFFF 0%, #F4F4F6 100%); }

  &__recent-empty-icon {
    display: flex;
    flex: 0 0 48px;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border-radius: 50%;
  }

  &__pills { width: 100%; margin-bottom: 14px; }
  &__pills-track { display: flex; gap: 8px; width: max-content; padding-right: 20px; }

  &__pill {
    display: flex;
    align-items: center;
    height: 34px;
    padding: 0 16px;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--nc-ink);
    white-space: nowrap;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 999px;
  }

  &__pill--active {
    color: #fff;
    background: linear-gradient(135deg, #2B2B2D, #111111);
    border-color: transparent;
    box-shadow: 0 6px 14px rgba(17, 17, 17, 0.18);
  }

  &__insp-scroll { width: 100%; }
  &__insp-track { display: flex; gap: 12px; width: max-content; padding: 0 20px 8px; }

  &__insp-card {
    position: relative;
    width: 222px;
    height: 148px;
    overflow: hidden;
    background: var(--nc-dusk);
    border-radius: 24px;
    box-shadow: 0 14px 28px rgba(17, 17, 17, 0.16);
  }

  &__insp-img { position: absolute; inset: 0; width: 100%; height: 100%; }

  &__insp-shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(8, 8, 10, 0.10) 0%, rgba(8, 8, 10, 0.12) 38%, rgba(8, 8, 10, 0.82) 100%);
  }

  &__insp-badge {
    position: absolute;
    top: 10px;
    left: 10px;
    padding: 4px 10px;
    font-family: var(--nc-font-num);
    font-size: 10.5px;
    font-weight: 600;
    color: var(--nc-ink);
    background: rgba(255, 255, 255, 0.92);
    border-radius: 999px;
  }

  &__insp-bottom {
    position: absolute;
    right: 12px;
    bottom: 12px;
    left: 14px;
    display: flex;
    gap: 8px;
    align-items: flex-end;
    justify-content: space-between;
  }

  &__insp-texts { display: flex; flex: 1; flex-direction: column; min-width: 0; }

  &__insp-title {
    font-family: var(--nc-font-serif);
    font-size: 19px;
    font-weight: 700;
    line-height: 1.3;
    color: #fff;
  }

  &__insp-meta {
    margin-top: 3px;
    overflow: hidden;
    font-size: 10.5px;
    line-height: 1.4;
    color: rgba(255, 255, 255, 0.72);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__insp-arrow {
    display: flex;
    flex: 0 0 34px;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    color: #fff;
    background: rgba(255, 255, 255, 0.14);
    border: 1px solid rgba(255, 255, 255, 0.5);
    border-radius: 50%;
    backdrop-filter: blur(10px);
  }

  &__notes {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 14px;
    font-size: 11px;
    line-height: 1.55;
    color: #85858A;
  }
}

.prefs {
  &__row { margin-bottom: 18px; }
  &__label { display: block; margin-bottom: 10px; font-size: 12px; font-weight: 500; color: var(--nc-fog); }
  &__chips { display: flex; flex-wrap: wrap; gap: 8px; }

  &__chip {
    display: flex;
    align-items: center;
    height: 36px;
    padding: 0 16px;
    font-size: 13px;
    font-weight: 500;
    color: var(--nc-ink);
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 999px;
  }

  &__chip--active {
    color: #fff;
    background: linear-gradient(135deg, #2B2B2D, #111111);
    border-color: transparent;
    box-shadow: 0 6px 14px rgba(17, 17, 17, 0.18);
  }
}
</style>
