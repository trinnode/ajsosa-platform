import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/redis";
import { buildEventRegistrationCsv } from "@/server/events/csv";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const { id } = await context.params;
  try {
    if (!(await enforceRateLimit({ key: "event-registration-export:" + session.user.id, limit: 20, windowSeconds: 3600 }))) {
      return NextResponse.json({ error: "Attendee export limit reached. Try again later." }, { status: 429 });
    }
  } catch {
    return NextResponse.json({ error: "Export protection is temporarily unavailable." }, { status: 503 });
  }

  try {
    const exported = await prisma.$transaction(async tx => {
      const event = await tx.associationEvent.findUnique({
        where: { id },
        select: { id: true, title: true, slug: true, audience: true, graduatingSetId: true },
      });
      if (!event) throw new Error("EVENT_NOT_FOUND");

      const scopeType = event.audience === "SET" ? "SET" : "ASSOCIATION";
      const now = new Date();
      const assignment = await tx.positionAssignment.findFirst({
        where: {
          userId: session.user.id,
          revokedAt: null,
          startsAt: { lte: now },
          AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
          OR: [
            { scopeType: "ASSOCIATION", scopeId: null },
            { scopeType, scopeId: event.audience === "SET" ? event.graduatingSetId : null },
          ],
          position: {
            isActive: true,
            permissions: { some: { permission: { key: { in: ["meetings.manage", "admin.access"] } } } },
          },
        },
        select: { id: true },
      });
      if (!assignment) throw new Error("FORBIDDEN");

      const registrations: Array<{
        id: string;
        status: string;
        registeredAt: Date;
        member: { membershipNumber: string | null; graduatingSet: { graduationYear: number }; user: { name: string } };
      }> = [];
      let cursor: string | undefined;
      for (;;) {
        const page = await tx.eventRegistration.findMany({
          where: { eventId: id },
          orderBy: [{ registeredAt: "asc" }, { id: "asc" }],
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          take: 1000,
          include: {
            member: {
              select: {
                membershipNumber: true,
                graduatingSet: { select: { graduationYear: true } },
                user: { select: { name: true } },
              },
            },
          },
        });
        registrations.push(...page);
        if (page.length < 1000) break;
        cursor = page[page.length - 1]?.id;
      }

      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "EVENT_REGISTRATIONS_EXPORTED",
          entityType: "AssociationEvent",
          entityId: id,
          metadata: {
            title: event.title,
            audience: event.audience,
            graduatingSetId: event.graduatingSetId,
            registrationCount: registrations.length,
          },
        },
      });
      return { event, registrations };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, maxWait: 10_000, timeout: 30_000 });

    const csv = buildEventRegistrationCsv(exported.registrations.map(item => ({
      name: item.member.user.name,
      membershipNumber: item.member.membershipNumber,
      graduationYear: item.member.graduatingSet.graduationYear,
      status: item.status,
      registeredAt: item.registeredAt,
    })));
    const filename = (exported.event.slug || "event").replace(/[^a-z0-9-]/gi, "-").replace(/-+/g, "-").slice(0, 80);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="' + filename + '-registrations.csv"',
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "EVENT_NOT_FOUND") return NextResponse.json({ error: "Event not found." }, { status: 404 });
    if (code === "FORBIDDEN") return NextResponse.json({ error: "You do not have permission to export this event's registrations." }, { status: 403 });
    return NextResponse.json({ error: "The attendee export could not be generated." }, { status: 500 });
  }
}
