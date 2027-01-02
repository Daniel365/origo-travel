"use client";

import Link from "next/link";
import { LockKeyhole, ShieldAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { t, tEnum } from "@/i18n";
import type { PageAccess } from "@/lib/permissions";
import { useProfile } from "@/components/layout/authGuard";

export function formatRoleLabel(role: string): string {
  const text = tEnum({ name: "consoleRole", value: role });
  return text.startsWith("enums.") ? role : text;
}

interface PageAccessNoticeProps {
  access: PageAccess;
  pageTitle: string;
  requirement?: string;
  className?: string;
}

export function PageAccessNotice({ access, pageTitle, requirement, className }: PageAccessNoticeProps) {
  const profile = useProfile();
  if (access === "write") {
    return null;
  }

  if (access === "denied") {
    return (
      <Alert variant="destructive" className={cn("items-center py-6", className)}>
        <ShieldAlert />
        <AlertTitle className="text-base">{t("common.noAccessTitle")}</AlertTitle>
        <AlertDescription className="text-sm text-destructive/85">
          {t("permissions.deniedDescription", {
            role: formatRoleLabel(profile.role),
            title: pageTitle,
            requirement: requirement ?? tEnum({ name: "consoleRole", value: "admin" }),
          })}
        </AlertDescription>
        <div className="col-start-2 mt-2">
          <Link href="/" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "bg-background")}>
            {t("common.backToDashboard")}
          </Link>
        </div>
      </Alert>
    );
  }

  return (
    <Alert variant="warning" className={className}>
      <LockKeyhole />
      <AlertTitle>{t("common.readOnlyTitle")}</AlertTitle>
      <AlertDescription>
        {t("permissions.readOnlyDescription", {
          role: formatRoleLabel(profile.role),
          title: pageTitle,
        })}
      </AlertDescription>
    </Alert>
  );
}
