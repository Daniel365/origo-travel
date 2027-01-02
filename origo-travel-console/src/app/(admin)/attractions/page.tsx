"use client";

import { useMemo } from "react";
import { ExternalLink } from "lucide-react";
import { Apis } from "@/api";
import { ContentManager, type ContentField } from "@/components/contentManager";
import { CustomColumn, type Column } from "@/components/table/columns";
import { useGeoDictOptions } from "@/hooks/useGeoDictOptions";
import { t } from "@/i18n";

interface AttractionRow extends Record<string, unknown> {
  id: string;
  enabled?: boolean;
  name: string;
  ota_links?: { ctrip: string; trip: string };
}

export default function AttractionsPage() {
  const { countrySelectOptions, poiCategories } = useGeoDictOptions(["poi_category"]);

  const fields = useMemo<readonly ContentField[]>(
    () => [
      { key: "code", label: "景点编码", type: "text", required: true, placeholder: "kl-twin-towers" },
      { key: "destination_code", label: "所属国家/目的地", type: "select", required: true, options: countrySelectOptions },
      { key: "name", label: "景点名称", type: "text", required: true },
      {
        key: "category",
        label: "类别",
        type: "select",
        required: true,
        options: poiCategories,
        columnKey: "category_label",
      },
      { key: "city_code", label: "城市编码", type: "text", columnKey: "city_name", hint: "填城市标准 code（如 kuala-lumpur），或旧区域码/中文名，保存自动归一；可在左侧「城市编码」查询" },
      { key: "summary", label: "简介", type: "textarea" },
      { key: "recommended_min", label: "建议游玩分钟", type: "number" },
      { key: "tags", label: "标签", type: "list", hint: "逗号分隔" },
      { key: "opening_hours", label: "开放时间", type: "text", hint: "如 09:00-22:00 或每日开放" },
      { key: "source_url", label: "来源链接", type: "text", hint: "官网 / 维基百科等来源 URL，用于溯源" },
      { key: "lat", label: "纬度", type: "nullableNumber", placeholder: "3.1579" },
      { key: "lng", label: "经度", type: "nullableNumber", placeholder: "101.7116" },
      { key: "sort_order", label: "排序", type: "number" },
      { key: "enabled", label: "启用", type: "boolean" },
    ],
    [countrySelectOptions, poiCategories],
  );

  const extraColumns = useMemo<Column<AttractionRow>[]>(
    () => [
      new CustomColumn<AttractionRow>({
        key: "countryCity",
        labelKey: "归属（国家 / 城市）",
        render: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {[row.country_name || row.destination_code, row.city_name].filter(Boolean).join(" / ") || "—"}
          </span>
        ),
      }),
      new CustomColumn<AttractionRow>({
        key: "otaLinks",
        labelKey: "OTA 票价/预订",
        render: ({ row }) => (
          <div className="flex items-center gap-2 text-xs">
            {row.ota_links ? (
              <>
                <a
                  href={row.ota_links.ctrip}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                  title="跳转携程搜索实时票价（外部链接，不抓取页面）"
                >
                  携程
                  <ExternalLink className="size-3" />
                </a>
                <a
                  href={row.ota_links.trip}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                  title="跳转 Trip.com 搜索实时票价（外部链接，不抓取页面）"
                >
                  Trip.com
                  <ExternalLink className="size-3" />
                </a>
              </>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </div>
        ),
      }),
    ],
    [],
  );

  return (
    <ContentManager<AttractionRow>
      title={t("nav.attractions")}
      subtitle="维护景点目录：类别存字典 code，城市关联标准城市 code，展示自动带中文标签"
      fields={fields}
      extraColumns={extraColumns}
      createLabel="新建景点"
      editorPresentation="drawer"
      fetchList={() => Apis.attractions.list({ params: {} }) as unknown as Promise<AttractionRow[]>}
      create={({ body }) =>
        Apis.attractions.create({
          data: body as unknown as import("@/api/globals").AttractionDto,
        }) as unknown as Promise<AttractionRow>
      }
      update={({ id, body }) =>
        Apis.attractions.update({
          pathParams: { id },
          data: body,
        }) as unknown as Promise<AttractionRow>
      }
      remove={({ id }) => Apis.attractions.delete({ pathParams: { id } })}
    />
  );
}
