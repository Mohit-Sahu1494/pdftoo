import { redirect } from "next/navigation";
import { getOrInitSettings } from "@/db/seed";
import { getAdminSession } from "@/lib/admin-auth";
import { AdminShell } from "@/components/AdminShell";
import { AdminSettingsClient } from "@/components/AdminSettingsClient";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin/login");
  }

  const cfg = await getOrInitSettings();

  return (
    <AdminShell email={session.email}>
      <AdminSettingsClient
        initialSettings={{
          bwRatePaise: cfg.bwRatePaise,
          colorRatePaise: cfg.colorRatePaise,
          maxFileMb: cfg.maxFileMb,
          costPerPagePaise: cfg.costPerPagePaise,
        }}
      />
    </AdminShell>
  );
}
