import type { GuestProfileResponseDto } from '@/api/globals'
import type { AuthSession, UserProfile } from '@/api/types'
import { defineStore } from 'pinia'
import { Apis } from '@/api'
import { getOrCreateDeviceId } from '@/utils/deviceFingerprint'

import { connectSocket, disconnectSocket } from '@/utils/socket'

let guestCreating: Promise<string> | null = null

/** 登录态与访客身份。由 persist 插件写入 storage */
export const useUserStore = defineStore('user', {
  state: () => ({
    token: '',
    profile: null as UserProfile | null,
    guestToken: '',
    guest: null as GuestProfileResponseDto | null,
  }),
  getters: {
    isLoggedIn: state => !!state.token,
    isMember: state => state.profile?.plan === 'member',
    /** 正式 token 优先，未登录时回落到访客 token */
    authToken: state => state.token || state.guestToken,
    isGuest: state => !state.token && !!state.guestToken,
  },
  actions: {
    setSession(session: AuthSession) {
      this.token = session.token
      this.profile = session.user
      // 后端已在登录/注册时合并访客行程与试用数据，本地清掉访客态
      this.guestToken = ''
      this.guest = null
      connectSocket()
    },
    setProfile(profile: UserProfile | null) {
      this.profile = profile
    },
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
    /** 确保有可用访客 token（未登录时调用），返回可用凭证 */
    async ensureGuestSession(): Promise<string> {
      if (this.token) {
        return this.token
      }
      if (this.guestToken) {
        return this.guestToken
      }
      if (guestCreating) {
        return guestCreating
      }
      guestCreating = (async () => {
        try {
          const session = await Apis.guest.create({
            data: { device_id: getOrCreateDeviceId() },
            meta: { public: true, silent: true, noAuthRedirect: true },
          })
          this.guestToken = session.token
          this.guest = session.guest
          return session.token
        }
        catch {
          return ''
        }
        finally {
          guestCreating = null
        }
      })()
      return guestCreating
    },
    async refreshGuest() {
      if (this.token) {
        return
      }
      if (!this.guestToken) {
        await this.ensureGuestSession()
        return
      }
      try {
        this.guest = await Apis.guest.accountInfo({
          meta: { silent: true, guestAuth: true },
        })
      }
      catch {
        // 401 已在请求层清理 guestToken
      }
    },
    clearGuest() {
      this.guestToken = ''
      this.guest = null
    },
    logout() {
      disconnectSocket()
      this.token = ''
      this.profile = null
      // 保留仍有效的访客身份，方便退出登录后继续浏览体验行程
    },
  },
})
