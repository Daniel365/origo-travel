<script setup lang="ts">
import type { ContentAttraction, ContentPrompt, ContentRoute, DestinationBrief } from '@/api/types'
import { Apis } from '@/api'
import { useSiteConfigStore } from '@/store/siteConfigStore'

definePage({
  name: 'destination',
})

type Tab = 'routes' | 'prompts' | 'attractions'

const router = useRouter()
const siteConfig = useSiteConfigStore()
function goBack() {
  if (getCurrentPages().length > 1) {
    uni.navigateBack()
  }
  else {
    router.pushTab({ name: 'home' })
  }
}
const tab = ref<Tab>('routes')
const destinationCode = ref('')
const destinations = ref<DestinationBrief[]>([])
const routes = ref<ContentRoute[]>([])
const prompts = ref<ContentPrompt[]>([])
const attractions = ref<ContentAttraction[]>([])
const loading = ref(false)
const failed = ref(false)

const tabs: { key: Tab, labelKey: string }[] = [
  { key: 'routes', labelKey: 'content.routes' },
  { key: 'prompts', labelKey: 'content.prompts' },
  { key: 'attractions', labelKey: 'content.attractions' },
]

async function load() {
  loading.value = true
  failed.value = false
  try {
    const params = { destination_code: destinationCode.value || undefined }
    const [nextRoutes, nextPrompts, nextAttractions] = await Promise.all([
      Apis.content.listRoutes({ params, meta: { silent: true } }),
      Apis.content.listPrompts({ params, meta: { silent: true } }),
      Apis.content.listAttractions({ params, meta: { silent: true } }),
    ])
    routes.value = nextRoutes
    prompts.value = nextPrompts
    attractions.value = nextAttractions
  }
  catch {
    failed.value = true
  }
  finally {
    loading.value = false
  }
}

onShow(async () => {
  if (!destinations.value.length) {
    try {
      destinations.value = await Apis.destinations.list({ params: {}, meta: { silent: true } })
    }
    catch {
      // 筛选项失败不影响内容列表
    }
  }
  await load()
})

function useQuery(query: string) {
  uni.setStorageSync('tc:home-draft', query)
  router.pushTab({ name: 'home' })
}

function useRoute(route: ContentRoute) {
  const days = route.days ? `${route.days}天` : ''
  const place = route.cities?.length ? route.cities.join('+') : route.title
  useQuery(`${days}${place}`)
}

function usePrompt(prompt: ContentPrompt) {
  useQuery(prompt.content)
}
</script>

<template>
  <view class="nc-page destination">
    <nc-hero
      size="page"
      back
      :title="i18nText('content.routes')"
      :subtitle="`${i18nText('content.prompts')} · ${i18nText('content.attractions')}`"
      eyebrow="DESTINATION LIBRARY"
      ghost="Explore"
      :media="siteConfig.cover('destinationHero')"
      @back="goBack"
    />

    <view class="nc-wrap destination__body">
      <scroll-view scroll-x class="destination__tabs" :show-scrollbar="false" enable-flex>
        <view class="destination__tabs-track">
          <view
            v-for="item in tabs"
            :key="item.key"
            class="destination__tab"
            :class="{ 'destination__tab--active': tab === item.key }"
            @click="tab = item.key"
          >
            {{ i18nText(item.labelKey) }}
          </view>
        </view>
      </scroll-view>

      <view v-if="destinations.length" class="destination__filters">
        <view
          class="destination__filter"
          :class="{ 'destination__filter--active': !destinationCode }"
          @click="destinationCode = ''; load()"
        >
          {{ i18nText('circles.tabs.all') }}
        </view>
        <view
          v-for="item in destinations"
          :key="item.code"
          class="destination__filter"
          :class="{ 'destination__filter--active': destinationCode === item.code }"
          @click="destinationCode = item.code; load()"
        >
          {{ item.name }}
        </view>
      </view>

      <view v-if="failed" class="destination__state">
        <text>{{ i18nText('circles.loadFailed') }}</text>
        <view class="nc-link" @click="load">
          <text>{{ i18nText('common.retry') }}</text>
        </view>
      </view>
      <view v-else-if="loading" class="destination__state">
        <wd-loading :text="i18nText('common.loading')" />
      </view>

      <template v-else>
        <view v-if="tab === 'routes'" class="destination__list">
          <view v-if="!routes.length" class="destination__state">
            <text>{{ i18nText('content.noRoutes') }}</text>
          </view>
          <view v-for="route in routes" :key="route.code" class="destination__card" @click="useRoute(route)">
            <view class="destination__card-head">
              <text class="destination__card-title">
                {{ route.title }}
              </text>
              <text class="destination__badge">
                {{ i18nText('content.days', { n: route.days }) }}
              </text>
            </view>
            <text v-if="route.subtitle" class="destination__card-desc">
              {{ route.subtitle }}
            </text>
            <view v-if="route.highlights.length" class="destination__tags">
              <text v-for="item in route.highlights" :key="item" class="destination__tag">
                {{ item }}
              </text>
            </view>
            <view class="destination__card-foot">
              <text>{{ i18nText('content.useRoute') }}</text>
              <wd-icon name="arrow-right" size="15px" />
            </view>
          </view>
        </view>

        <view v-else-if="tab === 'prompts'" class="destination__list">
          <view v-if="!prompts.length" class="destination__state">
            <text>{{ i18nText('content.noPrompts') }}</text>
          </view>
          <view v-for="prompt in prompts" :key="prompt.code" class="destination__card" @click="usePrompt(prompt)">
            <view class="destination__card-head">
              <text class="destination__card-title">
                {{ prompt.title }}
              </text>
              <text v-if="prompt.tag" class="destination__badge">
                {{ prompt.tag }}
              </text>
            </view>
            <text class="destination__card-desc">
              {{ prompt.content }}
            </text>
            <view class="destination__card-foot">
              <text>{{ i18nText('content.usePrompt') }}</text>
              <wd-icon name="arrow-right" size="15px" />
            </view>
          </view>
        </view>

        <view v-else class="destination__list">
          <view v-if="!attractions.length" class="destination__state">
            <text>{{ i18nText('content.noAttractions') }}</text>
          </view>
          <view v-for="item in attractions" :key="item.code" class="destination__card destination__card--plain">
            <view class="destination__card-head">
              <text class="destination__card-title">
                {{ item.name }}
              </text>
              <text v-if="item.category" class="destination__badge">
                {{ item.category }}
              </text>
            </view>
            <text v-if="item.summary" class="destination__card-desc">
              {{ item.summary }}
            </text>
            <view v-if="item.tags.length" class="destination__tags">
              <text v-for="tag in item.tags" :key="tag" class="destination__tag">
                {{ tag }}
              </text>
            </view>
          </view>
        </view>
      </template>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.destination {
  &__body { position: relative; z-index: 2; margin-top: -58px; }
  &__tabs { width: 100%; margin-bottom: 12px; }
  &__tabs-track { display: flex; gap: 8px; width: max-content; padding-right: 20px; }
  &__tab {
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
  &__tab--active {
    color: #fff;
    background: var(--nc-ink);
    border-color: transparent;
  }
  &__filters { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
  &__filter {
    padding: 5px 12px;
    font-size: 11.5px;
    color: var(--nc-fog);
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 999px;
  }
  &__filter--active { color: var(--nc-ink); background: var(--nc-mist); border-color: var(--nc-ink); }
  &__list { display: flex; flex-direction: column; gap: 10px; }
  &__card {
    padding: 14px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);
  }
  &__card--plain { box-shadow: none; }
  &__card-head { display: flex; gap: 8px; align-items: center; justify-content: space-between; }
  &__card-title { font-family: var(--nc-font-serif); font-size: 16px; font-weight: 700; color: var(--nc-ink); }
  &__badge {
    flex: 0 0 auto;
    padding: 3px 8px;
    font-size: 10.5px;
    color: var(--nc-fog);
    background: var(--nc-mist);
    border-radius: 999px;
  }
  &__card-desc { display: block; margin-top: 6px; font-size: 12px; line-height: 1.55; color: var(--nc-fog); }
  &__tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  &__tag { padding: 2px 8px; font-size: 10.5px; color: var(--nc-ink); background: var(--nc-mist); border-radius: 999px; }
  &__card-foot {
    display: flex;
    gap: 4px;
    align-items: center;
    justify-content: flex-end;
    margin-top: 10px;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--nc-ink);
  }
  &__state {
    display: flex;
    flex-direction: column;
    gap: 10px;
    align-items: center;
    padding: 36px 16px;
    font-size: 12.5px;
    color: var(--nc-fog);
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
  }
}
</style>
