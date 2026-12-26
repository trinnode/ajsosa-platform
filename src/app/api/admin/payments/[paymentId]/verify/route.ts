import { headers } from "next/headers";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requirePermission } from "@/server/governance/permissions";
import { verifyManualPayment } from "@/server/finance/verify-payment";

export async function POST(_request:Request,context:{params:Promise<{paymentId:string}>}) {
  const session=await auth.api.getSession({headers:await headers()});
  if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
  try{
    await requirePermission({userId:session.user.id,permission:"finance.payments.verify"});
    const {paymentId}=await context.params;
    const transaction=await verifyManualPayment(paymentId,session.user.id);
    return NextResponse.json({success:true,financialReference:transaction.reference});
  }catch(error){
    const code=error instanceof Error?error.message:"PAYMENT_VERIFICATION_FAILED";
    const messages:Record<string,string>={
      FORBIDDEN:"You do not have permission to verify payments.",
      PAYMENT_NOT_FOUND:"Payment record not found.",
      PAYMENT_NOT_AWAITING_REVIEW:"This payment is not awaiting verification.",
      MANUAL_RECEIPT_REQUIRED:"This action is only for manual bank transfer receipts.",
      PAYMENT_ALLOCATION_MISMATCH:"The payment allocation does not match the submitted amount.",
      PAYMENT_ALREADY_POSTED:"This payment has already been posted to the ledger.",
      PAYMENT_STATE_CHANGED:"This payment was updated by another officer. Refresh the record and try again.",
      BANK_DESTINATION_NOT_FOUND:"The bank destination used for this payment is no longer available.",
    };
    if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2034")return NextResponse.json({error:"This payment was updated by another officer. Refresh the record and try again."},{status:409});
    const status=code==="FORBIDDEN"?403:code==="PAYMENT_NOT_FOUND"?404:code==="PAYMENT_NOT_AWAITING_REVIEW"||code==="PAYMENT_ALREADY_POSTED"||code==="PAYMENT_STATE_CHANGED"?409:400;
    return NextResponse.json({error:messages[code]||"Payment verification failed."},{status});
  }
}
