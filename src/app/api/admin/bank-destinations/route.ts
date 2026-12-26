import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireAnyPermission, requirePermission } from "@/server/governance/permissions";

const schema=z.object({
 name:z.string().trim().min(2).max(80),
 bankName:z.string().trim().min(2).max(100),
 accountName:z.string().trim().min(2).max(120),
 accountNumber:z.string().trim().regex(/^[0-9]{10,20}$/),
 currency:z.string().length(3).default("NGN"),
 instructions:z.string().trim().max(500).optional(),
});

export async function GET(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{
  await requireAnyPermission({userId:session.user.id,permissions:["finance.read","finance.manage"]});
  const destinations=await prisma.bankTransferDestination.findMany({orderBy:{createdAt:"desc"}});
  return NextResponse.json({destinations});
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You cannot view bank destinations."},{status:403});
  return NextResponse.json({error:"Bank destinations could not be loaded."},{status:500});
 }
}

export async function POST(request:Request){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:"Check the bank and account details."},{status:400});
 try{
  await requirePermission({userId:session.user.id,permission:"finance.manage"});
  const destination=await prisma.$transaction(async tx=>{
   const created=await tx.bankTransferDestination.create({data:parsed.data});
   await tx.auditLog.create({data:{actorId:session.user.id,action:"BANK_TRANSFER_DESTINATION_CREATED",entityType:"BankTransferDestination",entityId:created.id,metadata:{bankName:created.bankName,currency:created.currency}}});
   return created;
  });
  return NextResponse.json({success:true,destination},{status:201});
 }catch(error){
  if(error instanceof Error&&error.message==="FORBIDDEN")return NextResponse.json({error:"You do not have permission to configure bank destinations."},{status:403});
  return NextResponse.json({error:"Bank destination could not be saved."},{status:500});
 }
}
