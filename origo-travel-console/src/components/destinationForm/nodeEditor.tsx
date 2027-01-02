"use client";

import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { FieldPath, IssueBag } from "./issues";
import {
  BoolNode,
  IntNode,
  ListNode,
  MonthsNode,
  ObjectNode,
  TagsNode,
  TextNode,
  type FieldDef,
  type NodeKind,
  type SchemaNode,
} from "./schema";
import { IntInput, MonthPicker, TagInput } from "./widgets";

interface EditorProps {
  node: SchemaNode;
  value: unknown;
  path: string;
  bag: IssueBag;
  depth: number;
  onChange: (input: { value: unknown }) => void;
}

const wideKinds: Record<NodeKind, boolean> = {
  text: false,
  int: false,
  bool: false,
  tags: true,
  months: true,
  object: true,
  list: true,
};

const blockTone = ["bg-card", "bg-muted/30"];

function isWide({ field }: { field: FieldDef }): boolean {
  if (field.wide !== undefined) {
    return field.wide;
  }
  if (field.node instanceof TextNode && field.node.multiline) {
    return true;
  }
  return wideKinds[field.node.kind];
}

function IntField({ node, value, path, bag, onChange }: EditorProps) {
  if (!(node instanceof IntNode)) {
    return null;
  }
  let numeric = Number.NaN;
  if (typeof value === "number") {
    numeric = value;
  }
  return (
    <IntInput
      id={path}
      value={numeric}
      invalid={bag.at({ path }).length > 0}
      onChange={({ value: next }) => onChange({ value: next })}
    />
  );
}

function TextField({ node, value, path, bag, onChange }: EditorProps) {
  if (!(node instanceof TextNode)) {
    return null;
  }
  let text = "";
  if (typeof value === "string") {
    text = value;
  }
  const invalid = bag.at({ path }).length > 0;
  if (node.multiline) {
    return (
      <Textarea
        id={path}
        rows={3}
        value={text}
        aria-invalid={invalid}
        onChange={(event) => onChange({ value: event.target.value })}
      />
    );
  }
  return (
    <Input id={path} value={text} aria-invalid={invalid} onChange={(event) => onChange({ value: event.target.value })} />
  );
}

function BoolField({ node, value, path, onChange }: EditorProps) {
  if (!(node instanceof BoolNode)) {
    return null;
  }
  return <Switch id={path} checked={value === true} onCheckedChange={(checked) => onChange({ value: checked })} />;
}

function TagsField({ node, value, path, bag, onChange }: EditorProps) {
  if (!(node instanceof TagsNode)) {
    return null;
  }
  let tags: unknown[] = [];
  if (Array.isArray(value)) {
    tags = value;
  }
  const invalid = bag.at({ path }).length > 0;
  if (node instanceof MonthsNode) {
    const months = tags.filter((entry): entry is number => typeof entry === "number");
    return <MonthPicker value={months} onChange={({ value: next }) => onChange({ value: next })} />;
  }
  if (node.item instanceof IntNode) {
    const numbers = tags.filter((entry): entry is number => typeof entry === "number");
    return (
      <TagInput
        id={path}
        tags={numbers.map(String)}
        invalid={invalid}
        accept={({ text }) => node.accepts({ text })}
        onChange={({ tags: next }) => onChange({ value: next.map((text) => Number(text)).sort((a, b) => a - b) })}
      />
    );
  }
  const strings = tags.filter((entry): entry is string => typeof entry === "string");
  return (
    <TagInput
      id={path}
      tags={strings}
      invalid={invalid}
      accept={({ text }) => node.accepts({ text })}
      onChange={({ tags: next }) => onChange({ value: next })}
    />
  );
}

function RowTools({
  index,
  count,
  onMove,
  onRemove,
}: {
  index: number;
  count: number;
  onMove: (input: { from: number; to: number }) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center">
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        title={t("common.moveUp")}
        disabled={index === 0}
        onClick={() => onMove({ from: index, to: index - 1 })}
      >
        <ChevronUp />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        title={t("common.moveDown")}
        disabled={index >= count - 1}
        onClick={() => onMove({ from: index, to: index + 1 })}
      >
        <ChevronDown />
      </Button>
      <Button type="button" variant="ghost" size="icon-xs" title={t("common.remove")} onClick={onRemove}>
        <Trash2 className="text-destructive" />
      </Button>
    </div>
  );
}

function ListField({ node, value, path, bag, depth, onChange }: EditorProps) {
  if (!(node instanceof ListNode)) {
    return null;
  }
  let rows: unknown[] = [];
  if (Array.isArray(value)) {
    rows = value;
  }
  let compact = true;
  if (node.item instanceof ListNode) {
    compact = false;
  }
  if (node.item instanceof ObjectNode && !node.item.inline) {
    compact = false;
  }

  function move({ from, to }: { from: number; to: number }) {
    const next = [...rows];
    const [picked] = next.splice(from, 1);
    next.splice(to, 0, picked);
    onChange({ value: next });
  }

  function replace({ index, next }: { index: number; next: unknown }) {
    const copy = [...rows];
    copy[index] = next;
    onChange({ value: copy });
  }

  return (
    <div className="space-y-2">
      {rows.length === 0 && (
        <div className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
          {t("destinations.form.emptyList", { label: t(node.itemLabelKey) })}
        </div>
      )}
      {rows.map((row, index) => {
        const itemPath = FieldPath.join({ base: path, key: index });
        const tools = (
          <RowTools
            index={index}
            count={rows.length}
            onMove={move}
            onRemove={() => onChange({ value: rows.filter((_, i) => i !== index) })}
          />
        );
        if (compact) {
          return (
            <div key={index}>
              <div className="flex items-center gap-1">
                <span className="w-6 shrink-0 text-right text-xs text-muted-foreground">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <NodeEditor
                    node={node.item}
                    value={row}
                    path={itemPath}
                    bag={bag}
                    depth={depth + 1}
                    onChange={({ value: next }) => replace({ index, next })}
                  />
                </div>
                {tools}
              </div>
              <Messages messages={bag.at({ path: itemPath })} />
            </div>
          );
        }
        return (
          <div key={index} className={cn("rounded-lg border p-3", blockTone[(depth + 1) % blockTone.length])}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="min-w-0 truncate text-xs font-medium">
                {t("destinations.form.itemTitle", { index: index + 1 })}
                <span className="ml-2 font-normal text-muted-foreground">{node.title({ value: row })}</span>
              </div>
              {tools}
            </div>
            <Messages messages={bag.at({ path: itemPath })} />
            <NodeEditor
              node={node.item}
              value={row}
              path={itemPath}
              bag={bag}
              depth={depth + 1}
              onChange={({ value: next }) => replace({ index, next })}
            />
          </div>
        );
      })}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChange({ value: [...rows, node.item.empty()] })}
      >
        <Plus />
        {t("destinations.form.addItem", { label: t(node.itemLabelKey) })}
      </Button>
    </div>
  );
}

function Messages({ messages }: { messages: readonly string[] }) {
  if (messages.length === 0) {
    return null;
  }
  return (
    <div className="mt-1 space-y-0.5">
      {messages.map((message) => (
        <p key={message} className="text-xs text-destructive">
          {message}
        </p>
      ))}
    </div>
  );
}

interface FieldsGridProps {
  fields: readonly FieldDef[];
  value: unknown;
  path: string;
  bag: IssueBag;
  depth: number;
  inline?: boolean;
  onChange: (input: { value: unknown }) => void;
}

export function FieldsGrid({ fields, value, path, bag, depth, inline, onChange }: FieldsGridProps) {
  const gridClass = {
    stacked: "grid gap-x-4 gap-y-3 sm:grid-cols-2",
    inline: "flex flex-wrap items-start gap-x-3 gap-y-2",
  };
  let layout = gridClass.stacked;
  if (inline) {
    layout = gridClass.inline;
  }
  return (
    <div className={layout}>
      {fields.map((field) => {
        const fieldPath = FieldPath.join({ base: path, key: field.key });
        const wide = isWide({ field });
        return (
          <div
            key={field.key}
            className={cn(
              "min-w-0",
              !inline && wide && "sm:col-span-2",
              inline && field.node.kind !== "bool" && "min-w-40 flex-1",
            )}
          >
            <Label htmlFor={fieldPath} className="mb-1 flex items-center gap-1 text-xs">
              {t(field.node.labelKey)}
              {field.node.required && <span className="text-destructive">*</span>}
            </Label>
            {field.node.hintKey && <p className="mb-1 text-xs text-muted-foreground">{t(field.node.hintKey)}</p>}
            <NodeEditor
              node={field.node}
              value={ObjectNode.read({ value, key: field.key })}
              path={fieldPath}
              bag={bag}
              depth={depth}
              onChange={({ value: next }) => onChange({ value: ObjectNode.assign({ value, key: field.key, next }) })}
            />
            <Messages messages={bag.at({ path: fieldPath })} />
          </div>
        );
      })}
    </div>
  );
}

function ObjectField({ node, value, path, bag, depth, onChange }: EditorProps) {
  if (!(node instanceof ObjectNode)) {
    return null;
  }
  return (
    <FieldsGrid
      fields={node.fields}
      value={value}
      path={path}
      bag={bag}
      depth={depth}
      inline={node.inline}
      onChange={onChange}
    />
  );
}

export function NodeEditor(props: EditorProps) {
  const { node } = props;
  if (node instanceof ListNode) {
    return <ListField {...props} />;
  }
  if (node instanceof ObjectNode) {
    return <ObjectField {...props} />;
  }
  if (node instanceof TagsNode) {
    return <TagsField {...props} />;
  }
  if (node instanceof TextNode) {
    return <TextField {...props} />;
  }
  if (node instanceof IntNode) {
    return <IntField {...props} />;
  }
  if (node instanceof BoolNode) {
    return <BoolField {...props} />;
  }
  return null;
}
