import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/redis";

export const dynamic="force-dynamic";

export async function GET(request:Request){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{
  const allowed=await enforceRateLimit({key:"member:notifications:"+session.user.id,limit:120,windowSeconds:3600});
  if(!allowed)return NextResponse.json({error:"Notification request limit reached."},{status:429});
 }catch{return NextResponse.json({error:"Notification service is temporarily unavailable."},{status:503});}
 const unreadOnly=new URL(request.url).searchParams.get("unreadOnly")==="true";
 const [notifications,unreadCount]=await Promise.all([
  prisma.notification.findMany({where:{userId:session.user.id,...(unreadOnly?{readAt:null}:{})},orderBy:{createdAt:"desc"},take:50,select:{id:true,type:true,title:true,body:true,href:true,readAt:true,createdAt:true}}),
  prisma.notification.count({where:{userId:session.user.id,readAt:null}}),
 ]);
 return NextResponse.json({notifications,unreadCount});
}

export async function PATCH(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{
  const allowed=await enforceRateLimit({key:"member:notifications:read-all:"+session.user.id,limit:30,windowSeconds:3600});
  if(!allowed)return NextResponse.json({error:"Notification update limit reached."},{status:429});
 }catch{return NextResponse.json({error:"Notification service is temporarily unavailable."},{status:503});}
 await prisma.notification.updateMany({where:{userId:session.user.id,readAt:null},data:{readAt:new Date()}});
 return NextResponse.json({success:true});
}
