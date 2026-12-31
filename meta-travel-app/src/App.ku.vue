<script setup lang="ts">
import type { ConfigProviderProps } from '@wot-ui/ui/components/wd-config-provider/types'

// Nocturne 是单一固定主题：不注入彩色主色阶，视觉令牌统一来自 styles/nocturne.scss
const buttonConfig: ConfigProviderProps['button'] = {
  size: 'large',
}
</script>

<template>
  <wd-config-provider theme="light" :button="buttonConfig" custom-class="page-wraper">
    <ku-root-view />
    <wd-notify />
    <wd-dialog />
    <wd-toast />
    <global-loading />
    <global-toast />
    <global-dialog />
    <!-- #ifdef MP-WEIXIN -->
    <privacy-popup />
    <!-- #endif -->
  </wd-config-provider>
</template>
