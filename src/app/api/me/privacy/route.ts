import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/redis";

const schema=z.object({
 directoryVisible:z.boolean(),
 directoryEmailVisible:z.boolean(),
 directoryPhoneVisible:z.boolean(),
}).superRefine((value,ctx)=>{
 if(!value.directoryVisible&&(value.directoryEmailVisible||value.directoryPhoneVisible)){
  ctx.addIssue({code:"custom",path:["directoryVisible"],message:"Contact details can only be visible when your directory profile is enabled."});
 }
});

export async function PATCH(request:Request){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{const allowed=await enforceRateLimit({key:"member:privacy:"+session.user.id,limit:10,windowSeconds:3600});if(!allowed)return NextResponse.json({error:"Privacy settings have been changed several times. Try again later."},{status:429});}catch{return NextResponse.json({error:"Privacy protection is temporarily unavailable."},{status:503});}
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:parsed.error.issues[0]?.message||"Check your directory privacy settings."},{status:400});
 const member=await prisma.memberProfile.findUnique({where:{userId:session.user.id},select:{id:true,status:true}});
 if(!member)return NextResponse.json({error:"Member record not found."},{status:404});
 if(parsed.data.directoryVisible&&member.status!=="ACTIVE")return NextResponse.json({error:"Only active members can appear in the member directory."},{status:409});
 try{
  const updated=await prisma.$transaction(async tx=>{
   const profile=await tx.memberProfile.update({where:{id:member.id},data:parsed.data,select:{directoryVisible:true,directoryEmailVisible:true,directoryPhoneVisible:true}});
   await tx.auditLog.create({data:{
    actorId:session.user.id,action:"MEMBER_DIRECTORY_PRIVACY_UPDATED",entityType:"MemberProfile",entityId:member.id,
    metadata:parsed.data,
   }});
   return profile;
  });
  return NextResponse.json({success:true,privacy:updated});
 }catch{return NextResponse.json({error:"Your privacy settings could not be saved."},{status:500});}
}
