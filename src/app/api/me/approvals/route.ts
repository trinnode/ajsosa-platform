import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { expirePendingWithdrawalApprovals } from "@/server/governance/expire-approvals";

export const dynamic="force-dynamic";

export async function GET(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const now=new Date();
 await expirePendingWithdrawalApprovals(now);
 const assignments=await prisma.positionAssignment.findMany({
  where:{
   userId:session.user.id,scopeType:"ASSOCIATION",scopeId:null,revokedAt:null,
   startsAt:{lte:now},AND:[{OR:[{endsAt:null},{endsAt:{gt:now}}]}],
   position:{isActive:true,permissions:{some:{permission:{key:"finance.withdrawals.approve"}}}},
  },
  select:{position:{select:{code:true,name:true}}},
 });
 const positionCodes=assignments.map(item=>item.position.code);
 if(positionCodes.length===0)return NextResponse.json({approvals:[]});
 const requests=await prisma.approvalRequest.findMany({
  where:{status:"PENDING",actionKey:"WITHDRAWAL",policy:{allowedPositionCodes:{hasSome:positionCodes}}},
  orderBy:{createdAt:"asc"},
  include:{
   policy:true,
   decisions:{include:{approver:{select:{name:true}}}},
   withdrawal:true,
  },
 });
 const approvals=requests
  .filter(request=>(request.initiatedById!==session.user.id||request.policy.initiatorMayApprove)&&(!request.expiresAt||request.expiresAt>now)&&!request.decisions.some(decision=>decision.approverId===session.user.id))
  .map(request=>({
   id:request.id,
   withdrawalId:request.withdrawal?.id,
   amountMinor:request.amountMinor?.toString()??"0",
   currency:request.currency,
   purpose:request.withdrawal?.purpose??"",
   bankName:request.withdrawal?.bankName??"",
   accountName:request.withdrawal?.accountName??"",
   accountNumber:request.withdrawal?.accountNumber??"",
   initiatedById:request.initiatedById,
   requiredApprovals:request.policy.requiredApprovals,
   approvalCount:request.decisions.filter(decision=>decision.decision==="APPROVE").length,
   decisions:request.decisions.map(decision=>({name:decision.approver.name,decision:decision.decision,note:decision.note,decidedAt:decision.decidedAt})),
   createdAt:request.createdAt,
   expiresAt:request.expiresAt,
  }));
 return NextResponse.json({approvals});
}
