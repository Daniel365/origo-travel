"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Loader2, Pencil, Plus, RefreshCw, Save, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/api/apiError";
import { Apis } from "@/api";
import { useConfirm } from "@/components/confirmProvider";
import { PageHeader } from "@/components/pageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { AppRoleItemResponseDto } from "@/api/globals";
import { t, tError } from "@/i18n";
import { cn } from "@/lib/utils";
import type {
  MembershipBenefit,
  MembershipBenefitInput,
  MembershipBenefitUpdate,
  MembershipPlan,
  MembershipPlanInput,
} from "@/types/console";

const BENEFIT_CODE_PATTERN = /^[a-z0-9_]{2,32}$/;
const PLAN_CODE_PATTERN = /^[a-z][a-z0-9_]{2,49}$/;
const SORT_ORDER_MIN = -99999;
const SORT_ORDER_MAX = 99999;

type FieldErrors<T> = Partial<Record<keyof T, string>>;

interface PlanDraft {
  code: string;
  name: string;
  tagline: string;
  description: string;
  price_cny: string;
  original_price_cny: string;
  period_days: string;
  daily_generate_limit: string;
  grant_role_code: string;
  sort_order: string;
  is_default: boolean;
  enabled: boolean;
}

interface BenefitDraft {
  code: string;
  title: string;
  description: string;
  icon: string;
  customizable: boolean;
  enabled: boolean;
  sort_order: string;
}

type BenefitEditor = { mode: "create" } | { mode: "edit"; benefit: MembershipBenefit };

function sortBenefits({ list }: { list: readonly MembershipBenefit[] }): MembershipBenefit[] {
  return [...list].sort((a, b) => {
    if (a.sort_order !== b.sort_order) {
      return a.sort_order - b.sort_order;
    }
    const aTime = a.created_at ? Date.parse(a.created_at) : Number.NaN;
    const bTime = b.created_at ? Date.parse(b.created_at) : Number.NaN;
    if (!Number.isNaN(aTime) && !Number.isNaN(bTime) && aTime !== bTime) {
      return aTime - bTime;
    }
    return a.id.localeCompare(b.id);
  });
}

class PlanCodec {
  static fallback({ code }: { code: string }): PlanDraft {
    if (code === "free") {
      return {
        code: "free",
        name: t("membership.plan.defaults.free.name"),
        tagline: t("membership.plan.defaults.free.tagline"),
        description: t("membership.plan.defaults.free.description"),
        price_cny: t("membership.plan.defaults.free.priceCny"),
        original_price_cny: "0",
        period_days: t("membership.plan.defaults.free.periodDays"),
        daily_generate_limit: t("membership.plan.defaults.free.dailyGenerateLimit"),
        grant_role_code: "",
        sort_order: "0",
        is_default: false,
        enabled: true,
      };
    }
    return {
      code,
      name: t("membership.plan.defaults.member.name"),
      tagline: t("membership.plan.defaults.member.tagline"),
      description: t("membership.plan.defaults.member.description"),
      price_cny: t("membership.plan.defaults.member.priceCny"),
      original_price_cny: "129",
      period_days: t("membership.plan.defaults.member.periodDays"),
      daily_generate_limit: t("membership.plan.defaults.member.dailyGenerateLimit"),
      grant_role_code: "",
      sort_order: "1",
      is_default: true,
      enabled: true,
    };
  }

  static draft({ code, plan }: { code: string; plan?: MembershipPlan }): PlanDraft {
    if (!plan) {
      return PlanCodec.fallback({ code });
    }
    return {
      code: plan.code ?? code,
      name: plan.name ?? "",
      tagline: plan.tagline ?? "",
      description: plan.description ?? "",
      price_cny: String(plan.price_cny),
      original_price_cny: String(plan.original_price_cny ?? 0),
      period_days: String(plan.period_days),
      daily_generate_limit: String(plan.daily_generate_limit),
      grant_role_code: plan.grant_role_code ?? "",
      sort_order: String(plan.sort_order ?? 0),
      is_default: Boolean(plan.is_default),
      enabled: plan.enabled,
    };
  }

  static initialDrafts(): PlanDraft[] {
    return [PlanCodec.draft({ code: "free" }), PlanCodec.draft({ code: "member" })];
  }

  static draftsFromPlans({ plans }: { plans: readonly MembershipPlan[] }): PlanDraft[] {
    if (plans.length === 0) {
      return PlanCodec.initialDrafts();
    }
    return plans.map((plan) => PlanCodec.draft({ code: plan.code, plan }));
  }

  static integer({ text }: { text: string }): number | null {
    const trimmed = text.trim();
    if (!/^\d+$/.test(trimmed)) {
      return null;
    }
    const parsed = Number(trimmed);
    if (!Number.isSafeInteger(parsed)) {
      return null;
    }
    return parsed;
  }

  static errors({ draft }: { draft: PlanDraft }): FieldErrors<PlanDraft> {
    const errors: FieldErrors<PlanDraft> = {};
    const code = draft.code.trim();
    if (!PLAN_CODE_PATTERN.test(code)) {
      errors.code = t("membership.plan.validationCode");
    }
    const name = draft.name.trim();
    if (name.length === 0) {
      errors.name = t("membership.validation.required");
    } else if (name.length > 64) {
      errors.name = t("membership.validation.maxLength", { max: 64 });
    }
    if (draft.tagline.trim().length > 160) {
      errors.tagline = t("membership.validation.maxLength", { max: 160 });
    }
    if (draft.description.trim().length > 500) {
      errors.description = t("membership.validation.maxLength", { max: 500 });
    }

    const priceText = draft.price_cny.trim();
    if (priceText === "") {
      errors.price_cny = t("membership.validation.required");
    } else {
      const priceCny = PlanCodec.integer({ text: priceText });
      if (priceCny === null || priceCny < 0 || priceCny > 1000000) {
        errors.price_cny = t("membership.validation.integerRange", { min: 0, max: 1000000 });
      }
    }

    const originalText = draft.original_price_cny.trim();
    if (originalText === "") {
      errors.original_price_cny = t("membership.validation.required");
    } else {
      const originalPriceCny = PlanCodec.integer({ text: originalText });
      if (originalPriceCny === null || originalPriceCny < 0 || originalPriceCny > 1000000) {
        errors.original_price_cny = t("membership.validation.integerRange", { min: 0, max: 1000000 });
      }
    }

    const periodText = draft.period_days.trim();
    if (periodText === "") {
      errors.period_days = t("membership.validation.required");
    } else {
      const periodDays = PlanCodec.integer({ text: periodText });
      if (periodDays === null || periodDays < 0 || periodDays > 3650) {
        errors.period_days = t("membership.validation.integerRange", { min: 0, max: 3650 });
      }
    }

    const limitText = draft.daily_generate_limit.trim();
    if (limitText === "") {
      errors.daily_generate_limit = t("membership.validation.required");
    } else {
      const dailyGenerateLimit = PlanCodec.integer({ text: limitText });
      if (dailyGenerateLimit === null || dailyGenerateLimit < 1 || dailyGenerateLimit > 10000) {
        errors.daily_generate_limit = t("membership.validation.integerRange", { min: 1, max: 10000 });
      }
    }

    const sortText = draft.sort_order.trim();
    if (sortText === "") {
      errors.sort_order = t("membership.validation.required");
    } else {
      const sortOrder = PlanCodec.integer({ text: sortText.replace(/^-/, "") });
      if (sortOrder === null || Number(sortText) < SORT_ORDER_MIN || Number(sortText) > SORT_ORDER_MAX) {
        errors.sort_order = t("membership.validation.integerRange", { min: SORT_ORDER_MIN, max: SORT_ORDER_MAX });
      }
    }
    return errors;
  }

  static validateAll({ drafts }: { drafts: readonly PlanDraft[] }): {
    errors: Record<string, FieldErrors<PlanDraft>>;
    formError: string | null;
  } {
    const errors: Record<string, FieldErrors<PlanDraft>> = {};
    for (const draft of drafts) {
      errors[draft.code] = PlanCodec.errors({ draft });
    }
    const codes = drafts.map((item) => item.code.trim());
    if (!codes.includes("free")) {
      return { errors, formError: t("membership.plan.validationBaselineMissing") };
    }
    if (new Set(codes).size !== codes.length) {
      return { errors, formError: t("membership.plan.validationDuplicateCode") };
    }
    const defaults = drafts.filter(item => item.code !== "free" && item.enabled && item.is_default);
    if (defaults.length !== 1) {
      return { errors, formError: t("membership.plan.validationDefaultRequired") };
    }
    return { errors, formError: null };
  }

  static input({ draft }: { draft: PlanDraft }): MembershipPlanInput | null {
    if (Object.keys(PlanCodec.errors({ draft })).length > 0) {
      return null;
    }
    const priceCny = PlanCodec.integer({ text: draft.price_cny });
    const originalPriceCny = PlanCodec.integer({ text: draft.original_price_cny });
    const periodDays = PlanCodec.integer({ text: draft.period_days });
    const dailyGenerateLimit = PlanCodec.integer({ text: draft.daily_generate_limit });
    const sortOrder = Number(draft.sort_order.trim());
    if (
      priceCny === null
      || originalPriceCny === null
      || periodDays === null
      || dailyGenerateLimit === null
      || !Number.isInteger(sortOrder)
    ) {
      return null;
    }
    const isBase = draft.code.trim() === "free";
    return {
      code: draft.code.trim(),
      name: draft.name.trim(),
      tagline: draft.tagline.trim(),
      description: draft.description.trim(),
      price_cny: isBase ? 0 : priceCny,
      original_price_cny: isBase ? 0 : originalPriceCny,
      period_days: periodDays,
      daily_generate_limit: dailyGenerateLimit,
      grant_role_code: draft.grant_role_code.trim() || null,
      sort_order: sortOrder,
      is_default: isBase ? false : draft.is_default,
      enabled: draft.enabled,
    };
  }
}

class BenefitCodec {
  static blank(): BenefitDraft {
    return {
      code: "",
      title: "",
      description: "",
      icon: "star",
      customizable: false,
      enabled: true,
      sort_order: "0",
    };
  }

  static draft({ benefit }: { benefit: MembershipBenefit }): BenefitDraft {
    return {
      code: benefit.code,
      title: benefit.title,
      description: benefit.description ?? "",
      icon: benefit.icon ?? "star",
      customizable: benefit.customizable,
      enabled: benefit.enabled,
      sort_order: String(benefit.sort_order),
    };
  }

  static errors({ draft, creating }: { draft: BenefitDraft; creating: boolean }): FieldErrors<BenefitDraft> {
    const errors: FieldErrors<BenefitDraft> = {};
    if (creating) {
      const code = draft.code.trim();
      if (code.length === 0) {
        errors.code = t("membership.benefits.editor.validation.codeRequired");
      } else if (!BENEFIT_CODE_PATTERN.test(code)) {
        errors.code = t("membership.benefits.editor.validation.codePattern");
      }
    }

    const title = draft.title.trim();
    if (title.length === 0) {
      errors.title = t("membership.benefits.editor.validation.titleRequired");
    } else if (title.length > 80) {
      errors.title = t("membership.benefits.editor.validation.titleMax");
    }
    if (draft.description.trim().length > 300) {
      errors.description = t("membership.benefits.editor.validation.descriptionMax");
    }
    if (draft.icon.trim().length > 32) {
      errors.icon = t("membership.benefits.editor.validation.iconMax");
    }

    const sortText = draft.sort_order.trim();
    if (sortText.length === 0) {
      errors.sort_order = t("membership.benefits.editor.validation.sortOrderRequired");
    } else {
      const sortOrder = /^-?\d+$/.test(sortText) ? Number(sortText) : Number.NaN;
      if (!Number.isInteger(sortOrder) || sortOrder < SORT_ORDER_MIN || sortOrder > SORT_ORDER_MAX) {
        errors.sort_order = t("membership.benefits.editor.validation.sortOrderInteger");
      }
    }
    return errors;
  }

  static createInput({ draft }: { draft: BenefitDraft }): MembershipBenefitInput | null {
    if (Object.keys(BenefitCodec.errors({ draft, creating: true })).length > 0) {
      return null;
    }
    return {
      code: draft.code.trim(),
      title: draft.title.trim(),
      description: draft.description.trim(),
      icon: draft.icon.trim() || "star",
      customizable: draft.customizable,
      enabled: draft.enabled,
      sort_order: Number(draft.sort_order.trim()),
    };
  }

  static updateInput({ draft }: { draft: BenefitDraft }): MembershipBenefitUpdate | null {
    if (Object.keys(BenefitCodec.errors({ draft, creating: false })).length > 0) {
      return null;
    }
    return {
      title: draft.title.trim(),
      description: draft.description.trim(),
      icon: draft.icon.trim() || "star",
      customizable: draft.customizable,
      enabled: draft.enabled,
      sort_order: Number(draft.sort_order.trim()),
    };
  }
}

function FieldNote({ message, hint }: { message?: string; hint?: string }) {
  if (message) {
    return <p className="text-xs text-destructive">{message}</p>;
  }
  if (hint) {
    return <p className="text-xs text-muted-foreground">{hint}</p>;
  }
  return null;
}

interface BenefitCardProps {
  benefit: MembershipBenefit;
  toggling: boolean;
  deleting: boolean;
  onToggle: (input: { benefit: MembershipBenefit; enabled: boolean }) => void;
  onEdit: (input: { benefit: MembershipBenefit }) => void;
  onDelete: (input: { benefit: MembershipBenefit }) => void;
}

function BenefitCard({ benefit, toggling, deleting, onToggle, onEdit, onDelete }: BenefitCardProps) {
  const busy = toggling || deleting;
  return (
    <Card size="sm" className={cn("min-w-0", !benefit.enabled && "bg-muted/20")}>
      <CardHeader className="border-b">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/50 text-muted-foreground">
            <Star className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <CardTitle className="break-words text-sm">{benefit.title}</CardTitle>
            <code className="mt-1 block break-all font-mono text-xs text-muted-foreground">{benefit.code}</code>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-2.5">
        <p
          className={cn(
            "break-words text-sm leading-relaxed",
            benefit.description ? "text-foreground/80" : "text-muted-foreground",
          )}
        >
          {benefit.description || t("common.none")}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={benefit.customizable ? "default" : "outline"}>
            {benefit.customizable ? t("membership.benefits.customizable") : t("membership.benefits.fixed")}
          </Badge>
          <Badge variant={benefit.enabled ? "secondary" : "outline"}>
            {benefit.enabled ? t("membership.benefits.enabled") : t("membership.benefits.disabled")}
          </Badge>
        </div>
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <div className="flex min-w-0 items-center gap-1">
            <dt>{t("membership.benefits.icon")}：</dt>
            <dd className="min-w-0 break-all font-mono text-foreground/80">{benefit.icon || t("common.none")}</dd>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <dt>{t("membership.benefits.sortOrder")}：</dt>
            <dd className="font-mono text-foreground/80">{benefit.sort_order}</dd>
          </div>
        </dl>
      </CardContent>
      <CardFooter className="justify-between gap-2">
        <label className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <Switch
            size="sm"
            checked={benefit.enabled}
            disabled={busy}
            aria-label={t("membership.benefits.toggleLabel", { title: benefit.title })}
            onCheckedChange={(checked) => onToggle({ benefit, enabled: checked })}
          />
          <span className="truncate">
            {benefit.enabled ? t("membership.benefits.enabled") : t("membership.benefits.disabled")}
          </span>
        </label>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={busy}
            title={t("membership.benefits.editLabel", { title: benefit.title })}
            aria-label={t("membership.benefits.editLabel", { title: benefit.title })}
            onClick={() => onEdit({ benefit })}
          >
            <Pencil />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={busy}
            title={t("membership.benefits.deleteLabel", { title: benefit.title })}
            aria-label={t("membership.benefits.deleteLabel", { title: benefit.title })}
            onClick={() => onDelete({ benefit })}
          >
            {deleting ? <Loader2 className="animate-spin" /> : <Trash2 className="text-destructive" />}
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}

function EmptyBenefits({ onCreate }: { onCreate: () => void }) {
  return (
    <Card size="sm" className="border border-dashed border-border bg-transparent ring-0">
      <CardContent className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
        <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Star className="size-4" />
        </div>
        <p className="text-sm font-medium">{t("membership.benefits.emptyTitle")}</p>
        <p className="max-w-md text-xs text-muted-foreground">{t("membership.benefits.emptyDescription")}</p>
        <Button type="button" size="sm" className="mt-1" onClick={onCreate}>
          <Plus />
          {t("membership.benefits.create")}
        </Button>
      </CardContent>
    </Card>
  );
}

export default function MembershipPage() {
  const confirm = useConfirm();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [benefits, setBenefits] = useState<MembershipBenefit[]>([]);
  const [drafts, setDrafts] = useState<PlanDraft[]>(() => PlanCodec.initialDrafts());
  const [planErrors, setPlanErrors] = useState<Record<string, FieldErrors<PlanDraft>>>({});
  const [planSubmitError, setPlanSubmitError] = useState<string | null>(null);
  const [planSaving, setPlanSaving] = useState(false);
  const [grantRoleOptions, setGrantRoleOptions] = useState<{ value: string; label: string }[]>([]);

  const [editor, setEditor] = useState<BenefitEditor | null>(null);
  const [benefitDraft, setBenefitDraft] = useState<BenefitDraft>(() => BenefitCodec.blank());
  const [benefitErrors, setBenefitErrors] = useState<FieldErrors<BenefitDraft>>({});
  const [benefitSubmitError, setBenefitSubmitError] = useState<string | null>(null);
  const [benefitSaving, setBenefitSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const applyConfig = useCallback(
    ({ planList, benefitList }: { planList: MembershipPlan[]; benefitList: MembershipBenefit[] }) => {
      setBenefits(sortBenefits({ list: benefitList }));
      setDrafts(PlanCodec.draftsFromPlans({ plans: planList }));
      setPlanErrors({});
      setPlanSubmitError(null);
      setLoadError(null);
    },
    [],
  );

  useEffect(() => {
    let active = true;
    Promise.all([Apis.membershipPlans.list(), Apis.membershipBenefits.list()])
      .then(([planList, benefitList]) => {
        if (!active) {
          return;
        }
        applyConfig({ planList, benefitList });
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }
        setLoadError(tError({ error }));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyConfig, reloadKey]);

  useEffect(() => {
    let active = true;
    Apis.appRoles
      .list({ params: { page: 1, page_size: 100 } })
      .then((res) => {
        if (!active) {
          return;
        }
        setGrantRoleOptions(
          (res.list || [])
            .filter((role: AppRoleItemResponseDto) => role.type !== "guest" && role.status === "active")
            .map((role: AppRoleItemResponseDto) => ({
              value: role.code,
              label: `${role.name} (${role.code})`,
            })),
        );
      })
      .catch(() => {
        // 角色列表加载失败时仍可选择「无」，不影响其余规格字段编辑与保存
      });
    return () => {
      active = false;
    };
  }, []);

  function retryInitialLoad() {
    setLoading(true);
    setLoadError(null);
    setReloadKey((prev) => prev + 1);
  }

  async function refreshAll() {
    setRefreshing(true);
    try {
      const [planList, benefitList] = await Promise.all([Apis.membershipPlans.list(), Apis.membershipBenefits.list()]);
      applyConfig({ planList, benefitList });
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setRefreshing(false);
    }
  }

  function updatePlanDraft({ index, patch }: { index: number; patch: Partial<PlanDraft> }) {
    setDrafts((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
    setPlanErrors((prev) => {
      const next = { ...prev[drafts[index].code] };
      for (const key of Object.keys(patch) as (keyof PlanDraft)[]) {
        delete next[key];
      }
      return { ...prev, [drafts[index].code]: next };
    });
    setPlanSubmitError(null);
  }

  function addPlan() {
    setDrafts((prev) => {
      const used = new Set(prev.map(item => item.code));
      let suffix = prev.length + 1;
      while (used.has(`member_${suffix}`)) {
        suffix += 1;
      }
      const maxSort = prev.reduce((max, item) => Math.max(max, Number(item.sort_order) || 0), 0);
      const hasDefault = prev.some(item => item.code !== "free" && item.enabled && item.is_default);
      return [
        ...prev,
        {
          ...PlanCodec.fallback({ code: `member_${suffix}` }),
          name: `会员规格 ${suffix}`,
          price_cny: "199",
          original_price_cny: "259",
          period_days: "90",
          daily_generate_limit: "100",
          sort_order: String(maxSort + 1),
          is_default: !hasDefault,
        },
      ];
    });
    setPlanSubmitError(null);
  }

  async function removePlan({ index }: { index: number }) {
    const draft = drafts[index];
    if (!draft || draft.code === "free") {
      return;
    }
    const ok = await confirm({
      title: t("membership.plan.remove"),
      description: t("membership.plan.removeConfirm", { code: draft.code }),
      destructive: true,
    });
    if (!ok) {
      return;
    }
    setDrafts(prev => prev.filter((_, i) => i !== index));
    setPlanErrors((prev) => {
      const next = { ...prev };
      delete next[draft.code];
      return next;
    });
    setPlanSubmitError(null);
  }

  function chooseDefault({ index }: { index: number }) {
    const target = drafts[index];
    if (!target || target.code === "free") {
      return;
    }
    setDrafts(prev => prev.map((item, i) => ({
      ...item,
      isDefault: item.code !== "free" && i === index,
    })));
    setPlanSubmitError(null);
  }

  async function submitPlans(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = PlanCodec.validateAll({ drafts });
    setPlanErrors(validation.errors);
    setPlanSubmitError(validation.formError);
    if (validation.formError || Object.values(validation.errors).some(errors => Object.keys(errors).length > 0)) {
      toast.error(t("errors.COMMON_VALIDATION_FAILED"));
      return;
    }
    const body = drafts.map(draft => PlanCodec.input({ draft }));
    if (body.some(item => item === null)) {
      return;
    }
    setPlanSaving(true);
    try {
      const saved = await Apis.membershipPlans.saveCatalog({ data: { plans: body as MembershipPlanInput[] } });
      setDrafts(PlanCodec.draftsFromPlans({ plans: saved }));
      setPlanErrors({});
      setPlanSubmitError(null);
      toast.success(t("membership.plan.saved", { n: saved.length }));
    } catch (error) {
      const message = tError({ error });
      setPlanSubmitError(t("membership.plan.saveFailed", { message }));
      toast.error(message);
    } finally {
      setPlanSaving(false);
    }
  }

  function openCreateBenefit() {
    setEditor({ mode: "create" });
    setBenefitDraft(BenefitCodec.blank());
    setBenefitErrors({});
    setBenefitSubmitError(null);
  }

  function openEditBenefit({ benefit }: { benefit: MembershipBenefit }) {
    setEditor({ mode: "edit", benefit });
    setBenefitDraft(BenefitCodec.draft({ benefit }));
    setBenefitErrors({});
    setBenefitSubmitError(null);
  }

  function closeBenefitEditor() {
    if (benefitSaving) {
      return;
    }
    setEditor(null);
    setBenefitErrors({});
    setBenefitSubmitError(null);
  }

  function updateBenefitDraft({ patch }: { patch: Partial<BenefitDraft> }) {
    setBenefitDraft((prev) => ({ ...prev, ...patch }));
    setBenefitErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch) as (keyof BenefitDraft)[]) {
        delete next[key];
      }
      return next;
    });
    setBenefitSubmitError(null);
  }

  async function submitBenefit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) {
      return;
    }
    const creating = editor.mode === "create";
    const errors = BenefitCodec.errors({ draft: benefitDraft, creating });
    setBenefitErrors(errors);
    setBenefitSubmitError(null);
    if (Object.keys(errors).length > 0) {
      toast.error(t("errors.COMMON_VALIDATION_FAILED"));
      const firstKey = Object.keys(errors)[0];
      const field = document.getElementById(`benefit-${firstKey}`);
      if (field instanceof HTMLElement) {
        field.focus();
      }
      return;
    }
    const createBody = creating ? BenefitCodec.createInput({ draft: benefitDraft }) : null;
    const updateBody = creating ? null : BenefitCodec.updateInput({ draft: benefitDraft });
    if ((creating && !createBody) || (!creating && !updateBody)) {
      return;
    }
    const benefitId = editor.mode === "edit" ? editor.benefit.id : null;
    setBenefitSaving(true);
    try {
      if (creating && createBody) {
        const created = await Apis.membershipBenefits.create({ data: createBody });
        setBenefits((prev) => sortBenefits({ list: [...prev, created] }));
        toast.success(t("membership.benefits.created", { title: created.title }));
      } else if (benefitId && updateBody) {
        const updated = await Apis.membershipBenefits.update({ pathParams: { id: benefitId }, data: updateBody });
        setBenefits((prev) => sortBenefits({ list: prev.map((item) => (item.id === updated.id ? updated : item)) }));
        toast.success(t("membership.benefits.updated", { title: updated.title }));
      }
      setEditor(null);
      setBenefitErrors({});
      setBenefitSubmitError(null);
    } catch (error) {
      const message = tError({ error });
      if (error instanceof ApiError && error.code === "MEMBERSHIP_BENEFIT_CODE_EXISTS" && creating) {
        setBenefitErrors((prev) => ({ ...prev, code: message }));
      }
      setBenefitSubmitError(t("membership.benefits.editor.submitError", { message }));
      toast.error(message);
    } finally {
      setBenefitSaving(false);
    }
  }

  async function toggleBenefit({ benefit, enabled }: { benefit: MembershipBenefit; enabled: boolean }) {
    setTogglingId(benefit.id);
    try {
      const updated = await Apis.membershipBenefits.update({ pathParams: { id: benefit.id }, data: { enabled } });
      setBenefits((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(
        t(enabled ? "membership.benefits.toggledOn" : "membership.benefits.toggledOff", { title: benefit.title }),
      );
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setTogglingId(null);
    }
  }

  async function removeBenefit({ benefit }: { benefit: MembershipBenefit }) {
    const ok = await confirm({
      title: t("membership.benefits.deleteConfirm.title"),
      description: t("membership.benefits.deleteConfirm.description", {
        title: benefit.title,
        code: benefit.code,
      }),
      destructive: true,
    });
    if (!ok) {
      return;
    }
    setDeletingId(benefit.id);
    try {
      await Apis.membershipBenefits.delete({ pathParams: { id: benefit.id } });
      setBenefits((prev) => prev.filter((item) => item.id !== benefit.id));
      toast.success(t("membership.benefits.deleted", { title: benefit.title }));
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setDeletingId(null);
    }
  }

  const refreshingOrMutating = refreshing || planSaving || benefitSaving || togglingId !== null || deletingId !== null;
  const editing = editor?.mode === "edit";

  if (loading) {
    return (
      <div className="space-y-3">
        <PageHeader title={t("membership.title")} subtitle={t("membership.subtitle")} />
        <Card size="sm">
          <CardContent className="flex min-h-52 items-center justify-center gap-2 text-sm text-muted-foreground" aria-live="polite">
            <Loader2 className="size-4 animate-spin" />
            {t("membership.loading")}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-3">
        <PageHeader title={t("membership.title")} subtitle={t("membership.subtitle")} />
        <Card size="sm" className="ring-destructive/20">
          <CardContent className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
            <AlertCircle className="size-6 text-destructive" />
            <p className="text-sm font-medium">{t("membership.loadFailedTitle")}</p>
            <p className="text-sm text-destructive">{loadError}</p>
            <p className="text-xs text-muted-foreground">{t("membership.loadErrorHint")}</p>
            <Button type="button" variant="outline" size="sm" className="mt-2" onClick={retryInitialLoad}>
              <RefreshCw />
              {t("membership.loadRetry")}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("membership.title")}
        subtitle={t("membership.subtitle")}
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={refreshingOrMutating}
            onClick={() => void refreshAll()}
          >
            {refreshing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            {refreshing ? t("membership.refreshing") : t("membership.refresh")}
          </Button>
        }
      />

      <section className="space-y-3" aria-labelledby="membership-plans-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 id="membership-plans-heading" className="text-base font-semibold">
              {t("membership.plan.sectionTitle")}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{t("membership.plan.sectionSubtitle")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={refreshingOrMutating}
              onClick={addPlan}
            >
              <Plus />
              {t("membership.plan.add")}
            </Button>
            <Button type="submit" form="membership-plans-form" size="sm" disabled={refreshingOrMutating}>
              {planSaving ? <Loader2 className="animate-spin" /> : <Save />}
              {planSaving ? t("membership.plan.saving") : t("membership.plan.save")}
            </Button>
          </div>
        </div>
        {planSubmitError && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
          >
            {planSubmitError}
          </div>
        )}
        <form
          id="membership-plans-form"
          noValidate
          autoComplete="off"
          onSubmit={(event) => void submitPlans(event)}
        >
          <div className="grid items-stretch gap-4 xl:grid-cols-2">
            {drafts.map((draft, index) => {
              const errors = planErrors[draft.code] ?? {};
              const isBase = draft.code === "free";
              const cardTitle = draft.name.trim() || t(`membership.plan.cards.${isBase ? "free" : "member"}`);
              return (
                <Card key={index} size="sm" className="h-full">
                  <CardHeader className="border-b">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <CardTitle className="min-w-0 break-words text-sm">{cardTitle}</CardTitle>
                      <Badge variant="outline" className="font-mono">
                        {draft.code}
                      </Badge>
                      {!isBase && draft.is_default && (
                        <Badge variant="secondary" className="gap-1">
                          <Star className="h-3 w-3" />
                          {t("membership.plan.defaultBadge")}
                        </Badge>
                      )}
                      {!isBase && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="ml-auto h-7 w-7 text-muted-foreground hover:text-destructive"
                          aria-label={t("membership.plan.remove")}
                          disabled={refreshingOrMutating}
                          onClick={() => void removePlan({ index })}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="grid gap-3">
                    <div className="grid gap-1.5">
                      <Label htmlFor={`plan-${index}-code`} className="gap-0.5 text-xs">
                        {t("membership.plan.fields.code")}
                        <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id={`plan-${index}-code`}
                        name="code"
                        value={draft.code}
                        maxLength={50}
                        disabled={isBase || planSaving}
                        autoComplete="off"
                        aria-invalid={errors.code ? true : undefined}
                        onChange={(event) => updatePlanDraft({ index, patch: { code: event.target.value } })}
                      />
                      <FieldNote message={errors.code} hint={t("membership.plan.hints.code")} />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor={`plan-${index}-name`} className="gap-0.5 text-xs">
                        {t("membership.plan.fields.name")}
                        <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id={`plan-${index}-name`}
                        name="name"
                        value={draft.name}
                        maxLength={64}
                        autoComplete="off"
                        aria-invalid={errors.name ? true : undefined}
                        onChange={(event) => updatePlanDraft({ index, patch: { name: event.target.value } })}
                      />
                      <FieldNote message={errors.name} hint={t("membership.plan.hints.name")} />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor={`plan-${index}-tagline`} className="text-xs">
                        {t("membership.plan.fields.tagline")}
                      </Label>
                      <Input
                        id={`plan-${index}-tagline`}
                        name="tagline"
                        value={draft.tagline}
                        maxLength={160}
                        autoComplete="off"
                        aria-invalid={errors.tagline ? true : undefined}
                        onChange={(event) => updatePlanDraft({ index, patch: { tagline: event.target.value } })}
                      />
                      <FieldNote message={errors.tagline} hint={t("membership.plan.hints.tagline")} />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor={`plan-${index}-description`} className="text-xs">
                        {t("membership.plan.fields.description")}
                      </Label>
                      <Textarea
                        id={`plan-${index}-description`}
                        name="description"
                        rows={3}
                        value={draft.description}
                        maxLength={500}
                        aria-invalid={errors.description ? true : undefined}
                        onChange={(event) => updatePlanDraft({ index, patch: { description: event.target.value } })}
                      />
                      <FieldNote message={errors.description} hint={t("membership.plan.hints.description")} />
                    </div>
                    <div className="grid gap-x-3 gap-y-3 sm:grid-cols-2 2xl:grid-cols-3">
                      <div className="grid min-w-0 gap-1.5">
                        <Label htmlFor={`plan-${index}-priceCny`} className="text-xs">
                          {t("membership.plan.fields.priceCny")}
                        </Label>
                        <Input
                          id={`plan-${index}-priceCny`}
                          name="priceCny"
                          inputMode="numeric"
                          value={draft.price_cny}
                          disabled={isBase || planSaving}
                          autoComplete="off"
                          aria-invalid={errors.price_cny ? true : undefined}
                          onChange={(event) => updatePlanDraft({ index, patch: { price_cny: event.target.value } })}
                        />
                        <FieldNote message={errors.price_cny} hint={t("membership.plan.hints.priceCny")} />
                      </div>
                      <div className="grid min-w-0 gap-1.5">
                        <Label htmlFor={`plan-${index}-originalPriceCny`} className="text-xs">
                          {t("membership.plan.fields.originalPriceCny")}
                        </Label>
                        <Input
                          id={`plan-${index}-originalPriceCny`}
                          name="originalPriceCny"
                          inputMode="numeric"
                          value={draft.original_price_cny}
                          disabled={isBase || planSaving}
                          autoComplete="off"
                          aria-invalid={errors.original_price_cny ? true : undefined}
                          onChange={(event) =>
                            updatePlanDraft({ index, patch: { original_price_cny: event.target.value } })
                          }
                        />
                        <FieldNote
                          message={errors.original_price_cny}
                          hint={t("membership.plan.hints.originalPriceCny")}
                        />
                      </div>
                      <div className="grid min-w-0 gap-1.5">
                        <Label htmlFor={`plan-${index}-periodDays`} className="text-xs">
                          {t("membership.plan.fields.periodDays")}
                        </Label>
                        <Input
                          id={`plan-${index}-periodDays`}
                          name="periodDays"
                          inputMode="numeric"
                          value={draft.period_days}
                          disabled={isBase || planSaving}
                          autoComplete="off"
                          aria-invalid={errors.period_days ? true : undefined}
                          onChange={(event) => updatePlanDraft({ index, patch: { period_days: event.target.value } })}
                        />
                        <FieldNote message={errors.period_days} hint={t("membership.plan.hints.periodDays")} />
                      </div>
                      <div className="grid min-w-0 gap-1.5">
                        <Label htmlFor={`plan-${index}-dailyGenerateLimit`} className="text-xs">
                          {t("membership.plan.fields.dailyGenerateLimit")}
                        </Label>
                        <Input
                          id={`plan-${index}-dailyGenerateLimit`}
                          name="dailyGenerateLimit"
                          inputMode="numeric"
                          value={draft.daily_generate_limit}
                          autoComplete="off"
                          aria-invalid={errors.daily_generate_limit ? true : undefined}
                          onChange={(event) =>
                            updatePlanDraft({ index, patch: { daily_generate_limit: event.target.value } })
                          }
                        />
                        <FieldNote
                          message={errors.daily_generate_limit}
                          hint={t("membership.plan.hints.dailyGenerateLimit")}
                        />
                      </div>
                      <div className="grid min-w-0 content-start gap-1.5">
                        <Label htmlFor={`plan-${index}-grantRoleCode`} className="text-xs">
                          {t("membership.plan.fields.grantRoleCode")}
                        </Label>
                        {(() => {
                          const options = [
                            { value: "", label: t("membership.plan.grantRoleNone") },
                            ...grantRoleOptions,
                          ];
                          if (draft.grant_role_code && !options.some((opt) => opt.value === draft.grant_role_code)) {
                            options.push({
                              value: draft.grant_role_code,
                              label: `${draft.grant_role_code}（当前已选，未在启用角色中）`,
                            });
                          }
                          const items: Record<string, string> = {};
                          for (const option of options) {
                            items[option.value] = option.label;
                          }
                          return (
                            <Select
                              value={draft.grant_role_code}
                              items={items}
                              disabled={planSaving}
                              onValueChange={(next) => {
                                if (typeof next === "string") {
                                  updatePlanDraft({ index, patch: { grant_role_code: next } });
                                }
                              }}
                            >
                              <SelectTrigger id={`plan-${index}-grantRoleCode`} className="w-full min-w-0">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {options.map((option) => (
                                  <SelectItem key={option.value || "none"} value={option.value}>
                                    {option.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          );
                        })()}
                        <FieldNote hint={t("membership.plan.hints.grantRoleCode")} />
                      </div>
                      <div className="grid min-w-0 gap-1.5">
                        <Label htmlFor={`plan-${index}-sortOrder`} className="text-xs">
                          {t("membership.plan.fields.sortOrder")}
                        </Label>
                        <Input
                          id={`plan-${index}-sortOrder`}
                          name="sortOrder"
                          inputMode="numeric"
                          value={draft.sort_order}
                          autoComplete="off"
                          aria-invalid={errors.sort_order ? true : undefined}
                          onChange={(event) => updatePlanDraft({ index, patch: { sort_order: event.target.value } })}
                        />
                        <FieldNote message={errors.sort_order} hint={t("membership.plan.hints.sortOrder")} />
                      </div>
                    </div>
                  </CardContent>
                  <CardFooter className="justify-between gap-3">
                    <label
                      className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground"
                      title={t("membership.plan.hints.enabled")}
                    >
                      <Switch
                        id={`plan-${index}-enabled`}
                        checked={draft.enabled}
                        disabled={planSaving || isBase}
                        onCheckedChange={(checked) => updatePlanDraft({ index, patch: { enabled: checked } })}
                      />
                      <span className="truncate">{t("membership.plan.fields.enabled")}</span>
                    </label>
                    {!isBase && (
                      <label
                        className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground"
                        title={t("membership.plan.hints.isDefault")}
                      >
                        <Switch
                          id={`plan-${index}-isDefault`}
                          checked={draft.is_default}
                          disabled={planSaving}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              chooseDefault({ index });
                            }
                          }}
                        />
                        <span className="truncate">{t("membership.plan.fields.isDefault")}</span>
                      </label>
                    )}
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        </form>
      </section>

      <section className="space-y-3" aria-labelledby="membership-benefits-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 id="membership-benefits-heading" className="text-base font-semibold">
              {t("membership.benefits.sectionTitle")}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{t("membership.benefits.sectionSubtitle")}</p>
          </div>
          <Button type="button" size="sm" onClick={openCreateBenefit}>
            <Plus />
            {t("membership.benefits.create")}
          </Button>
        </div>
        {benefits.length === 0 ? (
          <EmptyBenefits onCreate={openCreateBenefit} />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {benefits.map((benefit) => (
              <BenefitCard
                key={benefit.id}
                benefit={benefit}
                toggling={togglingId === benefit.id}
                deleting={deletingId === benefit.id}
                onToggle={(input) => {
                  void toggleBenefit(input);
                }}
                onEdit={openEditBenefit}
                onDelete={(input) => {
                  void removeBenefit(input);
                }}
              />
            ))}
          </div>
        )}
      </section>

      <Modal
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open) {
            closeBenefitEditor();
          }
        }}
        title={editing ? t("membership.benefits.editor.editTitle") : t("membership.benefits.editor.createTitle")}
        description={
          editing
            ? t("membership.benefits.editor.editDescription")
            : t("membership.benefits.editor.createDescription")
        }
        className="sm:max-w-lg"
        footer={
          <>
            <Button type="button" variant="outline" disabled={benefitSaving} onClick={closeBenefitEditor}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" form="benefit-editor-form" disabled={benefitSaving}>
              {benefitSaving ? <Loader2 className="animate-spin" /> : editing ? <Save /> : <Plus />}
              {benefitSaving
                ? t("common.saving")
                : editing
                  ? t("membership.benefits.editor.submitEdit")
                  : t("membership.benefits.editor.submitCreate")}
            </Button>
          </>
        }
      >
        <form
          id="benefit-editor-form"
          noValidate
          autoComplete="off"
          className="grid gap-3"
          onSubmit={(event) => void submitBenefit(event)}
        >
            {benefitSubmitError && (
              <div
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
              >
                {benefitSubmitError}
              </div>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="benefit-code" className="gap-0.5 text-xs">
                {t("membership.benefits.editor.codeLabel")}
                {!editing && <span className="text-destructive">*</span>}
              </Label>
              <Input
                id="benefit-code"
                name="code"
                value={benefitDraft.code}
                maxLength={32}
                spellCheck={false}
                autoComplete="off"
                disabled={editing || benefitSaving}
                className="font-mono"
                placeholder={t("membership.benefits.editor.codePlaceholder")}
                aria-invalid={benefitErrors.code ? true : undefined}
                onChange={(event) => updateBenefitDraft({ patch: { code: event.target.value } })}
              />
              <FieldNote
                message={benefitErrors.code}
                hint={editing ? t("membership.benefits.editor.codeLockedHint") : t("membership.benefits.editor.codeHint")}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="benefit-title" className="gap-0.5 text-xs">
                {t("membership.benefits.editor.titleLabel")}
                <span className="text-destructive">*</span>
              </Label>
              <Input
                id="benefit-title"
                name="title"
                value={benefitDraft.title}
                maxLength={80}
                autoComplete="off"
                aria-invalid={benefitErrors.title ? true : undefined}
                onChange={(event) => updateBenefitDraft({ patch: { title: event.target.value } })}
              />
              <FieldNote message={benefitErrors.title} hint={t("membership.benefits.editor.titleHint")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="benefit-description" className="text-xs">
                {t("membership.benefits.editor.descriptionLabel")}
              </Label>
              <Textarea
                id="benefit-description"
                name="description"
                rows={3}
                value={benefitDraft.description}
                maxLength={300}
                aria-invalid={benefitErrors.description ? true : undefined}
                onChange={(event) => updateBenefitDraft({ patch: { description: event.target.value } })}
              />
              <FieldNote
                message={benefitErrors.description}
                hint={t("membership.benefits.editor.descriptionHint")}
              />
            </div>
            <div className="grid gap-x-3 gap-y-3 sm:grid-cols-2">
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor="benefit-icon" className="text-xs">
                  {t("membership.benefits.editor.iconLabel")}
                </Label>
                <Input
                  id="benefit-icon"
                  name="icon"
                  value={benefitDraft.icon}
                  maxLength={32}
                  spellCheck={false}
                  autoComplete="off"
                  className="font-mono"
                  placeholder={t("membership.benefits.editor.iconPlaceholder")}
                  aria-invalid={benefitErrors.icon ? true : undefined}
                  onChange={(event) => updateBenefitDraft({ patch: { icon: event.target.value } })}
                />
                <FieldNote message={benefitErrors.icon} hint={t("membership.benefits.editor.iconHint")} />
              </div>
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor="benefit-sortOrder" className="text-xs">
                  {t("membership.benefits.editor.sortOrderLabel")}
                </Label>
                <Input
                  id="benefit-sortOrder"
                  name="sortOrder"
                  inputMode="numeric"
                  value={benefitDraft.sort_order}
                  maxLength={11}
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={benefitErrors.sort_order ? true : undefined}
                  onChange={(event) => updateBenefitDraft({ patch: { sort_order: event.target.value } })}
                />
                <FieldNote
                  message={benefitErrors.sort_order}
                  hint={t("membership.benefits.editor.sortOrderHint")}
                />
              </div>
            </div>
            <div className="grid gap-3 rounded-lg border bg-muted/30 p-3">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <Label htmlFor="benefit-customizable" className="text-sm">
                    {t("membership.benefits.editor.customizableLabel")}
                  </Label>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("membership.benefits.editor.customizableHint")}
                  </p>
                </div>
                <Switch
                  id="benefit-customizable"
                  checked={benefitDraft.customizable}
                  disabled={benefitSaving}
                  className="mt-0.5"
                  onCheckedChange={(checked) => updateBenefitDraft({ patch: { customizable: checked } })}
                />
              </div>
              <div className="h-px bg-border" />
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <Label htmlFor="benefit-enabled" className="text-sm">
                    {t("membership.benefits.editor.enabledLabel")}
                  </Label>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("membership.benefits.editor.enabledHint")}
                  </p>
                </div>
                <Switch
                  id="benefit-enabled"
                  checked={benefitDraft.enabled}
                  disabled={benefitSaving}
                  className="mt-0.5"
                  onCheckedChange={(checked) => updateBenefitDraft({ patch: { enabled: checked } })}
                />
              </div>
            </div>
        </form>
      </Modal>
    </div>
  );
}
