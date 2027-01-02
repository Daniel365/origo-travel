"use client";

import { useMemo } from "react";
import { Apis } from "@/api";
import { ContentManager, type ContentField } from "@/components/contentManager";
import { CustomColumn, type Column } from "@/components/table/columns";
import { useGeoDictOptions } from "@/hooks/useGeoDictOptions";
import { t } from "@/i18n";

interface RouteRow extends Record<string, unknown> {
  id: string;
  enabled?: boolean;
}

export default function RoutesPage() {
  const { countrySelectOptions, themes } = useGeoDictOptions(["destination_category"]);

  const fields = useMemo<readonly ContentField[]>(
    () => [
      { key: "code", label: "路线编码", type: "text", required: true, placeholder: "malaysia-classic-6d" },
      { key: "destination_code", label: "所属国家/目的地", type: "select", required: true, options: countrySelectOptions },
      { key: "title", label: "路线标题", type: "text", required: true },
      { key: "theme", label: "主题", type: "select", required: true, options: themes, columnKey: "theme_label" },
      { key: "days", label: "天数", type: "number", required: true },
      { key: "subtitle", label: "一句话简介", type: "text" },
      { key: "city_codes", label: "城市编码列表", type: "list", hint: "标准城市 code，逗号分隔（如 kuala-lumpur, penang）；支持中文名/别名，保存自动归一为 city_codes" },
      { key: "highlights", label: "亮点", type: "list", hint: "逗号分隔" },
      { key: "prompt_code", label: "默认提示词编码", type: "nullableText" },
      { key: "cover_url", label: "封面图 URL", type: "text" },
      { key: "sort_order", label: "排序", type: "number" },
      { key: "enabled", label: "启用", type: "boolean" },
    ],
    [countrySelectOptions, themes],
  );

  const extraColumns = useMemo<Column<RouteRow>[]>(
    () => [
      new CustomColumn<RouteRow>({
        key: "citiesView",
        labelKey: "覆盖城市",
        render: ({ row }) => {
          const labels = Array.isArray(row.city_labels) && row.city_labels.length ? (row.city_labels as string[]) : null;
          const fallback = Array.isArray(row.cities) ? (row.cities as string[]) : [];
          const codes = Array.isArray(row.city_codes) ? (row.city_codes as string[]) : [];
          const text = (labels || fallback.length ? (labels || fallback) : codes).join("、");
          return <span className="text-xs text-muted-foreground">{text || "—"}</span>;
        },
      }),
    ],
    [],
  );

  return (
    <ContentManager<RouteRow>
      title={t("nav.routes")}
      subtitle="维护推荐路线：主题取自「目的地主题」字典 code，城市统一存 city_codes"
      fields={fields}
      extraColumns={extraColumns}
      createLabel="新建路线"
      editorPresentation="drawer"
      fetchList={() => Apis.routes.list({ params: {} }) as unknown as Promise<RouteRow[]>}
      create={({ body }) =>
        Apis.routes.create({ data: body as unknown as import("@/api/globals").RouteDto }) as unknown as Promise<RouteRow>
      }
      update={({ id, body }) => Apis.routes.update({ pathParams: { id }, data: body }) as unknown as Promise<RouteRow>}
      remove={({ id }) => Apis.routes.delete({ pathParams: { id } })}
    />
  );
}
