import type { AuthSession, UserProfile } from '@/api/types'
import { defineStore } from 'pinia'
import { Apis } from '@/api'
import { connectSocket, disconnectSocket } from '@/utils/socket'

/** 登录态。由 persist 插件写入 storage */
export const useUserStore = defineStore('user', {
  state: () => ({
    token: '',
    profile: null as UserProfile | null,
  }),
  getters: {
    isLoggedIn: state => !!state.token,
    isMember: state => state.profile?.plan === 'member',
  },
  actions: {
    setSession(session: AuthSession) {
      this.token = session.token
      this.profile = session.user
      connectSocket()
    },
    /** 资料接口返回最新档案时同步（偏好/会员/绑定状态） */
    setProfile(profile: UserProfile | null) {
      this.profile = profile
    },
    /** 会员状态和当日次数以服务端为准；失败时保留缓存 */
    async refresh() {
      if (!this.token) {
        return
      }
      try {
        this.profile = await Apis.auth.me({ meta: { silent: true } })
      }
      catch {
        // 401 已在请求层处理
      }
    },
    logout() {
      disconnectSocket()
      this.token = ''
      this.profile = null
    },
  },
})
