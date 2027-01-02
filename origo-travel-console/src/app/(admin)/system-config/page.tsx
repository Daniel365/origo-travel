"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  KeyRound,
  Mail,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Apis } from "@/api";
import { ApiError } from "@/api/apiError";
import { useConfirm } from "@/components/confirmProvider";
import { ErrorNotice } from "@/components/business/errorNotice";
import { PageAccessNotice } from "@/components/business/pageAccessNotice";
import { OptionSelect } from "@/components/optionSelect";
import { PageHeader } from "@/components/pageHeader";
import { useProfile } from "@/components/layout/authGuard";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CustomColumn, DateTimeColumn, TextColumn, type Column } from "@/components/table/columns";
import { DataTable } from "@/components/table/dataTable";
import { Pagination } from "@/components/table/pagination";
import { SearchBar } from "@/components/table/searchBar";
import { usePagedList } from "@/hooks/usePagedList";
import { t, tError } from "@/i18n";
import { URL_QUERY_EVENT, ensureHistoryHookInstalled } from "@/lib/urlQuery";
import { pageAccess } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { SystemConfig } from "@/types/console";
import type { ListQuery } from "@/types/common";

type ConfigTab = "smtp" | "verification" | "circle" | "ai" | "raw";
type ConfigValueType = "string" | "number" | "boolean" | "json";
type SecretTarget = "smtp_pass" | "api_key" | null;

interface SmtpForm {
  provider: "local" | "smtp";
  smtp_host: string;
  smtp_port: string;
  smtp_secure: boolean;
  smtp_user: string;
  smtp_pass: string;
  from_name: string;
}

interface VerificationForm {
  register: boolean;
  reset_password: boolean;
  bind_email: boolean;
  login: boolean;
  codeLength: string;
  codeTtlSeconds: string;
  sendIntervalSeconds: string;
  maxSendsPerHour: string;
  maxVerifyAttempts: string;
}

interface CircleAccessForm {
  guestPostLimit: string;
}

interface AiForm {
  provider: "mock" | "openai";
  api_key: string;
  api_base: string;
  model: string;
  timeout: string;
  temperature: string;
}

interface EditorState {
  id: string | null;
  key: string;
  name: string;
  description: string;
  type: ConfigValueType;
  value: string;
  status: number;
}

interface TestEmailState {
  ok: boolean;
  local_mode: boolean;
  message: string;
}

interface TestAiState {
  ok: boolean;
  mock: boolean;
  message: string;
  model?: string;
  latency_ms?: number;
  reply?: string;
}

const KEY_EMAIL_CONFIG = "email_config";
const KEY_EMAIL_VERIFICATION = "email_verification";
const KEY_CIRCLE_ACCESS = "circle_access";
const KEY_AI_CONFIG = "ai_config";
const PRESET_KEYS = new Set([KEY_EMAIL_CONFIG, KEY_EMAIL_VERIFICATION, KEY_CIRCLE_ACCESS, KEY_AI_CONFIG]);
const CONFIG_KEY_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;
const SENSITIVE_KEY_PATTERN = /(pass(word)?|secret|token|api_key|access_key)/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_TABS: readonly ConfigTab[] = ["smtp", "verification", "circle", "ai", "raw"];
const AI_MODEL_SUGGESTIONS = [
  "gpt-4o-mini",
  "gpt-4o",
  "deepseek-chat",
  "deepseek-reasoner",
  "qwen-plus",
  "moonshot-v1-8k",
];

function isConfigTab(value: string | null): value is ConfigTab {
  return value !== null && (VALID_TABS as readonly string[]).includes(value);
}

function tabFromLocation(): ConfigTab {
  if (typeof window === "undefined") {
    return "smtp";
  }
  const param = new URLSearchParams(window.location.search).get("tab");
  return isConfigTab(param) ? param : "smtp";
}

function parseJsonObject(raw?: string): Record<string, unknown> {
  if (!raw) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function asString(value: unknown, fallback = ""): string {
  return value === undefined || value === null ? fallback : String(value);
}

function asBool(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function deriveSmtp(raw?: string): SmtpForm {
  const parsed = parseJsonObject(raw);
  return {
    provider: asString(parsed.provider, "local") === "smtp" ? "smtp" : "local",
    smtp_host: asString(parsed.smtp_host),
    smtp_port: asString(parsed.smtp_port, "465"),
    smtp_secure: asBool(parsed.smtp_secure, true),
    smtp_user: asString(parsed.smtp_user),
    smtp_pass: "",
    from_name: asString(parsed.from_name, "沅弈游 OrigoTravel"),
  };
}

function deriveVerification(raw?: string): VerificationForm {
  const parsed = parseJsonObject(raw);
  return {
    register: asBool(parsed.register, true),
    reset_password: asBool(parsed.reset_password, true),
    bind_email: asBool(parsed.bind_email, true),
    login: asBool(parsed.login, false),
    codeLength: asString(parsed.codeLength, "6"),
    codeTtlSeconds: asString(parsed.codeTtlSeconds, "300"),
    sendIntervalSeconds: asString(parsed.sendIntervalSeconds, "60"),
    maxSendsPerHour: asString(parsed.maxSendsPerHour, "10"),
    maxVerifyAttempts: asString(parsed.maxVerifyAttempts, "5"),
  };
}

function deriveCircleAccess(raw?: string): CircleAccessForm {
  return {
    guestPostLimit: asString(parseJsonObject(raw).guestPostLimit, "3"),
  };
}

function deriveAi(raw?: string): AiForm {
  const parsed = parseJsonObject(raw);
  return {
    provider: asString(parsed.provider, "mock") === "openai" ? "openai" : "mock",
    api_key: "",
    api_base: asString(parsed.api_base, "https://api.openai.com/v1"),
    model: asString(parsed.model, "gpt-4o-mini"),
    timeout: asString(parsed.timeout, "60"),
    temperature: asString(parsed.temperature, "0.4"),
  };
}

function isIntegerInRange(raw: string, min: number, max: number): boolean {
  if (!raw.trim()) {
    return false;
  }
  const value = Number(raw);
  return Number.isInteger(value) && value >= min && value <= max;
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const friendly = tError({ error });
    const raw = error.message?.trim();
    if (raw && raw !== error.code && raw !== friendly) {
      return `${friendly}（${raw}）`;
    }
    return friendly;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return String(error ?? t("errors.UNKNOWN"));
}

function FormError({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <Alert variant="destructive">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

function CardFooterBar({
  dirty,
  saving,
  isAdmin,
  onDiscard,
  saveLabel,
}: {
  dirty: boolean;
  saving: boolean;
  isAdmin: boolean;
  onDiscard: () => void;
  saveLabel: string;
}) {
  return (
    <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t pt-4">
      {!isAdmin && <span className="mr-auto text-xs text-muted-foreground">{t("systemConfig.adminOnly")}</span>}
      <Button type="button" variant="ghost" size="sm" disabled={!dirty || saving} onClick={onDiscard}>
        {t("systemConfig.discard")}
      </Button>
      <Button type="submit" size="sm" disabled={!isAdmin || !dirty || saving}>
        {saving ? t("common.saving") : saveLabel}
      </Button>
    </div>
  );
}

function CardHeaderWithDirty({
  title,
  description,
  configKey,
  dirty,
}: {
  title: string;
  description: string;
  configKey: string;
  dirty: boolean;
}) {
  return (
    <CardHeader>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-base">{title}</CardTitle>
        <Badge variant={dirty ? "warning" : "secondary"}>
          {dirty ? t("systemConfig.dirtyBadge") : t("systemConfig.syncedBadge")}
        </Badge>
      </div>
      <CardDescription>
        {description}
        <span className="mt-1 block font-mono text-xs text-muted-foreground/80">{configKey}</span>
      </CardDescription>
    </CardHeader>
  );
}

export default function SystemConfigPage() {
  const confirm = useConfirm();
  const profile = useProfile();
  const access = pageAccess({ role: profile.role, readResource: "system-config" });
  const isAdmin = access === "write";
  const fetcher = useCallback(({ query }: { query: ListQuery }) => {
    return Apis.systemConfig.list({
      params: {
        page: query.page,
        pageSize: 100,
        keyword: query.keyword,
        ...(query.status ? { status: Number(query.status) } : {}),
      },
    });
  }, []);
  const list = usePagedList<SystemConfig>({ fetcher, enabled: access !== "denied" });
  const { rows, replaceRow, removeRow, reload } = list;

  const [activeTab, setActiveTab] = useState<ConfigTab>("smtp");
  const [pageNotice, setPageNotice] = useState<{ variant: "success" | "info"; message: string } | null>(null);
  useEffect(() => {
    ensureHistoryHookInstalled();
    const syncFromUrl = () => {
      setActiveTab(tabFromLocation());
    };
    syncFromUrl();
    window.addEventListener(URL_QUERY_EVENT, syncFromUrl);
    window.addEventListener("popstate", syncFromUrl);
    return () => {
      window.removeEventListener(URL_QUERY_EVENT, syncFromUrl);
      window.removeEventListener("popstate", syncFromUrl);
    };
  }, []);

  const handleTabChange = useCallback((next: string) => {
    if (!isConfigTab(next)) {
      return;
    }
    setActiveTab(next);
    setPageNotice(null);
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (next === "smtp") {
        params.delete("tab");
      } else {
        params.set("tab", next);
      }
      const query = params.toString();
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
      );
    }
  }, []);

  const emailConfigRow = useMemo(() => rows.find((row) => row.key === KEY_EMAIL_CONFIG), [rows]);
  const verificationRow = useMemo(() => rows.find((row) => row.key === KEY_EMAIL_VERIFICATION), [rows]);
  const circleAccessRow = useMemo(() => rows.find((row) => row.key === KEY_CIRCLE_ACCESS), [rows]);
  const aiRow = useMemo(() => rows.find((row) => row.key === KEY_AI_CONFIG), [rows]);

  const [smtpDraft, setSmtpDraft] = useState<SmtpForm | null>(null);
  const [verificationDraft, setVerificationDraft] = useState<VerificationForm | null>(null);
  const [circleAccessDraft, setCircleAccessDraft] = useState<CircleAccessForm | null>(null);
  const [aiDraft, setAiDraft] = useState<AiForm | null>(null);
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [savingVerification, setSavingVerification] = useState(false);
  const [savingCircleAccess, setSavingCircleAccess] = useState(false);
  const [savingAi, setSavingAi] = useState(false);
  const [smtpError, setSmtpError] = useState<string | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [circleError, setCircleError] = useState<string | null>(null);
  const [aiError, setAiError] = useState<unknown | null>(null);
  const [aiErrorText, setAiErrorText] = useState<string | null>(null);

  const [testEmailAddress, setTestEmailAddress] = useState("");
  const [testEmailResult, setTestEmailResult] = useState<TestEmailState | null>(null);
  const [testEmailError, setTestEmailError] = useState<string | null>(null);
  const [testingEmail, setTestingEmail] = useState(false);

  const [testAiResult, setTestAiResult] = useState<TestAiState | null>(null);
  const [testAiError, setTestAiError] = useState<string | null>(null);
  const [testingAi, setTestingAi] = useState(false);

  const [editor, setEditor] = useState<EditorState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingEditor, setSavingEditor] = useState(false);
  const [revealRow, setRevealRow] = useState<SystemConfig | null>(null);
  const [revealPath, setRevealPath] = useState("");
  const [revealTarget, setRevealTarget] = useState<SecretTarget>(null);
  const [revealValue, setRevealValue] = useState<string | null>(null);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);

  const smtp = smtpDraft ?? deriveSmtp(emailConfigRow?.value);
  const verification = verificationDraft ?? deriveVerification(verificationRow?.value);
  const circleAccess = circleAccessDraft ?? deriveCircleAccess(circleAccessRow?.value);
  const ai = aiDraft ?? deriveAi(aiRow?.value);

  const smtpDirty = JSON.stringify(smtp) !== JSON.stringify(deriveSmtp(emailConfigRow?.value));
  const verificationDirty = JSON.stringify(verification) !== JSON.stringify(deriveVerification(verificationRow?.value));
  const circleAccessDirty = JSON.stringify(circleAccess) !== JSON.stringify(deriveCircleAccess(circleAccessRow?.value));
  const aiDirty = JSON.stringify(ai) !== JSON.stringify(deriveAi(aiRow?.value));

  const setSmtp: React.Dispatch<React.SetStateAction<SmtpForm>> = (update) => {
    setSmtpDraft((prev) => {
      const base = prev ?? deriveSmtp(emailConfigRow?.value);
      return typeof update === "function" ? update(base) : update;
    });
  };
  const setVerification: React.Dispatch<React.SetStateAction<VerificationForm>> = (update) => {
    setVerificationDraft((prev) => {
      const base = prev ?? deriveVerification(verificationRow?.value);
      return typeof update === "function" ? update(base) : update;
    });
  };
  const setCircleAccess: React.Dispatch<React.SetStateAction<CircleAccessForm>> = (update) => {
    setCircleAccessDraft((prev) => {
      const base = prev ?? deriveCircleAccess(circleAccessRow?.value);
      return typeof update === "function" ? update(base) : update;
    });
  };
  const setAi: React.Dispatch<React.SetStateAction<AiForm>> = (update) => {
    setAiDraft((prev) => {
      const base = prev ?? deriveAi(aiRow?.value);
      return typeof update === "function" ? update(base) : update;
    });
  };

  async function saveJsonConfig({
    key,
    nameKey,
    row,
    payload,
    successKey,
  }: {
    key: string;
    nameKey: string;
    row?: SystemConfig;
    payload: Record<string, unknown>;
    successKey: string;
  }) {
    const value = JSON.stringify(payload);
    if (row) {
      const next = await Apis.systemConfig.update({ pathParams: { id: row.id }, data: { value } });
      replaceRow({ match: (item) => item.id === next.id, next });
    } else {
      await Apis.systemConfig.create({
        data: { key, name: t(nameKey), type: "json", value },
      });
      await reload();
    }
    toast.success(t(successKey));
    setPageNotice({ variant: "success", message: t(successKey) });
  }

  function buildSmtpPayload(): Record<string, unknown> {
    const current = parseJsonObject(emailConfigRow?.value);
    const typedPass = smtp.smtp_pass.trim();
    return {
      ...current,
      provider: smtp.provider,
      smtp_host: smtp.smtp_host.trim(),
      smtp_port: Number(smtp.smtp_port) || 465,
      smtp_secure: smtp.smtp_secure,
      smtp_user: smtp.smtp_user.trim(),
      from_name: smtp.from_name.trim(),
      smtp_pass: typedPass && typedPass !== "******" ? typedPass : emailConfigRow ? "******" : "",
    };
  }

  function buildAiPayload(): Record<string, unknown> {
    const current = parseJsonObject(aiRow?.value);
    const typedKey = ai.api_key.trim();
    const timeout = Number(ai.timeout);
    const temperature = Number(ai.temperature);
    return {
      ...current,
      provider: ai.provider,
      api_base: ai.api_base.trim(),
      model: ai.model.trim() || "gpt-4o-mini",
      timeout: Number.isFinite(timeout) && timeout > 0 ? timeout : 60,
      temperature: Number.isFinite(temperature) ? temperature : 0.4,
      api_key: typedKey && typedKey !== "******" ? typedKey : aiRow ? "******" : "",
    };
  }

  function validateAiDraft(): boolean {
    setAiError(null);
    setAiErrorText(null);
    if (ai.provider === "openai" && !/^https?:\/\/.+/i.test(ai.api_base.trim())) {
      setAiErrorText(t("systemConfig.ai.invalidBase"));
      return false;
    }
    const timeout = Number(ai.timeout);
    if (!Number.isFinite(timeout) || timeout < 5 || timeout > 600) {
      setAiErrorText(t("systemConfig.ai.invalidTimeout"));
      return false;
    }
    const temperature = Number(ai.temperature);
    if (!Number.isFinite(temperature) || temperature < 0 || temperature > 2) {
      setAiErrorText(t("systemConfig.ai.invalidTemperature"));
      return false;
    }
    return true;
  }

  async function submitSmtp() {
    if (!isAdmin) {
      return;
    }
    if (smtp.provider === "smtp") {
      if (!smtp.smtp_host.trim()) {
        setSmtpError(t("systemConfig.smtp.invalidHost"));
        return;
      }
      if (!smtp.smtp_user.trim()) {
        setSmtpError(t("systemConfig.smtp.invalidUser"));
        return;
      }
    }
    if (!isIntegerInRange(smtp.smtp_port, 1, 65535)) {
      setSmtpError(t("systemConfig.smtp.invalidPort"));
      return;
    }
    setSavingSmtp(true);
    setSmtpError(null);
    try {
      await saveJsonConfig({
        key: KEY_EMAIL_CONFIG,
        nameKey: "systemConfig.tabs.smtp",
        row: emailConfigRow,
        payload: buildSmtpPayload(),
        successKey: "systemConfig.smtp.saved",
      });
      setSmtpDraft(null);
    } catch (error) {
      setSmtpError(describeError(error));
    } finally {
      setSavingSmtp(false);
    }
  }

  const VERIFICATION_RANGES: readonly {
    field: "codeLength" | "codeTtlSeconds" | "sendIntervalSeconds" | "maxSendsPerHour" | "maxVerifyAttempts";
    labelKey: string;
    min: number;
    max: number;
  }[] = [
    { field: "codeLength", labelKey: "systemConfig.verification.codeLength", min: 4, max: 8 },
    { field: "codeTtlSeconds", labelKey: "systemConfig.verification.codeTtlSeconds", min: 30, max: 1800 },
    { field: "sendIntervalSeconds", labelKey: "systemConfig.verification.sendIntervalSeconds", min: 10, max: 600 },
    { field: "maxSendsPerHour", labelKey: "systemConfig.verification.maxSendsPerHour", min: 1, max: 100 },
    { field: "maxVerifyAttempts", labelKey: "systemConfig.verification.maxVerifyAttempts", min: 1, max: 20 },
  ];

  async function submitVerification() {
    if (!isAdmin) {
      return;
    }
    for (const rule of VERIFICATION_RANGES) {
      if (!isIntegerInRange(verification[rule.field], rule.min, rule.max)) {
        setVerificationError(
          t("systemConfig.verification.rangeError", {
            label: t(rule.labelKey),
            min: rule.min,
            max: rule.max,
          }),
        );
        return;
      }
    }
    setSavingVerification(true);
    setVerificationError(null);
    try {
      const current = parseJsonObject(verificationRow?.value);
      const payload: Record<string, unknown> = {
        ...current,
        register: verification.register,
        reset_password: verification.reset_password,
        bind_email: verification.bind_email,
        login: verification.login,
      };
      for (const rule of VERIFICATION_RANGES) {
        payload[rule.field] = Number(verification[rule.field]);
      }
      await saveJsonConfig({
        key: KEY_EMAIL_VERIFICATION,
        nameKey: "systemConfig.tabs.verification",
        row: verificationRow,
        payload,
        successKey: "systemConfig.verification.saved",
      });
      setVerificationDraft(null);
    } catch (error) {
      setVerificationError(describeError(error));
    } finally {
      setSavingVerification(false);
    }
  }

  async function submitCircleAccess() {
    if (!isAdmin) {
      return;
    }
    if (!isIntegerInRange(circleAccess.guestPostLimit, 1, 50)) {
      setCircleError(t("systemConfig.circle.invalidLimit"));
      return;
    }
    setSavingCircleAccess(true);
    setCircleError(null);
    try {
      await saveJsonConfig({
        key: KEY_CIRCLE_ACCESS,
        nameKey: "systemConfig.tabs.circle",
        row: circleAccessRow,
        payload: { ...parseJsonObject(circleAccessRow?.value), guestPostLimit: Number(circleAccess.guestPostLimit) },
        successKey: "systemConfig.circle.saved",
      });
      setCircleAccessDraft(null);
    } catch (error) {
      setCircleError(describeError(error));
    } finally {
      setSavingCircleAccess(false);
    }
  }

  async function submitAi() {
    if (!isAdmin || !validateAiDraft()) {
      return;
    }
    setSavingAi(true);
    try {
      await saveJsonConfig({
        key: KEY_AI_CONFIG,
        nameKey: "systemConfig.tabs.ai",
        row: aiRow,
        payload: buildAiPayload(),
        successKey: "systemConfig.ai.saved",
      });
      setAiDraft(null);
    } catch (error) {
      setAiError(error);
      setAiErrorText(null);
    } finally {
      setSavingAi(false);
    }
  }

  async function submitTestEmail() {
    const email = testEmailAddress.trim();
    if (!EMAIL_PATTERN.test(email)) {
      setTestEmailError(t("systemConfig.smtp.testEmailInvalid"));
      return;
    }
    if (smtp.provider === "smtp" && !smtp.smtp_host.trim()) {
      setTestEmailError(t("systemConfig.smtp.invalidHost"));
      return;
    }
    setTestingEmail(true);
    setTestEmailError(null);
    setTestEmailResult(null);
    try {
      const result = await Apis.systemConfig.testEmail({
        data: { email, config: buildSmtpPayload() },
      });
      setTestEmailResult(result);
    } catch (error) {
      setTestEmailError(describeError(error));
    } finally {
      setTestingEmail(false);
    }
  }

  async function submitTestAi() {
    if (!validateAiDraft()) {
      return;
    }
    setTestingAi(true);
    setTestAiError(null);
    setTestAiResult(null);
    try {
      const result = await Apis.systemConfig.testAi({
        data: { config: buildAiPayload() },
      });
      setTestAiResult(result);
    } catch (error) {
      setTestAiError(describeError(error));
    } finally {
      setTestingAi(false);
    }
  }

  async function handleRefresh() {
    await reload();
    setPageNotice({ variant: "info", message: t("systemConfig.refreshed") });
  }

  function openCreate() {
    setFormError(null);
    setEditor({ id: null, key: "", name: "", description: "", type: "json", value: "{}", status: 1 });
  }

  function openEdit(row: SystemConfig) {
    setFormError(null);
    setEditor({
      id: row.id,
      key: row.key,
      name: row.name ?? "",
      description: row.description ?? "",
      type: row.type,
      value: row.type === "boolean" ? (row.value === "true" ? "true" : "false") : "",
      status: row.status,
    });
  }

  async function submitEditor() {
    if (!editor || !isAdmin) {
      return;
    }
    if (!CONFIG_KEY_PATTERN.test(editor.key.trim())) {
      setFormError(t("systemConfig.raw.validation.keyPattern"));
      return;
    }
    let parsedValue: string | undefined;
    if (editor.type === "boolean") {
      if (editor.value !== "true" && editor.value !== "false") {
        setFormError(t("systemConfig.raw.validation.booleanInvalid"));
        return;
      }
      parsedValue = editor.value;
    } else if (editor.type === "number") {
      if (!editor.value.trim() || !Number.isFinite(Number(editor.value))) {
        setFormError(t("systemConfig.raw.validation.numberInvalid"));
        return;
      }
      parsedValue = editor.value.trim();
    } else if (editor.type === "json") {
      if (editor.value.trim()) {
        try {
          JSON.parse(editor.value);
        } catch {
          setFormError(t("systemConfig.raw.validation.jsonInvalid"));
          return;
        }
        parsedValue = editor.value;
      } else if (!editor.id) {
        parsedValue = "{}";
      }
    } else {
      if (editor.value.trim() || !editor.id) {
        parsedValue = editor.value;
      }
    }

    setSavingEditor(true);
    setFormError(null);
    try {
      if (editor.id) {
        const next = await Apis.systemConfig.update({
          pathParams: { id: editor.id },
          data: {
            name: editor.name.trim(),
            description: editor.description.trim(),
            type: editor.type,
            status: editor.status,
            ...(parsedValue !== undefined ? { value: parsedValue } : {}),
          },
        });
        replaceRow({ match: (item) => item.id === next.id, next });
        toast.success(t("systemConfig.raw.updated"));
      } else {
        await Apis.systemConfig.create({
          data: {
            key: editor.key.trim(),
            name: editor.name.trim(),
            description: editor.description.trim(),
            type: editor.type,
            value: parsedValue ?? "",
            status: editor.status,
          },
        });
        toast.success(t("systemConfig.raw.created"));
        await reload();
      }
      setEditor(null);
    } catch (error) {
      setFormError(describeError(error));
    } finally {
      setSavingEditor(false);
    }
  }

  const remove = useCallback(
    async (row: SystemConfig) => {
      const ok = await confirm({
        title: t("systemConfig.raw.deleteConfirm.title"),
        description: t("systemConfig.raw.deleteConfirm.description", { key: row.key }),
      });
      if (!ok) {
        return;
      }
      try {
        await Apis.systemConfig.delete({ pathParams: { id: row.id } });
        removeRow({ match: (item) => item.id === row.id });
        toast.success(t("common.deleted"));
      } catch (error) {
        toast.error(describeError(error));
      }
    },
    [confirm, removeRow],
  );

  function openReveal(row: SystemConfig, options?: { path?: string; target?: SecretTarget }) {
    setRevealRow(row);
    setRevealPath(options?.path ?? (row.type === "json" ? "" : row.key));
    setRevealTarget(options?.target ?? null);
    setRevealValue(null);
    setRevealError(null);
  }

  function closeReveal() {
    setRevealRow(null);
    setRevealValue(null);
    setRevealError(null);
    setRevealTarget(null);
  }

  async function submitReveal() {
    if (!revealRow || !isAdmin) {
      return;
    }
    const path = revealRow.type === "json" ? revealPath.trim() : revealRow.key;
    if (!path) {
      setRevealError(t("systemConfig.raw.pathHint"));
      return;
    }
    setRevealing(true);
    setRevealError(null);
    setRevealValue(null);
    try {
      const result = await Apis.systemConfig.revealSecret({
        pathParams: { id: revealRow.id },
        data: { path },
      });
      setRevealValue(result.value);
    } catch (error) {
      setRevealError(describeError(error));
    } finally {
      setRevealing(false);
    }
  }

  function applyRevealToDraft() {
    if (revealValue === null) {
      return;
    }
    if (revealTarget === "smtp_pass") {
      setSmtp((prev) => ({ ...prev, smtp_pass: revealValue }));
      handleTabChange("smtp");
    } else if (revealTarget === "api_key") {
      setAi((prev) => ({ ...prev, api_key: revealValue }));
      handleTabChange("ai");
    }
    closeReveal();
    setPageNotice({ variant: "success", message: t("systemConfig.raw.filledToDraft") });
  }

  const rawRows = useMemo(() => rows.filter((row) => !PRESET_KEYS.has(row.key)), [rows]);

  const columns = useMemo<Column<SystemConfig>[]>(
    () => [
      new TextColumn<SystemConfig>({ key: "key", labelKey: "systemConfig.raw.columns.key", get: (row) => row.key }),
      new TextColumn<SystemConfig>({ key: "name", labelKey: "systemConfig.raw.columns.name", get: (row) => row.name ?? "—" }),
      new TextColumn<SystemConfig>({ key: "type", labelKey: "systemConfig.raw.columns.type", get: (row) => row.type }),
      new CustomColumn<SystemConfig>({
        key: "value",
        labelKey: "systemConfig.raw.columns.value",
        render: ({ row }) => (
          <span className="block max-w-[260px] truncate font-mono text-xs text-muted-foreground" title={row.value}>
            {row.value}
          </span>
        ),
      }),
      new CustomColumn<SystemConfig>({
        key: "status",
        labelKey: "systemConfig.raw.columns.status",
        render: ({ row }) => (
          <Badge variant={row.status === 1 ? "success" : "secondary"}>
            {row.status === 1 ? t("systemConfig.verification.sceneEnabled") : t("systemConfig.verification.sceneDisabled")}
          </Badge>
        ),
      }),
      new DateTimeColumn<SystemConfig>({
        key: "updatedAt",
        labelKey: "systemConfig.raw.columns.updatedAt",
        get: (row) => row.updated_at,
      }),
      new CustomColumn<SystemConfig>({
        key: "actions",
        labelKey: "common.actions",
        render: ({ row }) => (
          <div className="flex items-center gap-1">
            {isAdmin ? (
              <>
                {row.type === "json" || SENSITIVE_KEY_PATTERN.test(row.key) ? (
                  <Button variant="ghost" size="xs" onClick={() => openReveal(row)}>
                    {t("systemConfig.raw.reveal")}
                  </Button>
                ) : null}
                <Button variant="ghost" size="xs" onClick={() => openEdit(row)}>
                  {t("common.edit")}
                </Button>
                <Button variant="ghost" size="xs" className="text-destructive" onClick={() => void remove(row)}>
                  {t("common.delete")}
                </Button>
              </>
            ) : (
              <span className="text-xs text-muted-foreground">{t("systemConfig.adminOnly")}</span>
            )}
          </div>
        ),
      }),
    ],
    [isAdmin, remove],
  );

  if (access === "denied") {
    return (
      <div className="space-y-3">
        <PageHeader title={t("systemConfig.title")} subtitle={t("systemConfig.subtitle")} />
        <PageAccessNotice access={access} pageTitle={t("systemConfig.title")} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("systemConfig.title")}
        subtitle={t("systemConfig.subtitle")}
        actions={
          <Button variant="outline" size="sm" disabled={list.loading} onClick={() => void handleRefresh()}>
            <RefreshCw className={cn(list.loading && "animate-spin")} />
            {t("systemConfig.refresh")}
          </Button>
        }
      />

      {pageNotice ? (
        <Alert variant={pageNotice.variant}>
          <AlertDescription>{pageNotice.message}</AlertDescription>
        </Alert>
      ) : null}
      {list.error ? <ErrorNotice error={list.error} onRetry={() => void reload()} compact /> : null}

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="smtp">
            <Mail />
            {t("systemConfig.tabs.smtp")}
          </TabsTrigger>
          <TabsTrigger value="verification">
            <ShieldCheck />
            {t("systemConfig.tabs.verification")}
          </TabsTrigger>
          <TabsTrigger value="circle">
            <SlidersHorizontal />
            {t("systemConfig.tabs.circle")}
          </TabsTrigger>
          <TabsTrigger value="ai">
            <Sparkles />
            {t("systemConfig.tabs.ai")}
          </TabsTrigger>
          <TabsTrigger value="raw">
            <KeyRound />
            {t("systemConfig.tabs.raw")}
            <Badge variant="secondary" className="ml-1 px-1.5 text-[10px]">
              {rawRows.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* 邮件发送 */}
        <TabsContent value="smtp" className="mt-4 space-y-4">
          <Card>
            <CardHeaderWithDirty
              title={t("systemConfig.smtp.title")}
              description={t("systemConfig.smtp.description")}
              configKey={KEY_EMAIL_CONFIG}
              dirty={smtpDirty}
            />
            <CardContent>
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitSmtp();
                }}
              >
                {smtp.provider === "local" ? (
                  <Alert variant="warning" className="mb-4">
                    <AlertDescription>{t("systemConfig.smtp.localModeAlert")}</AlertDescription>
                  </Alert>
                ) : null}
                <div className="grid gap-4">
                  <FormError message={smtpError} />
                  <div className="grid gap-1.5 sm:max-w-sm">
                    <Label htmlFor="config-smtp-provider">{t("systemConfig.smtp.provider")}</Label>
                    <div className="[&_[data-slot=select-trigger]]:w-full">
                      <OptionSelect
                        value={smtp.provider}
                        disabled={!isAdmin}
                        options={[
                          { value: "local", label: t("systemConfig.smtp.providerLocal") },
                          { value: "smtp", label: t("systemConfig.smtp.providerSmtp") },
                        ]}
                        onChange={({ value }) =>
                          setSmtp((prev) => ({ ...prev, provider: value === "smtp" ? "smtp" : "local" }))
                        }
                      />
                    </div>
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="config-smtp-from">{t("systemConfig.smtp.fromName")}</Label>
                    <Input
                      id="config-smtp-from"
                      value={smtp.from_name}
                      disabled={!isAdmin}
                      onChange={(event) => setSmtp((prev) => ({ ...prev, from_name: event.target.value }))}
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="grid gap-1.5 sm:col-span-2">
                      <Label htmlFor="config-smtp-host">{t("systemConfig.smtp.smtpHost")}</Label>
                      <Input
                        id="config-smtp-host"
                        value={smtp.smtp_host}
                        disabled={!isAdmin || smtp.provider !== "smtp"}
                        placeholder="smtp.example.com"
                        onChange={(event) => setSmtp((prev) => ({ ...prev, smtp_host: event.target.value }))}
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="config-smtp-port">{t("systemConfig.smtp.smtpPort")}</Label>
                      <Input
                        id="config-smtp-port"
                        type="number"
                        min={1}
                        max={65535}
                        value={smtp.smtp_port}
                        disabled={!isAdmin || smtp.provider !== "smtp"}
                        onChange={(event) => setSmtp((prev) => ({ ...prev, smtp_port: event.target.value }))}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/20 px-3 py-2.5">
                    <Switch
                      id="config-smtp-secure"
                      checked={smtp.smtp_secure}
                      disabled={!isAdmin}
                      onCheckedChange={(checked) => setSmtp((prev) => ({ ...prev, smtp_secure: checked }))}
                    />
                    <Label htmlFor="config-smtp-secure">{t("systemConfig.smtp.smtpSecure")}</Label>
                    <span className="text-xs text-muted-foreground">
                      {smtp.smtp_secure ? t("systemConfig.smtp.secureOn") : t("systemConfig.smtp.secureOff")}
                    </span>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                      <Label htmlFor="config-smtp-user">{t("systemConfig.smtp.smtpUser")}</Label>
                      <Input
                        id="config-smtp-user"
                        value={smtp.smtp_user}
                        disabled={!isAdmin || smtp.provider !== "smtp"}
                        autoComplete="off"
                        onChange={(event) => setSmtp((prev) => ({ ...prev, smtp_user: event.target.value }))}
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label htmlFor="config-smtp-pass">{t("systemConfig.smtp.smtpPass")}</Label>
                        {emailConfigRow && isAdmin ? (
                          <Button
                            type="button"
                            variant="link"
                            size="xs"
                            className="h-auto p-0 text-xs"
                            onClick={() =>
                              openReveal(emailConfigRow, { path: "smtp_pass", target: "smtp_pass" })
                            }
                          >
                            {t("systemConfig.revealStored")}
                          </Button>
                        ) : null}
                      </div>
                      <PasswordInput
                        id="config-smtp-pass"
                        value={smtp.smtp_pass}
                        disabled={!isAdmin}
                        autoComplete="new-password"
                        placeholder={t("systemConfig.smtp.smtpPassPlaceholder")}
                        onChange={(event) => setSmtp((prev) => ({ ...prev, smtp_pass: event.target.value }))}
                      />
                      <p className="text-xs text-muted-foreground">{t("systemConfig.smtp.maskHint")}</p>
                    </div>
                  </div>
                </div>
                <CardFooterBar
                  dirty={smtpDirty}
                  saving={savingSmtp}
                  isAdmin={isAdmin}
                  onDiscard={() => {
                    setSmtpDraft(null);
                    setSmtpError(null);
                  }}
                  saveLabel={t("systemConfig.saveChanges")}
                />
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("systemConfig.smtp.testTitle")}</CardTitle>
              <CardDescription>{t("systemConfig.smtp.testDescription")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <form
                noValidate
                className="flex flex-wrap items-end gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitTestEmail();
                }}
              >
                <div className="grid min-w-60 flex-1 gap-1.5">
                  <Label htmlFor="smtp-test-email">{t("systemConfig.smtp.testEmailLabel")}</Label>
                  <Input
                    id="smtp-test-email"
                    type="email"
                    value={testEmailAddress}
                    placeholder={t("systemConfig.smtp.testEmailPlaceholder")}
                    onChange={(event) => setTestEmailAddress(event.target.value)}
                  />
                </div>
                <Button type="submit" size="sm" disabled={testingEmail || !testEmailAddress.trim()}>
                  {testingEmail ? t("systemConfig.smtp.testSending") : t("systemConfig.smtp.testSend")}
                </Button>
              </form>
              <FormError message={testEmailError} />
              {testEmailResult ? (
                <Alert variant={testEmailResult.local_mode ? "warning" : testEmailResult.ok ? "success" : "destructive"}>
                  <AlertDescription>{testEmailResult.message}</AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 验证码场景 */}
        <TabsContent value="verification" className="mt-4">
          <Card>
            <CardHeaderWithDirty
              title={t("systemConfig.verification.title")}
              description={t("systemConfig.verification.description")}
              configKey={KEY_EMAIL_VERIFICATION}
              dirty={verificationDirty}
            />
            <CardContent>
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitVerification();
                }}
                className="space-y-5"
              >
                <FormError message={verificationError} />
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ["register", "systemConfig.verification.register", "systemConfig.verification.registerHint"],
                      [
                        "reset_password",
                        "systemConfig.verification.resetPassword",
                        "systemConfig.verification.resetPasswordHint",
                      ],
                      ["bind_email", "systemConfig.verification.bindEmail", "systemConfig.verification.bindEmailHint"],
                      ["login", "systemConfig.verification.login", "systemConfig.verification.loginHint"],
                    ] as const
                  ).map(([field, labelKey, hintKey]) => {
                    const enabled = verification[field];
                    return (
                      <div key={field} className="flex items-start justify-between gap-3 rounded-lg border p-3.5">
                        <div className="space-y-1">
                          <div className="text-sm font-medium">{t(labelKey)}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">email_verification.{field}</div>
                          <p className="text-xs text-muted-foreground">{t(hintKey)}</p>
                          <Badge variant={enabled ? "success" : "secondary"} className="mt-1">
                            {enabled
                              ? t("systemConfig.verification.sceneEnabled")
                              : t("systemConfig.verification.sceneDisabled")}
                          </Badge>
                        </div>
                        <Switch
                          id={`config-verify-${field}`}
                          aria-label={t(labelKey)}
                          checked={enabled}
                          disabled={!isAdmin}
                          onCheckedChange={(checked) =>
                            setVerification((prev) => ({ ...prev, [field]: checked }))
                          }
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {VERIFICATION_RANGES.map((rule) => (
                    <div key={rule.field} className="grid content-start gap-1.5">
                      <Label htmlFor={`config-verify-${rule.field}`}>{t(rule.labelKey)}</Label>
                      <Input
                        id={`config-verify-${rule.field}`}
                        type="number"
                        min={rule.min}
                        max={rule.max}
                        value={verification[rule.field]}
                        disabled={!isAdmin}
                        onChange={(event) =>
                          setVerification((prev) => ({ ...prev, [rule.field]: event.target.value }))
                        }
                      />
                      <p className="text-xs text-muted-foreground">
                        {t(`systemConfig.verification.${rule.field}Hint` as string)}
                      </p>
                    </div>
                  ))}
                </div>

                <CardFooterBar
                  dirty={verificationDirty}
                  saving={savingVerification}
                  isAdmin={isAdmin}
                  onDiscard={() => {
                    setVerificationDraft(null);
                    setVerificationError(null);
                  }}
                  saveLabel={t("systemConfig.saveChanges")}
                />
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 圈子访问保护 */}
        <TabsContent value="circle" className="mt-4">
          <Card>
            <CardHeaderWithDirty
              title={t("systemConfig.circle.title")}
              description={t("systemConfig.circle.description")}
              configKey={KEY_CIRCLE_ACCESS}
              dirty={circleAccessDirty}
            />
            <CardContent>
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitCircleAccess();
                }}
              >
                <div className="grid max-w-xs gap-1.5">
                  <Label htmlFor="config-circle-guest-limit">{t("systemConfig.circle.guestPostLimit")}</Label>
                  <Input
                    id="config-circle-guest-limit"
                    type="number"
                    min={1}
                    max={50}
                    value={circleAccess.guestPostLimit}
                    disabled={!isAdmin}
                    onChange={(event) => setCircleAccess((prev) => ({ ...prev, guestPostLimit: event.target.value }))}
                  />
                  <p className="text-xs text-muted-foreground">{t("systemConfig.circle.guestPostLimitHint")}</p>
                </div>
                <div className="mt-4">
                  <FormError message={circleError} />
                </div>
                <CardFooterBar
                  dirty={circleAccessDirty}
                  saving={savingCircleAccess}
                  isAdmin={isAdmin}
                  onDiscard={() => {
                    setCircleAccessDraft(null);
                    setCircleError(null);
                  }}
                  saveLabel={t("systemConfig.saveChanges")}
                />
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* AI 模型 */}
        <TabsContent value="ai" className="mt-4 space-y-4">
          <Card>
            <CardHeaderWithDirty
              title={t("systemConfig.ai.title")}
              description={t("systemConfig.ai.description")}
              configKey={KEY_AI_CONFIG}
              dirty={aiDirty}
            />
            <CardContent>
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitAi();
                }}
                className="space-y-4"
              >
                {aiError ? <ErrorNotice error={aiError} compact /> : null}
                <FormError message={aiErrorText} />
                <div className="grid gap-1.5 sm:max-w-sm">
                  <Label htmlFor="config-ai-provider">{t("systemConfig.ai.provider")}</Label>
                  <div className="[&_[data-slot=select-trigger]]:w-full">
                    <OptionSelect
                      value={ai.provider}
                      disabled={!isAdmin}
                      options={[
                        { value: "mock", label: t("systemConfig.ai.providerMock") },
                        { value: "openai", label: t("systemConfig.ai.providerOpenai") },
                      ]}
                      onChange={({ value }) =>
                        setAi((prev) => ({ ...prev, provider: value === "openai" ? "openai" : "mock" }))
                      }
                    />
                  </div>
                </div>
                {ai.provider === "mock" ? (
                  <Alert variant="info">
                    <AlertDescription>{t("systemConfig.ai.mockHint")}</AlertDescription>
                  </Alert>
                ) : (
                  <>
                    <div className="grid gap-1.5">
                      <Label htmlFor="config-ai-api-base">{t("systemConfig.ai.apiBase")}</Label>
                      <Input
                        id="config-ai-api-base"
                        value={ai.api_base}
                        disabled={!isAdmin}
                        placeholder="https://api.openai.com/v1"
                        onChange={(event) => setAi((prev) => ({ ...prev, api_base: event.target.value }))}
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="config-ai-model">{t("systemConfig.ai.model")}</Label>
                      <Input
                        id="config-ai-model"
                        list="ai-model-suggestions"
                        value={ai.model}
                        disabled={!isAdmin}
                        placeholder={t("systemConfig.ai.modelPlaceholder")}
                        onChange={(event) => setAi((prev) => ({ ...prev, model: event.target.value }))}
                      />
                      <datalist id="ai-model-suggestions">
                        {AI_MODEL_SUGGESTIONS.map((model) => (
                          <option key={model} value={model} />
                        ))}
                      </datalist>
                    </div>
                    <div className="grid gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label htmlFor="config-ai-api-key">{t("systemConfig.ai.apiKey")}</Label>
                        {aiRow && isAdmin ? (
                          <Button
                            type="button"
                            variant="link"
                            size="xs"
                            className="h-auto p-0 text-xs"
                            onClick={() => openReveal(aiRow, { path: "api_key", target: "api_key" })}
                          >
                            {t("systemConfig.revealStored")}
                          </Button>
                        ) : null}
                      </div>
                      <PasswordInput
                        id="config-ai-api-key"
                        value={ai.api_key}
                        disabled={!isAdmin}
                        autoComplete="new-password"
                        placeholder={t("systemConfig.ai.apiKeyPlaceholder")}
                        onChange={(event) => setAi((prev) => ({ ...prev, api_key: event.target.value }))}
                      />
                      <p className="text-xs text-muted-foreground">{t("systemConfig.ai.apiKeyHint")}</p>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="grid content-start gap-1.5">
                        <Label htmlFor="config-ai-timeout">{t("systemConfig.ai.timeout")}</Label>
                        <Input
                          id="config-ai-timeout"
                          type="number"
                          min={5}
                          max={600}
                          value={ai.timeout}
                          disabled={!isAdmin}
                          onChange={(event) => setAi((prev) => ({ ...prev, timeout: event.target.value }))}
                        />
                        <p className="text-xs text-muted-foreground">{t("systemConfig.ai.timeoutHint")}</p>
                      </div>
                      <div className="grid content-start gap-1.5">
                        <Label htmlFor="config-ai-temperature">{t("systemConfig.ai.temperature")}</Label>
                        <Input
                          id="config-ai-temperature"
                          type="number"
                          step="0.1"
                          min={0}
                          max={2}
                          value={ai.temperature}
                          disabled={!isAdmin}
                          onChange={(event) => setAi((prev) => ({ ...prev, temperature: event.target.value }))}
                        />
                        <p className="text-xs text-muted-foreground">{t("systemConfig.ai.temperatureHint")}</p>
                      </div>
                    </div>
                  </>
                )}
                <CardFooterBar
                  dirty={aiDirty}
                  saving={savingAi}
                  isAdmin={isAdmin}
                  onDiscard={() => {
                    setAiDraft(null);
                    setAiError(null);
                    setAiErrorText(null);
                  }}
                  saveLabel={t("systemConfig.saveChanges")}
                />
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("systemConfig.ai.testTitle")}</CardTitle>
              <CardDescription>{t("systemConfig.ai.testDescription")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Button type="button" size="sm" disabled={testingAi} onClick={() => void submitTestAi()}>
                  {testingAi ? t("systemConfig.ai.testRunning") : t("systemConfig.ai.testRun")}
                </Button>
              </div>
              <FormError message={testAiError} />
              {testAiResult ? (
                <Alert variant={testAiResult.ok ? (testAiResult.mock ? "info" : "success") : "destructive"}>
                  <AlertDescription>
                    <div>{testAiResult.message}</div>
                    <div className="mt-1 flex flex-wrap gap-x-4 text-xs opacity-85">
                      {testAiResult.model ? (
                        <span>
                          {t("systemConfig.ai.testModelLabel")}: {testAiResult.model}
                        </span>
                      ) : null}
                      {testAiResult.latency_ms !== undefined ? (
                        <span>
                          {t("systemConfig.ai.testLatencyLabel")}:{" "}
                          {t("systemConfig.ai.testLatencyUnit", { ms: testAiResult.latency_ms })}
                        </span>
                      ) : null}
                    </div>
                    {testAiResult.reply ? (
                      <pre className="mt-2 max-h-48 overflow-auto rounded-md border border-current/15 bg-background/60 p-2.5 font-sans text-xs whitespace-pre-wrap text-foreground">
                        {testAiResult.reply}
                      </pre>
                    ) : null}
                  </AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 通用配置 */}
        <TabsContent value="raw" className="mt-4 space-y-3">
          <p className="text-xs text-muted-foreground">{t("systemConfig.raw.presetHint")}</p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-64 flex-1">
              <SearchBar
                placeholderKey="systemConfig.raw.searchPlaceholder"
                value={list.query.keyword ?? ""}
                onSearch={({ keyword }) => list.setQuery({ patch: { keyword, page: 1 } })}
              />
            </div>
            {isAdmin ? (
              <Button size="sm" onClick={openCreate}>
                {t("systemConfig.raw.create")}
              </Button>
            ) : null}
          </div>
          <DataTable
            columns={columns}
            rows={rawRows}
            rowKey={(row) => row.id}
            loading={list.loading}
            error={list.error}
            onRetry={reload}
          />
          <Pagination
            page_info={
              rawRows.length === 0
                ? { ...list.page_info, total: 0 }
                : list.page_info
            }
            onChange={({ page }) => list.setQuery({ patch: { page } })}
          />
        </TabsContent>
      </Tabs>

      {/* 新增 / 编辑配置项 */}
      <Modal
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditor(null);
          }
        }}
        title={editor?.id ? t("systemConfig.raw.editTitle", { key: editor.key }) : t("systemConfig.raw.createTitle")}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setEditor(null)} disabled={savingEditor}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" form="system-config-editor-form" disabled={savingEditor}>
              {editor?.id ? t("common.save") : t("common.create")}
            </Button>
          </>
        }
      >
        <form
          id="system-config-editor-form"
          className="grid gap-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submitEditor();
          }}
        >
          <FormError message={formError} />
          <div className="grid gap-1.5">
            <Label htmlFor="config-key">{t("systemConfig.raw.key")}</Label>
            <Input
              id="config-key"
              value={editor?.key ?? ""}
              disabled={Boolean(editor?.id)}
              placeholder="feature_flag"
              onChange={(event) => setEditor((prev) => (prev ? { ...prev, key: event.target.value } : prev))}
            />
            <p className="text-xs text-muted-foreground">{t("systemConfig.raw.keyHint")}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="config-name">{t("systemConfig.raw.name")}</Label>
              <Input
                id="config-name"
                value={editor?.name ?? ""}
                onChange={(event) => setEditor((prev) => (prev ? { ...prev, name: event.target.value } : prev))}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="config-description">{t("systemConfig.raw.description")}</Label>
              <Input
                id="config-description"
                value={editor?.description ?? ""}
                onChange={(event) => setEditor((prev) => (prev ? { ...prev, description: event.target.value } : prev))}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid content-start gap-1.5">
              <Label htmlFor="config-type">{t("systemConfig.raw.type")}</Label>
              {editor?.id ? (
                <Input id="config-type" value={editor.type} disabled readOnly />
              ) : (
                <div className="[&_[data-slot=select-trigger]]:w-full">
                  <OptionSelect
                    value={editor?.type ?? "json"}
                    options={[
                      { value: "string", label: t("systemConfig.raw.types.string") },
                      { value: "number", label: t("systemConfig.raw.types.number") },
                      { value: "boolean", label: t("systemConfig.raw.types.boolean") },
                      { value: "json", label: t("systemConfig.raw.types.json") },
                    ]}
                    onChange={({ value }) => {
                      const type = (["string", "number", "boolean", "json"].includes(value)
                        ? value
                        : "json") as ConfigValueType;
                      const defaults: Record<ConfigValueType, string> = {
                        string: "",
                        number: "0",
                        boolean: "true",
                        json: "{}",
                      };
                      setEditor((prev) => (prev ? { ...prev, type, value: defaults[type] } : prev));
                    }}
                  />
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 pt-6">
              <Switch
                id="config-status"
                checked={(editor?.status ?? 1) === 1}
                onCheckedChange={(checked) => setEditor((prev) => (prev ? { ...prev, status: checked ? 1 : 0 } : prev))}
              />
              <Label htmlFor="config-status">{t("systemConfig.raw.status")}</Label>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="config-value">{t("systemConfig.raw.value")}</Label>
            {editor?.type === "boolean" ? (
              <div className="[&_[data-slot=select-trigger]]:w-full">
                <OptionSelect
                  value={editor.value === "false" ? "false" : "true"}
                  options={[
                    { value: "true", label: "true" },
                    { value: "false", label: "false" },
                  ]}
                  onChange={({ value }) =>
                    setEditor((prev) => (prev ? { ...prev, value: value === "true" ? "true" : "false" } : prev))
                  }
                />
              </div>
            ) : editor?.type === "string" || editor?.type === "number" ? (
              <Input
                id="config-value"
                type={editor.type === "number" ? "number" : "text"}
                value={editor.value}
                placeholder={editor.type === "number" ? "0" : ""}
                onChange={(event) => setEditor((prev) => (prev ? { ...prev, value: event.target.value } : prev))}
              />
            ) : (
              <textarea
                id="config-value"
                rows={5}
                className="flex min-h-20 w-full rounded-md border border-input bg-transparent px-3 py-2 font-mono text-xs shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                value={editor?.value ?? ""}
                placeholder='{"key":"value"}'
                onChange={(event) => setEditor((prev) => (prev ? { ...prev, value: event.target.value } : prev))}
              />
            )}
            <p className="text-xs text-muted-foreground">{t("systemConfig.raw.valueHint")}</p>
          </div>
        </form>
      </Modal>

      {/* 查看敏感明文 */}
      <Modal
        open={revealRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            closeReveal();
          }
        }}
        title={t("systemConfig.raw.revealTitle")}
        description={t("systemConfig.raw.revealDescription")}
        footer={
          <>
            <Button type="button" variant="outline" onClick={closeReveal}>
              {t("common.close")}
            </Button>
            {revealValue !== null && revealTarget ? (
              <Button type="button" onClick={applyRevealToDraft}>
                {t("systemConfig.raw.fillToDraft")}
              </Button>
            ) : null}
          </>
        }
      >
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submitReveal();
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="reveal-key">{t("systemConfig.raw.key")}</Label>
            <Input id="reveal-key" value={revealRow?.key ?? ""} readOnly disabled className="font-mono" />
          </div>
          {revealRow?.type === "json" ? (
            <div className="grid gap-1.5">
              <Label htmlFor="config-reveal-path">{t("systemConfig.raw.path")}</Label>
              <Input
                id="config-reveal-path"
                value={revealPath}
                onChange={(event) => setRevealPath(event.target.value)}
                placeholder={revealTarget === "api_key" ? "api_key" : "smtp_pass"}
                className="font-mono"
              />
              <p className="text-xs text-muted-foreground">{t("systemConfig.raw.pathHint")}</p>
            </div>
          ) : null}
          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              disabled={revealing || (revealRow?.type === "json" && !revealPath.trim())}
            >
              {revealing ? t("systemConfig.raw.revealFetching") : t("systemConfig.raw.revealAction")}
            </Button>
          </div>
          <FormError message={revealError} />
          {revealValue !== null ? (
            <div className="grid gap-1.5">
              <Label>{t("systemConfig.raw.revealResultLabel")}</Label>
              <pre className="max-h-48 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs break-all whitespace-pre-wrap select-all">
                {revealValue}
              </pre>
            </div>
          ) : null}
        </form>
      </Modal>
    </div>
  );
}
