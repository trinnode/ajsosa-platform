import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic="force-dynamic";

export async function GET(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const member=await prisma.memberProfile.findUnique({where:{userId:session.user.id},select:{id:true,status:true,graduatingSetId:true}});
 if(!member||member.status!=="ACTIVE")return NextResponse.json({error:"An active membership is required to view set information."},{status:403});
 const set=await prisma.graduatingSet.findUnique({
  where:{id:member.graduatingSetId},
  include:{
   _count:{select:{members:{where:{status:"ACTIVE"}}}},
   meetings:{where:{OR:[{status:"SCHEDULED",startsAt:{gte:new Date()}},{status:"OPEN",OR:[{endsAt:null},{endsAt:{gte:new Date()}}]}]},orderBy:{startsAt:"asc"},take:10,select:{id:true,title:true,startsAt:true,venue:true,status:true}},
   members:{
    where:{status:"ACTIVE",directoryVisible:true},
    orderBy:{user:{name:"asc"}},
    take:100,
    include:{user:{select:{name:true,email:true}}},
   },
  },
 });
 if(!set)return NextResponse.json({error:"Graduating set not found."},{status:404});
 return NextResponse.json({
  set:{id:set.id,name:set.name,graduationYear:set.graduationYear,activeMemberCount:set._count.members,upcomingMeetings:set.meetings},
  members:set.members.map(item=>({
   id:item.id,name:item.user.name,
   email:item.directoryEmailVisible?item.user.email:null,
   phone:item.directoryPhoneVisible?item.phone:null,
  })),
 });
}
