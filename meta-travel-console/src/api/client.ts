import { alovaInstance } from "./index";
import { endpoints, type EndpointDef } from "./endpoints";
import type { ListQuery, Paged } from "@/types/common";
import type {
  AdminProfile,
  ConsoleTrip,
  ConsoleUser,
  DashboardStats,
  GenerationLog,
  LoginInput,
  MembershipBenefit,
  MembershipBenefitInput,
  MembershipBenefitUpdate,
  MembershipPlan,
  MembershipPlanInput,
  SystemUser,
  SystemUserInput,
  SystemUserUpdate,
} from "@/types/console";
import type { Destination, DestinationInput } from "@/types/destination";
import type { AccountStatus, UserPlan } from "@/types/enums";
import type { SiteConfig, SiteConfigInput } from "@/types/siteConfig";
import type { Attraction, CircleComment, CirclePost, PromptTemplate, RecommendedRoute } from "@/types/content";

type QueryValue = string | number | undefined;

interface CallInput {
  action: string;
  id?: string;
  query?: Record<string, QueryValue>;
  body?: object;
}

class EndpointRegistry {
  private readonly map = new Map<string, EndpointDef>();

  constructor({ defs }: { defs: readonly EndpointDef[] }) {
    for (const def of defs) {
      this.map.set(`${def.resource}.${def.action}`, def);
    }
  }

  find({ resource, action }: { resource: string; action: string }): EndpointDef {
    const def = this.map.get(`${resource}.${action}`);
    if (!def) {
      throw new Error(`endpoint not registered: ${resource}.${action}`);
    }
    return def;
  }
}

const registry = new EndpointRegistry({ defs: endpoints });

abstract class BaseResource {
  protected abstract readonly resource: string;

  protected call<T>({ action, id, query, body }: CallInput): Promise<T> {
    const def = registry.find({ resource: this.resource, action });
    let url = def.path;
    if (id !== undefined) {
      const encoded = encodeURIComponent(id);
      url = url.replace(":id", encoded).replace(":code", encoded);
    }
    const params: Record<string, string | number> = {};
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== "") {
          params[key] = value;
        }
      }
    }
    const method = alovaInstance.Request<T>({ url, method: def.method, params, data: body });
    return method.then((value) => value);
  }
}

abstract class ListResource<T> extends BaseResource {
  list({ query }: { query: ListQuery }): Promise<Paged<T>> {
    return this.call<Paged<T>>({
      action: "list",
      query: { page: query.page, pageSize: query.pageSize, keyword: query.keyword, status: query.status },
    });
  }
}

abstract class CrudResource<T, Input extends object> extends ListResource<T> {
  detail({ id }: { id: string }): Promise<T> {
    return this.call<T>({ action: "detail", id });
  }

  create({ body }: { body: Input }): Promise<T> {
    return this.call<T>({ action: "create", body });
  }

  update({ id, body }: { id: string; body: Input }): Promise<T> {
    return this.call<T>({ action: "update", id, body });
  }

  remove({ id }: { id: string }): Promise<{ id: string }> {
    return this.call<{ id: string }>({ action: "remove", id });
  }
}

class AuthApi extends BaseResource {
  protected readonly resource = "auth";

  login({ body }: { body: LoginInput }): Promise<AdminProfile> {
    return this.call<AdminProfile>({ action: "login", body });
  }

  logout(): Promise<unknown> {
    return this.call<unknown>({ action: "logout" });
  }

  me(): Promise<AdminProfile> {
    return this.call<AdminProfile>({ action: "me" });
  }
}

class DashboardApi extends BaseResource {
  protected readonly resource = "dashboard";

  stats(): Promise<DashboardStats> {
    return this.call<DashboardStats>({ action: "stats" });
  }
}

class DestinationsApi extends CrudResource<Destination, DestinationInput> {
  protected readonly resource = "destinations";
}

class UsersApi extends ListResource<ConsoleUser> {
  protected readonly resource = "users";

  setStatus({ id, status }: { id: string; status: AccountStatus }): Promise<ConsoleUser> {
    return this.call<ConsoleUser>({ action: "status", id, body: { status } });
  }

  setPlan({
    id,
    plan,
    planCode,
  }: {
    id: string;
    plan?: UserPlan;
    planCode?: string | null;
  }): Promise<ConsoleUser> {
    return this.call<ConsoleUser>({ action: "plan", id, body: { plan, planCode } });
  }
}

class MembershipApi extends BaseResource {
  protected readonly resource = "membership";

  plans(): Promise<MembershipPlan[]> {
    return this.call<MembershipPlan[]>({ action: "plans" });
  }

  savePlans({ body }: { body: MembershipPlanInput[] }): Promise<MembershipPlan[]> {
    return this.call<MembershipPlan[]>({ action: "savePlans", body: { plans: body } });
  }

  savePlan({
    code,
    body,
  }: {
    code: string;
    body: Omit<MembershipPlanInput, "code">;
  }): Promise<MembershipPlan> {
    return this.call<MembershipPlan>({ action: "savePlan", id: code, body });
  }

  removePlan({ code }: { code: string }): Promise<{ code: string }> {
    return this.call<{ code: string }>({ action: "removePlan", id: code });
  }

  benefits(): Promise<MembershipBenefit[]> {
    return this.call<MembershipBenefit[]>({ action: "benefits" });
  }

  createBenefit({ body }: { body: MembershipBenefitInput }): Promise<MembershipBenefit> {
    return this.call<MembershipBenefit>({ action: "createBenefit", body });
  }

  updateBenefit({ id, body }: { id: string; body: MembershipBenefitUpdate }): Promise<MembershipBenefit> {
    return this.call<MembershipBenefit>({ action: "updateBenefit", id, body });
  }

  removeBenefit({ id }: { id: string }): Promise<{ id: string }> {
    return this.call<{ id: string }>({ action: "removeBenefit", id });
  }
}

class TripsApi extends ListResource<ConsoleTrip> {
  protected readonly resource = "trips";
}

class GenerationLogsApi extends ListResource<GenerationLog> {
  protected readonly resource = "generationLogs";
}

class SiteConfigApi extends BaseResource {
  protected readonly resource = "siteConfig";

  get(): Promise<SiteConfig> {
    return this.call<SiteConfig>({ action: "get" });
  }

  save({ body }: { body: SiteConfigInput }): Promise<SiteConfig> {
    return this.call<SiteConfig>({ action: "save", body });
  }
}

class SystemUsersApi extends ListResource<SystemUser> {
  protected readonly resource = "systemUsers";

  create({ body }: { body: SystemUserInput }): Promise<SystemUser> {
    return this.call<SystemUser>({ action: "create", body });
  }

  update({ id, body }: { id: string; body: SystemUserUpdate }): Promise<SystemUser> {
    return this.call<SystemUser>({ action: "update", id, body });
  }

  remove({ id }: { id: string }): Promise<{ id: string }> {
    return this.call<{ id: string }>({ action: "remove", id });
  }
}

class ContentResourceApi<T> extends BaseResource {
  constructor(protected readonly resource: string) {
    super();
  }

  list({ destinationCode }: { destinationCode?: string } = {}): Promise<T[]> {
    return this.call<T[]>({ action: "list", query: { destinationCode } });
  }

  create({ body }: { body: object }): Promise<T> {
    return this.call<T>({ action: "create", body });
  }

  update({ id, body }: { id: string; body: object }): Promise<T> {
    return this.call<T>({ action: "update", id, body });
  }

  remove({ id }: { id: string }): Promise<unknown> {
    return this.call<unknown>({ action: "remove", id });
  }
}

class CircleAdminApi extends BaseResource {
  protected readonly resource = "circleAdmin";

  posts({ status, type }: { status?: string; type?: string } = {}): Promise<CirclePost[]> {
    return this.call<CirclePost[]>({ action: "posts", query: { status, type } });
  }

  setStatus({ id, status }: { id: string; status: "active" | "hidden" }): Promise<CirclePost> {
    return this.call<CirclePost>({ action: "setStatus", id, body: { status } });
  }

  removePost({ id }: { id: string }): Promise<unknown> {
    return this.call<unknown>({ action: "removePost", id });
  }

  comments({ postId }: { postId?: string } = {}): Promise<CircleComment[]> {
    return this.call<CircleComment[]>({ action: "comments", query: { postId } });
  }

  removeComment({ id }: { id: string }): Promise<unknown> {
    return this.call<unknown>({ action: "removeComment", id });
  }
}

export const api = {
  auth: new AuthApi(),
  dashboard: new DashboardApi(),
  destinations: new DestinationsApi(),
  users: new UsersApi(),
  membership: new MembershipApi(),
  trips: new TripsApi(),
  generationLogs: new GenerationLogsApi(),
  siteConfig: new SiteConfigApi(),
  systemUsers: new SystemUsersApi(),
  routes: new ContentResourceApi<RecommendedRoute>("routes"),
  prompts: new ContentResourceApi<PromptTemplate>("prompts"),
  attractions: new ContentResourceApi<Attraction>("attractions"),
  circleAdmin: new CircleAdminApi(),
};

export type { ListResource };
