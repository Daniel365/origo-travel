"use client";

import { api } from "@/api/client";
import { ContentManager, type ContentField } from "@/components/contentManager";
import { t } from "@/i18n";

const fields: readonly ContentField[] = [
  { key: "code", label: "景点编码", type: "text", required: true, placeholder: "kl-twin-towers" },
  { key: "destinationCode", label: "目的地编码", type: "text", required: true, hint: "对应目的地知识库的 code" },
  { key: "regionCode", label: "区域编码", type: "text", hint: "对应目的地 regionGroups 中的 code" },
  { key: "name", label: "景点名称", type: "text", required: true },
  { key: "category", label: "类别", type: "text", placeholder: "地标 / 海岛 / 美食 / 体验" },
  { key: "summary", label: "简介", type: "textarea" },
  { key: "recommendedMin", label: "建议游玩分钟", type: "number" },
  { key: "tags", label: "标签", type: "list", hint: "逗号分隔" },
  { key: "sortOrder", label: "排序", type: "number" },
  { key: "enabled", label: "启用", type: "boolean" },
];

export default function AttractionsPage() {
  return (
    <ContentManager
      title={t("nav.attractions")}
      subtitle={t("nav.descriptions.attractions")}
      fields={fields}
      createLabel="新建景点"
      fetchList={() => api.attractions.list()}
      create={({ body }) => api.attractions.create({ body })}
      update={({ id, body }) => api.attractions.update({ id, body })}
      remove={({ id }) => api.attractions.delete({ id })}
    />
  );
}
