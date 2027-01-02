"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { ApiError } from "@/api/apiError";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { destinationRoot, sections } from "@/config/destinationSchema";
import { t, tError } from "@/i18n";
import type { DestinationInput } from "@/types/destination";
import { IssueBag } from "./issues";
import { FieldsGrid } from "./nodeEditor";
import { ObjectNode } from "./schema";

interface DestinationFormProps {
  titleText: string;
  initial: unknown;
  creating: boolean;
  onSubmit: (input: { body: DestinationInput }) => Promise<void>;
}

type JsonDraft =
  | { kind: "syntax" }
  | { kind: "notObject" }
  | { kind: "ok"; value: Record<string, unknown> };

class DestinationCodec {
  static blank({ creating }: { creating: boolean }): Record<string, unknown> {
    const base = destinationRoot.empty();
    if (creating) {
      return ObjectNode.assign({ value: base, key: "enabled", next: true });
    }
    return base;
  }

  static load({ initial, creating }: { initial: unknown; creating: boolean }): Record<string, unknown> {
    if (creating || initial === null || initial === undefined) {
      return DestinationCodec.blank({ creating });
    }
    return destinationRoot.normalize({ value: initial });
  }

  static check({ value }: { value: unknown }): IssueBag {
    const bag = new IssueBag();
    destinationRoot.validate({ value, path: "", bag });
    return bag;
  }

  // 校验通过后才收窄成 DestinationInput；描述符与 DestinationInput 字段一一对应。
  static isInput(value: unknown): value is DestinationInput {
    return DestinationCodec.check({ value }).size === 0;
  }

  static parseJson({ text }: { text: string }): JsonDraft {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { kind: "syntax" };
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return { kind: "notObject" };
    }
    return { kind: "ok", value: destinationRoot.normalize({ value: parsed }) };
  }

  static label({ path }: { path: string }): string {
    const trail = destinationRoot.trail({ segments: path.split(".") });
    if (trail.length === 0) {
      return path;
    }
    return trail.join(" › ");
  }
}

function IssueSummary({ bag }: { bag: IssueBag }) {
  if (bag.size === 0) {
    return null;
  }
  return (
    <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
      <div className="font-medium">{t("destinations.form.issuesTitle", { count: bag.size })}</div>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
        {bag.all.map((issue, index) => (
          <li key={`${issue.path}-${index}`}>
            {DestinationCodec.label({ path: issue.path })}：{IssueBag.message({ issue })}
          </li>
        ))}
      </ul>
    </div>
  );
}

function JsonStatus({ draft, bag }: { draft: JsonDraft; bag: IssueBag }) {
  if (draft.kind === "syntax") {
    return <p className="text-xs text-destructive">{t("destinations.form.jsonInvalidSyntax")}</p>;
  }
  if (draft.kind === "notObject") {
    return <p className="text-xs text-destructive">{t("destinations.form.jsonNotObject")}</p>;
  }
  if (bag.size === 0) {
    return <p className="text-xs text-emerald-600">{t("destinations.form.jsonValid")}</p>;
  }
  return <IssueSummary bag={bag} />;
}

export function DestinationForm({ titleText, initial, creating, onSubmit }: DestinationFormProps) {
  const [value, setValue] = useState<Record<string, unknown>>(() => DestinationCodec.load({ initial, creating }));
  const [attempted, setAttempted] = useState(false);
  const [serverBag, setServerBag] = useState(() => new IssueBag());
  const [saving, setSaving] = useState(false);
  const [jsonMode, setJsonMode] = useState(false);
  const [jsonText, setJsonText] = useState("");

  const localBag = useMemo(() => {
    if (!attempted) {
      return new IssueBag();
    }
    return DestinationCodec.check({ value: destinationRoot.normalize({ value }) });
  }, [attempted, value]);
  const bag = useMemo(() => localBag.merge({ other: serverBag }), [localBag, serverBag]);

  const draft = useMemo(() => DestinationCodec.parseJson({ text: jsonText }), [jsonText]);
  const jsonBag = useMemo(() => {
    if (draft.kind !== "ok") {
      return new IssueBag();
    }
    return DestinationCodec.check({ value: draft.value });
  }, [draft]);

  function change({ next }: { next: Record<string, unknown> }) {
    setValue(next);
    setServerBag(new IssueBag());
  }

  function toggleJson({ on }: { on: boolean }) {
    if (on) {
      setJsonText(JSON.stringify(destinationRoot.normalize({ value }), null, 2));
    }
    setJsonMode(on);
  }

  function editJson({ text }: { text: string }) {
    setJsonText(text);
    const parsed = DestinationCodec.parseJson({ text });
    if (parsed.kind === "ok") {
      change({ next: parsed.value });
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setAttempted(true);
    const body = destinationRoot.normalize({ value });
    if (!DestinationCodec.isInput(body)) {
      toast.error(t("errors.COMMON_VALIDATION_FAILED"));
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setSaving(true);
    try {
      await onSubmit({ body });
    } catch (error) {
      if (error instanceof ApiError && error.code === "COMMON_VALIDATION_FAILED") {
        setServerBag(IssueBag.fromServer({ data: error.data }));
      }
      toast.error(tError({ error }));
    } finally {
      setSaving(false);
    }
  }

  let saveText = t("common.save");
  if (saving) {
    saveText = t("common.saving");
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-2 border-b bg-background/95 px-4 py-2 backdrop-blur md:-mx-6 md:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            render={<Link href="/destinations" />}
            nativeButton={false}
            title={t("common.back")}
          >
            <ArrowLeft />
          </Button>
          <h1 className="truncate text-base font-semibold">{titleText}</h1>
        </div>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Switch size="sm" checked={jsonMode} onCheckedChange={(checked) => toggleJson({ on: checked })} />
            {t("destinations.form.advancedJson")}
          </label>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            {!saving && <Save />}
            {saveText}
          </Button>
        </div>
      </div>

      <IssueSummary bag={bag} />

      {jsonMode && (
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">{t("destinations.form.advancedJson")}</CardTitle>
            <p className="text-xs text-muted-foreground">{t("destinations.form.jsonHint")}</p>
          </CardHeader>
          <CardContent className="space-y-2">
            <Label htmlFor="destinationJson" className="sr-only">
              {t("destinations.form.advancedJson")}
            </Label>
            <Textarea
              id="destinationJson"
              rows={24}
              spellCheck={false}
              value={jsonText}
              className="font-mono text-xs"
              onChange={(event) => editJson({ text: event.target.value })}
            />
            <JsonStatus draft={draft} bag={jsonBag} />
          </CardContent>
        </Card>
      )}

      {!jsonMode &&
        sections.map((section) => (
          <Card key={section.key} size="sm">
            <CardHeader>
              <CardTitle className="text-sm">{t(section.titleKey)}</CardTitle>
            </CardHeader>
            <CardContent>
              <FieldsGrid
                fields={destinationRoot.fields.filter((field) => section.fieldKeys.includes(field.key))}
                value={value}
                path=""
                bag={bag}
                depth={0}
                onChange={({ value: next }) => change({ next: destinationRoot.normalize({ value: next }) })}
              />
            </CardContent>
          </Card>
        ))}
    </form>
  );
}
