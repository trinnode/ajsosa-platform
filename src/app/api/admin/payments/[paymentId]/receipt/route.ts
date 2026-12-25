import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/server/governance/permissions";
import { createPrivateDownloadUrl } from "@/lib/storage";

export async function GET(_request:Request,context:{params:Promise<{paymentId:string}>}){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{
  await requirePermission({userId:session.user.id,permission:"finance.read"});
  const {paymentId}=await context.params;
  const payment=await prisma.payment.findUnique({where:{id:paymentId},select:{receiptObjectKey:true}});
  if(!payment?.receiptObjectKey)return NextResponse.json({error:"Receipt not found."},{status:404});
  const url=await createPrivateDownloadUrl(payment.receiptObjectKey);
  return NextResponse.redirect(url,{headers:{"Cache-Control":"no-store"}});
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to view receipts."},{status:403});
  return NextResponse.json({error:"Receipt access is unavailable."},{status:503});
 }
}
