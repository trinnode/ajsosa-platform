import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { resolveApprovalStatus } from "@/server/governance/approval-rules";
import { prisma } from "@/lib/prisma";

const schema=z.object({decision:z.enum(["APPROVE","REJECT"]),note:z.string().trim().max(500).optional()});

export async function POST(request:Request,context:{params:Promise<{requestId:string}>}){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:"Choose approve or reject."},{status:400});
 const now=new Date();
 try{
  const result=await prisma.$transaction(async tx=>{
   const approval=await tx.approvalRequest.findUnique({
    where:{id:(await context.params).requestId},
    include:{policy:true,decisions:true,withdrawal:true},
   });
   if(!approval)throw new Error("APPROVAL_NOT_FOUND");
   if(approval.status!=="PENDING")throw new Error("APPROVAL_NOT_PENDING");
   if(approval.actionKey!=="WITHDRAWAL"||approval.entityType!=="WithdrawalRequest"||!approval.withdrawal)throw new Error("UNSUPPORTED_APPROVAL_ACTION");
   if(approval.expiresAt&&approval.expiresAt<=now){
    await tx.approvalRequest.update({where:{id:approval.id},data:{status:"EXPIRED"}});
    if(approval.withdrawal)await tx.withdrawalRequest.update({where:{id:approval.withdrawal.id},data:{status:"EXPIRED",failureReason:"Approval window expired."}});
    return {expired:true,status:"EXPIRED",approvalCount:approval.decisions.filter(decision=>decision.decision==="APPROVE").length,requiredApprovals:approval.policy.requiredApprovals,withdrawalId:approval.withdrawal?.id};
   }
   if(approval.initiatedById===session.user.id&&!approval.policy.initiatorMayApprove)throw new Error("INITIATOR_CANNOT_APPROVE");
   if(approval.decisions.some(decision=>decision.approverId===session.user.id))throw new Error("ALREADY_DECIDED");

   const assignments=await tx.positionAssignment.findMany({
    where:{
     userId:session.user.id,scopeType:"ASSOCIATION",scopeId:null,revokedAt:null,
     startsAt:{lte:now},AND:[{OR:[{endsAt:null},{endsAt:{gt:now}}]}],
     position:{isActive:true,code:{in:approval.policy.allowedPositionCodes},permissions:{some:{permission:{key:"finance.withdrawals.approve"}}}},
    },
    select:{id:true,position:{select:{code:true}}},
   });
   if(assignments.length===0)throw new Error("NOT_AN_APPROVED_SIGNATORY");

   await tx.approvalDecision.create({
    data:{requestId:approval.id,approverId:session.user.id,decision:parsed.data.decision,note:parsed.data.note},
   });
   const approvals=approval.decisions.filter(decision=>decision.decision==="APPROVE").length+(parsed.data.decision==="APPROVE"?1:0);
   const nextStatus=resolveApprovalStatus({decision:parsed.data.decision,approvalsBeforeDecision:approval.decisions.filter(decision=>decision.decision==="APPROVE").length,requiredApprovals:approval.policy.requiredApprovals});
   if(nextStatus!=="PENDING"){
    await tx.approvalRequest.update({where:{id:approval.id},data:{status:nextStatus}});
    if(approval.withdrawal){
     await tx.withdrawalRequest.update({
      where:{id:approval.withdrawal.id},
      data:{status:nextStatus==="APPROVED"?"APPROVED":"REJECTED"},
     });
    }
   }
   await tx.auditLog.create({
    data:{
     actorId:session.user.id,
     action:parsed.data.decision==="APPROVE"?"WITHDRAWAL_APPROVAL_SIGNED":"WITHDRAWAL_APPROVAL_REJECTED",
     entityType:"ApprovalRequest",entityId:approval.id,
     metadata:{decision:parsed.data.decision,approvalCount:approvals,requiredApprovals:approval.policy.requiredApprovals,positionCodes:assignments.map(item=>item.position.code)},
    },
   });
   return {status:nextStatus,approvalCount:approvals,requiredApprovals:approval.policy.requiredApprovals,withdrawalId:approval.withdrawal?.id};
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
  if ("expired" in result && result.expired) return NextResponse.json({error:"The approval window has expired."},{status:409});
  return NextResponse.json({success:true,...result});
 }catch(error){
  const code=error instanceof Error?error.message:"APPROVAL_DECISION_FAILED";
  const messages:Record<string,string>={
   APPROVAL_NOT_FOUND:"Approval request not found.",
   APPROVAL_NOT_PENDING:"This request is no longer awaiting approval.",
   UNSUPPORTED_APPROVAL_ACTION:"This approval action is not supported by this decision endpoint.",
   APPROVAL_EXPIRED:"The approval window has expired.",
   INITIATOR_CANNOT_APPROVE:"The person who initiated this request cannot approve it.",
   ALREADY_DECIDED:"You have already submitted a decision for this request.",
   NOT_AN_APPROVED_SIGNATORY:"You are not an authorised signatory for this request.",
  };
  if(error instanceof Prisma.PrismaClientKnownRequestError&&(error.code==="P2002"||error.code==="P2034"))return NextResponse.json({error:"A decision was recorded concurrently. Refresh the approval before trying again."},{status:409});
  const status=code==="APPROVAL_NOT_FOUND"?404:code==="APPROVAL_NOT_PENDING"||code==="APPROVAL_EXPIRED"||code==="ALREADY_DECIDED"||code==="UNSUPPORTED_APPROVAL_ACTION"?409:code==="INITIATOR_CANNOT_APPROVE"||code==="NOT_AN_APPROVED_SIGNATORY"?403:500;
  return NextResponse.json({error:messages[code]||"Approval decision could not be recorded."},{status});
 }
}
