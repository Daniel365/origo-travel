"use client";

import { useState } from "react";
import { Apis } from "@/api";
import { OptionSelect } from "@/components/optionSelect";
import { PageHeader } from "@/components/pageHeader";
import { PagedCrudPanel, textCol, type CrudFieldDef } from "@/components/pagedCrudPanel";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useGeoDictOptions } from "@/hooks/useGeoDictOptions";

interface CityRow extends Record<string, unknown> {
  id: string;
  geoname_id?: number;
  code: string;
  name: string;
  ascii_name?: string;
  name_zh?: string;
  iso2?: string;
  country_code?: string;
  country_name?: string;
  adm1_code?: string;
  continent_code?: string;
  lat?: number | string;
  lng?: number | string;
  population?: number;
  aliases?: string[];
  enabled: boolean;
}

const fields: readonly CrudFieldDef[] = [
  { key: "code", label: "城市标准 code（留空按英文名自动生成）", type: "text", required: false, hint: "由 slug(城市英文名) 生成，同名冲突追加国家 ISO2（如 kuala-lumpur、penang），全库唯一，建后勿改" },
  { key: "geoname_id", label: "GeoNames ID", type: "text", hint: "外部权威数字编码（可留空，后续可通过 GeoNames 同步补齐）" },
  { key: "name", label: "英文规范名", type: "text", required: true, placeholder: "Kuala Lumpur" },
  { key: "ascii_name", label: "ASCII 名", type: "text" },
  { key: "name_zh", label: "中文名", type: "text", required: true, placeholder: "吉隆坡" },
  { key: "country_code", label: "所属国家 code", type: "select", required: true, options: [] },
  { key: "adm1_code", label: "一级行政区码", type: "text", placeholder: "如 14（联邦直辖区）" },
  { key: "lat", label: "纬度", type: "number", placeholder: "3.1412" },
  { key: "lng", label: "经度", type: "number", placeholder: "101.6865" },
  { key: "population", label: "人口", type: "number", defaultValue: 0 },
  { key: "aliases", label: "别名 / 旧区域码 / 多语言名", type: "list", hint: "如 KL、吉隆坡市、penang-island、槟城 —— 写入时命中别名即归一到本城市 code" },
  { key: "enabled", label: "启用", type: "boolean", defaultValue: true },
];

function cleanCityBody(body: Record<string, unknown>) {
  const out: Record<string, unknown> = { ...body };
  for (const k of ["geoname_id", "code", "lat", "lng", "adm1_code"]) {
    if (out[k] === "" || out[k] === null || out[k] === undefined) delete out[k];
    else if (k === "lat" || k === "lng") out[k] = Number(out[k]);
    else out[k] = String(out[k]);
  }
  return out;
}

export default function CitiesPage() {
  const { countrySelectOptions, continents } = useGeoDictOptions(["continent"]);
  const [countryCode, setCountryCode] = useState("");
  const [continent, setContinent] = useState("");

  return (
    <div className="space-y-4">
      <PageHeader
        title="城市编码"
        subtitle="全球城市主数据：内部唯一 code（城市 slug）+ 外部权威 GeoNames ID，带国家归属、中文名与别名表。业务表 city_codes / region_code 统一存这里的 code。"
      />
      <Card>
        <CardContent className="pt-6">
          <PagedCrudPanel<CityRow>
            createLabel="新建城市"
            fields={fields.map((f) => (f.key === "country_code" ? { ...f, options: countrySelectOptions } : f))}
            fetcher={({ query }) =>
              Apis.cities.list({
                params: {
                  page: query.page,
                  page_size: query.page_size,
                  keyword: query.keyword,
                  ...(countryCode ? { country_code: countryCode } : {}),
                  ...(continent ? { continent_code: continent } : {}),
                } as never,
              }) as unknown as Promise<never>
            }
            create={({ body }) => Apis.cities.create({ data: cleanCityBody(body) as never })}
            update={({ id, body }) => Apis.cities.update({ pathParams: { id }, data: cleanCityBody(body) as never })}
            remove={({ id }) => Apis.cities.delete({ pathParams: { id } })}
            toolbarExtra={
              <>
                <OptionSelect
                  value={continent || "__all__"}
                  options={[{ value: "__all__", label: "全部大洲" }, ...continents]}
                  onChange={({ value }) => {
                    setContinent(value === "__all__" ? "" : value);
                    setCountryCode("");
                  }}
                />
                <OptionSelect
                  value={countryCode || "__all__"}
                  options={[{ value: "__all__", label: "全部国家" }, ...countrySelectOptions]}
                  onChange={({ value }) => setCountryCode(value === "__all__" ? "" : value)}
                />
              </>
            }
            columns={() => [
              textCol("code", "城市 code", { render: (r) => <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{r.code}</code> }),
              textCol("name_zh", "城市名", {
                render: (r) => (
                  <div>
                    <div className="font-medium">{r.name_zh || r.name}</div>
                    <div className="text-xs text-muted-foreground">{r.name}</div>
                  </div>
                ),
              }),
              textCol("country_name", "所属国家", { render: (r) => <span className="text-xs">{r.country_name || r.country_code || r.iso2}</span> }),
              textCol("geoname_id", "GeoNames ID", { render: (r) => <span className="font-mono text-xs text-muted-foreground">{r.geoname_id || "—"}</span> }),
              textCol("aliases", "别名", {
                render: (r) => (
                  <div className="flex max-w-56 flex-wrap gap-1">
                    {(r.aliases || []).slice(0, 4).map((a) => (
                      <Badge key={a} variant="secondary" className="font-normal">{a}</Badge>
                    ))}
                    {(r.aliases || []).length > 4 && <span className="text-xs text-muted-foreground">+{r.aliases!.length - 4}</span>}
                  </div>
                ),
              }),
              textCol("enabled", "状态", { render: (r) => (r.enabled ? <Badge>启用</Badge> : <Badge variant="outline">停用</Badge>) }),
            ]}
          />
        </CardContent>
      </Card>
    </div>
  );
}
