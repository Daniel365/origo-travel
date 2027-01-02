import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { t, tEnum } from "@/i18n";
import { Formatter } from "@/lib/format";
import type { EnumName } from "@/types/enums";

type BadgeVariant = "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info";

export interface ColumnInit {
  key: string;
  labelKey: string;
  className?: string;
}

export abstract class Column<Row> {
  readonly key: string;
  readonly labelKey: string;
  readonly className: string;

  constructor({ key, labelKey, className }: ColumnInit) {
    this.key = key;
    this.labelKey = labelKey;
    this.className = className ?? "";
  }

  get label(): string {
    return t(this.labelKey);
  }

  abstract cell({ row }: { row: Row }): ReactNode;

  protected placeholder(): ReactNode {
    return <span className="text-muted-foreground">{t("common.none")}</span>;
  }
}

abstract class ValueColumn<Row, V> extends Column<Row> {
  protected readonly get: (row: Row) => V;

  constructor({ get, ...init }: ColumnInit & { get: (row: Row) => V }) {
    super(init);
    this.get = get;
  }
}

export class TextColumn<Row> extends ValueColumn<Row, string | null | undefined> {
  cell({ row }: { row: Row }): ReactNode {
    const value = this.get(row);
    if (!value) {
      return this.placeholder();
    }
    return <span className="block max-w-[28rem] truncate" title={value}>{value}</span>;
  }
}

export class MonoColumn<Row> extends ValueColumn<Row, string | null | undefined> {
  cell({ row }: { row: Row }): ReactNode {
    const value = this.get(row);
    if (!value) {
      return this.placeholder();
    }
    return <code className="font-mono text-xs">{value}</code>;
  }
}

export class NumberColumn<Row> extends ValueColumn<Row, number | null | undefined> {
  cell({ row }: { row: Row }): ReactNode {
    const text = Formatter.numberText({ value: this.get(row) });
    if (!text) {
      return this.placeholder();
    }
    return <span className="tabular-nums">{text}</span>;
  }
}

export class DateTimeColumn<Row> extends ValueColumn<Row, string | null | undefined> {
  cell({ row }: { row: Row }): ReactNode {
    const text = Formatter.dateTimeText({ value: this.get(row) });
    if (!text) {
      return this.placeholder();
    }
    return <span className="whitespace-nowrap tabular-nums text-muted-foreground">{text}</span>;
  }
}

export class BoolColumn<Row> extends ValueColumn<Row, boolean> {
  cell({ row }: { row: Row }): ReactNode {
    if (this.get(row)) {
      return <Badge variant="success">{t("common.yes")}</Badge>;
    }
    return <span className="text-muted-foreground">{t("common.no")}</span>;
  }
}

export class TagsColumn<Row> extends ValueColumn<Row, readonly string[]> {
  private static readonly visible = 4;

  cell({ row }: { row: Row }): ReactNode {
    const list = this.get(row);
    if (list.length === 0) {
      return this.placeholder();
    }
    const rest = list.length - TagsColumn.visible;
    return (
      <div className="flex max-w-[22rem] flex-wrap gap-1">
        {list.slice(0, TagsColumn.visible).map((item) => (
          <Badge key={item} variant="outline">{item}</Badge>
        ))}
        {rest > 0 && <Badge variant="ghost">+{rest}</Badge>}
      </div>
    );
  }
}

export class EnumColumn<Row> extends ValueColumn<Row, string> {
  private readonly enumName: EnumName;
  private readonly variants: Record<string, BadgeVariant>;

  constructor({
    enumName,
    variants,
    ...init
  }: ColumnInit & { get: (row: Row) => string; enumName: EnumName; variants: Record<string, BadgeVariant> }) {
    super(init);
    this.enumName = enumName;
    this.variants = variants;
  }

  cell({ row }: { row: Row }): ReactNode {
    const value = this.get(row);
    const variant = this.variants[value] ?? "outline";
    return <Badge variant={variant}>{tEnum({ name: this.enumName, value })}</Badge>;
  }
}

export class CustomColumn<Row> extends Column<Row> {
  private readonly render: (input: { row: Row }) => ReactNode;

  constructor({ render, ...init }: ColumnInit & { render: (input: { row: Row }) => ReactNode }) {
    super(init);
    this.render = render;
  }

  cell({ row }: { row: Row }): ReactNode {
    return this.render({ row });
  }
}
