import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/redis";

const schema=z.object({obligationId:z.string().min(1),amountMinor:z.number().int().positive().max(1_000_000_000_000)});

async function markInitialisationFailed(paymentId:string,reference:string,actorId:string,reason:string) {
 await prisma.$transaction(async tx=>{
  const updated=await tx.payment.updateMany({where:{id:paymentId,status:"PENDING"},data:{status:"FAILED"}});
  if(updated.count===1)await tx.auditLog.create({data:{
   actorId,action:"PAYSTACK_INITIALISATION_FAILED",entityType:"Payment",entityId:paymentId,
   metadata:{reference,reason},
  }});
 });
}

export async function POST(request:Request){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{
  const allowed=await enforceRateLimit({key:"payment:paystack:"+session.user.id,limit:8,windowSeconds:3600});
  if(!allowed)return NextResponse.json({error:"You have started several payments recently. Try again later."},{status:429});
 }catch{return NextResponse.json({error:"Payment protection is temporarily unavailable."},{status:503});}
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:"Check the payment amount and obligation."},{status:400});
 const secret=process.env.PAYSTACK_SECRET_KEY;
 if(!secret)return NextResponse.json({error:"Online payments are not configured yet."},{status:503});
 const member=await prisma.memberProfile.findUnique({where:{userId:session.user.id},select:{id:true}});
 if(!member)return NextResponse.json({error:"Complete your membership application first."},{status:404});

 const reference="AJSOSA-"+randomUUID().replaceAll("-","").toUpperCase();
 let payment:{id:string;amountMinor:bigint;category:string};
 try{
  payment=await prisma.$transaction(async tx=>{
   const obligation=await tx.duesObligation.findFirst({
    where:{id:parsed.data.obligationId,memberId:member.id,currency:"NGN"},
    include:{allocations:{where:{payment:{status:{notIn:["REJECTED","FAILED","REFUNDED"]}}},select:{amountMinor:true}}},
   });
   if(!obligation)throw new Error("OBLIGATION_NOT_FOUND");
   const allocated=obligation.allocations.reduce((sum,row)=>sum+row.amountMinor,0n);
   const outstanding=obligation.amountMinor-allocated;
   const amount=BigInt(parsed.data.amountMinor);
   if(amount<=0n)throw new Error("NO_OUTSTANDING_BALANCE");
   if(amount>outstanding)throw new Error("AMOUNT_EXCEEDS_OUTSTANDING");
   const created=await tx.payment.create({
    data:{
     memberId:member.id,amountMinor:amount,currency:"NGN",category:obligation.category,
     status:"PENDING",method:"PAYSTACK",provider:"PAYSTACK",providerReference:reference,
     allocations:{create:{obligationId:obligation.id,amountMinor:amount}},
    },
    select:{id:true,amountMinor:true,category:true},
   });
   await tx.auditLog.create({data:{actorId:session.user.id,action:"PAYSTACK_PAYMENT_INITIALISED",entityType:"Payment",entityId:created.id,metadata:{reference,amountMinor:created.amountMinor.toString()}}});
   return created;
  },{isolationLevel:"Serializable"});
 }catch(error){
  const code=error instanceof Error?error.message:"PAYMENT_INITIALISATION_FAILED";
  if(code==="OBLIGATION_NOT_FOUND")return NextResponse.json({error:"Payment obligation not found."},{status:404});
  if(code==="NO_OUTSTANDING_BALANCE")return NextResponse.json({error:"This obligation has no outstanding balance."},{status:409});
  if(code==="AMOUNT_EXCEEDS_OUTSTANDING")return NextResponse.json({error:"The amount exceeds the outstanding balance."},{status:409});
  if(error&&typeof error==="object"&&"code" in error&&error.code==="P2034")return NextResponse.json({error:"Your obligation was updated by another payment. Refresh the payment centre."},{status:409});
  return NextResponse.json({error:"Payment could not be initialised."},{status:500});
 }

 const callbackUrl=process.env.PAYSTACK_CALLBACK_URL||(process.env.NEXT_PUBLIC_APP_URL||"http://localhost:3000")+"/portal?payment=returned";
 let providerResponse:Response;
 try{
  providerResponse=await fetch("https://api.paystack.co/transaction/initialize",{
   method:"POST",
   headers:{"Authorization":"Bearer "+secret,"Content-Type":"application/json"},
   body:JSON.stringify({
    email:session.user.email,
    amount:payment.amountMinor.toString(),
    currency:"NGN",
    reference,
    callback_url:callbackUrl,
    metadata:{paymentId:payment.id,memberId:member.id,category:payment.category},
   }),
   cache:"no-store",
   signal:AbortSignal.timeout(10_000),
  });
 }catch{
  // A timeout or network failure is ambiguous: Paystack may have created the charge.
  // Keep the payment pending so a later signed webhook can still settle it.
  return NextResponse.json({error:"The provider did not respond. This payment remains pending; check its status before trying again.",reference},{status:503});
 }

 let providerData:{status?:boolean;message?:string;data?:{authorization_url?:string;reference?:string}};
 try{providerData=await providerResponse.json();}catch{
  return NextResponse.json({error:"The provider response was incomplete. This payment remains pending; do not start another payment until its status is checked.",reference},{status:502});
 }

 if(!providerResponse.ok||!providerData.status){
  if(providerResponse.status>=500)return NextResponse.json({error:"The provider is temporarily unavailable. This payment remains pending while the provider response is reconciled.",reference},{status:503});
  try{await markInitialisationFailed(payment.id,reference,session.user.id,providerData.message||"Provider rejected initialisation.");}
  catch{return NextResponse.json({error:"The provider rejected the request, but the local payment state could not be updated. Contact finance before retrying.",reference},{status:503});}
  return NextResponse.json({error:"The payment provider rejected this transaction. The reserved amount has been released.",reference},{status:502});
 }

 if(providerData.data?.reference!==reference){
  return NextResponse.json({error:"The provider reference did not match the payment record. This payment remains pending for reconciliation.",reference},{status:502});
 }
 const authorizationUrl=providerData.data?.authorization_url;
 if(!authorizationUrl){
  return NextResponse.json({error:"The provider response did not include a checkout link. This payment remains pending and requires reconciliation.",reference},{status:502});
 }
 try{
  const checkout=new URL(authorizationUrl);
  if(checkout.protocol!=="https:"||checkout.hostname!=="checkout.paystack.com"){
   return NextResponse.json({error:"The provider returned an unexpected checkout destination. This payment remains pending for reconciliation.",reference},{status:502});
  }
 }catch{
  return NextResponse.json({error:"The provider returned an invalid checkout destination. This payment remains pending for reconciliation.",reference},{status:502});
 }

 return NextResponse.json({success:true,authorizationUrl,reference});
}
