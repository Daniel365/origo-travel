import { AuthGuard } from "@/components/layout/authGuard";
import { Sidebar } from "@/components/layout/sidebar";
import { ConfirmProvider } from "@/components/confirmProvider";

export default function AdminLayout({ children }: LayoutProps<"/">) {
  return (
    <AuthGuard>
      <ConfirmProvider>
        <div className="flex h-dvh overflow-hidden">
          <Sidebar />
          <main className="min-w-0 flex-1 overflow-y-auto bg-muted/20 p-4 md:p-6">{children}</main>
        </div>
      </ConfirmProvider>
    </AuthGuard>
  );
}
