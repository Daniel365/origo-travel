import type { ApiRoutePath } from "./globals";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface EndpointDef {
  resource: string;
  action: string;
  method: HttpMethod;
  /** 由后端 Controller 生成物 ApiRoutePath 约束，保证前端不会调用不存在的后端路由 */
  path: ApiRoutePath;
}

// 管理端 API 的唯一清单（契约第 10 节）。path 中的 :id / :code 由调用方的 id 参数填充。
// CRUD 资源一律使用五动作后缀 list / details / create / update / delete；
// 非 CRUD 行为（登录、审核、上传、全量目录保存等）使用具名领域动作。
export const endpoints = [
  { resource: "auth", action: "login", method: "POST", path: "/auth/login" },
  { resource: "auth", action: "logout", method: "POST", path: "/auth/logout" },
  { resource: "auth", action: "me", method: "GET", path: "/auth/me" },
  { resource: "dashboard", action: "stats", method: "GET", path: "/dashboard/stats" },
  { resource: "destinations", action: "list", method: "GET", path: "/destinations/list" },
  { resource: "destinations", action: "details", method: "GET", path: "/destinations/details/:id" },
  { resource: "destinations", action: "create", method: "POST", path: "/destinations/create" },
  { resource: "destinations", action: "update", method: "PUT", path: "/destinations/update/:id" },
  { resource: "destinations", action: "delete", method: "DELETE", path: "/destinations/delete/:id" },
  { resource: "users", action: "list", method: "GET", path: "/users/list" },
  { resource: "users", action: "update-status", method: "PATCH", path: "/users/update-status/:id" },
  { resource: "users", action: "update-plan", method: "PATCH", path: "/users/update-plan/:id" },
  { resource: "membershipPlans", action: "list", method: "GET", path: "/membership/plans/list" },
  { resource: "membershipPlans", action: "saveCatalog", method: "PUT", path: "/membership/plans" },
  { resource: "membershipPlans", action: "create", method: "POST", path: "/membership/plans/create" },
  { resource: "membershipPlans", action: "update", method: "PUT", path: "/membership/plans/update/:code" },
  { resource: "membershipPlans", action: "delete", method: "DELETE", path: "/membership/plans/delete/:code" },
  { resource: "membershipBenefits", action: "list", method: "GET", path: "/membership/benefits/list" },
  { resource: "membershipBenefits", action: "create", method: "POST", path: "/membership/benefits/create" },
  { resource: "membershipBenefits", action: "update", method: "PATCH", path: "/membership/benefits/update/:id" },
  { resource: "membershipBenefits", action: "delete", method: "DELETE", path: "/membership/benefits/delete/:id" },
  { resource: "trips", action: "list", method: "GET", path: "/trips/list" },
  { resource: "trips", action: "details", method: "GET", path: "/trips/details/:id" },
  { resource: "generationLogs", action: "list", method: "GET", path: "/generationLogs/list" },
  { resource: "siteConfig", action: "details", method: "GET", path: "/site-config/details" },
  { resource: "siteConfig", action: "update", method: "PUT", path: "/site-config/update" },
  { resource: "options", action: "list", method: "GET", path: "/site-config/options/list" },
  { resource: "upload", action: "cosConfig", method: "GET", path: "/upload/cos-config" },
  { resource: "systemUsers", action: "list", method: "GET", path: "/system-users/list" },
  { resource: "systemUsers", action: "create", method: "POST", path: "/system-users/create" },
  { resource: "systemUsers", action: "update", method: "PUT", path: "/system-users/update/:id" },
  { resource: "systemUsers", action: "delete", method: "DELETE", path: "/system-users/delete/:id" },
  { resource: "routes", action: "list", method: "GET", path: "/routes/list" },
  { resource: "routes", action: "create", method: "POST", path: "/routes/create" },
  { resource: "routes", action: "update", method: "PUT", path: "/routes/update/:id" },
  { resource: "routes", action: "delete", method: "DELETE", path: "/routes/delete/:id" },
  { resource: "prompts", action: "list", method: "GET", path: "/prompts/list" },
  { resource: "prompts", action: "create", method: "POST", path: "/prompts/create" },
  { resource: "prompts", action: "update", method: "PUT", path: "/prompts/update/:id" },
  { resource: "prompts", action: "delete", method: "DELETE", path: "/prompts/delete/:id" },
  { resource: "attractions", action: "list", method: "GET", path: "/attractions/list" },
  { resource: "attractions", action: "create", method: "POST", path: "/attractions/create" },
  { resource: "attractions", action: "update", method: "PUT", path: "/attractions/update/:id" },
  { resource: "attractions", action: "delete", method: "DELETE", path: "/attractions/delete/:id" },
  { resource: "circlePosts", action: "list", method: "GET", path: "/circle/admin/posts/list" },
  { resource: "circlePosts", action: "update-status", method: "PATCH", path: "/circle/admin/posts/update-status/:id" },
  { resource: "circlePosts", action: "delete", method: "DELETE", path: "/circle/admin/posts/delete/:id" },
  { resource: "circleComments", action: "list", method: "GET", path: "/circle/admin/comments/list" },
  { resource: "circleComments", action: "delete", method: "DELETE", path: "/circle/admin/comments/delete/:id" },
] as const satisfies readonly EndpointDef[];
