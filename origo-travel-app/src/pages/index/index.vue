<script setup lang="ts">
import type { ContentPrompt, ContentRoute, Group, Level, Pace, PreferenceOption, Prefs, TripSummary } from '@/api/types'
import type { GeneratePayload, GenerateProgressEvent, GenerateTaskState } from '@/utils/generateStream'
import { ApiError, Apis, errorText } from '@/api'
import { localeManager } from '@/locales'
import { useSiteConfigStore } from '@/store/siteConfigStore'
import { fetchGenerateState, GenerateStreamError, isAbortError, streamGenerate } from '@/utils/generateStream'
import { onSocketEvent } from '@/utils/socket'

definePage({
  name: 'home',
  layout: 'tabbar',
})

const GROUPS: Group[] = ['solo', 'couple', 'family']
const PACES: Pace[] = ['slow', 'normal', 'dense']
const LEVELS: Level[] = ['low', 'mid', 'high']
const DEFAULT_PREFS: Prefs = { group: 'couple', pace: 'normal', level: 'mid', interests: [] }

const router = useRouter()
const user = useUserStore()
const siteConfig = useSiteConfigStore()
const toast = useGlobalToast()
const dialog = useGlobalDialog()

const query = ref('')
const today = new Date(new Date().setHours(0, 0, 0, 0)).getTime()
const startDate = ref(addDays(new Date(today), 30).getTime())
const showDate = ref(false)
const showQuestions = ref(false)
const focusComposer = ref(false)
const prefs = reactive<Prefs>({ ...DEFAULT_PREFS, interests: [] })
const routes = ref<ContentRoute[]>([])
const prompts = ref<ContentPrompt[]>([])
const generating = ref(false)
const genProgress = ref({ percent: 0, stage: 'parsing', aiAssist: false })
const recent = ref<TripSummary | null>(null)
let abortController: AbortController | null = null
let activeTaskId = ''
let stopProgressSocket: (() => void) | null = null
/** 结果是否已被某条通道（SSE 结果 / 状态回查 / Socket 重连同步）消费，防止重复跳转 */
let finishHandled = false
const RECOVER_POLL_MS = 1500
const RECOVER_TIMEOUT_MS = 120_000

const GEN_STAGE_KEYS: Record<string, string> = {
  parsing: 'home.genParsing',
  kb_match: 'home.genMatching',
  ai_generating: 'home.genAiAssist',
  assembling: 'home.genAssembling',
  validating: 'home.genValidating',
  saving: 'home.genSaving',
  done: 'home.genDone',
}

const genStageText = computed(() => {
  const { stage, aiAssist } = genProgress.value
  const key = (aiAssist && stage === 'ai_generating' ? 'home.genAiAssist' : GEN_STAGE_KEYS[stage]) || 'home.genParsing'
  return i18nText(key)
})

const startLabel = computed(() => {
  const date = new Date(startDate.value)
  return `${monthDay(date)} ${weekdayName(date)}`
})

const interestOptions = computed(() => siteConfig.preferenceOptions)

function interestLabel({ option }: { option: PreferenceOption }): string {
  const lang = localeManager.current
  return option.label[lang] || option.label['zh-Hans'] || option.code
}

function toggleInterest(code: string) {
  const current = prefs.interests ?? []
  prefs.interests = current.includes(code)
    ? current.filter(item => item !== code)
    : [...current, code]
}
const travelersLabel = computed(() => {
  if (prefs.group === 'solo') {
    return i18nText('home.travelersSolo')
  }
  return prefs.group === 'family' ? i18nText('home.travelersFamily') : i18nText('home.travelersCouple')
})
const activePrompt = computed(() => prompts.value.find(item => item.content === query.value)?.code || '')

onShow(async () => {
  syncPrefs()
  if (user.isLoggedIn) {
    user.refresh().then(() => {
      if (!showQuestions.value) {
        syncPrefs()
      }
    })
    Apis.trips.list({ params: { page: 1, page_size: 1 } }).then((result) => {
      recent.value = result.list[0] || null
    }).catch(() => {
      // 最近行程只是快捷入口，失败不影响首页
    })
  }
  else {
    recent.value = null
    void user.ensureGuestSession()
  }
  if (!routes.value.length) {
    Apis.content.listRoutes({ params: {}, meta: { silent: true } }).then((data) => {
      routes.value = data
    }).catch(() => {
      // 推荐路线只用于灵感，失败不影响首页
    })
  }
  if (!prompts.value.length) {
    Apis.content.listPrompts({ params: {}, meta: { silent: true } }).then((data) => {
      prompts.value = data
    }).catch(() => {
      // 灵感提示词只用于灵感，失败不影响首页
    })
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
  if (generating.value) {
    return
  }
  if (!query.value.trim()) {
    toast.warning(i18nText('home.queryRequired'))
    return
  }
  if (!user.isLoggedIn) {
    // 访客也可体验问答与一次免费生成
    void user.ensureGuestSession()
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

function createTaskId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

function resetProgress() {
  genProgress.value = { percent: 0, stage: 'parsing', aiAssist: false }
}

function applyProgress(event: GenerateProgressEvent) {
  const percent = Number.isFinite(event.progress)
    ? Math.min(100, Math.max(0, Math.round(event.progress)))
    : genProgress.value.percent
  const stage = event.stage || genProgress.value.stage
  genProgress.value = {
    percent,
    stage,
    aiAssist: Boolean(event.ai_assist) || stage === 'ai_generating' || genProgress.value.aiAssist,
  }
}

/** 取消生成或页面卸载时中断流并复位状态 */
function abortGenerate() {
  const controller = abortController
  abortController = null
  controller?.abort()
  generating.value = false
  resetProgress()
}

async function generate() {
  if (generating.value) {
    return
  }
  const bearer = user.token || await user.ensureGuestSession()
  if (!bearer) {
    toast.warning(i18nText('guest.initFailed'))
    return
  }
  showQuestions.value = false
  generating.value = true
  resetProgress()
  const controller = new AbortController()
  abortController = controller
  const taskId = createTaskId()
  activeTaskId = taskId
  finishHandled = false
  const payload: GeneratePayload = {
    query: query.value.trim(),
    start_date: toDateString(new Date(startDate.value)),
    prefs: { ...prefs },
  }
  try {
    const result = await streamGenerate({
      payload,
      token: bearer,
      task_id: taskId,
      signal: controller.signal,
      onProgress: (event) => {
        if (abortController !== controller) {
          return
        }
        applyProgress(event)
      },
    })
    if (abortController !== controller || finishHandled) {
      return
    }
    finishHandled = true
    router.push({ name: 'trip', params: { id: result.trip.id } })
  }
  catch (error) {
    if (abortController !== controller || isAbortError(error)) {
      return
    }
    // 非 H5 回退走请求层，错误提示已由 handlers 统一弹出，避免重复 toast
    if (error instanceof ApiError) {
      return
    }
    const code = error instanceof GenerateStreamError ? error.code : 'UNKNOWN'
    // SSE 断线（网络错误 / 流被代理或网关提前切断）：服务端任务仍在继续，改为按 taskId 回查
    if ((code === 'NETWORK_ERROR' || code === 'UNKNOWN') && !finishHandled) {
      const handled = await recoverGeneration(taskId, controller)
      if (handled || abortController !== controller) {
        return
      }
    }
    if (code === 'TRIP_GENERATE_LIMIT_REACHED' && !user.isLoggedIn) {
      void user.refreshGuest()
      dialog.confirm({
        title: i18nText('guest.trialExhaustedTitle'),
        msg: i18nText('guest.trialExhaustedMsg'),
        success: () => {
          router.push({ name: 'login' })
        },
      })
      return
    }
    const message = error instanceof Error ? error.message.trim() : ''
    toast.error(message || errorText(code))
  }
  finally {
    if (abortController === controller) {
      abortController = null
      activeTaskId = ''
      generating.value = false
      resetProgress()
    }
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

/**
 * 读取一次服务端任务状态并同步到界面。
 * 返回 'running' 继续轮询；'done' / 'error' / 'gone' 结束；'invalid' 本次查询失败可重试。
 */
async function syncTaskState(
  taskId: string,
  controller: AbortController,
): Promise<'running' | 'done' | 'error' | 'gone' | 'invalid'> {
  const state: GenerateTaskState | null = await fetchGenerateState({ token: user.token || user.guestToken, task_id: taskId })
  if (abortController !== controller) {
    return 'gone'
  }
  if (!state) {
    return 'invalid'
  }
  if (state.task_id && state.task_id !== taskId) {
    return 'gone'
  }
  if (state.status === 'running') {
    applyProgress({
      task_id: taskId,
      stage: state.stage || 'parsing',
      progress: state.progress ?? genProgress.value.percent,
      ai_assist: state.ai_assist,
      destination: state.destination,
      message: state.message,
    })
    return 'running'
  }
  if (state.status === 'done') {
    if (!state.trip_id) {
      return 'gone'
    }
    if (!finishHandled) {
      finishHandled = true
      applyProgress({ task_id: taskId, stage: 'done', progress: 100, ai_assist: state.ai_assist })
      router.push({ name: 'trip', params: { id: state.trip_id } })
    }
    return 'done'
  }
  if (state.status === 'error') {
    if (!finishHandled) {
      finishHandled = true
      toast.error(state.message || errorText(state.code || 'UNKNOWN'))
    }
    return 'error'
  }
  return 'gone'
}

/** 生成中 SSE 断开：轮询任务状态直到出结果 / 明确失败 / 超时；返回 true 表示已接管本次错误提示或跳转 */
async function recoverGeneration(taskId: string, controller: AbortController): Promise<boolean> {
  const deadline = Date.now() + RECOVER_TIMEOUT_MS
  let sawTask = false
  while (Date.now() < deadline) {
    if (abortController !== controller) {
      return true
    }
    const status = await syncTaskState(taskId, controller)
    if (abortController !== controller) {
      return true
    }
    if (status === 'done' || status === 'error') {
      return true
    }
    if (status === 'running') {
      sawTask = true
    }
    if (status === 'gone') {
      // 任务从未登记：交回原错误提示；登记过又消失（过期/被清理）：按超时失败处理
      if (sawTask) {
        toast.error(errorText('UNKNOWN'))
        return true
      }
      return false
    }
    await wait(RECOVER_POLL_MS)
  }
  if (abortController !== controller) {
    return true
  }
  if (sawTask) {
    toast.error(errorText('UNKNOWN'))
    return true
  }
  return false
}

/** 通过 Socket.IO 订阅 AI 行程生成进度：H5 的 SSE 为主通道，Socket 作为实时冗余 / 非 H5 回退时的进度来源 */
onMounted(() => {
  const offProgress = onSocketEvent<GenerateProgressEvent>('ai:generate:progress', (event) => {
    if (!generating.value || !activeTaskId) {
      return
    }
    if (event.task_id && event.task_id !== activeTaskId) {
      return
    }
    applyProgress(event)
  })
  // Socket 重连成功（如网络恢复 / 页面从后台回前台）：按 taskId 对齐一次任务状态，补齐断开期间丢失的事件
  const offEstablished = onSocketEvent('connection:established', () => {
    if (!generating.value || !activeTaskId || !abortController) {
      return
    }
    const controller = abortController
    void syncTaskState(activeTaskId, controller)
  })
  stopProgressSocket = () => {
    offProgress()
    offEstablished()
  }
})

onUnmounted(() => {
  stopProgressSocket?.()
  stopProgressSocket = null
  abortGenerate()
})
onUnload(abortGenerate)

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

function goDestination() {
  router.push({ name: 'destination' })
}

function useRoute(route: ContentRoute) {
  const prompt = route.prompt_code
    ? prompts.value.find(item => item.code === route.prompt_code)
    : undefined
  if (prompt) {
    fillExample(prompt.content)
    return
  }
  const days = route.days ? `${route.days}天` : ''
  const place = route.cities?.length ? route.cities.join('+') : route.title
  fillExample(`${days}${place}`)
}

function useDefaultInspiration() {
  const first = routes.value[0]
  if (first) {
    useRoute(first)
    return
  }
  const prompt = prompts.value[0]
  if (prompt) {
    fillExample(prompt.content)
  }
}
</script>

<template>
  <view class="nc-page home">
    <nc-hero
      size="home"
      :title="i18nText('home.heroTitle')"
      :subtitle="i18nText('home.heroSubtitle')"
      :media="siteConfig.cover('homeHero')"
      right-icon="user"
      @right="goMine"
    >
      <view class="home__memory" @click="useDefaultInspiration">
        <image class="home__memory-img" :src="siteConfig.cover('homeGuide')" mode="aspectFill" />
        <view class="home__memory-shade" />
        <view class="home__memory-text">
          <text class="home__memory-label">
            {{ i18nText('home.memoryLabel') }}
          </text>
          <text class="home__memory-place">
            {{ i18nText('home.memoryPlace') }}
          </text>
        </view>
      </view>
    </nc-hero>

    <view class="home__composer">
      <view class="home__composer-top">
        <view class="home__ai-badge">
          <wd-icon name="star" size="17px" />
        </view>
        <text class="home__ai-label">
          {{ i18nText('home.aiLabel') }}
        </text>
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
          <nc-button size="small" :loading="generating" :disabled="generating" @click="openQuestions">
            {{ i18nText('home.generateCta') }}
          </nc-button>
        </view>
      </view>
      <view v-if="generating" class="home__gen">
        <view class="home__gen-head">
          <text class="home__gen-stage">
            {{ genStageText }}
          </text>
          <text class="home__gen-percent">
            {{ genProgress.percent }}%
          </text>
        </view>
        <wd-progress
          :percentage="genProgress.percent"
          :hide-text="true"
          :duration="10"
          color="#111111"
          custom-class="home__gen-bar"
        />
        <view class="home__gen-foot">
          <view class="home__gen-cancel" @click="abortGenerate">
            {{ i18nText('home.genCancel') }}
          </view>
        </view>
      </view>
    </view>
    <wd-datetime-picker v-model="startDate" v-model:visible="showDate" type="date" :min-date="today" />

    <view class="nc-wrap">
      <view class="nc-section">
        <view class="nc-section__head">
          <text class="nc-section__title">
            {{ i18nText('home.continue') }}
          </text>
          <view class="nc-link" @click="goTrips">
            <text>{{ i18nText('home.viewTrips') }}</text>
            <wd-icon name="arrow-right" size="13px" />
          </view>
        </view>
        <!-- 对齐 Figma 03 首页「继续规划」卡：圆形封面 + 标题/日期/状态胶囊 + 墨色圆形箭头 -->
        <view v-if="recent" class="home__recent" @click="openRecent">
          <view class="home__recent-thumb">
            <image
              class="home__recent-img"
              :src="siteConfig.coverOr('tripCardCover', tripCover(recent.destination_code))"
              mode="aspectFill"
            />
          </view>
          <view class="home__recent-body">
            <text class="home__recent-title">
              {{ recent.title }}
            </text>
            <text class="home__recent-date">
              {{ tripDateRange(recent.start_date, recent.days) }}
            </text>
            <view class="home__recent-tags">
              <text class="home__recent-pill">
                {{ tripStatusText(recent.start_date, recent.days) }}
              </text>
              <text v-if="recent.wedding" class="home__recent-warn">
                {{ i18nText('trip.wedding') }}
              </text>
            </view>
          </view>
          <view class="home__recent-arrow">
            <wd-icon name="arrow-right" size="20px" />
          </view>
        </view>
        <!-- 无行程时沿用同一张卡的版式，不退化成一行裸文字 -->
        <view v-else class="home__recent home__recent--empty" @click="focusInput">
          <view class="home__recent-thumb home__recent-thumb--empty">
            <wd-icon name="plus" size="22px" />
          </view>
          <view class="home__recent-body">
            <text class="home__recent-title">
              {{ i18nText('home.noTrip') }}
            </text>
            <text class="home__recent-date home__recent-date--wrap">
              {{ i18nText('home.noTripHint') }}
            </text>
          </view>
          <view class="home__recent-arrow">
            <wd-icon name="arrow-right" size="20px" />
          </view>
        </view>
      </view>

      <view v-if="routes.length" class="nc-section">
        <view class="nc-section__head">
          <text class="nc-section__title">
            {{ i18nText('content.routes') }}
          </text>
          <view class="nc-link" @click="goDestination">
            <text>{{ i18nText('content.open') }}</text>
          </view>
        </view>
        <scroll-view scroll-x class="home__insp-scroll" :show-scrollbar="false" enable-flex>
          <view class="home__insp-track">
            <view
              v-for="route in routes"
              :key="route.code"
              class="home__insp-card"
              @click="useRoute(route)"
            >
              <image
                v-if="route.cover_url"
                class="home__insp-img"
                :src="route.cover_url"
                mode="aspectFill"
              />
              <view class="home__insp-shade" />
              <text class="home__insp-badge">
                {{ i18nText('common.dayCount', { n: route.days }) }}
              </text>
              <view class="home__insp-bottom">
                <view class="home__insp-texts">
                  <text class="home__insp-title">
                    {{ route.title }}
                  </text>
                  <text class="home__insp-meta">
                    {{ route.subtitle }}
                  </text>
                </view>
                <view class="home__insp-arrow">
                  <wd-icon name="arrow-right" size="17px" />
                </view>
              </view>
            </view>
          </view>
        </scroll-view>
      </view>

      <view v-if="prompts.length" class="nc-section">
        <view class="nc-section__head">
          <text class="nc-section__title">
            {{ i18nText('content.prompts') }}
          </text>
        </view>
        <scroll-view scroll-x class="home__pills" :show-scrollbar="false" enable-flex>
          <view class="home__pills-track">
            <view
              v-for="prompt in prompts"
              :key="prompt.code"
              class="home__pill"
              :class="{ 'home__pill--active': activePrompt === prompt.code }"
              @click="fillExample(prompt.content)"
            >
              <text>{{ prompt.tag || prompt.title }}</text>
            </view>
          </view>
        </scroll-view>
      </view>
    </view>

    <nc-sheet
      v-model="showQuestions"
      :eyebrow="i18nText('home.prefsEyebrow')"
      :title="i18nText('questions.title')"
      :description="i18nText('home.prefsDesc')"
    >
      <view class="prefs">
        <view class="prefs__row">
          <text class="prefs__label">
            {{ i18nText('questions.group') }}
          </text>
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
          <text class="prefs__label">
            {{ i18nText('questions.pace') }}
          </text>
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
          <text class="prefs__label">
            {{ i18nText('questions.level') }}
          </text>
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
        <view v-if="interestOptions.length" class="prefs__row">
          <text class="prefs__label">
            {{ i18nText('questions.interests') }}
          </text>
          <view class="prefs__chips">
            <view
              v-for="option in interestOptions"
              :key="option.code"
              class="prefs__chip"
              :class="{ 'prefs__chip--active': prefs.interests?.includes(option.code) }"
              @click="toggleInterest(option.code)"
            >
              {{ interestLabel({ option }) }}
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

  &__gen {
    padding: 12px 2px 2px;
    margin-top: 12px;
    border-top: 1px solid var(--nc-line);
  }

  &__gen-head {
    display: flex;
    gap: 10px;
    align-items: baseline;
    justify-content: space-between;
  }

  &__gen-stage {
    flex: 1;
    min-width: 0;
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1.5;
    color: var(--nc-ink);
    word-break: break-word;
  }

  &__gen-percent {
    flex: 0 0 auto;
    font-family: var(--nc-font-num);
    font-size: 13px;
    font-weight: 600;
    color: var(--nc-ink);
  }

  &__gen-bar {
    margin-top: 8px;
    --wot-progress-bg: #ECECEF;
    --wot-progress-color: #111111;
    --wot-progress-bar-height: 6px;
    --wot-progress-radius: 999px;
  }

  &__gen-foot {
    display: flex;
    justify-content: flex-end;
    margin-top: 10px;
  }

  &__gen-cancel {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 30px;
    padding: 0 14px;
    font-size: 12px;
    font-weight: 500;
    color: var(--nc-fog);
    background: var(--nc-mist);
    border-radius: 999px;
  }

  &__gen-cancel:active { opacity: 0.7; }

  &__recent {
    display: flex;
    gap: 14px;
    align-items: center;
    padding: 12px 14px 12px 12px;
    color: var(--nc-ink);
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 24px;
    box-shadow: var(--nc-shadow-card);
  }

  &__recent-thumb {
    flex: 0 0 auto;
    width: 70px;
    height: 70px;
    overflow: hidden;
    background: var(--nc-canvas);
    border: 3px solid #fff;
    border-radius: 50%;
    box-shadow: 0 0 0 1px rgba(17, 17, 17, 0.06), 0 6px 14px rgba(17, 17, 17, 0.16);
  }

  &__recent-img {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: 50%;
  }

  &__recent-thumb--empty {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--nc-ink);
    background: var(--nc-canvas);
  }

  &__recent-body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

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

  &__recent-date {
    overflow: hidden;
    font-size: 11.5px;
    line-height: 1.5;
    color: var(--nc-fog);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__recent-date--wrap {
    white-space: normal;
  }

  &__recent-tags {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-top: 4px;
  }

  &__recent-pill {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 10px;
    font-size: 11px;
    font-weight: 600;
    color: #fff;
    white-space: nowrap;
    background: var(--nc-ink);
    border-radius: 999px;
  }

  &__recent-warn {
    font-size: 11.5px;
    font-weight: 500;
    color: var(--nc-warn);
    white-space: nowrap;
  }

  &__recent-arrow {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 42px;
    height: 42px;
    color: #fff;
    background: linear-gradient(180deg, #2B2B2D 0%, #111111 100%);
    border-radius: 50%;
    box-shadow: var(--nc-shadow-action);
  }

  &__recent--empty {
    padding-top: 14px;
    padding-bottom: 14px;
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
