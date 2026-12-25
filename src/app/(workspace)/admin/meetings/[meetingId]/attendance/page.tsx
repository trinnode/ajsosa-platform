import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/server/governance/permissions";
import AttendanceSessionPanel from "@/components/attendance/attendance-session-panel";

export default async function MeetingAttendancePage({
  params,
}: {
  params: Promise<{ meetingId: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const { meetingId } = await params;
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    include: { graduatingSet: { select: { graduationYear: true } } },
  });
  if (!meeting) notFound();

  const allowed = await hasPermission({
    userId: session.user.id,
    permission: "meetings.attendance.manage",
    scopeType: meeting.scope,
    scopeId: meeting.graduatingSetId,
  });
  if (!allowed) redirect("/portal");

  return <main className="attendance-organiser-page">
    <Link href="/admin" className="attendance-back"><ArrowLeft size={15}/> Administration overview</Link>
    <span className="workspace-kicker">MEETINGS / ATTENDANCE CONTROL</span>
    <h1>{meeting.title}</h1>
    <p className="attendance-meeting-description">{meeting.description||"Manage member check in for this association activity."}</p>
    <div className="attendance-meeting-meta"><span><CalendarDays size={15}/>{meeting.startsAt.toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"})}</span><span><MapPin size={15}/>{meeting.venue||"Venue to be confirmed"}</span><span>{meeting.scope==="SET"?"SET "+meeting.graduatingSet?.graduationYear:meeting.scope}</span></div>
    <AttendanceSessionPanel meetingId={meeting.id}/>
  </main>;
}
