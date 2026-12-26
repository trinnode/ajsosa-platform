import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission, requirePermission } from "@/server/governance/permissions";

const schema=z.object({reason:z.string().trim().max(500).optional()});

export async function POST(request:Request,context:{params:Promise<{assignmentId:string}>}){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const parsed=schema.safeParse(await request.json().catch(()=>({})));
 if(!parsed.success)return NextResponse.json({error:"Invalid revocation reason."},{status:400});
 try{
  await requirePermission({userId:session.user.id,permission:"governance.manage"});
  const {assignmentId}=await context.params;
  const result=await prisma.$transaction(async tx=>{
   const assignment=await tx.positionAssignment.findUnique({where:{id:assignmentId},select:{id:true,userId:true,revokedAt:true,position:{select:{code:true,permissions:{select:{permission:{select:{key:true}}}}}}}});
   if(!assignment)throw new Error("ASSIGNMENT_NOT_FOUND");
   if(assignment.revokedAt)throw new Error("ASSIGNMENT_ALREADY_REVOKED");
   const permissionKeys=assignment.position.permissions.map(item=>item.permission.key);
   for(const permission of permissionKeys){
    if(!(await hasPermission({userId:session.user.id,permission})))throw new Error("CANNOT_REVOKE_HIGHER_PRIVILEGE_ASSIGNMENT");
   }
   if(assignment.userId===session.user.id&&permissionKeys.includes("admin.access"))throw new Error("CANNOT_REVOKE_OWN_ADMIN");
   const updated=await tx.positionAssignment.update({where:{id:assignmentId},data:{revokedAt:new Date()}});
   await tx.auditLog.create({data:{actorId:session.user.id,action:"EXECUTIVE_POSITION_REVOKED",entityType:"PositionAssignment",entityId:assignmentId,metadata:{positionCode:assignment.position.code,reason:parsed.data.reason??null}}});
   return updated;
  });
  return NextResponse.json({success:true,revokedAt:result.revokedAt});
 }catch(error){
  const code=error instanceof Error?error.message:"ASSIGNMENT_REVOCATION_FAILED";
  if(code==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to revoke appointments."},{status:403});
  if(code==="ASSIGNMENT_NOT_FOUND")return NextResponse.json({error:"Appointment not found."},{status:404});
  if(code==="ASSIGNMENT_ALREADY_REVOKED")return NextResponse.json({error:"This appointment has already been revoked."},{status:409});
  if(code==="CANNOT_REVOKE_HIGHER_PRIVILEGE_ASSIGNMENT")return NextResponse.json({error:"You cannot revoke an appointment containing permissions you do not hold."},{status:403});
  if(code==="CANNOT_REVOKE_OWN_ADMIN")return NextResponse.json({error:"You cannot revoke your own administrator access. Assign another administrator first."},{status:409});
  return NextResponse.json({error:"Appointment could not be revoked."},{status:500});
 }
}
