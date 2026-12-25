import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function AdministrationLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const now = new Date();
  const assignment = await prisma.positionAssignment.findFirst({
    where: {
      userId: session.user.id,
      revokedAt: null,
      startsAt: { lte: now },
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
      position: {
        isActive: true,
        permissions: { some: { permission: { key: "admin.access" } } },
      },
    },
    select: { id: true },
  });

  if (!assignment) redirect("/portal");
  return children;
}
