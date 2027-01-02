"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Apis } from "@/api";
import { ApiError } from "@/api/apiError";
import { authEvents } from "@/api/authEvents";
import { ErrorNotice } from "@/components/business/errorNotice";
import { t } from "@/i18n";
import type { AdminProfile } from "@/types/console";

const AuthContext = createContext<AdminProfile | null>(null);
const AuthActionsContext = createContext<((next: AdminProfile) => void) | null>(null);

type Phase = "checking" | "authed" | "failed";

export function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [phase, setPhase] = useState<Phase>("checking");
  const [failure, setFailure] = useState<unknown>(null);

  useEffect(() => {
    function toLogin() {
      const next = encodeURIComponent(`${window.location.pathname}${window.location.search}`);
      router.replace(`/login?next=${next}`);
    }
    const unsubscribe = authEvents.subscribe({ listener: toLogin });
    Apis.consoleAuth
      .me()
      .then((me) => {
        setProfile(me);
        setPhase("authed");
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.unauthorized) {
          toLogin();
          return;
        }
        setFailure(error);
        setPhase("failed");
      });
    return unsubscribe;
  }, [router]);

  if (phase === "failed") {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-muted/20 p-6">
        <div className="w-full max-w-md">
          <ErrorNotice
            error={failure}
            onRetry={() => window.location.reload()}
            title={t("auth.loginErrorTitle")}
          />
        </div>
      </div>
    );
  }
  if (phase === "checking" || !profile) {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" />
        {t("auth.checking")}
      </div>
    );
  }
  return (
    <AuthContext.Provider value={profile}>
      <AuthActionsContext.Provider value={setProfile}>{children}</AuthActionsContext.Provider>
    </AuthContext.Provider>
  );
}

export function useProfile(): AdminProfile {
  const profile = useContext(AuthContext);
  if (!profile) {
    throw new Error("useProfile must be used inside AuthGuard");
  }
  return profile;
}

export function useProfileActions(): (next: AdminProfile) => void {
  const actions = useContext(AuthActionsContext);
  if (!actions) {
    throw new Error("useProfileActions must be used inside AuthGuard");
  }
  return actions;
}
