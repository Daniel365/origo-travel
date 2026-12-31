"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/api/client";
import { handleApiResults } from "@/api/requestUtils";
import type { CircleTypeOption } from "@/api/globals";
import { useConfirm } from "@/components/confirmProvider";
import { PageHeader } from "@/components/pageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  CustomColumn,
  DateTimeColumn,
  NumberColumn,
  TextColumn,
  type Column,
} from "@/components/table/columns";
import { DataTable } from "@/components/table/dataTable";
import { SearchBar } from "@/components/table/searchBar";
import { t } from "@/i18n";
import type { CircleComment, CirclePost } from "@/types/content";

export default function CirclesPage() {
  const confirm = useConfirm();
  const [posts, setPosts] = useState<CirclePost[]>([]);
  const [comments, setComments] = useState<CircleComment[]>([]);
  const [status, setStatus] = useState<"all" | "active" | "hidden">("all");
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [circleTypes, setCircleTypes] = useState<CircleTypeOption[]>([]);

  const reload = useCallback(async () => {
    await handleApiResults({
      api: () =>
        Promise.all([
          api.circlePosts.list({ status: status === "all" ? undefined : status }),
          api.circleComments.list(),
        ]),
      showLoading: setLoading,
      onSuccess: (res) => {
        if (!res.data) return;
        setPosts(res.data[0]);
        setComments(res.data[1]);
      },
    });
  }, [status]);

  useEffect(() => {
    let active = true;
    void reload();
    void handleApiResults({
      api: () => api.options.list(),
      showErrorToast: false,
      onSuccess: (res) => {
        if (active && res.data) setCircleTypes(res.data.circleTypes);
      },
    });
    return () => {
      active = false;
    };
  }, [reload]);

  const visiblePosts = posts.filter((post) => {
    const kw = keyword.trim().toLowerCase();
    if (!kw) return true;
    return JSON.stringify(post).toLowerCase().includes(kw);
  });

  const selectedPost = posts.find((post) => post.id === selectedPostId) ?? null;
  const selectedComments = comments.filter((comment) => comment.postId === selectedPostId);

  async function toggleStatus(post: CirclePost) {
    const next = post.status === "active" ? "hidden" : "active";
    setBusyId(post.id);
    await handleApiResults({
      api: () => api.circlePosts.updateStatus({ id: post.id, status: next }),
      successMessage: t("common.updated"),
      showLoading: (val) => {
        if (!val) setBusyId(null);
      },
      onSuccess: () => void reload(),
    });
  }

  async function removePost(post: CirclePost) {
    const ok = await confirm({
      title: t("common.delete"),
      description: `确定删除「${post.title || post.content.slice(0, 24) || "这条动态"}」吗？`,
    });
    if (!ok) return;
    setBusyId(post.id);
    await handleApiResults({
      api: () => api.circlePosts.delete({ id: post.id }),
      successMessage: t("common.deleted"),
      showLoading: (val) => {
        if (!val) setBusyId(null);
      },
      onSuccess: () => {
        if (selectedPostId === post.id) setSelectedPostId(null);
        void reload();
      },
    });
  }

  async function removeComment(comment: CircleComment) {
    const ok = await confirm({
      title: t("common.delete"),
      description: "确定删除这条评论吗？",
    });
    if (!ok) return;
    setBusyId(comment.id);
    await handleApiResults({
      api: () => api.circleComments.delete({ id: comment.id }),
      successMessage: t("common.deleted"),
      showLoading: (val) => {
        if (!val) setBusyId(null);
      },
      onSuccess: () => void reload(),
    });
  }

  const columns = [
    new TextColumn<CirclePost>({
      key: "author",
      labelKey: "作者",
      get: (row) => row.author?.nickname ?? "Traveler",
    }),
    new CustomColumn<CirclePost>({
      key: "type",
      labelKey: "类型",
      render: ({ row }) => (
        <Badge variant="outline">
          {circleTypes.find((option) => option.code === row.type)?.label["zh-Hans"] ?? row.type}
        </Badge>
      ),
    }),
    new TextColumn<CirclePost>({
      key: "title",
      labelKey: "内容",
      get: (row) => row.title || row.content,
    }),
    new CustomColumn<CirclePost>({
      key: "status",
      labelKey: "状态",
      render: ({ row }) => (
        <Badge variant={row.status === "active" ? "secondary" : "destructive"}>
          {row.status === "active" ? "展示中" : "已隐藏"}
        </Badge>
      ),
    }),
    new NumberColumn<CirclePost>({
      key: "commentCount",
      labelKey: "评论",
      get: (row) => row.commentCount,
    }),
    new DateTimeColumn<CirclePost>({
      key: "createdAt",
      labelKey: "发布时间",
      get: (row) => row.createdAt,
    }),
    new CustomColumn<CirclePost>({
      key: "actions",
      labelKey: t("common.actions"),
      render: ({ row }) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="xs" onClick={() => setSelectedPostId(row.id)}>
            评论
          </Button>
          <Button variant="ghost" size="xs" disabled={busyId === row.id} onClick={() => void toggleStatus(row)}>
            {row.status === "active" ? "隐藏" : "恢复"}
          </Button>
          <Button
            variant="ghost"
            size="xs"
            className="text-destructive"
            disabled={busyId === row.id}
            onClick={() => void removePost(row)}
          >
            {t("common.delete")}
          </Button>
        </div>
      ),
    }),
  ] satisfies Column<CirclePost>[];

  return (
    <div className="space-y-3">
      <PageHeader title={t("nav.circles")} subtitle={t("nav.descriptions.circles")} />
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "active", "hidden"] as const).map((value) => (
          <Button
            key={value}
            size="xs"
            variant={status === value ? "default" : "outline"}
            onClick={() => setStatus(value)}
          >
            {value === "all" ? "全部" : value === "active" ? "展示中" : "已隐藏"}
          </Button>
        ))}
        <div className="ml-auto w-full max-w-xs">
          <SearchBar placeholderKey="common.search" onSearch={({ keyword: value }) => setKeyword(value)} />
        </div>
      </div>
      <DataTable columns={columns} rows={visiblePosts} rowKey={(row) => row.id} loading={loading} />

      {selectedPost && (
        <div className="rounded-lg border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium">
              「{selectedPost.title || selectedPost.content.slice(0, 40)}」的评论（{selectedComments.length}）
            </div>
            <Button variant="ghost" size="xs" onClick={() => setSelectedPostId(null)}>
              关闭
            </Button>
          </div>
          {selectedComments.length === 0 ? (
            <p className="text-xs text-muted-foreground">暂无评论</p>
          ) : (
            <div className="space-y-2">
              {selectedComments.map((comment) => (
                <div key={comment.id} className="flex items-center justify-between gap-3 border-b py-2 text-xs">
                  <div>
                    <span className="font-medium">{comment.author?.nickname ?? "Traveler"}：</span>
                    <span>{comment.content}</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="xs"
                    className="text-destructive"
                    disabled={busyId === comment.id}
                    onClick={() => void removeComment(comment)}
                  >
                    {t("common.delete")}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
