import { AuthGuard } from "@/components/layout/authGuard";
import { AdminShell } from "@/components/layout/adminShell";
import { ConfirmProvider } from "@/components/confirmProvider";

export default function AdminLayout({ children }: LayoutProps<"/">) {
  return (
    <AuthGuard>
      <ConfirmProvider>
        <AdminShell>{children}</AdminShell>
      </ConfirmProvider>
    </AuthGuard>
  );
}
