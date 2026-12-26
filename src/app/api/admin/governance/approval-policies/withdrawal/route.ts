import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";

const schema=z.object({
 requiredApprovals:z.number().int().min(1).max(10),
 allowedPositionCodes:z.array(z.string().trim().min(2).max(40)).min(1).max(10),
 initiatorMayApprove:z.boolean().default(false),
 minimumAmountMinor:z.number().int().nonnegative().optional(),
 maximumAmountMinor:z.number().int().positive().optional(),
}).superRefine((value,ctx)=>{
 if(value.minimumAmountMinor&&value.maximumAmountMinor&&value.maximumAmountMinor<value.minimumAmountMinor)ctx.addIssue({code:"custom",path:["maximumAmountMinor"],message:"Maximum amount must be greater than the minimum."});
});

export async function GET(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{
  await requirePermission({userId:session.user.id,permission:"governance.manage"});
  const [policy,positions]=await Promise.all([
   prisma.approvalPolicy.findFirst({where:{actionKey:"WITHDRAWAL",scope:"ASSOCIATION",isActive:true},orderBy:{version:"desc"}}),
   prisma.associationPosition.findMany({where:{isActive:true,scope:"ASSOCIATION"},orderBy:{name:"asc"},select:{code:true,name:true}}),
  ]);
  return NextResponse.json({policy:policy?{id:policy.id,name:policy.name,version:policy.version,requiredApprovals:policy.requiredApprovals,allowedPositionCodes:policy.allowedPositionCodes,initiatorMayApprove:policy.initiatorMayApprove,minimumAmountMinor:policy.minimumAmountMinor?.toString()??null,maximumAmountMinor:policy.maximumAmountMinor?.toString()??null}:null,positions});
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to configure governance policies."},{status:403});
  return NextResponse.json({error:"Approval policy could not be loaded."},{status:500});
 }
}

export async function PUT(request:Request){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:parsed.error.issues[0]?.message||"Check the approval policy."},{status:400});
 try{
  await requirePermission({userId:session.user.id,permission:"governance.manage"});
  const data=parsed.data;
  const existing=await prisma.approvalPolicy.findFirst({where:{actionKey:"WITHDRAWAL",scope:"ASSOCIATION",isActive:true},orderBy:{version:"desc"}});
  const validPositions=await prisma.associationPosition.findMany({where:{code:{in:data.allowedPositionCodes},isActive:true,scope:"ASSOCIATION",permissions:{some:{permission:{key:"finance.withdrawals.approve"}}}},select:{code:true}});
  if(validPositions.length!==new Set(data.allowedPositionCodes).size)return NextResponse.json({error:"One or more selected executive positions are unavailable or lack signatory permission."},{status:400});
  if(data.requiredApprovals>validPositions.length)return NextResponse.json({error:"The required approval count cannot exceed the number of authorised signatory positions."},{status:400});
  const policy=await prisma.$transaction(async tx=>{
   if(existing)await tx.approvalPolicy.update({where:{id:existing.id},data:{isActive:false}});
   const created=await tx.approvalPolicy.create({
    data:{
     name:"Association withdrawal approval",
     actionKey:"WITHDRAWAL",
     scope:"ASSOCIATION",
     requiredApprovals:data.requiredApprovals,
     allowedPositionCodes:data.allowedPositionCodes,
     initiatorMayApprove:data.initiatorMayApprove,
     minimumAmountMinor:data.minimumAmountMinor===undefined?null:BigInt(data.minimumAmountMinor),
     maximumAmountMinor:data.maximumAmountMinor===undefined?null:BigInt(data.maximumAmountMinor),
     version:(existing?.version??0)+1,
    },
   });
   await tx.auditLog.create({data:{actorId:session.user.id,action:"WITHDRAWAL_APPROVAL_POLICY_UPDATED",entityType:"ApprovalPolicy",entityId:created.id,metadata:{version:created.version,requiredApprovals:created.requiredApprovals,allowedPositionCodes:created.allowedPositionCodes}}});
   return created;
  });
  return NextResponse.json({success:true,policy:{id:policy.id,version:policy.version,requiredApprovals:policy.requiredApprovals,allowedPositionCodes:policy.allowedPositionCodes,initiatorMayApprove:policy.initiatorMayApprove}});
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to configure governance policies."},{status:403});
  return NextResponse.json({error:"Approval policy could not be saved."},{status:500});
 }
}
