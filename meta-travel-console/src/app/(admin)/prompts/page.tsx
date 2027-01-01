"use client";

import { Apis } from "@/api";
import { ContentManager, type ContentField } from "@/components/contentManager";
import { t } from "@/i18n";

const fields: readonly ContentField[] = [
  { key: "code", label: "提示词编码", type: "text", required: true, placeholder: "malaysia-family" },
  { key: "title", label: "展示标题", type: "text", required: true },
  { key: "content", label: "提示词内容", type: "textarea", required: true },
  { key: "destinationCode", label: "关联目的地", type: "nullableText", hint: "留空表示通用" },
  { key: "routeCode", label: "关联路线编码", type: "nullableText" },
  { key: "tag", label: "标签", type: "text" },
  { key: "sortOrder", label: "排序", type: "number" },
  { key: "enabled", label: "启用", type: "boolean" },
];

export default function PromptsPage() {
  return (
    <ContentManager
      title={t("nav.prompts")}
      subtitle={t("nav.descriptions.prompts")}
      fields={fields}
      createLabel="新建提示词"
      fetchList={() => Apis.prompts.list({ params: {} })}
      create={({ body }) => Apis.prompts.create({ data: body as unknown as import("@/api/globals").PromptDto })}
      update={({ id, body }) => Apis.prompts.update({ pathParams: { id }, data: body })}
      remove={({ id }) => Apis.prompts.delete({ pathParams: { id } })}
    />
  );
}
