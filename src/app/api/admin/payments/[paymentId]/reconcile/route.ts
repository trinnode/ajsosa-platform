import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/redis";
import { requirePermission } from "@/server/governance/permissions";
import { settlePaystackPayment } from "@/server/finance/settle-paystack-payment";

export async function POST(_request:Request,context:{params:Promise<{paymentId:string}>}){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 try{await requirePermission({userId:session.user.id,permission:"finance.payments.verify"});}
 catch{return NextResponse.json({error:"You do not have permission to reconcile online payments."},{status:403});}
 const {paymentId}=await context.params;
 const payment=await prisma.payment.findUnique({where:{id:paymentId},select:{id:true,status:true,method:true,provider:true,providerReference:true}});
 if(!payment)return NextResponse.json({error:"Payment record not found."},{status:404});
 if(payment.method!=="PAYSTACK"||payment.provider!=="PAYSTACK"||!payment.providerReference)return NextResponse.json({error:"This payment is not a Paystack transaction."},{status:409});
 if(payment.status==="VERIFIED")return NextResponse.json({success:true,alreadySettled:true});
 if(payment.status!=="PENDING")return NextResponse.json({error:"Only pending Paystack transactions can be reconciled."},{status:409});

 try{
  const allowed=await enforceRateLimit({key:"finance:paystack-reconcile:"+payment.id,limit:5,windowSeconds:3600});
  if(!allowed)return NextResponse.json({error:"This payment has been checked several times. Try again later."},{status:429});
 }catch{return NextResponse.json({error:"Payment protection is temporarily unavailable."},{status:503});}

 const secret=process.env.PAYSTACK_SECRET_KEY;
 if(!secret)return NextResponse.json({error:"Paystack verification is not configured."},{status:503});
 let response:Response;
 try{
  response=await fetch("https://api.paystack.co/transaction/verify/"+encodeURIComponent(payment.providerReference),{
   headers:{Authorization:"Bearer "+secret},cache:"no-store",signal:AbortSignal.timeout(10_000),
  });
 }catch{return NextResponse.json({error:"Paystack could not be reached. The payment remains pending."},{status:503});}

 let provider:{status?:boolean;message?:string;data?:{reference?:string;status?:string;amount?:number;currency?:string}};
 try{provider=await response.json();}catch{return NextResponse.json({error:"Paystack returned an unreadable response. The payment remains pending."},{status:502});}
 if(!response.ok||!provider.status)return NextResponse.json({error:"Paystack verification is temporarily unavailable. The payment remains pending."},{status:502});
 if(provider.data?.reference!==payment.providerReference)return NextResponse.json({error:"Paystack returned a different payment reference. Manual investigation is required."},{status:409});

 try{
  if(provider.data.status==="success"){
   if(!Number.isSafeInteger(provider.data.amount)||!provider.data.currency)return NextResponse.json({error:"Paystack returned incomplete settlement details."},{status:409});
   const result=await settlePaystackPayment({reference:payment.providerReference,amountMinor:BigInt(provider.data.amount!),currency:provider.data.currency});
   return NextResponse.json({success:true,...result});
  }
  if(provider.data.status==="failed"||provider.data.status==="abandoned"){
   const updated=await prisma.$transaction(async tx=>{
    const changed=await tx.payment.updateMany({where:{id:payment.id,status:"PENDING"},data:{status:"FAILED"}});
    if(changed.count!==1)throw new Error("PAYMENT_STATE_CHANGED");
    await tx.auditLog.create({data:{
     actorId:session.user.id,action:"PAYSTACK_PAYMENT_RECONCILED_FAILED",entityType:"Payment",entityId:payment.id,
     metadata:{reference:payment.providerReference,providerStatus:provider.data!.status},
    }});
    return {status:"FAILED"};
   });
   return NextResponse.json({success:true,payment:updated});
  }
  return NextResponse.json({success:true,pending:true,providerStatus:provider.data.status||"unknown"},{status:202});
 }catch(error){
  const code=error instanceof Error?error.message:"PAYMENT_RECONCILIATION_FAILED";
  if(code==="PROVIDER_AMOUNT_MISMATCH"||code==="PAYMENT_ALLOCATION_MISMATCH")return NextResponse.json({error:"Provider amount or allocation does not match the payment record. Manual investigation is required."},{status:409});
  if(code==="PAYMENT_STATE_CHANGED"||code==="PAYMENT_NOT_PENDING")return NextResponse.json({error:"The payment changed while it was being reconciled. Refresh the record."},{status:409});
  return NextResponse.json({error:"The Paystack payment could not be reconciled."},{status:500});
 }
}
