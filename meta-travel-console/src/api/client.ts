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
import type { SiteOptionCatalog } from "./globals";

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
    let url: string = def.path;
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
  details({ id }: { id: string }): Promise<T> {
    return this.call<T>({ action: "details", id });
  }

  create({ body }: { body: Input }): Promise<T> {
    return this.call<T>({ action: "create", body });
  }

  update({ id, body }: { id: string; body: Input }): Promise<T> {
    return this.call<T>({ action: "update", id, body });
  }

  delete({ id }: { id: string }): Promise<{ id: string }> {
    return this.call<{ id: string }>({ action: "delete", id });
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

  updateStatus({ id, status }: { id: string; status: AccountStatus }): Promise<ConsoleUser> {
    return this.call<ConsoleUser>({ action: "update-status", id, body: { status } });
  }

  updatePlan({
    id,
    plan,
    planCode,
  }: {
    id: string;
    plan?: UserPlan;
    planCode?: string | null;
  }): Promise<ConsoleUser> {
    return this.call<ConsoleUser>({ action: "update-plan", id, body: { plan, planCode } });
  }
}

class MembershipPlansApi extends BaseResource {
  protected readonly resource = "membershipPlans";

  list(): Promise<MembershipPlan[]> {
    return this.call<MembershipPlan[]>({ action: "list" });
  }

  saveCatalog({ body }: { body: MembershipPlanInput[] }): Promise<MembershipPlan[]> {
    return this.call<MembershipPlan[]>({ action: "saveCatalog", body: { plans: body } });
  }

  create({ body }: { body: MembershipPlanInput }): Promise<MembershipPlan> {
    return this.call<MembershipPlan>({ action: "create", body });
  }

  update({ id, body }: { id: string; body: Omit<MembershipPlanInput, "code"> }): Promise<MembershipPlan> {
    return this.call<MembershipPlan>({ action: "update", id, body });
  }

  delete({ id }: { id: string }): Promise<{ code: string }> {
    return this.call<{ code: string }>({ action: "delete", id });
  }
}

class MembershipBenefitsApi extends BaseResource {
  protected readonly resource = "membershipBenefits";

  list(): Promise<MembershipBenefit[]> {
    return this.call<MembershipBenefit[]>({ action: "list" });
  }

  create({ body }: { body: MembershipBenefitInput }): Promise<MembershipBenefit> {
    return this.call<MembershipBenefit>({ action: "create", body });
  }

  update({ id, body }: { id: string; body: MembershipBenefitUpdate }): Promise<MembershipBenefit> {
    return this.call<MembershipBenefit>({ action: "update", id, body });
  }

  delete({ id }: { id: string }): Promise<{ id: string }> {
    return this.call<{ id: string }>({ action: "delete", id });
  }
}

export interface ConsoleTripReport extends Omit<ConsoleTrip, "days"> {
  query: string;
  destinationName: string;
  startDate: string;
  wedding: boolean;
  parsed: Record<string, unknown>;
  prefs: Record<string, unknown>;
  days: unknown[];
  hotelPick: Record<string, unknown>;
  checklist: Record<string, boolean>;
  risks: unknown[];
  budget: Record<string, unknown>;
  status: string;
  createdAt: string;
  updatedAt: string;
  user: { id: string; email: string; nickname: string };
  generationLogs: {
    id: string;
    query: string;
    provider: string;
    model: string;
    status: string;
    durationMs: number;
    errorCode: string | null;
    createdAt: string;
  }[];
  kb: Record<string, unknown> | null;
}

class TripsApi extends ListResource<ConsoleTrip> {
  protected readonly resource = "trips";

  details({ id }: { id: string }): Promise<ConsoleTripReport> {
    return this.call<ConsoleTripReport>({ action: "details", id });
  }
}

class GenerationLogsApi extends ListResource<GenerationLog> {
  protected readonly resource = "generationLogs";
}

class SiteConfigApi extends BaseResource {
  protected readonly resource = "siteConfig";

  details(): Promise<SiteConfig> {
    return this.call<SiteConfig>({ action: "details" });
  }

  update({ body }: { body: SiteConfigInput }): Promise<SiteConfig> {
    return this.call<SiteConfig>({ action: "update", body });
  }
}

class OptionsApi extends BaseResource {
  protected readonly resource = "options";

  list(): Promise<SiteOptionCatalog> {
    return this.call<SiteOptionCatalog>({ action: "list" });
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

  delete({ id }: { id: string }): Promise<{ id: string }> {
    return this.call<{ id: string }>({ action: "delete", id });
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

  delete({ id }: { id: string }): Promise<unknown> {
    return this.call<unknown>({ action: "delete", id });
  }
}

class CirclePostsApi extends BaseResource {
  protected readonly resource = "circlePosts";

  list({ status, type }: { status?: string; type?: string } = {}): Promise<CirclePost[]> {
    return this.call<CirclePost[]>({ action: "list", query: { status, type } });
  }

  updateStatus({ id, status }: { id: string; status: "active" | "hidden" }): Promise<CirclePost> {
    return this.call<CirclePost>({ action: "update-status", id, body: { status } });
  }

  delete({ id }: { id: string }): Promise<unknown> {
    return this.call<unknown>({ action: "delete", id });
  }
}

class CircleCommentsApi extends BaseResource {
  protected readonly resource = "circleComments";

  list({ postId }: { postId?: string } = {}): Promise<CircleComment[]> {
    return this.call<CircleComment[]>({ action: "list", query: { postId } });
  }

  delete({ id }: { id: string }): Promise<unknown> {
    return this.call<unknown>({ action: "delete", id });
  }
}

export interface CosUploadConfig {
  tmpSecretId: string;
  tmpSecretKey: string;
  sessionToken: string;
  bucket: string;
  region: string;
  key: string;
  publicUrl: string;
  startTime: number;
  expiredTime: number;
}

class UploadApi extends BaseResource {
  protected readonly resource = "upload";

  cosConfig({ fileName }: { fileName?: string } = {}): Promise<CosUploadConfig> {
    return this.call<CosUploadConfig>({ action: "cosConfig", query: { fileName } });
  }
}

export const api = {
  auth: new AuthApi(),
  dashboard: new DashboardApi(),
  destinations: new DestinationsApi(),
  users: new UsersApi(),
  membershipPlans: new MembershipPlansApi(),
  membershipBenefits: new MembershipBenefitsApi(),
  trips: new TripsApi(),
  generationLogs: new GenerationLogsApi(),
  siteConfig: new SiteConfigApi(),
  options: new OptionsApi(),
  systemUsers: new SystemUsersApi(),
  routes: new ContentResourceApi<RecommendedRoute>("routes"),
  prompts: new ContentResourceApi<PromptTemplate>("prompts"),
  attractions: new ContentResourceApi<Attraction>("attractions"),
  circlePosts: new CirclePostsApi(),
  circleComments: new CircleCommentsApi(),
  upload: new UploadApi(),
};

export type { ListResource };
