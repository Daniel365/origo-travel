export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface EndpointDef {
  resource: string;
  action: string;
  method: HttpMethod;
  path: string;
}

// 管理端 API 的唯一清单（契约第 10 节）。path 中的 :id / :code 由调用方的 id 参数填充。
export const endpoints: readonly EndpointDef[] = [
  { resource: "auth", action: "login", method: "POST", path: "/auth/login" },
  { resource: "auth", action: "logout", method: "POST", path: "/auth/logout" },
  { resource: "auth", action: "me", method: "GET", path: "/auth/me" },
  { resource: "dashboard", action: "stats", method: "GET", path: "/dashboard/stats" },
  { resource: "destinations", action: "list", method: "GET", path: "/destinations" },
  { resource: "destinations", action: "detail", method: "GET", path: "/destinations/:id" },
  { resource: "destinations", action: "create", method: "POST", path: "/destinations" },
  { resource: "destinations", action: "update", method: "PUT", path: "/destinations/:id" },
  { resource: "destinations", action: "remove", method: "DELETE", path: "/destinations/:id" },
  { resource: "users", action: "list", method: "GET", path: "/users" },
  { resource: "users", action: "status", method: "PATCH", path: "/users/:id/status" },
  { resource: "users", action: "plan", method: "PATCH", path: "/users/:id/plan" },
  { resource: "membership", action: "plans", method: "GET", path: "/membership/plans" },
  { resource: "membership", action: "savePlans", method: "PUT", path: "/membership/plans" },
  { resource: "membership", action: "savePlan", method: "PUT", path: "/membership/plans/:code" },
  { resource: "membership", action: "removePlan", method: "DELETE", path: "/membership/plans/:code" },
  { resource: "membership", action: "benefits", method: "GET", path: "/membership/benefits" },
  { resource: "membership", action: "createBenefit", method: "POST", path: "/membership/benefits" },
  { resource: "membership", action: "updateBenefit", method: "PATCH", path: "/membership/benefits/:id" },
  { resource: "membership", action: "removeBenefit", method: "DELETE", path: "/membership/benefits/:id" },
  { resource: "trips", action: "list", method: "GET", path: "/trips" },
  { resource: "generationLogs", action: "list", method: "GET", path: "/generationLogs" },
  { resource: "siteConfig", action: "get", method: "GET", path: "/site-config" },
  { resource: "siteConfig", action: "save", method: "PUT", path: "/site-config" },
  { resource: "systemUsers", action: "list", method: "GET", path: "/system-users" },
  { resource: "systemUsers", action: "create", method: "POST", path: "/system-users" },
  { resource: "systemUsers", action: "update", method: "PUT", path: "/system-users/:id" },
  { resource: "systemUsers", action: "remove", method: "DELETE", path: "/system-users/:id" },
  { resource: "routes", action: "list", method: "GET", path: "/routes" },
  { resource: "routes", action: "create", method: "POST", path: "/routes" },
  { resource: "routes", action: "update", method: "PUT", path: "/routes/:id" },
  { resource: "routes", action: "remove", method: "DELETE", path: "/routes/:id" },
  { resource: "prompts", action: "list", method: "GET", path: "/prompts" },
  { resource: "prompts", action: "create", method: "POST", path: "/prompts" },
  { resource: "prompts", action: "update", method: "PUT", path: "/prompts/:id" },
  { resource: "prompts", action: "remove", method: "DELETE", path: "/prompts/:id" },
  { resource: "attractions", action: "list", method: "GET", path: "/attractions" },
  { resource: "attractions", action: "create", method: "POST", path: "/attractions" },
  { resource: "attractions", action: "update", method: "PUT", path: "/attractions/:id" },
  { resource: "attractions", action: "remove", method: "DELETE", path: "/attractions/:id" },
  { resource: "circleAdmin", action: "posts", method: "GET", path: "/circle/admin/posts" },
  { resource: "circleAdmin", action: "setStatus", method: "PATCH", path: "/circle/admin/posts/:id/status" },
  { resource: "circleAdmin", action: "removePost", method: "DELETE", path: "/circle/admin/posts/:id" },
  { resource: "circleAdmin", action: "comments", method: "GET", path: "/circle/admin/comments" },
  { resource: "circleAdmin", action: "removeComment", method: "DELETE", path: "/circle/admin/comments/:id" },
];
