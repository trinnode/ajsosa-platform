import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";

const createSchema=z.object({
 label:z.string().trim().min(2).max(80),
 key:z.string().trim().min(2).max(40).regex(/^[a-z][a-z0-9_]*$/),
 type:z.enum(["TEXT","TEXTAREA","EMAIL","PHONE","DATE","NUMBER","SELECT","CHECKBOX"]),
 required:z.boolean().default(false),
 helpText:z.string().trim().max(200).optional(),
 options:z.array(z.string().trim().min(1).max(80)).max(20).optional(),
 sortOrder:z.number().int().min(0).max(1000).default(0),
}).superRefine((value,ctx)=>{
 if(value.type==="SELECT"&&(!value.options||value.options.length<2))ctx.addIssue({code:"custom",path:["options"],message:"Select fields need at least two options."});
 if(value.type!=="SELECT"&&value.options?.length)ctx.addIssue({code:"custom",path:["options"],message:"Only select fields can have options."});
 if(value.options&&new Set(value.options).size!==value.options.length)ctx.addIssue({code:"custom",path:["options"],message:"Select options must be unique."});
});

const updateSchema=createSchema.omit({key:true,type:true}).extend({id:z.string().min(1),isActive:z.boolean().optional()});

async function authorised(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return {error:NextResponse.json({error:"Authentication required"},{status:401})};
 try{await requirePermission({userId:session.user.id,permission:"members.manage"});}
 catch{return {error:NextResponse.json({error:"You do not have permission to configure registration fields."},{status:403})};}
 return {session};
}

export async function GET(){
 const access=await authorised();if(access.error)return access.error;
 const fields=await prisma.registrationField.findMany({orderBy:{sortOrder:"asc"}});
 return NextResponse.json({fields});
}

export async function POST(request:Request){
 const access=await authorised();if(access.error)return access.error;
 const parsed=createSchema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:parsed.error.issues[0]?.message||"Check the registration field."},{status:400});
 try{
  const field=await prisma.$transaction(async tx=>{
   const created=await tx.registrationField.create({data:{...parsed.data,options:parsed.data.options??Prisma.JsonNull}});
   await tx.auditLog.create({data:{actorId:access.session.user.id,action:"REGISTRATION_FIELD_CREATED",entityType:"RegistrationField",entityId:created.id,metadata:{key:created.key,type:created.type}}});
   return created;
  });
  return NextResponse.json({success:true,field},{status:201});
 }catch(error){
  if(error&&typeof error==="object"&&"code"in error&&error.code==="P2002")return NextResponse.json({error:"A registration field already uses that key."},{status:409});
  return NextResponse.json({error:"The registration field could not be created."},{status:500});
 }
}

export async function PATCH(request:Request){
 const access=await authorised();if(access.error)return access.error;
 const parsed=updateSchema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:parsed.error.issues[0]?.message||"Check the registration field."},{status:400});
 const {id,...data}=parsed.data;
 if(data.options&&new Set(data.options).size!==data.options.length)return NextResponse.json({error:"Select options must be unique."},{status:400});
 try{
  const field=await prisma.$transaction(async tx=>{
   const updated=await tx.registrationField.update({where:{id},data:{...data,options:data.options??Prisma.JsonNull}});
   await tx.auditLog.create({data:{actorId:access.session.user.id,action:"REGISTRATION_FIELD_UPDATED",entityType:"RegistrationField",entityId:id,metadata:{isActive:updated.isActive,required:updated.required}}});
   return updated;
  });
  return NextResponse.json({success:true,field});
 }catch(error){
  if(error&&typeof error==="object"&&"code"in error&&error.code==="P2025")return NextResponse.json({error:"Registration field not found."},{status:404});
  return NextResponse.json({error:"The registration field could not be updated."},{status:500});
 }
}
