import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/redis";

export async function PATCH(_request:Request,context:{params:Promise<{notificationId:string}>}){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{
  const allowed=await enforceRateLimit({key:"member:notification:read:"+session.user.id,limit:120,windowSeconds:3600});
  if(!allowed)return NextResponse.json({error:"Notification update limit reached."},{status:429});
 }catch{return NextResponse.json({error:"Notification service is temporarily unavailable."},{status:503});}
 const {notificationId}=await context.params;
 const updated=await prisma.notification.updateMany({where:{id:notificationId,userId:session.user.id,readAt:null},data:{readAt:new Date()}});
 if(!updated.count)return NextResponse.json({success:true,alreadyRead:true});
 return NextResponse.json({success:true});
}
