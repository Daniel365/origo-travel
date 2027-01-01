"use client";

import { Apis } from "@/api";
import { ContentManager, type ContentField } from "@/components/contentManager";
import { t } from "@/i18n";

const fields: readonly ContentField[] = [
  { key: "code", label: "路线编码", type: "text", required: true, placeholder: "malaysia-classic-6d" },
  { key: "destinationCode", label: "目的地编码", type: "text", required: true, hint: "对应目的地知识库的 code，如 malaysia" },
  { key: "title", label: "路线标题", type: "text", required: true },
  { key: "subtitle", label: "一句话简介", type: "text" },
  { key: "days", label: "天数", type: "number", required: true },
  { key: "theme", label: "主题", type: "text", placeholder: "海岛 / 美食 / 亲子" },
  { key: "cities", label: "覆盖城市", type: "list", hint: "逗号分隔" },
  { key: "highlights", label: "亮点", type: "list", hint: "逗号分隔" },
  { key: "promptCode", label: "默认提示词编码", type: "nullableText" },
  { key: "coverUrl", label: "封面图 URL", type: "text" },
  { key: "sortOrder", label: "排序", type: "number" },
  { key: "enabled", label: "启用", type: "boolean" },
];

export default function RoutesPage() {
  return (
    <ContentManager
      title={t("nav.routes")}
      subtitle={t("nav.descriptions.routes")}
      fields={fields}
      createLabel="新建路线"
      fetchList={() => Apis.routes.list({ params: {} })}
      create={({ body }) => Apis.routes.create({ data: body as unknown as import("@/api/globals").RouteDto })}
      update={({ id, body }) => Apis.routes.update({ pathParams: { id }, data: body })}
      remove={({ id }) => Apis.routes.delete({ pathParams: { id } })}
    />
  );
}
