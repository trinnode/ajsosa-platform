import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifyCredential, type JsonValue } from "@/server/credentials/signing";

export const dynamic="force-dynamic";

export async function GET(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const member=await prisma.memberProfile.findUnique({where:{userId:session.user.id},select:{id:true,status:true}});
 if(!member)return NextResponse.json({error:"Member record not found."},{status:404});
 const credentials=await prisma.credential.findMany({
  where:{memberId:member.id},orderBy:{issuedAt:"desc"},
  include:{attendance:{include:{meeting:{select:{title:true,startsAt:true,scope:true}}}}},
 });
 return NextResponse.json({credentials:credentials.map(credential=>{
  let signatureValid=false;
  try{signatureValid=verifyCredential(credential.payload as JsonValue,credential.signature,credential.signingKeyId);}catch{signatureValid=false;}
  return {
   publicId:credential.publicId,type:credential.type,issuedAt:credential.issuedAt,
   revoked:Boolean(credential.revokedAt),signatureValid,
   valid:signatureValid&&!credential.revokedAt&&(credential.type!=="MEMBERSHIP"||member.status==="ACTIVE"),
   meeting:credential.attendance?{
    title:credential.attendance.meeting.title,
    startsAt:credential.attendance.meeting.startsAt,
    scope:credential.attendance.meeting.scope,
   }:null,
  };
 })});
}
