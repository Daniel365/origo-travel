"use client";

import { useCallback, useEffect, useState } from "react";
import { Apis } from "@/api";
import { handleApiResults } from "@/api/requestUtils";
import type { CircleTypeOption } from "@/api/globals";
import { useConfirm } from "@/components/confirmProvider";
import { PageHeader } from "@/components/pageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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

type ContentStatus = CirclePost["status"] | CircleComment["status"];
type PostStatusFilter = "all" | "pending" | "active" | "rejected" | "hidden";
type RejectTarget = { kind: "post" | "comment"; id: string; label: string };

const STATUS_LABELS: Record<ContentStatus, string> = {
  active: "展示中",
  pending: "待审核",
  rejected: "已拒绝",
  hidden: "已隐藏",
};

const RISK_LABELS: Record<string, string> = {
  none: "无风险",
  low: "低风险",
  medium: "中风险",
  high: "高风险",
};

function statusBadge(status: ContentStatus) {
  if (status === "pending") {
    return (
      <Badge variant="outline" className="border-amber-500 text-amber-600">
        待审核
      </Badge>
    );
  }
  if (status === "rejected") {
    return <Badge variant="destructive">已拒绝</Badge>;
  }
  if (status === "active") {
    return <Badge variant="secondary">展示中</Badge>;
  }
  return <Badge variant="outline">已隐藏</Badge>;
}

function riskSummary(row: CirclePost | CircleComment) {
  const risk = RISK_LABELS[row.risk_level] ?? row.risk_level;
  const type = row.risk_type ? ` · ${row.risk_type}` : "";
  const hits = [...row.matched_words, ...row.matched_rules].slice(0, 4).join("、");
  const detail = hits || (row.audit_reason ? `原因：${row.audit_reason}` : "");
  return {
    text: `${risk}${type}`,
    detail,
    high: row.risk_level === "high",
    medium: row.risk_level === "medium",
  };
}

export default function CirclesPage() {
  const confirm = useConfirm();
  const [posts, setPosts] = useState<CirclePost[]>([]);
  const [comments, setComments] = useState<CircleComment[]>([]);
  const [status, setStatus] = useState<PostStatusFilter>("pending");
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [commentFilter, setCommentFilter] = useState<"all" | ContentStatus>("all");
  const [circleTypes, setCircleTypes] = useState<CircleTypeOption[]>([]);
  const [rejecting, setRejecting] = useState<RejectTarget | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const reload = useCallback(async () => {
    await handleApiResults({
      api: () =>
        Promise.all([
          Apis.circlePosts.list({ params: {} }),
          Apis.circleComments.list({ params: {} }),
        ]),
      showLoading: setLoading,
      onSuccess: (res) => {
        if (!res.data) return;
        setPosts(res.data[0]);
        setComments(res.data[1]);
      },
    });
  }, []);

  useEffect(() => {
    let active = true;
    void reload();
    void handleApiResults({
      api: () => Apis.options.list({ params: {} }),
      showErrorToast: false,
      onSuccess: (res) => {
        if (active && res.data) setCircleTypes(res.data.circle_types);
      },
    });
    return () => {
      active = false;
    };
  }, [reload]);

  const visiblePosts = posts.filter((post) => {
    if (status !== "all" && post.status !== status) return false;
    const kw = keyword.trim().toLowerCase();
    if (!kw) return true;
    return JSON.stringify(post).toLowerCase().includes(kw);
  });

  const selectedPost = posts.find((post) => post.id === selectedPostId) ?? null;
  const postComments = comments.filter((comment) => comment.post_id === selectedPostId);
  const selectedComments = postComments.filter(
    (comment) => commentFilter === "all" || comment.status === commentFilter,
  );
  const pendingComments = comments.filter((comment) => comment.status === "pending");
  const statusCounts: Record<PostStatusFilter, number> = {
    all: posts.length,
    pending: posts.filter((post) => post.status === "pending").length,
    active: posts.filter((post) => post.status === "active").length,
    rejected: posts.filter((post) => post.status === "rejected").length,
    hidden: posts.filter((post) => post.status === "hidden").length,
  };

  function typeLabel(type: string) {
    if (type === "general") return "自由发布";
    return circleTypes.find((option) => option.code === type)?.label["zh-Hans"] ?? type;
  }

  function postLabel(post: CirclePost) {
    return post.title || post.content.slice(0, 24) || "这条动态";
  }

  async function toggleStatus(post: CirclePost) {
    const next = post.status === "active" ? "hidden" : "active";
    setBusyId(post.id);
    await handleApiResults({
      api: () => Apis.circlePosts.updateStatus({ pathParams: { id: post.id }, data: { status: next } }),
      successMessage: t("common.updated"),
      showLoading: (val) => {
        if (!val) setBusyId(null);
      },
      onSuccess: () => void reload(),
    });
  }

  async function approvePost(post: CirclePost) {
    setBusyId(post.id);
    await handleApiResults({
      api: () => Apis.circlePosts.audit({ pathParams: { id: post.id }, data: { decision: "approve" } }),
      successMessage: "已通过审核",
      showLoading: (val) => {
        if (!val) setBusyId(null);
      },
      onSuccess: () => void reload(),
    });
  }

  async function approveComment(comment: CircleComment) {
    setBusyId(comment.id);
    await handleApiResults({
      api: () => Apis.circleComments.audit({ pathParams: { id: comment.id }, data: { decision: "approve" } }),
      successMessage: "评论已通过审核",
      showLoading: (val) => {
        if (!val) setBusyId(null);
      },
      onSuccess: () => void reload(),
    });
  }

  async function submitReject() {
    if (!rejecting) return;
    const target = rejecting;
    const reason = rejectReason.trim() || undefined;
    setBusyId(target.id);
    await handleApiResults({
      api: async () => {
        if (target.kind === "post") {
          return Apis.circlePosts.audit({ pathParams: { id: target.id }, data: { decision: "reject", reason } });
        }
        return Apis.circleComments.audit({ pathParams: { id: target.id }, data: { decision: "reject", reason } });
      },
      successMessage: "已拒绝该内容",
      showLoading: (val) => {
        if (!val) setBusyId(null);
      },
      onSuccess: () => {
        setRejecting(null);
        setRejectReason("");
        void reload();
      },
    });
  }

  async function removePost(post: CirclePost) {
    const ok = await confirm({
      title: t("common.delete"),
      description: `确定删除「${postLabel(post)}」吗？`,
    });
    if (!ok) return;
    setBusyId(post.id);
    await handleApiResults({
      api: () => Apis.circlePosts.delete({ pathParams: { id: post.id } }),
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
      api: () => Apis.circleComments.delete({ pathParams: { id: comment.id } }),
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
      render: ({ row }) => <Badge variant="outline">{typeLabel(row.type)}</Badge>,
    }),
    new TextColumn<CirclePost>({
      key: "title",
      labelKey: "内容",
      get: (row) => row.title || row.content,
    }),
    new CustomColumn<CirclePost>({
      key: "status",
      labelKey: "状态",
      render: ({ row }) => statusBadge(row.status),
    }),
    new CustomColumn<CirclePost>({
      key: "risk",
      labelKey: "风险",
      render: ({ row }) => {
        const risk = riskSummary(row);
        return (
          <div className="max-w-[220px] space-y-1">
            <Badge variant={risk.high ? "destructive" : risk.medium ? "outline" : "secondary"}>
              {risk.text}
            </Badge>
            {risk.detail && (
              <p className="truncate text-[11px] text-muted-foreground" title={risk.detail}>
                {risk.detail}
              </p>
            )}
          </div>
        );
      },
    }),
    new NumberColumn<CirclePost>({
      key: "commentCount",
      labelKey: "评论",
      get: (row) => row.comment_count,
    }),
    new DateTimeColumn<CirclePost>({
      key: "createdAt",
      labelKey: "发布时间",
      get: (row) => row.created_at,
    }),
    new CustomColumn<CirclePost>({
      key: "actions",
      labelKey: t("common.actions"),
      render: ({ row }) => (
        <div className="flex flex-wrap items-center gap-1">
          {row.status === "pending" ? (
            <>
              <Button variant="default" size="xs" disabled={busyId === row.id} onClick={() => void approvePost(row)}>
                通过
              </Button>
              <Button
                variant="ghost"
                size="xs"
                className="text-destructive"
                disabled={busyId === row.id}
                onClick={() => {
                  setRejectReason("");
                  setRejecting({ kind: "post", id: row.id, label: postLabel(row) });
                }}
              >
                拒绝
              </Button>
            </>
          ) : (
            <Button variant="ghost" size="xs" disabled={busyId === row.id} onClick={() => void toggleStatus(row)}>
              {row.status === "active" ? "隐藏" : "恢复"}
            </Button>
          )}
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              setCommentFilter("all");
              setSelectedPostId(row.id);
            }}
          >
            评论（{row.comment_count}）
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
        {(["all", "pending", "active", "rejected", "hidden"] as const).map((value) => (
          <Button
            key={value}
            size="xs"
            variant={status === value ? "default" : "outline"}
            onClick={() => setStatus(value)}
          >
            {value === "all" ? "全部" : STATUS_LABELS[value]}（{statusCounts[value]}）
          </Button>
        ))}
        <div className="ml-auto w-full max-w-xs">
          <SearchBar placeholderKey="common.search" onSearch={({ keyword: value }) => setKeyword(value)} />
        </div>
      </div>

      {pendingComments.length > 0 && (
        <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
          <div className="text-sm font-medium">待审核评论（{pendingComments.length}）</div>
          <div className="space-y-2">
            {pendingComments.map((comment) => {
              const risk = riskSummary(comment);
              const post = posts.find((item) => item.id === comment.post_id);
              return (
                <div key={comment.id} className="flex flex-wrap items-start justify-between gap-3 border-b py-2 text-xs last:border-b-0">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div>
                      <span className="font-medium">{comment.author?.nickname ?? "Traveler"}：</span>
                      <span>{comment.content}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <Badge variant={risk.high ? "destructive" : "outline"}>{risk.text}</Badge>
                      {post && <span>所属动态：{postLabel(post)}</span>}
                      {risk.detail && <span title={risk.detail}>{risk.detail}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="default" size="xs" disabled={busyId === comment.id} onClick={() => void approveComment(comment)}>
                      通过
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      className="text-destructive"
                      disabled={busyId === comment.id}
                      onClick={() => {
                        setRejectReason("");
                        setRejecting({
                          kind: "comment",
                          id: comment.id,
                          label: `${comment.author?.nickname ?? "Traveler"}：${comment.content.slice(0, 24)}`,
                        });
                      }}
                    >
                      拒绝
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <DataTable columns={columns} rows={visiblePosts} rowKey={(row) => row.id} loading={loading} />

      <Drawer
        open={selectedPost !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedPostId(null);
        }}
        size="lg"
        title={selectedPost ? `评论 · ${postLabel(selectedPost)}` : "评论"}
        description={
          selectedPost
            ? `共 ${postComments.length} 条评论（动态当前显示 ${selectedPost.comment_count} 条）· 支持审核、隐藏与删除`
            : undefined
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {(
            [
              { value: "all", label: `全部（${postComments.length}）` },
              { value: "pending", label: `待审核（${postComments.filter((c) => c.status === "pending").length}）` },
              { value: "active", label: `展示中（${postComments.filter((c) => c.status === "active").length}）` },
              { value: "rejected", label: `已拒绝（${postComments.filter((c) => c.status === "rejected").length}）` },
              { value: "hidden", label: `已隐藏（${postComments.filter((c) => c.status === "hidden").length}）` },
            ] as const
          ).map((item) => (
            <Button
              key={item.value}
              size="xs"
              variant={commentFilter === item.value ? "default" : "outline"}
              onClick={() => setCommentFilter(item.value)}
            >
              {item.label}
            </Button>
          ))}
        </div>

        {selectedComments.length === 0 ? (
          <div className="rounded-lg border border-dashed py-12 text-center text-xs text-muted-foreground">
            暂无符合条件的评论
          </div>
        ) : (
          <div className="space-y-2">
            {selectedComments.map((comment) => {
              const risk = riskSummary(comment);
              return (
                <div
                  key={comment.id}
                  className="flex flex-col gap-2 rounded-lg border bg-card px-3.5 py-3 text-xs sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">{comment.author?.nickname ?? "Traveler"}</span>
                      {statusBadge(comment.status)}
                    </div>
                    <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-foreground">
                      {comment.content}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      {(comment.status !== "active" || comment.risk_level !== "none") && (
                        <Badge variant={risk.high ? "destructive" : "outline"}>{risk.text}</Badge>
                      )}
                      {risk.detail && <span title={risk.detail}>{risk.detail}</span>}
                      {comment.review_method === "manual" && <span>人工审核</span>}
                      <span>{new Date(comment.created_at).toLocaleString("zh-CN", { hour12: false })}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {comment.status === "pending" && (
                      <>
                        <Button variant="default" size="xs" disabled={busyId === comment.id} onClick={() => void approveComment(comment)}>
                          通过
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          className="text-destructive"
                          disabled={busyId === comment.id}
                          onClick={() => {
                            setRejectReason("");
                            setRejecting({
                              kind: "comment",
                              id: comment.id,
                              label: `${comment.author?.nickname ?? "Traveler"}：${comment.content.slice(0, 24)}`,
                            });
                          }}
                        >
                          拒绝
                        </Button>
                      </>
                    )}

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
                </div>
              );
            })}
          </div>
        )}
      </Drawer>

      <Modal
        open={!!rejecting}
        onOpenChange={(open) => {
          if (!open && !busyId) {
            setRejecting(null);
            setRejectReason("");
          }
        }}
        title={rejecting?.kind === "comment" ? "拒绝评论" : "拒绝动态"}
        description={rejecting ? `「${rejecting.label}」拒绝后不会在前台展示，原因会记录到审核记录中。` : undefined}
        elevated
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={!!busyId}
              onClick={() => {
                setRejecting(null);
                setRejectReason("");
              }}
            >
              {t("common.cancel")}
            </Button>
            <Button type="button" variant="destructive" disabled={!!busyId} onClick={() => void submitReject()}>
              确认拒绝
            </Button>
          </>
        }
      >
        <div className="grid gap-1.5">
          <Label htmlFor="circle-reject-reason">拒绝原因（可选，最多 64 字）</Label>
          <Textarea
            id="circle-reject-reason"
            value={rejectReason}
            maxLength={64}
            placeholder="例如：包含联系方式 / 不适宜内容 / 人工复核不通过"
            onChange={(event) => setRejectReason(event.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
}
