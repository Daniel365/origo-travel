import type { AuthSession, CircleComment, CirclePage, CirclePost, CirclePostDetail, ContentAttraction, ContentPrompt, ContentRoute, DestinationBrief, MembershipCatalog, MembershipOverview, OptimizeAction, Paginated, Prefs, SiteConfig, Trip, TripSummary, UserProfile } from './types'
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

export const contentApi = {
  routes: (destinationCode?: string) =>
    alovaInstance.Get<ContentRoute[]>('/content/routes', { params: { destinationCode }, meta: { silent: true } }),
  prompts: (params?: { destinationCode?: string, routeCode?: string }) =>
    alovaInstance.Get<ContentPrompt[]>('/content/prompts', { params, meta: { silent: true } }),
  attractions: (params?: { destinationCode?: string, regionCode?: string }) =>
    alovaInstance.Get<ContentAttraction[]>('/content/attractions', { params, meta: { silent: true } }),
}

export const circleApi = {
  posts: (params?: { type?: 'plan' | 'photo', destinationCode?: string, keyword?: string, page?: number, pageSize?: number, sort?: 'latest' | 'popular' }) =>
    alovaInstance.Get<CirclePage<CirclePost>>('/circle/posts', { params, meta: { silent: true } }),
  favorites: (params?: { page?: number, pageSize?: number }) =>
    alovaInstance.Get<CirclePage<CirclePost>>('/circle/favorites', { params, meta: { silent: true } }),
  detail: (id: string) =>
    alovaInstance.Get<CirclePostDetail>(`/circle/posts/${id}`),
  create: (data: { type: 'plan' | 'photo', title?: string, content: string, images?: string[], destinationCode?: string, regionCode?: string, tripId?: string }) =>
    alovaInstance.Post<CirclePost>('/circle/posts', data),
  remove: (id: string) =>
    alovaInstance.Delete<{ id: string }>(`/circle/posts/${id}`),
  like: (id: string, liked: boolean) =>
    liked
      ? alovaInstance.Delete<{ liked: boolean }>(`/circle/posts/${id}/like`)
      : alovaInstance.Post<{ liked: boolean }>(`/circle/posts/${id}/like`),
  favorite: (id: string, favorited: boolean) =>
    favorited
      ? alovaInstance.Delete<{ favorited: boolean }>(`/circle/posts/${id}/favorite`)
      : alovaInstance.Post<{ favorited: boolean }>(`/circle/posts/${id}/favorite`),
  comments: (id: string, content: string) =>
    alovaInstance.Post<{ comment: CircleComment, detail: CirclePostDetail }>(`/circle/posts/${id}/comments`, { content }),
  removeComment: (id: string) =>
    alovaInstance.Delete<CirclePostDetail>(`/circle/comments/${id}`),
  upload: (dataUrl: string) =>
    alovaInstance.Post<{ url: string }>('/circle/uploads', { dataUrl }),
}
