<script setup lang="ts">
import { connectSocket } from '@/utils/socket'

onLaunch(() => {
  // persist 插件会同步恢复 token：有登录态时建立通知长连接（未登录不连）
  const user = useUserStore()
  if (user.isLoggedIn) {
    connectSocket()
  }
  else {
    void user.ensureGuestSession()
  }
})

onShow(() => {
  const user = useUserStore()
  if (user.isLoggedIn) {
    connectSocket()
  }
  else {
    void user.ensureGuestSession()
  }
})
</script>

<style lang="scss">
@use '@wot-ui/ui/styles/theme/index.scss' as *;
@use './styles/nocturne.scss';
</style>
