import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createNotifications } from "@/server/notifications/create";

export async function settlePaystackPayment(input:{
 reference:string;
 amountMinor:bigint;
 currency:string;
}) {
 return prisma.$transaction(async tx=>{
  const payment=await tx.payment.findUnique({where:{providerReference:input.reference},include:{allocations:true,member:{select:{userId:true}}}});
  if(!payment)throw new Error("PAYMENT_NOT_FOUND");
  if(payment.method!=="PAYSTACK"||payment.provider!=="PAYSTACK")throw new Error("PAYMENT_NOT_PENDING");
  if(payment.amountMinor!==input.amountMinor||payment.currency!==input.currency)throw new Error("PROVIDER_AMOUNT_MISMATCH");
  if(payment.status==="VERIFIED")return {alreadySettled:true};
  if(payment.status!=="PENDING")throw new Error("PAYMENT_NOT_PENDING");
  const allocated=payment.allocations.reduce((sum,row)=>sum+row.amountMinor,0n);
  if(allocated!==payment.amountMinor)throw new Error("PAYMENT_ALLOCATION_MISMATCH");

  const existing=await tx.financialTransaction.findFirst({where:{sourceType:"PAYMENT",sourceId:payment.id},select:{id:true}});
  if(existing)throw new Error("PAYMENT_ALREADY_POSTED");

  const clearing=await tx.ledgerAccount.upsert({
   where:{code:"PAYSTACK_CLEARING"},update:{},
   create:{code:"PAYSTACK_CLEARING",name:"Paystack Settlement Clearing",accountType:"ASSET",currency:payment.currency},
  });
  const incomeCode=payment.category==="REGISTRATION"?"MEMBERSHIP_FEES":payment.category==="ANNUAL_DUES"||payment.category==="MONTHLY_DUES"?"ASSOCIATION_DUES":"ASSOCIATION_CONTRIBUTIONS";
  const income=await tx.ledgerAccount.upsert({
   where:{code:incomeCode},update:{},
   create:{code:incomeCode,name:incomeCode==="MEMBERSHIP_FEES"?"Membership Fees":incomeCode==="ASSOCIATION_DUES"?"Association Dues":"Association Contributions",accountType:"INCOME",currency:payment.currency},
  });
  const financial=await tx.financialTransaction.create({
   data:{
    reference:"AJSOSA-FIN-"+payment.id.toUpperCase(),
    description:"Paystack payment settled: "+payment.category,
    sourceType:"PAYMENT",sourceId:payment.id,currency:payment.currency,createdById:"SYSTEM",
    entries:{create:[
     {accountId:clearing.id,direction:"DEBIT",amountMinor:payment.amountMinor,currency:payment.currency,memo:"Paystack charge received"},
     {accountId:income.id,direction:"CREDIT",amountMinor:payment.amountMinor,currency:payment.currency,memo:payment.category},
    ]},
   },select:{reference:true},
  });
  const updated=await tx.payment.updateMany({where:{id:payment.id,status:"PENDING",method:"PAYSTACK",provider:"PAYSTACK"},data:{status:"VERIFIED",verifiedAt:new Date()}});
  if(updated.count!==1)throw new Error("PAYMENT_STATE_CHANGED");
  await tx.auditLog.create({data:{action:"PAYSTACK_PAYMENT_SETTLED",entityType:"Payment",entityId:payment.id,metadata:{reference:input.reference,financialReference:financial.reference}}});
  await createNotifications(tx,[payment.member.userId],{
   type:"PAYMENT",
   title:"Your Paystack payment has been confirmed",
   body:"Your "+payment.category.toLowerCase().replaceAll("_"," ")+" payment has been confirmed and posted to the association ledger.",
   href:"/portal",
   dedupeKey:"payment-verified:"+payment.id,
  });
  return {alreadySettled:false,financialReference:financial.reference};
 },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
}
