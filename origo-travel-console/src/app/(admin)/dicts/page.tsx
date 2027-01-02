"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Apis } from "@/api";
import { OptionSelect } from "@/components/optionSelect";
import { PageHeader } from "@/components/pageHeader";
import { PagedCrudPanel, textCol, type CrudFieldDef } from "@/components/pagedCrudPanel";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface DictGroupRow extends Record<string, unknown> {
  id: string;
  code: string;
  name: string;
  description?: string;
  enabled: boolean;
  sort_order?: number;
  item_count?: number;
}

interface DictItemRow extends Record<string, unknown> {
  id: string;
  group_code: string;
  code: string;
  name_zh: string;
  name_en?: string;
  aliases?: string[];
  enabled: boolean;
  sort_order?: number;
  value?: string;
}

export default function DictsPage() {
  const [groups, setGroups] = useState<DictGroupRow[]>([]);
  const [activeGroup, setActiveGroup] = useState<string>("");

  const loadGroups = useCallback(async () => {
    try {
      const res = (await Apis.dictGroups.list({ params: { page: 1, page_size: 100 } })) as unknown as { list: DictGroupRow[] };
      setGroups(res.list || []);
      setActiveGroup((prev) => (prev && res.list?.some((g) => g.code === prev) ? prev : res.list?.[0]?.code || ""));
    } catch {
      toast.error("加载字典分组失败");
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadGroups());
  }, [loadGroups]);

  const groupFields: readonly CrudFieldDef[] = [
    { key: "code", label: "分组编码", type: "text", required: true, placeholder: "如 poi_category（新建后不可改）" },
    { key: "name", label: "分组名称", type: "text", required: true },
    { key: "sort_order", label: "排序", type: "number", defaultValue: 100 },
    { key: "enabled", label: "启用", type: "boolean", defaultValue: true },
    { key: "description", label: "说明", type: "textarea" },
    { key: "value_type", label: "值类型", type: "select", options: [{ value: "string", label: "字符串 string" }, { value: "number", label: "数字 number" }], defaultValue: "string" },
  ];

  const activeGroupName = groups.find((g) => g.code === activeGroup)?.name || activeGroup;

  const itemFields: readonly CrudFieldDef[] = [
    { key: "code", label: "标准编码 value/code", type: "text", required: true, hint: "落库与接口传输用的稳定英文/数字编码，如 attraction、nature、3；创建后不要修改" },
    { key: "name_zh", label: "中文名称 label", type: "text", required: true, hint: "界面下拉与表格展示的中文标签，如 景点、自然风光" },
    { key: "name_en", label: "英文名称", type: "text" },
    { key: "aliases", label: "旧值 / 别名（自动归一）", type: "list", hint: "逗号分隔。老数据出现这些词（如 自然风光、海岛、luxury）写入时自动收敛为上方标准 code" },
    { key: "value", label: "外部映射值 value（可选）", type: "text", hint: "默认留空即与 code 一致；个别需要映射第三方编码时填写" },
    { key: "sort_order", label: "排序", type: "number", defaultValue: 100 },
    { key: "enabled", label: "启用", type: "boolean", defaultValue: true },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="字典管理"
        subtitle="维护业务枚举（POI 类别、目的地主题、大洲、亚区、币种等）。业务表只存 code，界面展示与搜索统一读中文 label 与别名归一。"
      />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">字典分组（点击行切换下方字典项）</CardTitle>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">当前分组：</span>
            <OptionSelect
              value={activeGroup || "__none__"}
              options={groups.map((g) => ({ value: g.code, label: `${g.name} (${g.code})` }))}
              onChange={({ value }) => setActiveGroup(value)}
            />
          </div>
        </CardHeader>
        <CardContent>
          <PagedCrudPanel<DictGroupRow>
            createLabel="新建分组"
            fields={groupFields}
            fetcher={({ query }) =>
              Apis.dictGroups.list({ params: { page: query.page, page_size: query.page_size, keyword: query.keyword } }) as unknown as Promise<never>
            }
            create={({ body }) => Apis.dictGroups.create({ data: body as never }).then((r) => { void loadGroups(); return r; })}
            update={({ id, body }) => Apis.dictGroups.update({ pathParams: { id }, data: body as never }).then((r) => { void loadGroups(); return r; })}
            remove={({ id }) => Apis.dictGroups.delete({ pathParams: { id } }).then((r) => { void loadGroups(); return r; })}
            columns={() => [
              textCol("code", "分组 code", { render: (g) => <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{g.code}</code> }),
              textCol("name", "分组名称", { render: (g) => <span className="font-medium">{g.name}</span> }),
              textCol("item_count", "字典项数", { render: (g) => <Badge variant="secondary">{g.item_count ?? 0}</Badge> }),
              textCol("enabled", "状态", { render: (g) => (g.enabled ? <Badge>启用</Badge> : <Badge variant="outline">停用</Badge>) }),
              textCol("description", "说明"),
            ]}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">
            字典项 · {activeGroupName || "未选择分组"} {activeGroup && <code className="ml-1 text-xs font-normal text-muted-foreground">({activeGroup})</code>}
          </CardTitle>
          <Badge variant="outline">所有 label 供下拉框与表格直接读取</Badge>
        </CardHeader>
        <CardContent>
          {activeGroup ? (
            <PagedCrudPanel<DictItemRow>
              key={activeGroup}
              createLabel="新建字典项"
              fields={itemFields}
              fetcher={({ query }) =>
                Apis.dictItems.list({
                  params: { group_code: activeGroup, page: query.page, page_size: query.page_size, keyword: query.keyword },
                }) as unknown as Promise<never>
              }
              create={({ body }) => Apis.dictItems.create({ data: { ...body, group_code: activeGroup } as never })}
              update={({ id, body }) => Apis.dictItems.update({ pathParams: { id }, data: { ...body, group_code: activeGroup } as never })}
              remove={({ id }) => Apis.dictItems.delete({ pathParams: { id } })}
              beforeSubmit={({ body }) => ({ ...body, group_code: activeGroup })}
              columns={() => [
                textCol("code", "标准 code", { render: (i) => <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{i.code}</code> }),
                textCol("name_zh", "中文 label", { render: (i) => <span className="font-medium">{i.name_zh}</span> }),
                textCol("name_en", "英文", { className: "text-muted-foreground" }),
                textCol("aliases", "别名（命中自动转 code）", {
                  render: (i) => (
                    <div className="flex max-w-72 flex-wrap gap-1">
                      {(i.aliases || []).length ? (
                        i.aliases!.slice(0, 5).map((a) => (
                          <Badge key={a} variant="secondary" className="font-normal">
                            {a}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </div>
                  ),
                }),
                textCol("sort_order", "排序"),
                textCol("enabled", "状态", { render: (i) => (i.enabled ? <Badge>启用</Badge> : <Badge variant="outline">停用</Badge>) }),
              ]}
            />
          ) : (
            <p className="text-sm text-muted-foreground">请先选择一个字典分组</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
