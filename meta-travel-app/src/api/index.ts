import type { AuthSession, DestinationBrief, MembershipCatalog, MembershipOverview, OptimizeAction, Paginated, Prefs, SiteConfig, Trip, TripSummary, UserProfile } from './types'
import { alovaInstance } from './core/instance'

export { ApiError, errorText } from './core/handlers'

export const authApi = {
  register: (data: { email: string, password: string, nickname?: string }) =>
    alovaInstance.Post<AuthSession>('/auth/register', data, { meta: { public: true } }),
  login: (data: { email: string, password: string }) =>
    alovaInstance.Post<AuthSession>('/auth/login', data, { meta: { public: true } }),
  me: () => alovaInstance.Get<UserProfile>('/auth/me', { meta: { silent: true } }),
  updateProfile: (data: { nickname: string }) =>
    alovaInstance.Patch<UserProfile>('/auth/profile', data, { meta: { noAuthRedirect: true } }),
  // 当前密码错误时后端返回 401，这不是登录过期，不能让请求层清会话
  updateEmail: (data: { email: string, currentPassword: string }) =>
    alovaInstance.Put<UserProfile>('/auth/email', data, { meta: { noAuthRedirect: true } }),
  updatePassword: (data: { currentPassword: string, newPassword: string }) =>
    alovaInstance.Put<{ changed: boolean }>('/auth/password', data, { meta: { noAuthRedirect: true } }),
  updatePreferences: (data: Prefs) =>
    alovaInstance.Put<UserProfile>('/auth/preferences', data),
  bindWechat: (code: string) =>
    alovaInstance.Post<UserProfile>('/auth/wechat/bind', { code }, { meta: { noAuthRedirect: true } }),
  unbindWechat: () =>
    alovaInstance.Delete<UserProfile>('/auth/wechat/bind', { meta: { noAuthRedirect: true } }),
}

export const membershipApi = {
  catalog: () =>
    alovaInstance.Get<MembershipCatalog>('/membership', { meta: { silent: true } }),
  me: () =>
    alovaInstance.Get<MembershipOverview>('/membership/me'),
  saveBenefits: (codes: string[]) =>
    alovaInstance.Put<MembershipOverview>('/membership/benefits', { codes }),
}

export const destinationApi = {
  list: () => alovaInstance.Get<DestinationBrief[]>('/destinations', { meta: { silent: true } }),
}

export const siteConfigApi = {
  get: () => alovaInstance.Get<SiteConfig>('/site-config', { meta: { public: true, silent: true } }),
}

export const tripApi = {
  // 生成要等模型返回，超时放宽到 2 分钟
  generate: (data: { query: string, startDate: string, prefs: Prefs }) =>
    alovaInstance.Post<Trip>('/trips/generate', data, { timeout: 120000 }),
  list: (page: number, pageSize = 20) =>
    alovaInstance.Get<Paginated<TripSummary>>('/trips', { params: { page, pageSize } }),
  detail: (id: string) => alovaInstance.Get<Trip>(`/trips/${id}`),
  remove: (id: string) => alovaInstance.Delete<{ id: string }>(`/trips/${id}`),
  updateItinerary: (id: string, days: { itemIds: string[] }[]) =>
    alovaInstance.Put<Trip>(`/trips/${id}/itinerary`, { days }),
  updateHotels: (id: string, pick: Record<string, number>) =>
    alovaInstance.Put<Trip>(`/trips/${id}/hotels`, { pick }),
  updateChecklist: (id: string, key: string, checked: boolean) =>
    alovaInstance.Put<Trip>(`/trips/${id}/checklist`, { key, checked }),
  optimize: (id: string, action: OptimizeAction) =>
    alovaInstance.Post<Trip>(`/trips/${id}/optimize`, { action }),
}
