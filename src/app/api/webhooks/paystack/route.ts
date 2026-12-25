import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { settlePaystackPayment } from "@/server/finance/settle-paystack-payment";

export const runtime="nodejs";

export async function POST(request:Request){
 const secret=process.env.PAYSTACK_SECRET_KEY;
 if(!secret)return NextResponse.json({error:"Webhook is not configured."},{status:503});
 const signature=request.headers.get("x-paystack-signature");
 if(!signature)return NextResponse.json({error:"Missing webhook signature."},{status:401});
 const raw=await request.text();
 const expected=createHmac("sha512",secret).update(raw).digest("hex");
 const providedBuffer=Buffer.from(signature,"hex");
 const expectedBuffer=Buffer.from(expected,"hex");
 if(providedBuffer.length!==expectedBuffer.length||!timingSafeEqual(providedBuffer,expectedBuffer)){
  return NextResponse.json({error:"Invalid webhook signature."},{status:401});
 }

 let event:{event?:string;data?:{reference?:string;amount?:number;currency?:string;status?:string}};
 try{event=JSON.parse(raw);}catch{return NextResponse.json({error:"Invalid webhook payload."},{status:400});}
 if(event.event!=="charge.success")return NextResponse.json({received:true,ignored:true});
 const data=event.data;
 if(!data?.reference||!Number.isSafeInteger(data.amount)||!data.currency||data.status!=="success"){
  return NextResponse.json({error:"Incomplete successful charge payload."},{status:400});
 }
 try{
  const result=await settlePaystackPayment({
   reference:data.reference,
   amountMinor:BigInt(data.amount!),
   currency:data.currency,
  });
  return NextResponse.json({received:true,...result});
 }catch(error){
  const code=error instanceof Error?error.message:"PAYSTACK_SETTLEMENT_FAILED";
  if(code==="PAYMENT_NOT_FOUND")return NextResponse.json({received:true,ignored:true});
  if(code==="PAYMENT_NOT_PENDING"||code==="PAYMENT_ALREADY_POSTED")return NextResponse.json({received:true,duplicate:true});
  if(code==="PROVIDER_AMOUNT_MISMATCH"||code==="PAYMENT_ALLOCATION_MISMATCH")return NextResponse.json({error:"Charge details do not match the stored payment."},{status:409});
  return NextResponse.json({error:"Payment settlement failed."},{status:500});
 }
}
