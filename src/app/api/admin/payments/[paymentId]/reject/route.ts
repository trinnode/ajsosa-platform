import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";

const schema=z.object({reason:z.string().trim().min(5).max(500)});

export async function POST(request:Request,context:{params:Promise<{paymentId:string}>}){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:"Provide a clear reason for rejecting this receipt."},{status:400});
 try{
  await requirePermission({userId:session.user.id,permission:"finance.payments.verify"});
  const {paymentId}=await context.params;
  const result=await prisma.$transaction(async tx=>{
   const payment=await tx.payment.findUnique({where:{id:paymentId},select:{id:true,status:true}});
   if(!payment)throw new Error("PAYMENT_NOT_FOUND");
   if(payment.status!=="UNDER_REVIEW")throw new Error("PAYMENT_NOT_AWAITING_REVIEW");
   const updated=await tx.payment.update({where:{id:paymentId},data:{status:"REJECTED",rejectionReason:parsed.data.reason}});
   await tx.auditLog.create({data:{actorId:session.user.id,action:"MANUAL_PAYMENT_REJECTED",entityType:"Payment",entityId:paymentId,metadata:{reason:parsed.data.reason}}});
   return {id:updated.id,status:updated.status};
  });
  return NextResponse.json({success:true,payment:result});
 }catch(error){
  const code=error instanceof Error?error.message:"PAYMENT_REJECTION_FAILED";
  if(code==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to reject payments."},{status:403});
  if(code==="PAYMENT_NOT_FOUND")return NextResponse.json({error:"Payment record not found."},{status:404});
  if(code==="PAYMENT_NOT_AWAITING_REVIEW")return NextResponse.json({error:"Only payments awaiting review can be rejected."},{status:409});
  return NextResponse.json({error:"Payment rejection failed."},{status:500});
 }
}
