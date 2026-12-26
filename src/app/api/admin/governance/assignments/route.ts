import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission, requirePermission } from "@/server/governance/permissions";

const schema=z.object({
 userId:z.string().min(1),
 positionId:z.string().min(1),
 scopeType:z.enum(["ASSOCIATION","SET"]).default("ASSOCIATION"),
 scopeId:z.string().optional(),
 startsAt:z.string().datetime().optional(),
 endsAt:z.string().datetime().optional(),
}).superRefine((value,ctx)=>{
 if(value.scopeType!=="ASSOCIATION"&&!value.scopeId)ctx.addIssue({code:"custom",path:["scopeId"],message:"Choose a scope record for this appointment."});
 if(value.endsAt&&new Date(value.endsAt)<=(value.startsAt?new Date(value.startsAt):new Date()))ctx.addIssue({code:"custom",path:["endsAt"],message:"Appointment end date must be after its start date."});
});

export async function POST(request:Request){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:parsed.error.issues[0]?.message||"Check the appointment details."},{status:400});
 const data=parsed.data;
 try{
  await requirePermission({userId:session.user.id,permission:"governance.manage"});
  const [user,position]=await Promise.all([
   prisma.user.findUnique({where:{id:data.userId},select:{id:true,member:{select:{graduatingSetId:true,status:true,membershipNumber:true}}}}),
   prisma.associationPosition.findUnique({where:{id:data.positionId},select:{id:true,code:true,scope:true,isActive:true,permissions:{select:{permission:{select:{key:true}}}}}}),
  ]);
  if(!user||!position||!position.isActive)return NextResponse.json({error:"The selected member or position is unavailable."},{status:404});
  if(position.scope!==data.scopeType)return NextResponse.json({error:"The appointment scope does not match the position scope."},{status:400});
  if(position.code!=="SYSTEM_ADMIN"&&(!user.member||user.member.status!=="ACTIVE"||!user.member.membershipNumber))return NextResponse.json({error:"Executive appointments require an active member with an issued membership number."},{status:409});
  for (const item of position.permissions) {
   if (!(await hasPermission({userId:session.user.id,permission:item.permission.key}))) {
    return NextResponse.json({error:"You cannot assign a position containing a permission you do not hold: "+item.permission.key},{status:403});
   }
  }
  if(data.scopeType==="SET"){
   const set=await prisma.graduatingSet.findUnique({where:{id:data.scopeId},select:{id:true}});
   if(!set)return NextResponse.json({error:"Graduating set not found."},{status:404});
   if(user.member?.graduatingSetId!==data.scopeId)return NextResponse.json({error:"A set scoped position can only be assigned to a member of that graduating set."},{status:400});
  }
  const assignment=await prisma.$transaction(async tx=>{
   const existing=await tx.positionAssignment.findFirst({
    where:{userId:data.userId,positionId:data.positionId,scopeType:data.scopeType,scopeId:data.scopeId??null,revokedAt:null,OR:[{endsAt:null},{endsAt:{gt:new Date()}}]},
    select:{id:true},
   });
   if(existing)throw new Error("ACTIVE_ASSIGNMENT_EXISTS");
   const created=await tx.positionAssignment.create({
    data:{
     userId:data.userId,positionId:data.positionId,scopeType:data.scopeType,scopeId:data.scopeId??null,
     startsAt:data.startsAt?new Date(data.startsAt):new Date(),endsAt:data.endsAt?new Date(data.endsAt):null,
    },
    include:{position:{select:{name:true,code:true}},user:{select:{name:true,email:true}}},
   });
   await tx.auditLog.create({data:{actorId:session.user.id,action:"EXECUTIVE_POSITION_ASSIGNED",entityType:"PositionAssignment",entityId:created.id,metadata:{positionCode:created.position.code,userId:created.userId,scopeType:created.scopeType,scopeId:created.scopeId}}});
   return created;
  });
  return NextResponse.json({success:true,assignment:{id:assignment.id,name:assignment.user.name,email:assignment.user.email,position:assignment.position.name,scopeType:assignment.scopeType,scopeId:assignment.scopeId,startsAt:assignment.startsAt,endsAt:assignment.endsAt}},{status:201});
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to appoint officers."},{status:403});
  if(error instanceof Error&&error.message==="ACTIVE_ASSIGNMENT_EXISTS")return NextResponse.json({error:"This member already holds this position in the selected scope."},{status:409});
  return NextResponse.json({error:"The executive appointment could not be created."},{status:500});
 }
}
