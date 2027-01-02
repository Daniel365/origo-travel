import { t } from "@/i18n";
import { FieldPath, IssueBag } from "./issues";

export type NodeKind = "text" | "int" | "bool" | "tags" | "months" | "object" | "list";

interface NodeInit {
  labelKey: string;
  hintKey?: string;
  required?: boolean;
}

interface CheckInput {
  value: unknown;
  path: string;
  bag: IssueBag;
}

class Guard {
  static asRecord({ value }: { value: unknown }): Record<string, unknown> | null {
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      return Object.fromEntries(Object.entries(value));
    }
    return null;
  }

  static field({ value, key }: { value: unknown; key: string }): unknown {
    const record = Guard.asRecord({ value });
    if (record) {
      return record[key];
    }
    return undefined;
  }
}

export abstract class SchemaNode {
  abstract readonly kind: NodeKind;
  readonly labelKey: string;
  readonly hintKey: string | undefined;
  readonly required: boolean;

  constructor({ labelKey, hintKey, required }: NodeInit) {
    this.labelKey = labelKey;
    this.hintKey = hintKey;
    this.required = required ?? false;
  }

  abstract empty(): unknown;
  abstract validate(input: CheckInput): void;
  // 把任意输入（接口数据 / 手写 JSON）收敛成只含描述符字段的干净值
  abstract normalize({ value }: { value: unknown }): unknown;

  // 校验路径（如 hotels.0.list.1.priceCny）在本节点以下的部分翻成标签链，叶子节点没有下级
  trail({ segments }: { segments: readonly string[] }): string[] {
    if (segments.length === 0) {
      return [];
    }
    return [];
  }
}

export class TextNode extends SchemaNode {
  readonly kind = "text";
  readonly multiline: boolean;
  readonly optional: boolean;
  private readonly pattern: RegExp | undefined;

  constructor({
    multiline,
    optional,
    pattern,
    ...init
  }: NodeInit & { multiline?: boolean; optional?: boolean; pattern?: RegExp }) {
    super(init);
    this.multiline = multiline ?? false;
    this.optional = optional ?? false;
    this.pattern = pattern;
  }

  empty(): string {
    return "";
  }

  validate({ value, path, bag }: CheckInput): void {
    if (value === undefined && this.optional) {
      return;
    }
    if (typeof value !== "string") {
      bag.add({ path, key: "validation.type" });
      return;
    }
    if (this.required && value.trim() === "") {
      bag.add({ path, key: "validation.required" });
      return;
    }
    if (this.pattern && value !== "" && !this.pattern.test(value)) {
      bag.add({ path, key: "validation.pattern" });
    }
  }

  normalize({ value }: { value: unknown }): string | undefined {
    let text = "";
    if (typeof value === "string") {
      text = value;
    }
    if (this.optional && text.trim() === "") {
      return undefined;
    }
    return text;
  }
}

export class IntNode extends SchemaNode {
  readonly kind = "int";
  readonly min: number | undefined;
  readonly max: number | undefined;

  constructor({ min, max, ...init }: NodeInit & { min?: number; max?: number }) {
    super(init);
    this.min = min;
    this.max = max;
  }

  empty(): number {
    return this.min ?? 0;
  }

  validate({ value, path, bag }: CheckInput): void {
    if (typeof value !== "number" || !Number.isInteger(value)) {
      bag.add({ path, key: "validation.integer" });
      return;
    }
    if (this.min !== undefined && value < this.min) {
      bag.add({ path, key: "validation.min", params: { min: this.min } });
    }
    if (this.max !== undefined && value > this.max) {
      bag.add({ path, key: "validation.max", params: { max: this.max } });
    }
  }

  normalize({ value }: { value: unknown }): number {
    if (typeof value === "number") {
      return value;
    }
    if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
      return Number(value.trim());
    }
    return Number.NaN;
  }
}

export class BoolNode extends SchemaNode {
  readonly kind = "bool";
  readonly optional: boolean;

  constructor({ optional, ...init }: NodeInit & { optional?: boolean }) {
    super(init);
    this.optional = optional ?? false;
  }

  empty(): boolean | undefined {
    if (this.optional) {
      return undefined;
    }
    return false;
  }

  validate({ value, path, bag }: CheckInput): void {
    if (value === undefined && this.optional) {
      return;
    }
    if (typeof value !== "boolean") {
      bag.add({ path, key: "validation.type" });
    }
  }

  normalize({ value }: { value: unknown }): boolean | undefined {
    if (value === true) {
      return true;
    }
    if (this.optional) {
      return undefined;
    }
    return false;
  }
}

export class TagsNode extends SchemaNode {
  readonly kind: NodeKind = "tags";
  readonly item: TextNode | IntNode;
  readonly minItems: number;

  constructor({ item, minItems, ...init }: NodeInit & { item: TextNode | IntNode; minItems?: number }) {
    super(init);
    this.item = item;
    this.minItems = minItems ?? 0;
  }

  empty(): unknown[] {
    return [];
  }

  validate({ value, path, bag }: CheckInput): void {
    if (!Array.isArray(value)) {
      bag.add({ path, key: "validation.type" });
      return;
    }
    if (value.length < this.minItems) {
      bag.add({ path, key: "validation.minItems", params: { min: this.minItems } });
    }
    if (new Set(value).size !== value.length) {
      bag.add({ path, key: "validation.duplicate" });
    }
    const itemBag = new IssueBag();
    value.forEach((entry, index) => {
      this.item.validate({ value: entry, path: FieldPath.join({ base: path, key: index }), bag: itemBag });
    });
    // 标签内的单项错误统一挂在标签字段本身，界面上只有一个输入框
    for (const issue of itemBag.all) {
      bag.add({ path, key: issue.key, params: issue.params });
    }
  }

  normalize({ value }: { value: unknown }): unknown[] {
    if (!Array.isArray(value)) {
      return [];
    }
    return value.map((entry) => this.item.normalize({ value: entry }));
  }

  accepts({ text }: { text: string }): boolean {
    const bag = new IssueBag();
    this.item.validate({ value: this.item.normalize({ value: text }), path: "", bag });
    return bag.size === 0;
  }
}

export class MonthsNode extends TagsNode {
  readonly kind: NodeKind = "months";

  constructor(init: NodeInit) {
    super({
      labelKey: init.labelKey,
      hintKey: init.hintKey,
      required: init.required,
      item: new IntNode({ labelKey: init.labelKey, min: 1, max: 12 }),
    });
  }
}

export interface FieldDef {
  key: string;
  node: SchemaNode;
  wide?: boolean;
}

export class ObjectNode extends SchemaNode {
  readonly kind = "object";
  readonly fields: readonly FieldDef[];
  readonly inline: boolean;

  constructor({ fields, inline, ...init }: NodeInit & { fields: readonly FieldDef[]; inline?: boolean }) {
    super(init);
    this.fields = fields;
    this.inline = inline ?? false;
  }

  empty(): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const field of this.fields) {
      const value = field.node.empty();
      if (value !== undefined) {
        result[field.key] = value;
      }
    }
    return result;
  }

  validate({ value, path, bag }: CheckInput): void {
    const record = Guard.asRecord({ value });
    if (!record) {
      bag.add({ path, key: "validation.type" });
      return;
    }
    for (const field of this.fields) {
      field.node.validate({ value: record[field.key], path: FieldPath.join({ base: path, key: field.key }), bag });
    }
  }

  normalize({ value }: { value: unknown }): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const field of this.fields) {
      const next = field.node.normalize({ value: Guard.field({ value, key: field.key }) });
      if (next !== undefined) {
        result[field.key] = next;
      }
    }
    return result;
  }

  trail({ segments }: { segments: readonly string[] }): string[] {
    const [head, ...rest] = segments;
    const field = this.fields.find((entry) => entry.key === head);
    if (!field) {
      return [];
    }
    return [t(field.node.labelKey), ...field.node.trail({ segments: rest })];
  }

  field({ key }: { key: string }): FieldDef {
    const found = this.fields.find((entry) => entry.key === key);
    if (!found) {
      throw new Error(`schema field not found: ${key}`);
    }
    return found;
  }

  static assign({ value, key, next }: { value: unknown; key: string; next: unknown }): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    const current = Guard.asRecord({ value });
    if (current) {
      for (const [entryKey, entryValue] of Object.entries(current)) {
        result[entryKey] = entryValue;
      }
    }
    if (next === undefined) {
      delete result[key];
      return result;
    }
    result[key] = next;
    return result;
  }

  static read({ value, key }: { value: unknown; key: string }): unknown {
    return Guard.field({ value, key });
  }
}

export class ListNode extends SchemaNode {
  readonly kind = "list";
  readonly item: SchemaNode;
  readonly itemLabelKey: string;
  readonly titleKey: string | undefined;
  readonly minItems: number;

  constructor({
    item,
    itemLabelKey,
    titleKey,
    minItems,
    ...init
  }: NodeInit & { item: SchemaNode; itemLabelKey: string; titleKey?: string; minItems?: number }) {
    super(init);
    this.item = item;
    this.itemLabelKey = itemLabelKey;
    this.titleKey = titleKey;
    this.minItems = minItems ?? 0;
  }

  empty(): unknown[] {
    return [];
  }

  validate({ value, path, bag }: CheckInput): void {
    if (!Array.isArray(value)) {
      bag.add({ path, key: "validation.type" });
      return;
    }
    if (value.length < this.minItems) {
      bag.add({ path, key: "validation.minItems", params: { min: this.minItems } });
    }
    value.forEach((entry, index) => {
      this.item.validate({ value: entry, path: FieldPath.join({ base: path, key: index }), bag });
    });
  }

  normalize({ value }: { value: unknown }): unknown[] {
    if (!Array.isArray(value)) {
      return [];
    }
    return value.map((entry) => this.item.normalize({ value: entry }));
  }

  trail({ segments }: { segments: readonly string[] }): string[] {
    const [head, ...rest] = segments;
    if (head === undefined) {
      return [];
    }
    const position = t("destinations.form.itemTitle", { index: Number(head) + 1 });
    return [position, ...this.item.trail({ segments: rest })];
  }

  title({ value }: { value: unknown }): string {
    if (!this.titleKey) {
      return "";
    }
    const text = Guard.field({ value, key: this.titleKey });
    if (typeof text === "string") {
      return text;
    }
    if (typeof text === "number") {
      return String(text);
    }
    return "";
  }
}
