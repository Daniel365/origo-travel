<script setup lang="ts">
import type { MembershipBenefitPersonalView, MembershipOverview, MembershipPlanView } from '@/api/types'
import { Apis } from '@/api'
import { useSiteConfigStore } from '@/store/siteConfigStore'

definePage({ name: 'membership' })

const user = useUserStore()
const siteConfig = useSiteConfigStore()
const router = useRouter()
const toast = useGlobalToast()

const overview = ref<MembershipOverview | null>(null)
const plans = ref<MembershipPlanView[]>([])
const selected = ref<string[]>([])
const loading = ref(false)
const failed = ref(false)
const saving = ref(false)

const isMember = computed(() => overview.value?.plan === 'member')
const limit = computed(() => Math.max(1, overview.value?.customizable_limit || 4))

const usagePercent = computed(() => {
  const data = overview.value
  if (!data || data.daily_generate_limit <= 0) {
    return 0
  }
  return Math.min(100, Math.round((data.generated_today / data.daily_generate_limit) * 100))
})

const usageLeft = computed(() => {
  const data = overview.value
  if (!data) {
    return 0
  }
  return Math.max(0, data.daily_generate_limit - data.generated_today)
})

const untilLabel = computed(() => {
  const data = overview.value
  if (!data) {
    return ''
  }
  if (!data.member_until) {
    return i18nText('membership.longTerm')
  }
  const date = new Date(data.member_until)
  return Number.isNaN(date.getTime()) ? data.member_until.slice(0, 10) : toDateString(date)
})

const customizableBenefits = computed(() => overview.value?.benefits.filter(item => item.customizable) ?? [])
const hasCustomizable = computed(() => isMember.value && customizableBenefits.value.length > 0)

const selectedSet = computed(() => new Set(selected.value))

const benefitsDirty = computed(() => {
  const data = overview.value
  if (!data) {
    return false
  }
  return [...data.selected_codes].sort().join(',') !== [...selected.value].sort().join(',')
})

function planPrice(plan: MembershipPlanView) {
  if (plan.price_cny <= 0) {
    return i18nText('membership.priceFree')
  }
  if (plan.period_days <= 0) {
    return i18nText('membership.priceLong', { price: plan.price_cny })
  }
  return i18nText('membership.priceLine', { price: plan.price_cny, days: plan.period_days })
}

/** 多规格下按用户实际分配的规格编码高亮；未分配编码时按有效档位回退 */
function isCurrentPlan(plan: MembershipPlanView) {
  const ov = overview.value
  if (!ov) {
    return false
  }
  return ov.plan_code ? ov.plan_code === plan.code : plan.code === ov.plan
}

function benefitIcon(name: string) {
  return name && /^[a-z0-9-]+$/.test(name) ? name : 'star'
}

function applyOverview(data: MembershipOverview) {
  overview.value = data
  selected.value = data.selected_codes.filter(code => data.benefits.some(item => item.customizable && item.code === code)).slice(0, limit.value)
}

async function load() {
  if (loading.value) {
    return
  }
  loading.value = true
  failed.value = false
  try {
    // 方案目录失败不挡住「我的会员」；保留上次目录或为空
    const [me, catalog] = await Promise.all([
      Apis.membership.details(),
      Apis.membership.list({ params: {}, meta: { silent: true } }).catch(() => null),
    ])
    applyOverview(me)
    if (catalog) {
      plans.value = catalog.plans.filter(plan => plan.enabled)
    }
  }
  catch {
    failed.value = true
  }
  finally {
    loading.value = false
  }
}

onShow(() => {
  if (!user.isLoggedIn) {
    return
  }
  load()
})

function onBenefitClick(item: MembershipBenefitPersonalView) {
  if (!item.customizable) {
    return
  }
  if (!isMember.value) {
    toast.info(i18nText('membership.memberOnlyHint'))
    return
  }
  const index = selected.value.indexOf(item.code)
  if (index >= 0) {
    selected.value.splice(index, 1)
    return
  }
  if (selected.value.length >= limit.value) {
    toast.warning(i18nText('membership.limitReached', { limit: limit.value }))
    return
  }
  selected.value.push(item.code)
}

async function saveBenefits() {
  if (saving.value || !overview.value || !hasCustomizable.value) {
    return
  }
  saving.value = true
  try {
    const updated = await Apis.membership.saveBenefits({ data: { codes: [...selected.value] } })
    applyOverview(updated)
    toast.success(i18nText('membership.saved'))
    // 会员档案里的展示信息（方案标签等）同步刷新；失败不影响当前页
    user.refresh().catch(() => {})
  }
  catch {
    // 请求层已 toast；保留当前勾选供重试
  }
  finally {
    saving.value = false
  }
}

function contactOps() {
  // 本期不接支付、不跳外链：只提示联系运营人工开通
  toast.info(i18nText('membership.contactHint'))
}

function goBack() {
  if (getCurrentPages().length > 1) {
    uni.navigateBack()
  }
  else {
    uni.switchTab({ url: '/pages/mine/index' })
  }
}

function goLogin() {
  router.push({ name: 'login' })
}
</script>

<template>
  <view class="nc-page member">
    <nc-hero
      size="page"
      :title="i18nText('membership.heroTitle')"
      :subtitle="i18nText('membership.heroSubtitle')"
      ghost="Member"
      :media="siteConfig.cover('membershipHero')"
      :back="true"
      @back="goBack"
    />

    <view class="nc-wrap member__body">
      <template v-if="user.isLoggedIn">
        <!-- 首次加载 -->
        <view v-if="loading && !overview" class="member__state">
          <wd-loading :text="i18nText('common.loading')" />
        </view>

        <!-- 首次加载失败 -->
        <view v-else-if="failed && !overview" class="member__state">
          <nc-empty
            icon="info-circle"
            :title="i18nText('membership.loadFailedTitle')"
            :description="i18nText('membership.loadFailedDesc')"
            :action="i18nText('common.retry')"
            @action="load"
          />
        </view>

        <template v-else-if="overview">
          <!-- 加载失败但已有旧数据：保留展示 + 重试入口 -->
          <view v-if="failed" class="member__stale" @click="load">
            <text>{{ i18nText('membership.loadFailedTitle') }}</text>
            <text class="member__stale-action">
              {{ i18nText('common.retry') }}
            </text>
          </view>

          <!-- 当前方案卡 -->
          <view class="member__current" :class="{ 'member__current--member': isMember }">
            <view v-if="isMember" class="member__glow member__glow--warm" />
            <view v-if="isMember" class="member__glow member__glow--cool" />

            <view class="member__current-head">
              <view class="member__current-titles">
                <text class="member__eyebrow">
                  {{ i18nText('membership.currentTitle') }}
                </text>
                <text class="member__plan-name nc-serif">
                  {{ overview.plan_name }}
                </text>
              </view>
              <view class="member__state-pill">
                <text class="nc-dot" :class="isMember ? 'nc-dot--sunset' : 'nc-dot--muted'" />
                <text>{{ isMember ? i18nText('membership.memberActive') : i18nText('membership.freePlanState') }}</text>
              </view>
            </view>

            <view v-if="isMember" class="member__until">
              <text class="member__until-label">
                {{ i18nText('membership.validUntil') }}
              </text>
              <text class="member__until-date nc-num">
                {{ untilLabel }}
              </text>
            </view>

            <view class="member__usage">
              <view class="member__usage-head">
                <text class="member__usage-label">
                  {{ i18nText('membership.todayUsage') }}
                </text>
                <text class="member__usage-value nc-num">
                  {{ i18nText('membership.usageValue', { used: overview.generated_today, limit: overview.daily_generate_limit }) }}
                </text>
              </view>
              <view class="member__usage-track">
                <view class="member__usage-fill" :style="{ width: `${usagePercent}%` }" />
              </view>
              <text class="member__usage-left">
                {{ i18nText('membership.usageLeft', { left: usageLeft }) }}
              </text>
            </view>
          </view>

          <!-- 方案说明（展示价，不提供支付） -->
          <view v-if="plans.length" class="nc-section">
            <view class="nc-section__head">
              <text class="nc-section__title">
                {{ i18nText('membership.plansTitle') }}
              </text>
            </view>
            <text class="member__desc">
              {{ i18nText('membership.plansDesc') }}
            </text>

            <view class="member__plans">
              <view
                v-for="plan in plans"
                :key="plan.code"
                class="member__plan"
                :class="{ 'member__plan--current': isCurrentPlan(plan) }"
              >
                <view class="member__plan-main">
                  <view class="member__plan-head">
                    <text class="member__plan-name">
                      {{ plan.name }}
                    </text>
                    <text v-if="isCurrentPlan(plan)" class="member__badge">
                      {{ i18nText('membership.currentBadge') }}
                    </text>
                  </view>
                  <text v-if="plan.tagline" class="member__plan-tagline">
                    {{ plan.tagline }}
                  </text>
                  <text v-if="plan.description" class="member__plan-desc">
                    {{ plan.description }}
                  </text>
                  <text class="member__plan-quota">
                    {{ i18nText('membership.dailyQuota', { n: plan.daily_generate_limit }) }}
                  </text>
                </view>
                <view class="member__plan-prices">
                  <text
                    v-if="plan.original_price_cny > plan.price_cny && plan.price_cny > 0"
                    class="member__plan-original nc-num"
                  >
                    {{ i18nText('common.money', { amount: plan.original_price_cny }) }}
                  </text>
                  <text class="member__plan-price nc-num">
                    {{ planPrice(plan) }}
                  </text>
                </view>
              </view>
            </view>
          </view>

          <!-- 权益列表 -->
          <view class="nc-section">
            <view class="nc-section__head">
              <text class="nc-section__title">
                {{ i18nText('membership.benefitsTitle') }}
              </text>
              <text class="nc-section__meta">
                {{ i18nText('membership.benefitsEyebrow') }}
              </text>
            </view>
            <text class="member__desc">
              {{ i18nText('membership.benefitsDesc') }}
            </text>

            <view v-if="!overview.benefits.length" class="member__empty">
              <text>{{ i18nText('membership.benefitsEmpty') }}</text>
            </view>

            <view v-else class="member__card">
              <view
                v-for="item in overview.benefits"
                :key="item.code"
                class="member__benefit"
                :class="{
                  'member__benefit--active': item.customizable && isMember && selectedSet.has(item.code),
                  'member__benefit--locked': item.customizable && !isMember,
                }"
                @click="onBenefitClick(item)"
              >
                <view class="member__benefit-icon">
                  <wd-icon :name="benefitIcon(item.icon)" size="16px" />
                </view>
                <view class="member__benefit-text">
                  <text class="member__benefit-title">
                    {{ item.title }}
                  </text>
                  <text v-if="item.description" class="member__benefit-desc">
                    {{ item.description }}
                  </text>
                </view>

                <!-- 可定制权益：会员可勾选 -->
                <template v-if="item.customizable">
                  <view v-if="isMember" class="member__check" :class="{ 'member__check--on': selectedSet.has(item.code) }">
                    <wd-icon v-if="selectedSet.has(item.code)" name="check" size="13px" />
                  </view>
                  <view v-else class="member__lock">
                    <wd-icon name="lock" size="12px" />
                    <text>{{ i18nText('membership.memberOnly') }}</text>
                  </view>
                </template>

                <!-- 固定权益 -->
                <view v-else-if="isMember" class="member__included">
                  <wd-icon name="check" size="12px" />
                  <text>{{ i18nText('membership.included') }}</text>
                </view>
                <view v-else class="member__lock">
                  <wd-icon name="lock" size="12px" />
                  <text>{{ i18nText('membership.memberOnly') }}</text>
                </view>
              </view>
            </view>
          </view>

          <!-- 可定制权益保存 -->
          <view v-if="hasCustomizable" class="nc-section member__custom">
            <view class="member__custom-head">
              <text class="member__custom-title">
                {{ i18nText('membership.customizableTitle') }}
              </text>
              <text class="member__custom-count nc-num">
                {{ i18nText('membership.customizeCount', { n: selected.length, limit }) }}
              </text>
            </view>
            <text class="member__custom-desc">
              {{ i18nText('membership.customizableDesc', { limit }) }}
            </text>
            <view class="member__custom-save">
              <nc-button block :loading="saving" :disabled="!benefitsDirty || saving" @click="saveBenefits">
                {{ i18nText('membership.save') }}
              </nc-button>
            </view>
          </view>

          <!-- 非会员：联系运营开通（不支付、不外链） -->
          <view v-if="!isMember" class="member__contact">
            <text class="member__contact-eyebrow nc-uppercase">
              {{ i18nText('membership.contactEyebrow') }}
            </text>
            <text class="member__contact-title nc-serif">
              {{ i18nText('membership.contactTitle') }}
            </text>
            <text class="member__contact-desc">
              {{ i18nText('membership.contactDesc') }}
            </text>
            <view class="member__contact-cta">
              <nc-button block @click="contactOps">
                {{ i18nText('membership.contactTitle') }}
              </nc-button>
            </view>
          </view>
        </template>
      </template>
      <view v-else class="nc-section">
        <nc-empty
          icon="user"
          :title="i18nText('profile.identityGuest')"
          :description="i18nText('profile.identityGuestDesc')"
          :action="i18nText('mine.loginOrRegister')"
          @action="goLogin"
        />
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.member {
  &__body { position: relative; z-index: 2; margin-top: -64px; padding-bottom: 28px; }

  &__state {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 260px;
    overflow: hidden;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 16px;
    box-shadow: var(--nc-shadow-card);
  }

  &__stale {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 11px 14px;
    margin-bottom: 12px;
    font-size: 12px;
    color: var(--nc-warn);
    background: var(--nc-warn-soft);
    border-radius: 10px;
  }
  &__stale-action { font-weight: 600; text-decoration: underline; }

  &__current {
    position: relative;
    padding: 20px 18px 18px;
    overflow: hidden;
    color: var(--nc-ink);
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 20px;
    box-shadow: var(--nc-shadow-raised);
    animation: nc-fade-up 0.55s cubic-bezier(0.22, 0.8, 0.26, 1) both;

    &--member {
      color: #fff;
      background: linear-gradient(135deg, #2B2B2D 0%, #111111 62%, #17171A 100%);
      border-color: transparent;
      box-shadow: 0 18px 36px rgba(17, 17, 17, 0.24);
    }
  }

  &__glow {
    position: absolute;
    border-radius: 50%;
    filter: blur(38px);
    pointer-events: none;

    &--warm { top: -56px; left: -36px; width: 160px; height: 160px; background: rgba(255, 155, 111, 0.4); }
    &--cool { right: -10px; bottom: -74px; width: 180px; height: 180px; background: rgba(63, 196, 224, 0.24); }
  }

  &__current-head { position: relative; display: flex; gap: 10px; align-items: flex-start; justify-content: space-between; }
  &__current-titles { display: flex; flex: 1; flex-direction: column; min-width: 0; }

  &__eyebrow {
    font-family: var(--nc-font-num);
    font-size: 9.5px;
    font-weight: 600;
    letter-spacing: 1.2px;
    color: var(--nc-fog);
    text-transform: uppercase;
  }

  &__current--member &__eyebrow { color: rgba(255, 255, 255, 0.58); }

  &__plan-name { margin-top: 6px; font-size: 30px; font-weight: 700; line-height: 1.2; color: inherit; }

  &__state-pill {
    display: inline-flex;
    flex: 0 0 auto;
    gap: 5px;
    align-items: center;
    padding: 6px 11px;
    font-size: 11px;
    font-weight: 500;
    color: var(--nc-fog);
    background: var(--nc-mist);
    border-radius: 999px;
  }

  &__current--member &__state-pill { color: rgba(255, 255, 255, 0.86); background: rgba(255, 255, 255, 0.12); }

  &__until {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding-top: 14px;
    margin-top: 8px;
  }

  &__until-label { font-size: 11px; color: rgba(255, 255, 255, 0.56); }
  &__until-date { font-size: 13px; font-weight: 600; color: rgba(255, 255, 255, 0.92); }

  &__usage {
    position: relative;
    padding-top: 14px;
    margin-top: 12px;
    border-top: 1px solid var(--nc-line);
  }

  &__current--member &__usage { border-top-color: rgba(255, 255, 255, 0.12); }

  &__usage-head { display: flex; align-items: baseline; justify-content: space-between; }
  &__usage-label { font-size: 12px; color: var(--nc-fog); }
  &__current--member &__usage-label { color: rgba(255, 255, 255, 0.66); }
  &__usage-value { font-size: 14px; font-weight: 700; color: var(--nc-ink); }
  &__current--member &__usage-value { color: #fff; }

  &__usage-track {
    height: 6px;
    margin-top: 10px;
    overflow: hidden;
    background: var(--nc-mist);
    border-radius: 999px;
  }

  &__current--member &__usage-track { background: rgba(255, 255, 255, 0.14); }

  &__usage-fill {
    height: 100%;
    background: linear-gradient(90deg, #2B2B2D 0%, #111111 100%);
    border-radius: 999px;
    transition: width 0.4s ease;
  }

  &__current--member &__usage-fill { background: linear-gradient(90deg, #FFFFFF 0%, #D9D9DE 100%); }

  &__usage-left { display: block; margin-top: 8px; font-size: 11px; color: var(--nc-fog); }
  &__current--member &__usage-left { color: rgba(255, 255, 255, 0.56); }

  &__desc {
    display: block;
    margin: 2px 0 12px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--nc-fog);
  }

  &__plans { display: flex; flex-direction: column; gap: 10px; }

  &__plan {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    justify-content: space-between;
    padding: 16px 15px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 12px;
    box-shadow: var(--nc-shadow-card);

    &--current { border-color: var(--nc-ink); }
  }

  &__plan-main { display: flex; flex: 1; flex-direction: column; min-width: 0; }
  &__plan-head { display: flex; gap: 8px; align-items: center; }
  &__plan-name { font-family: var(--nc-font-serif); font-size: 18px; font-weight: 700; color: var(--nc-ink); }

  &__badge {
    padding: 2px 8px;
    font-size: 10px;
    font-weight: 600;
    color: #fff;
    background: var(--nc-ink);
    border-radius: 999px;
  }

  &__plan-tagline { margin-top: 6px; font-size: 12px; line-height: 1.55; color: var(--nc-ink); }
  &__plan-desc { margin-top: 4px; font-size: 11.5px; line-height: 1.6; color: var(--nc-fog); }
  &__plan-quota { margin-top: 8px; font-size: 11px; font-weight: 500; color: var(--nc-fog); }
  &__plan-price { flex: 0 0 auto; padding-top: 3px; font-size: 16px; font-weight: 700; color: var(--nc-ink); white-space: nowrap; }
  &__plan-prices { display: flex; flex: 0 0 auto; flex-direction: column; align-items: flex-end; gap: 2px; }
  &__plan-original { font-size: 11px; color: var(--nc-fog); text-decoration: line-through; }

  &__empty {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 84px;
    padding: 16px;
    font-size: 12px;
    color: var(--nc-fog);
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);
  }

  &__card {
    overflow: hidden;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 8px;
    box-shadow: var(--nc-shadow-card);
  }

  &__benefit {
    display: flex;
    gap: 11px;
    align-items: center;
    min-height: 62px;
    padding: 12px 14px;
    transition: background 0.2s ease;

    & + & { border-top: 1px solid var(--nc-line); }

    &--active { background: var(--nc-canvas); }
    &--locked { opacity: 0.72; }
  }

  &__benefit-icon {
    display: flex;
    flex: 0 0 34px;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    color: var(--nc-ink);
    background: var(--nc-mist);
    border-radius: 50%;
  }

  &__benefit--active &__benefit-icon { color: #fff; background: linear-gradient(135deg, #2B2B2D 0%, #111111 78%); }

  &__benefit-text { display: flex; flex: 1; flex-direction: column; min-width: 0; }
  &__benefit-title { font-size: 13.5px; font-weight: 600; line-height: 1.4; color: var(--nc-ink); }
  &__benefit-desc { margin-top: 3px; font-size: 11.5px; line-height: 1.55; color: var(--nc-fog); }

  &__check {
    display: flex;
    flex: 0 0 22px;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    color: #fff;
    border: 1.5px solid #C9C9CE;
    border-radius: 50%;
    transition: background 0.2s ease, border-color 0.2s ease;

    &--on {
      background: var(--nc-ink);
      border-color: var(--nc-ink);
    }
  }

  &__included,
  &__lock {
    display: inline-flex;
    flex: 0 0 auto;
    gap: 4px;
    align-items: center;
    font-size: 11px;
    font-weight: 500;
    color: var(--nc-ink);
    white-space: nowrap;
  }

  &__lock { color: var(--nc-fog); }

  &__custom {
    padding: 14px 15px 15px;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 12px;
    box-shadow: var(--nc-shadow-card);
  }

  &__custom-head { display: flex; gap: 10px; align-items: baseline; justify-content: space-between; }
  &__custom-title { font-family: var(--nc-font-serif); font-size: 17px; font-weight: 700; color: var(--nc-ink); }
  &__custom-count { flex: 0 0 auto; font-size: 12px; font-weight: 600; color: var(--nc-ink); }
  &__custom-desc { display: block; margin-top: 6px; font-size: 11.5px; line-height: 1.6; color: var(--nc-fog); }
  &__custom-save { margin-top: 14px; }

  &__contact {
    padding: 20px 18px 18px;
    margin-top: 22px;
    overflow: hidden;
    background: #fff;
    border: 1px solid var(--nc-line);
    border-radius: 16px;
    box-shadow: var(--nc-shadow-raised);
  }

  &__contact-eyebrow {
    font-family: var(--nc-font-num);
    font-size: 9.5px;
    font-weight: 600;
    letter-spacing: 1.2px;
    color: var(--nc-fog);
  }

  &__contact-title { display: block; margin-top: 8px; font-size: 21px; font-weight: 700; line-height: 1.35; color: var(--nc-ink); }
  &__contact-desc { display: block; margin-top: 8px; font-size: 12px; line-height: 1.65; color: var(--nc-fog); }
  &__contact-cta { margin-top: 16px; }
}
</style>
