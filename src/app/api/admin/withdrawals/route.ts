import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { expirePendingWithdrawalApprovals } from "@/server/governance/expire-approvals";
import { requirePermission } from "@/server/governance/permissions";

const schema=z.object({
 amountMinor:z.number().int().positive().max(1_000_000_000_000),
 bankName:z.string().trim().min(2).max(100),
 bankCode:z.string().trim().regex(/^[0-9]{3,8}$/),
 accountName:z.string().trim().min(2).max(120),
 accountNumber:z.string().trim().regex(/^[0-9]{10,20}$/),
 purpose:z.string().trim().min(8).max(500),
});

export async function GET(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{
  await requirePermission({userId:session.user.id,permission:"finance.withdrawals.manage"});
  await expirePendingWithdrawalApprovals();
  const withdrawals=await prisma.withdrawalRequest.findMany({
   take:100,orderBy:{createdAt:"desc"},
   include:{approvalRequest:{include:{policy:true,decisions:{include:{approver:{select:{name:true}}}}}}},
  });
  return NextResponse.json({withdrawals:withdrawals.map(item=>({
   id:item.id,amountMinor:item.amountMinor.toString(),currency:item.currency,bankName:item.bankName,
   accountName:item.accountName,accountNumber:item.accountNumber,purpose:item.purpose,status:item.status,
   createdAt:item.createdAt,requiredApprovals:item.approvalRequest.policy.requiredApprovals,
   approvals:item.approvalRequest.decisions.filter(decision=>decision.decision==="APPROVE").length,
   decisions:item.approvalRequest.decisions.map(decision=>({name:decision.approver.name,decision:decision.decision,note:decision.note,decidedAt:decision.decidedAt})),
  }))});
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to manage withdrawals."},{status:403});
  return NextResponse.json({error:"Withdrawal records could not be loaded."},{status:500});
 }
}

export async function POST(request:Request){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:parsed.error.issues[0]?.message||"Check the withdrawal details."},{status:400});
 try{
  await requirePermission({userId:session.user.id,permission:"finance.withdrawals.manage"});
  const data=parsed.data;
  const policy=await prisma.approvalPolicy.findFirst({
   where:{actionKey:"WITHDRAWAL",scope:"ASSOCIATION",isActive:true},
   orderBy:{version:"desc"},
  });
  if(!policy)return NextResponse.json({error:"No active withdrawal approval policy is configured."},{status:409});
  const amount=BigInt(data.amountMinor);
  if(policy.minimumAmountMinor&&amount<policy.minimumAmountMinor)return NextResponse.json({error:"The amount is below the configured withdrawal minimum."},{status:400});
  if(policy.maximumAmountMinor&&amount>policy.maximumAmountMinor)return NextResponse.json({error:"The amount exceeds the configured withdrawal limit."},{status:400});

  const created=await prisma.$transaction(async tx=>{
   const approval=await tx.approvalRequest.create({
    data:{
     policyId:policy.id,actionKey:"WITHDRAWAL",entityType:"WithdrawalRequest",entityId:"pending",
     amountMinor:amount,currency:"NGN",initiatedById:session.user.id,
     payload:{purpose:data.purpose,bankName:data.bankName},
     expiresAt:new Date(Date.now()+7*24*60*60*1000),
    },
   });
   const withdrawal=await tx.withdrawalRequest.create({
    data:{
     amountMinor:amount,currency:"NGN",bankName:data.bankName,bankCode:data.bankCode,
     accountName:data.accountName,accountNumber:data.accountNumber,purpose:data.purpose,
     initiatedById:session.user.id,approvalRequestId:approval.id,
    },
    select:{id:true,status:true,amountMinor:true},
   });
   await tx.approvalRequest.update({where:{id:approval.id},data:{entityId:withdrawal.id}});
   await tx.auditLog.create({
    data:{actorId:session.user.id,action:"WITHDRAWAL_APPROVAL_REQUESTED",entityType:"WithdrawalRequest",entityId:withdrawal.id,metadata:{amountMinor:amount.toString(),requiredApprovals:policy.requiredApprovals}},
   });
   return withdrawal;
  });
  return NextResponse.json({success:true,withdrawal:{...created,amountMinor:created.amountMinor.toString()},requiredApprovals:policy.requiredApprovals},{status:201});
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to initiate withdrawals."},{status:403});
  return NextResponse.json({error:"Withdrawal request could not be created."},{status:500});
 }
}
