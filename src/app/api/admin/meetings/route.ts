import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";
import { createNotifications } from "@/server/notifications/create";

const createSchema = z.object({
  title: z.string().trim().min(4).max(140),
  description: z.string().trim().max(2000).optional(),
  scope: z.enum(["ASSOCIATION","SET","COMMITTEE","EVENT"]),
  graduatingSetId: z.string().optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime().optional(),
  attendanceOpensAt: z.string().datetime().optional(),
  attendanceClosesAt: z.string().datetime().optional(),
  venue: z.string().trim().max(180).optional(),
  countsForElection: z.boolean().default(false),
  attendanceCredentialEnabled: z.boolean().default(true),
  attendanceCredentialTitle: z.string().trim().max(100).optional(),
  attendanceCredentialSubtitle: z.string().trim().max(160).optional(),
  attendanceCredentialTheme: z.enum(["AUBERGINE","NAVY","FOREST","VIOLET"]).default("AUBERGINE"),
}).superRefine((value,ctx)=>{
  if(value.scope==="SET"&&!value.graduatingSetId)ctx.addIssue({code:"custom",path:["graduatingSetId"],message:"Choose the graduating set for a set meeting."});
  if(value.endsAt&&new Date(value.endsAt)<=new Date(value.startsAt))ctx.addIssue({code:"custom",path:["endsAt"],message:"Meeting end time must be after its start time."});
  if(value.attendanceClosesAt&&value.attendanceOpensAt&&new Date(value.attendanceClosesAt)<=new Date(value.attendanceOpensAt))ctx.addIssue({code:"custom",path:["attendanceClosesAt"],message:"Attendance close time must be after it opens."});
});

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    await requirePermission({ userId: session.user.id, permission: "meetings.manage" });
    const [meetings,sets]=await Promise.all([
      prisma.meeting.findMany({
        take:100,
        orderBy:{startsAt:"desc"},
        include:{graduatingSet:{select:{graduationYear:true}},_count:{select:{attendance:true}}},
      }),
      prisma.graduatingSet.findMany({where:{isActive:true},orderBy:{graduationYear:"desc"},select:{id:true,graduationYear:true}}),
    ]);
    return NextResponse.json({
      meetings:meetings.map(meeting=>({
        id:meeting.id,title:meeting.title,scope:meeting.scope,status:meeting.status,startsAt:meeting.startsAt,venue:meeting.venue,
        graduatingYear:meeting.graduatingSet?.graduationYear??null,attendanceCount:meeting._count.attendance,
      })),
      sets,
    });
  } catch(error) {
    if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to manage meetings."},{status:403});
    return NextResponse.json({error:"Meeting records could not be loaded."},{status:500});
  }
}

export async function POST(request:Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed=createSchema.safeParse(await request.json().catch(()=>null));
  if(!parsed.success)return NextResponse.json({error:parsed.error.issues[0]?.message||"Check the meeting details."},{status:400});
  const data=parsed.data;
  if(data.scope==="COMMITTEE"||data.scope==="EVENT")return NextResponse.json({error:"Committee and event scoped meetings are not enabled until their membership eligibility records are configured."},{status:409});
  try {
    await requirePermission({
      userId:session.user.id,
      permission:"meetings.manage",
      scopeType:data.scope,
      scopeId:data.graduatingSetId??null,
    });
    if(data.scope==="SET"){
      const set=await prisma.graduatingSet.findUnique({where:{id:data.graduatingSetId},select:{id:true}});
      if(!set)return NextResponse.json({error:"The selected graduating set does not exist."},{status:400});
    }
    const meeting=await prisma.$transaction(async tx=>{
      const created=await tx.meeting.create({
        data:{
          title:data.title,
          description:data.description,
          scope:data.scope,
          graduatingSetId:data.scope==="SET"?data.graduatingSetId:undefined,
          startsAt:new Date(data.startsAt),
          endsAt:data.endsAt?new Date(data.endsAt):null,
          attendanceOpensAt:data.attendanceOpensAt?new Date(data.attendanceOpensAt):null,
          attendanceClosesAt:data.attendanceClosesAt?new Date(data.attendanceClosesAt):null,
          venue:data.venue,
          countsForElection:data.countsForElection,
          attendanceCredentialEnabled:data.attendanceCredentialEnabled,
          attendanceCredentialTitle:data.attendanceCredentialTitle,
          attendanceCredentialSubtitle:data.attendanceCredentialSubtitle,
          attendanceCredentialTheme:data.attendanceCredentialTheme,
          status:"SCHEDULED",
          createdById:session.user.id,
        },
        select:{id:true,title:true,scope:true,status:true,startsAt:true},
      });
      await tx.auditLog.create({
        data:{
          actorId:session.user.id,
          action:"MEETING_CREATED",
          entityType:"Meeting",
          entityId:created.id,
          metadata:{scope:created.scope,title:created.title},
        },
      });
      const recipients = await tx.memberProfile.findMany({
        where: { status: "ACTIVE", ...(data.scope === "SET" ? { graduatingSetId: data.graduatingSetId ?? null } : {}) },
        select: { userId: true },
      });
      await createNotifications(tx, recipients.map(member => member.userId), {
        type: "MEETING",
        title: "Meeting scheduled: " + created.title,
        body: "A new meeting is scheduled for " + new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(created.startsAt) + (data.venue ? " at " + data.venue : "") + ".",
        href: "/portal",
        dedupeKey: "meeting:" + created.id,
      });
      return created;
    });
    return NextResponse.json({success:true,meeting},{status:201});
  } catch(error) {
    if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to create this meeting."},{status:403});
    return NextResponse.json({error:"The meeting could not be created."},{status:500});
  }
}
