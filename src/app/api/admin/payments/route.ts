import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireAnyPermission } from "@/server/governance/permissions";

export const dynamic="force-dynamic";

export async function GET(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{
  await requireAnyPermission({userId:session.user.id,permissions:["finance.read","finance.manage","finance.payments.verify"]});
  const payments=await prisma.payment.findMany({
   where:{status:{in:["PENDING","UNDER_REVIEW","VERIFIED","REJECTED","FAILED"]}},
   take:100,orderBy:{submittedAt:"desc"},
   include:{
    member:{include:{user:{select:{name:true,email:true}},graduatingSet:{select:{graduationYear:true}}}},
    allocations:{include:{obligation:{select:{category:true,periodLabel:true}}}},
   },
  });
  return NextResponse.json({payments:payments.map(payment=>({
   id:payment.id,memberName:payment.member.user.name,email:payment.member.user.email,
   membershipNumber:payment.member.membershipNumber,graduationYear:payment.member.graduatingSet.graduationYear,
   amountMinor:payment.amountMinor.toString(),currency:payment.currency,category:payment.category,
   status:payment.status,method:payment.method,provider:payment.provider,submittedAt:payment.submittedAt,
   receiptAvailable:Boolean(payment.receiptObjectKey),
   allocations:payment.allocations.map(row=>({category:row.obligation.category,period:row.obligation.periodLabel,amountMinor:row.amountMinor.toString()})),
  }))});
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to view financial records."},{status:403});
  return NextResponse.json({error:"Payment records could not be loaded."},{status:500});
 }
}
