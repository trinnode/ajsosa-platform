import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic="force-dynamic";

export async function GET(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const member=await prisma.memberProfile.findUnique({where:{userId:session.user.id},select:{id:true,graduatingSetId:true}});
 if(!member)return NextResponse.json({error:"Member record not found."},{status:404});
 const now=new Date();
 const [attendance,upcoming]=await Promise.all([
  prisma.attendanceRecord.findMany({
   where:{memberId:member.id},
   orderBy:{checkedInAt:"desc"},
   take:100,
   include:{meeting:{select:{id:true,title:true,description:true,scope:true,startsAt:true,endsAt:true,venue:true}},credential:{select:{publicId:true}}},
  }),
  prisma.meeting.findMany({
   where:{AND:[{OR:[{scope:"ASSOCIATION"},{scope:"SET",graduatingSetId:member.graduatingSetId}]},{OR:[{status:"SCHEDULED",startsAt:{gte:now}},{status:"OPEN",OR:[{endsAt:null},{endsAt:{gte:now}}]}]},{OR:[{attendanceClosesAt:null},{attendanceClosesAt:{gte:now}}]}]},
   orderBy:{startsAt:"asc"},take:20,
   select:{id:true,title:true,description:true,scope:true,startsAt:true,endsAt:true,attendanceOpensAt:true,attendanceClosesAt:true,venue:true,status:true},
  }),
 ]);
 return NextResponse.json({
  attendance:attendance.map(record=>({
   id:record.id,status:record.status,checkedInAt:record.checkedInAt,
   meeting:record.meeting,credentialReference:record.credential?.publicId??null,
  })),
  upcoming,
 });
}
