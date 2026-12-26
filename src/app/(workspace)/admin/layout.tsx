import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { hasAdminWorkspaceAccess } from "@/server/governance/permissions";

export default async function AdministrationLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const allowed = await hasAdminWorkspaceAccess(session.user.id);

  if (!allowed) redirect("/portal");
  return children;
}
