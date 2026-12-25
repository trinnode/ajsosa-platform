import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/server/governance/permissions";

export default async function AdministrationLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const allowed = await hasPermission({
    userId: session.user.id,
    permission: "admin.access",
    scopeType: "ASSOCIATION",
  });

  if (!allowed) redirect("/portal");
  return children;
}
