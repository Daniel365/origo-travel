<script setup lang="ts">
import type { AgreementType } from '@/utils/accountAuth'
import { useSiteConfigStore } from '@/store/siteConfigStore'

definePage({
  name: 'agreement',
})

const siteConfig = useSiteConfigStore()
const agreementType = ref<AgreementType>('userAgreement')

function normalizeType(raw: unknown): AgreementType {
  const value = String(raw || '')
  return value === 'privacyPolicy' || value === 'privacy' ? 'privacyPolicy' : 'userAgreement'
}

onLoad((query) => {
  agreementType.value = normalizeType(query?.type)
})

const isPrivacy = computed(() => agreementType.value === 'privacyPolicy')
const pageTitle = computed(() => i18nText(isPrivacy.value ? 'agreement.privacyTitle' : 'agreement.userTitle'))
const brandTitle = computed(() => siteConfig.brandTitle || '沅弈游')
const htmlContent = computed(() => i18nText(isPrivacy.value ? 'agreement.privacyHtml' : 'agreement.userHtml', { brand: brandTitle.value }))

function goBack() {
  if (getCurrentPages().length > 1) {
    uni.navigateBack()
  }
  else {
    uni.switchTab({ url: '/pages/mine/index' })
  }
}

function openWechatPrivacyContract() {
  // #ifdef MP-WEIXIN
  wx.openPrivacyContract({})
  // #endif
}
</script>

<template>
  <view class="nc-page agreement">
    <nc-hero
      size="page"
      :title="pageTitle"
      :subtitle="i18nText('agreement.subtitle', { brand: siteConfig.brandTitle })"
      ghost="Terms"
      :back="true"
      @back="goBack"
    />
    <view class="nc-wrap agreement__body">
      <view class="agreement__card nc-card">
        <rich-text class="agreement__content" :nodes="htmlContent" />
      </view>

      <!-- #ifdef MP-WEIXIN -->
      <view v-if="isPrivacy" class="agreement__wx">
        <nc-button variant="secondary" block @click="openWechatPrivacyContract">
          {{ i18nText('agreement.wechatPrivacy') }}
        </nc-button>
      </view>
      <!-- #endif -->
    </view>
  </view>
</template>

<style lang="scss" scoped>
.agreement {
  &__body { position: relative; z-index: 2; margin-top: -52px; padding-bottom: 32px; }

  &__card { padding: 20px 18px; background: #fff; border-radius: 12px; }

  &__content {
    font-size: 13.5px;
    line-height: 1.8;
    color: var(--nc-ink);
    word-break: break-word;
  }

  &__wx { margin-top: 16px; }
}
</style>
