import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission, requirePermission } from "@/server/governance/permissions";

const schema=z.object({
 code:z.string().trim().regex(/^[A-Z][A-Z0-9_]{1,39}$/),
 name:z.string().trim().min(2).max(80),
 scope:z.enum(["ASSOCIATION","SET"]).default("ASSOCIATION"),
 permissionKeys:z.array(z.string()).max(40).default([]),
});

export async function GET(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{
  await requirePermission({userId:session.user.id,permission:"governance.manage"});
  const [positions,permissions]=await Promise.all([
   prisma.associationPosition.findMany({
    orderBy:{name:"asc"},
    include:{
     permissions:{include:{permission:{select:{key:true,description:true}}}},
     assignments:{where:{revokedAt:null,startsAt:{lte:new Date()},OR:[{endsAt:null},{endsAt:{gt:new Date()}}]},include:{user:{select:{id:true,name:true,email:true}},},orderBy:{startsAt:"desc"}},
    },
   }),
   prisma.permission.findMany({orderBy:{key:"asc"},select:{key:true,description:true}}),
  ]);
  return NextResponse.json({
   positions:positions.map(position=>({
    id:position.id,code:position.code,name:position.name,scope:position.scope,isActive:position.isActive,
    permissionKeys:position.permissions.map(row=>row.permission.key),
    assignments:position.assignments.map(item=>({id:item.id,userId:item.userId,name:item.user.name,email:item.user.email,scopeType:item.scopeType,scopeId:item.scopeId,startsAt:item.startsAt,endsAt:item.endsAt})),
   })),
   permissions,
  });
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to manage executive positions."},{status:403});
  return NextResponse.json({error:"Governance records could not be loaded."},{status:500});
 }
}

export async function POST(request:Request){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:parsed.error.issues[0]?.message||"Check the position details."},{status:400});
 try{
  await requirePermission({userId:session.user.id,permission:"governance.manage"});
  const data=parsed.data;
  const permissions=await prisma.permission.findMany({where:{key:{in:data.permissionKeys}},select:{id:true,key:true}});
  if(permissions.length!==new Set(data.permissionKeys).size)return NextResponse.json({error:"One or more selected permissions are invalid."},{status:400});
  for (const permission of permissions) {
   if (!(await hasPermission({userId:session.user.id,permission:permission.key}))) {
    return NextResponse.json({error:"You cannot grant a permission that you do not currently hold: "+permission.key},{status:403});
   }
  }
  const position=await prisma.$transaction(async tx=>{
   const created=await tx.associationPosition.create({
    data:{code:data.code,name:data.name,scope:data.scope,permissions:{create:permissions.map(permission=>({permissionId:permission.id}))}},
    select:{id:true,code:true,name:true,scope:true},
   });
   await tx.auditLog.create({data:{actorId:session.user.id,action:"EXECUTIVE_POSITION_CREATED",entityType:"AssociationPosition",entityId:created.id,metadata:{code:created.code,permissionKeys:data.permissionKeys}}});
   return created;
  });
  return NextResponse.json({success:true,position},{status:201});
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to create executive positions."},{status:403});
  return NextResponse.json({error:"Executive position could not be created. The position code may already exist."},{status:409});
 }
}
