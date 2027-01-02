"use client";

import { createContext, useCallback, useContext, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/i18n";

export interface ConfirmRequest {
  title: string;
  description: string;
  destructive?: boolean;
  /** 传 true 时要求填写原因，确认返回 trim 后字符串，取消/关闭返回 null（吸收 meta-tactics useConfirm） */
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  confirmText?: string;
  cancelText?: string;
}

export interface ConfirmFn {
  (request: ConfirmRequest & { requireReason: true }): Promise<string | null>;
  (request: ConfirmRequest & { requireReason?: false | undefined }): Promise<boolean>;
}

type InternalConfirmFn = (request: ConfirmRequest) => Promise<string | boolean | null>;

const ConfirmContext = createContext<InternalConfirmFn | null>(null);

interface PendingConfirm {
  request: ConfirmRequest;
  resolve: (value: string | boolean | null) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const [reason, setReason] = useState("");
  const activeRef = useRef<PendingConfirm | null>(null);

  const confirm = useCallback<InternalConfirmFn>((request) => {
    // 若上一笔尚未结束，先以取消值结算，避免 Promise 悬挂
    if (activeRef.current) {
      activeRef.current.resolve(activeRef.current.request.requireReason ? null : false);
    }
    const next: PendingConfirm = {
      request,
      resolve: () => undefined,
    };
    const promise = new Promise<string | boolean | null>((resolve) => {
      next.resolve = resolve;
    });
    activeRef.current = next;
    setReason("");
    setPending(next);
    return promise;
  }, []);

  function settle(value: string | boolean | null) {
    const current = activeRef.current;
    activeRef.current = null;
    if (current) {
      current.resolve(value);
    }
    setPending(null);
    setReason("");
  }

  const request = pending?.request ?? null;
  const reasonTrimmed = reason.trim();
  const canSubmit = request ? (request.requireReason ? reasonTrimmed.length > 0 : true) : false;

  function submitReasonForm(event: FormEvent) {
    event.preventDefault();
    if (!request || !canSubmit) {
      return;
    }
    settle(request.requireReason ? reasonTrimmed : true);
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={request !== null}
        onOpenChange={(open) => {
          if (!open) {
            settle(request?.requireReason ? null : false);
          }
        }}
        title={request?.title}
        description={request?.description}
        closable={false}
        elevated
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => settle(request?.requireReason ? null : false)}
            >
              {request?.cancelText ?? t("common.cancel")}
            </Button>
            <Button
              type={request?.requireReason ? "submit" : "button"}
              form={request?.requireReason ? "console-confirm-reason-form" : undefined}
              variant={request?.destructive ? "destructive" : "default"}
              disabled={!canSubmit}
              onClick={() => {
                if (!request?.requireReason) {
                  settle(true);
                }
              }}
            >
              {request?.confirmText ?? t("common.confirm")}
            </Button>
          </>
        }
      >
        {request?.requireReason && (
          <form id="console-confirm-reason-form" onSubmit={submitReasonForm} className="grid gap-1.5">
            <label htmlFor="console-confirm-reason" className="text-xs font-medium text-muted-foreground">
              {request.reasonLabel ?? t("common.reasonLabel")}
            </label>
            <Textarea
              id="console-confirm-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={request.reasonPlaceholder ?? t("common.reasonPlaceholder")}
              rows={3}
              required
              autoFocus
            />
            <p className="text-[11px] text-muted-foreground">{t("common.reasonHint")}</p>
          </form>
        )}
      </Modal>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const confirm = useContext(ConfirmContext);
  if (!confirm) {
    throw new Error("useConfirm must be used inside ConfirmProvider");
  }
  return confirm as ConfirmFn;
}
