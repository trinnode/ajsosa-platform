import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic="force-dynamic";

export async function GET(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const member=await prisma.memberProfile.findUnique({where:{userId:session.user.id},select:{id:true}});
 if(!member)return NextResponse.json({error:"Complete your membership application first."},{status:404});

 const [obligations,payments,destinations]=await Promise.all([
  prisma.duesObligation.findMany({
   where:{memberId:member.id},orderBy:{dueAt:"asc"},
   include:{allocations:{where:{payment:{status:{notIn:["REJECTED","FAILED","REFUNDED"]}}},select:{amountMinor:true}}},
  }),
  prisma.payment.findMany({
   where:{memberId:member.id},take:30,orderBy:{submittedAt:"desc"},
   select:{id:true,amountMinor:true,currency:true,category:true,status:true,method:true,submittedAt:true},
  }),
  prisma.bankTransferDestination.findMany({
   where:{isActive:true},orderBy:{createdAt:"asc"},
   select:{id:true,name:true,bankName:true,accountName:true,accountNumber:true,currency:true,instructions:true},
  }),
 ]);
 return NextResponse.json({
  onlinePaymentAvailable: Boolean(process.env.PAYSTACK_SECRET_KEY),
  obligations:obligations.map(item=>{
   const allocated=item.allocations.reduce((sum,row)=>sum+row.amountMinor,0n);
   const remaining=item.amountMinor>allocated?item.amountMinor-allocated:0n;
   return {id:item.id,category:item.category,periodLabel:item.periodLabel,amountMinor:item.amountMinor.toString(),allocatedMinor:allocated.toString(),remainingMinor:remaining.toString(),currency:item.currency,dueAt:item.dueAt};
  }),
  payments:payments.map(payment=>({...payment,amountMinor:payment.amountMinor.toString()})),
  destinations,
 });
}
