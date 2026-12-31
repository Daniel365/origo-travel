import { t } from "@/i18n";
import type { ValidationIssue } from "@/types/common";

export interface Issue {
  path: string;
  key: string;
  params?: Record<string, string | number>;
}

export class FieldPath {
  static join({ base, key }: { base: string; key: string | number }): string {
    if (base === "") {
      return String(key);
    }
    return `${base}.${key}`;
  }
}

export class IssueBag {
  private readonly list: Issue[] = [];

  add({ path, key, params }: Issue): void {
    this.list.push({ path, key, params });
  }

  get size(): number {
    return this.list.length;
  }

  get all(): readonly Issue[] {
    return this.list;
  }

  at({ path }: { path: string }): string[] {
    return this.list.filter((issue) => issue.path === path).map((issue) => IssueBag.message({ issue }));
  }

  merge({ other }: { other: IssueBag }): IssueBag {
    const bag = new IssueBag();
    for (const issue of [...this.list, ...other.all]) {
      bag.add(issue);
    }
    return bag;
  }

  static message({ issue }: { issue: Issue }): string {
    return t(issue.key, issue.params);
  }

  static fromServer({ data }: { data: unknown }): IssueBag {
    const bag = new IssueBag();
    if (!data || typeof data !== "object") {
      return bag;
    }
    const errors: unknown = Reflect.get(data, "errors");
    if (!Array.isArray(errors)) {
      return bag;
    }
    for (const entry of errors) {
      const issue = IssueBag.readServerIssue({ entry });
      if (issue) {
        bag.add(IssueBag.ruleIssue({ issue }));
      }
    }
    return bag;
  }

  private static readServerIssue({ entry }: { entry: unknown }): ValidationIssue | null {
    if (!entry || typeof entry !== "object") {
      return null;
    }
    const field: unknown = Reflect.get(entry, "field");
    const rule: unknown = Reflect.get(entry, "rule");
    if (typeof field !== "string" || typeof rule !== "string") {
      return null;
    }
    return { field, rule };
  }

  private static ruleIssue({ issue }: { issue: ValidationIssue }): Issue {
    const key = `validation.rules.${issue.rule}`;
    if (t(key) !== key) {
      return { path: issue.field, key };
    }
    return { path: issue.field, key: "validation.rules.unknown", params: { rule: issue.rule } };
  }
}
