import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/server/governance/permissions";

export const dynamic="force-dynamic";

export async function GET(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{
  const canRead = await hasPermission({userId:session.user.id,permission:"reports.read"}) || await hasPermission({userId:session.user.id,permission:"reports.export"});
  if (!canRead) throw new Error("FORBIDDEN");
  const now=new Date();
  const from=new Date(now.getFullYear(),now.getMonth()-11,1);
  const [totalMembers,activeMembers,pendingMembers,sets,attendance,payments,meetings]=await Promise.all([
   prisma.memberProfile.count(),
   prisma.memberProfile.count({where:{status:"ACTIVE"}}),
   prisma.memberProfile.count({where:{status:"PENDING"}}),
   prisma.graduatingSet.findMany({orderBy:{graduationYear:"asc"},include:{_count:{select:{members:true}}}}),
   prisma.attendanceRecord.findMany({where:{checkedInAt:{gte:from},status:{in:["PRESENT","LATE"]}},select:{checkedInAt:true,verificationMethod:true}}),
   prisma.payment.findMany({where:{status:"VERIFIED",verifiedAt:{gte:from}},select:{category:true,amountMinor:true,verifiedAt:true}}),
   prisma.meeting.findMany({where:{startsAt:{gte:from}},orderBy:{startsAt:"desc"},take:8,include:{_count:{select:{attendance:true}}}}),
  ]);

  const monthLabels=Array.from({length:12},(_,index)=>{
   const date=new Date(now.getFullYear(),now.getMonth()-11+index,1);
   return {key:date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0"),month:date.toLocaleDateString("en-GB",{month:"short",year:"2-digit"}),attendance:0,paymentsMinor:0};
  });
  const monthMap=new Map(monthLabels.map(item=>[item.key,item]));
  for(const record of attendance){
   const key=record.checkedInAt.getFullYear()+"-"+String(record.checkedInAt.getMonth()+1).padStart(2,"0");
   const item=monthMap.get(key);if(item)item.attendance+=1;
  }
  for(const payment of payments){
   if(!payment.verifiedAt)continue;
   const key=payment.verifiedAt.getFullYear()+"-"+String(payment.verifiedAt.getMonth()+1).padStart(2,"0");
   const item=monthMap.get(key);if(item)item.paymentsMinor+=Number(payment.amountMinor);
  }
  const categoryMap=new Map<string,bigint>();
  for(const payment of payments)categoryMap.set(payment.category,(categoryMap.get(payment.category)||0n)+payment.amountMinor);
  const verifiedTotal=payments.reduce((sum,item)=>sum+item.amountMinor,0n);

  return NextResponse.json({
   metrics:{totalMembers,activeMembers,pendingMembers,attendanceRecords:attendance.length,verifiedPaymentsMinor:verifiedTotal.toString()},
   setDistribution:sets.map(set=>({year:set.graduationYear,members:set._count.members})),
   monthlyActivity:monthLabels,
   paymentsByCategory:Array.from(categoryMap.entries()).map(([category,amount])=>({category,amountMinor:amount.toString(),amount:Number(amount)})),
   recentMeetings:meetings.map(meeting=>({id:meeting.id,title:meeting.title,scope:meeting.scope,startsAt:meeting.startsAt,attendance:meeting._count.attendance})),
  });
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to view analytics."},{status:403});
  return NextResponse.json({error:"Analytics could not be generated."},{status:500});
 }
}
