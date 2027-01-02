"use client";

import { useState } from "react";
import { Apis } from "@/api";
import { OptionSelect } from "@/components/optionSelect";
import { PageHeader } from "@/components/pageHeader";
import { PagedCrudPanel, textCol, type CrudFieldDef } from "@/components/pagedCrudPanel";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useGeoDictOptions } from "@/hooks/useGeoDictOptions";

interface CountryRow extends Record<string, unknown> {
  id: string;
  code: string;
  iso2: string;
  iso3?: string;
  name_zh: string;
  name_en: string;
  continent_code?: string;
  continent_name?: string;
  subregion_code?: string;
  subregion_name?: string;
  currency_code?: string;
  capital_name?: string;
  aliases?: string[];
  enabled: boolean;
}

const fields: readonly CrudFieldDef[] = [
  { key: "code", label: "国家标准 code", type: "text", required: true, hint: "业务表 destination_code 统一引用它，默认与英文名 slug 一致（如 malaysia、japan），也可用 ISO3 小写；建后勿改", placeholder: "malaysia" },
  { key: "iso2", label: "ISO2 两字母码", type: "text", required: true, placeholder: "MY" },
  { key: "iso3", label: "ISO3 三字母码", type: "text", placeholder: "MYS" },
  { key: "name_zh", label: "中文名（简体）", type: "text", required: true },
  { key: "name_en", label: "英文名", type: "text", required: true },
  { key: "continent_code", label: "大洲 code", type: "select", options: [{ value: "AS", label: "亚洲 (AS)" }, { value: "EU", label: "欧洲 (EU)" }, { value: "NA", label: "北美洲 (NA)" }, { value: "SA", label: "南美洲 (SA)" }, { value: "OC", label: "大洋洲 (OC)" }, { value: "AF", label: "非洲 (AF)" }, { value: "AN", label: "南极洲 (AN)" }] },
  { key: "subregion_code", label: "亚区 code", type: "text", placeholder: "southeast_asia" },
  { key: "currency_code", label: "币种 ISO 4217", type: "text", placeholder: "MYR" },
  { key: "subregion_name", label: "亚区名称", type: "text", placeholder: "东南亚" },
  { key: "capital_name", label: "首都/首府", type: "text" },
  { key: "enabled", label: "启用", type: "boolean", defaultValue: true },
];

export default function CountriesPage() {
  const { continents } = useGeoDictOptions(["continent"]);
  const [continent, setContinent] = useState("");

  return (
    <div className="space-y-4">
      <PageHeader
        title="国家编码"
        subtitle="全球国家/地区主数据（含 ISO2/ISO3、大洲与亚区、中英文与别名）。业务 destination_code 与统计透视统一以国家 code 为基准。"
      />
      <Card>
        <CardContent className="pt-6">
          <PagedCrudPanel<CountryRow>
            createLabel="新建国家"
            fields={fields.map((f) => (f.key === "continent_code" ? { ...f, options: continents.length ? continents : f.options } : f))}
            fetcher={({ query }) =>
              Apis.countries.list({
                params: {
                  page: query.page,
                  page_size: query.page_size,
                  keyword: query.keyword,
                  ...(continent ? { continent_code: continent } : {}),
                } as never,
              }) as unknown as Promise<never>
            }
            create={({ body }) => Apis.countries.create({ data: body as never })}
            update={({ id, body }) => Apis.countries.update({ pathParams: { id }, data: body as never })}
            remove={({ id }) => Apis.countries.delete({ pathParams: { id } })}
            toolbarExtra={
              <OptionSelect
                value={continent || "__all__"}
                options={[{ value: "__all__", label: "全部大洲" }, ...continents]}
                onChange={({ value }) => setContinent(value === "__all__" ? "" : value)}
              />
            }
            columns={() => [
              textCol("code", "code", { render: (r) => <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{r.code}</code> }),
              textCol("iso2", "ISO2 / ISO3", { render: (r) => <span className="font-mono text-xs">{r.iso2} / {r.iso3 || "—"}</span> }),
              textCol("name_zh", "中文名", { render: (r) => <span className="font-medium">{r.name_zh}</span> }),
              textCol("name_en", "英文名", { className: "text-muted-foreground" }),
              textCol("continent", "大洲 / 亚区", {
                render: (r) => (
                  <span className="text-xs">
                    {r.continent_name || r.continent_code || "—"}
                    {r.subregion_name && r.subregion_name !== (r.continent_name || r.continent_code) ? ` · ${r.subregion_name}` : ""}
                  </span>
                ),
              }),
              textCol("currency_code", "币种", { render: (r) => r.currency_code || "—" }),
              textCol<CountryRow>("capital_name", "首都", { render: (r) => r.capital_name || "—" }),
              textCol("enabled", "状态", { render: (r) => (r.enabled ? <Badge>启用</Badge> : <Badge variant="outline">停用</Badge>) }),
            ]}
          />
        </CardContent>
      </Card>
    </div>
  );
}
