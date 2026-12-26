import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { hasAnyPermission } from "@/server/governance/permissions";

export default async function AdministrationLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const allowed = await hasAnyPermission({
    userId: session.user.id,
    permissions: ["admin.access", "members.read", "members.manage", "meetings.manage", "meetings.attendance.manage", "finance.read", "finance.manage", "dues.manage", "finance.payments.verify", "finance.withdrawals.manage", "finance.withdrawals.approve", "elections.manage", "announcements.manage", "reports.read", "reports.export", "governance.manage", "credentials.manage", "sets.manage"],
  });

  if (!allowed) redirect("/portal");
  return children;
}
