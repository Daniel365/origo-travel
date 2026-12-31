import type { ApiRoutePath } from './globals'
import type { AuthSession, CircleComment, CirclePage, CirclePost, CirclePostDetail, ContentAttraction, ContentPrompt, ContentRoute, DestinationBrief, MembershipCatalog, MembershipOverview, OptimizeAction, Paginated, Prefs, SiteConfig, SiteOptionCatalog, Trip, TripSummary, UserProfile } from './types'
import { alovaInstance } from './core/instance'

export { ApiError, errorText } from './core/handlers'

/** 所有请求路径由后端 Controller 生成的 ApiRoutePath 约束，禁止手写不存在的路由 */
const path = (value: ApiRoutePath): string => value
function withId(template: ApiRoutePath, id: string): string {
  return path(template).replace(':id', encodeURIComponent(id))
}

export const authApi = {
  register: (data: { email: string, password: string, nickname?: string }) =>
    alovaInstance.Post<AuthSession>(path('/auth/register'), data, { meta: { public: true } }),
  login: (data: { email: string, password: string }) =>
    alovaInstance.Post<AuthSession>(path('/auth/login'), data, { meta: { public: true } }),
  me: () => alovaInstance.Get<UserProfile>(path('/auth/me'), { meta: { silent: true } }),
  updateProfile: (data: { nickname: string }) =>
    alovaInstance.Patch<UserProfile>(path('/auth/profile'), data, { meta: { noAuthRedirect: true } }),
  // 当前密码错误时后端返回 401，这不是登录过期，不能让请求层清会话
  updateEmail: (data: { email: string, currentPassword: string }) =>
    alovaInstance.Put<UserProfile>(path('/auth/email'), data, { meta: { noAuthRedirect: true } }),
  updatePassword: (data: { currentPassword: string, newPassword: string }) =>
    alovaInstance.Put<{ changed: boolean }>(path('/auth/password'), data, { meta: { noAuthRedirect: true } }),
  updatePreferences: (data: Prefs) =>
    alovaInstance.Put<UserProfile>(path('/auth/preferences'), data),
  bindWechat: (code: string) =>
    alovaInstance.Post<UserProfile>(path('/auth/wechat/bind'), { code }, { meta: { noAuthRedirect: true } }),
  unbindWechat: () =>
    alovaInstance.Delete<UserProfile>(path('/auth/wechat/bind'), { meta: { noAuthRedirect: true } }),
}

export const membershipApi = {
  list: () =>
    alovaInstance.Get<MembershipCatalog>(path('/membership/list'), { meta: { silent: true } }),
  details: () =>
    alovaInstance.Get<MembershipOverview>(path('/membership/details/me')),
  saveBenefits: (codes: string[]) =>
    alovaInstance.Put<MembershipOverview>(path('/membership/benefits'), { codes }),
}

export const destinationApi = {
  list: () => alovaInstance.Get<DestinationBrief[]>(path('/destinations/list'), { meta: { silent: true } }),
}

export const siteConfigApi = {
  details: () => alovaInstance.Get<SiteConfig>(path('/site-config/details'), { meta: { public: true, silent: true } }),
  options: () => alovaInstance.Get<SiteOptionCatalog>(path('/site-config/options/list'), { meta: { public: true, silent: true } }),
}

export const tripApi = {
  // 生成要等模型返回，超时放宽到 2 分钟
  generate: (data: { query: string, startDate: string, prefs: Prefs }) =>
    alovaInstance.Post<Trip>(path('/trips/generate'), data, { timeout: 120000 }),
  list: (page: number, pageSize = 20) =>
    alovaInstance.Get<Paginated<TripSummary>>(path('/trips/list'), { params: { page, pageSize } }),
  details: (id: string) => alovaInstance.Get<Trip>(withId('/trips/details/:id', id)),
  delete: (id: string) => alovaInstance.Delete<{ id: string }>(withId('/trips/delete/:id', id)),
  updateItinerary: (id: string, days: { itemIds: string[] }[]) =>
    alovaInstance.Put<Trip>(withId('/trips/:id/itinerary', id), { days }),
  updateHotels: (id: string, pick: Record<string, number>) =>
    alovaInstance.Put<Trip>(withId('/trips/:id/hotels', id), { pick }),
  updateChecklist: (id: string, key: string, checked: boolean) =>
    alovaInstance.Put<Trip>(withId('/trips/:id/checklist', id), { key, checked }),
  optimize: (id: string, action: OptimizeAction) =>
    alovaInstance.Post<Trip>(withId('/trips/:id/optimize', id), { action }),
}

export const contentApi = {
  listRoutes: (destinationCode?: string) =>
    alovaInstance.Get<ContentRoute[]>(path('/content/routes/list'), { params: { destinationCode }, meta: { silent: true } }),
  listPrompts: (params?: { destinationCode?: string, routeCode?: string }) =>
    alovaInstance.Get<ContentPrompt[]>(path('/content/prompts/list'), { params, meta: { silent: true } }),
  listAttractions: (params?: { destinationCode?: string, regionCode?: string }) =>
    alovaInstance.Get<ContentAttraction[]>(path('/content/attractions/list'), { params, meta: { silent: true } }),
}

export const circleApi = {
  listPosts: (params?: { type?: string, destinationCode?: string, keyword?: string, page?: number, pageSize?: number, sort?: 'latest' | 'popular' }) =>
    alovaInstance.Get<CirclePage<CirclePost>>(path('/circle/posts/list'), { params, meta: { silent: true } }),
  listFavorites: (params?: { page?: number, pageSize?: number }) =>
    alovaInstance.Get<CirclePage<CirclePost>>(path('/circle/favorites/list'), { params, meta: { silent: true } }),
  details: (id: string) =>
    alovaInstance.Get<CirclePostDetail>(withId('/circle/posts/details/:id', id)),
  createPost: (data: { type: string, title?: string, content: string, images?: string[], destinationCode?: string, regionCode?: string, tripId?: string }) =>
    alovaInstance.Post<CirclePost>(path('/circle/posts/create'), data),
  deletePost: (id: string) =>
    alovaInstance.Delete<{ id: string }>(withId('/circle/posts/delete/:id', id)),
  like: (id: string, liked: boolean) =>
    liked
      ? alovaInstance.Delete<{ liked: boolean }>(withId('/circle/posts/:id/like', id))
      : alovaInstance.Post<{ liked: boolean }>(withId('/circle/posts/:id/like', id)),
  favorite: (id: string, favorited: boolean) =>
    favorited
      ? alovaInstance.Delete<{ favorited: boolean }>(withId('/circle/posts/:id/favorite', id))
      : alovaInstance.Post<{ favorited: boolean }>(withId('/circle/posts/:id/favorite', id)),
  createComment: (id: string, content: string) =>
    alovaInstance.Post<{ comment: CircleComment, detail: CirclePostDetail }>(withId('/circle/posts/:id/comments/create', id), { content }),
  deleteComment: (id: string) =>
    alovaInstance.Delete<CirclePostDetail>(withId('/circle/comments/delete/:id', id)),
  upload: (dataUrl: string) =>
    alovaInstance.Post<{ url: string }>(path('/circle/uploads'), { dataUrl }),
}
