export type ConsoleRoleName = "admin" | "operator";

export type ResourceKey =
  | "dashboard"
  | "users"
  | "membership"
  | "circles"
  | "destinations"
  | "routes"
  | "prompts"
  | "attractions"
  | "dicts"
  | "geo"
  | "code-governance"
  | "trips"
  | "logs"
  | "site-config"
  | "system-users"
  | "system-config";

export type ResourceAction = "read" | "write" | "delete";
export type PageAccess = "denied" | "read" | "write";

/**
 * 前端权限矩阵：镜像后端 ActiveAdminGuard + @Roles 事实，只做菜单可见性、按钮可用性与体验拦截，
 * 真正鉴权仍在服务端完成。
 */
const ROLE_GRANTS: Record<string, readonly string[]> = {
  admin: ["*"],
  operator: ["*:*", "!system-users:*", "!system-config:*"],
};

function grantMatches(grant: string, resource: string, action: string): boolean {
  const [resPattern, actPattern] = grant.split(":");
  const resOk = resPattern === "*" || resPattern === resource;
  const actOk = actPattern === "*" || actPattern === action;
  return resOk && actOk;
}

export function can({
  role,
  resource,
  action,
}: {
  role: string;
  resource: ResourceKey;
  action: ResourceAction;
}): boolean {
  const grants = ROLE_GRANTS[role];
  if (!grants) {
    return false;
  }
  let allowed = false;
  for (const grant of grants) {
    if (!grant.includes(":")) {
      if (grant === "*" || grant === resource) {
        allowed = true;
      }
      continue;
    }
    const negated = grant.startsWith("!");
    const rule = negated ? grant.slice(1) : grant;
    if (grantMatches(rule, resource, action)) {
      allowed = !negated;
    }
  }
  return allowed;
}

export function pageAccess({
  role,
  readResource,
  writeResource,
  writeAction = "write",
}: {
  role: string;
  readResource: ResourceKey;
  /** 传 null 表示该页面对当前角色固定只读 */
  writeResource?: ResourceKey | null;
  writeAction?: ResourceAction;
}): PageAccess {
  if (!can({ role, resource: readResource, action: "read" })) {
    return "denied";
  }
  const targetWrite = writeResource === undefined ? readResource : writeResource;
  if (targetWrite === null || !can({ role, resource: targetWrite, action: writeAction })) {
    return "read";
  }
  return "write";
}

export function combinedPageAccess({ accesses }: { accesses: readonly PageAccess[] }): PageAccess {
  if (accesses.includes("write")) {
    return "write";
  }
  if (accesses.includes("read")) {
    return "read";
  }
  return "denied";
}

export function canAny({
  role,
  resource,
  actions,
}: {
  role: string;
  resource: ResourceKey;
  actions: readonly ResourceAction[];
}): boolean {
  return actions.some((action) => can({ role, resource, action }));
}
