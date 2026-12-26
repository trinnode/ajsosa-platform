"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Banknote, Building2, CheckCircle2, FileText, Plus, Receipt, Wallet } from "lucide-react";
import { toast } from "sonner";

type PaymentRow={id:string;memberName:string;email:string;membershipNumber:string|null;graduationYear:number;amountMinor:string;currency:string;category:string;status:string;method:string;provider:string;submittedAt:string;receiptAvailable:boolean;allocations:{category:string;period:string;amountMinor:string}[]};
type Destination={id:string;name:string;bankName:string;accountName:string;accountNumber:string;currency:string;isActive:boolean};
type SetOption={id:string;graduationYear:number};

const money=(minor:string,currency="NGN")=>(Number(minor)/100).toLocaleString("en-NG",{style:"currency",currency,maximumFractionDigits:2});

export default function FinanceManagement({canManage=false,canManageDues=false,canVerifyPayments=false,canReadPayments=false,canReadDestinations=false,canManageGeneralDues=false}:{canManage?:boolean;canManageDues?:boolean;canVerifyPayments?:boolean;canReadPayments?:boolean;canReadDestinations?:boolean;canManageGeneralDues?:boolean}){
 const [tab,setTab]=useState(canReadPayments?"Payments":canManageDues?"Dues":"Bank destinations");
 const [payments,setPayments]=useState<PaymentRow[]>([]);
 const [destinations,setDestinations]=useState<Destination[]>([]);
 const [sets,setSets]=useState<SetOption[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [busyId,setBusyId]=useState("");
 const [rejectId,setRejectId]=useState("");
 const [rejectReason,setRejectReason]=useState("");
 const [bankName,setBankName]=useState("");
 const [accountName,setAccountName]=useState("");
 const [accountNumber,setAccountNumber]=useState("");
 const [destinationName,setDestinationName]=useState("Primary association account");
 const [instructions,setInstructions]=useState("");
 const [category,setCategory]=useState("ANNUAL_DUES");
 const [period,setPeriod]=useState("2027");
 const [amount,setAmount]=useState("");
 const [scope,setScope]=useState(canManageGeneralDues?"ASSOCIATION":"SET");
 const [setId,setSetId]=useState("");
 const [dueAt,setDueAt]=useState("");

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const [paymentResponse,bankResponse,setResponse]=await Promise.all([
    canReadPayments?fetch("/api/admin/payments",{cache:"no-store"}):Promise.resolve(null),
    canReadDestinations?fetch("/api/admin/bank-destinations",{cache:"no-store"}):Promise.resolve(null),
    canManageDues?fetch("/api/admin/dues/sets",{cache:"no-store"}):Promise.resolve(null),
   ]);
   const [paymentData,bankData,setData]=await Promise.all([
    paymentResponse?paymentResponse.json():Promise.resolve({payments:[]}),
    bankResponse?bankResponse.json():Promise.resolve({destinations:[]}),
    setResponse?setResponse.json():Promise.resolve({sets:[]}),
   ]);
   if(paymentResponse&&!paymentResponse.ok)throw new Error(paymentData.error||"Payment records unavailable.");
   if(bankResponse&&!bankResponse.ok)throw new Error(bankData.error||"Bank destinations unavailable.");
   if(setResponse&&!setResponse.ok)throw new Error(setData.error||"Graduating sets unavailable.");
   setPayments(paymentData.payments||[]);setDestinations(bankData.destinations||[]);setSets(setData.sets||[]);
  }catch(reason){setError(reason instanceof Error?reason.message:"Finance records could not be loaded.");}
  finally{setLoading(false);}
 },[canReadPayments,canReadDestinations,canManageDues]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{if(!canManageGeneralDues&&sets.length>0&&!setId)setSetId(sets[0].id);},[canManageGeneralDues,sets,setId]);

 async function verify(id:string){
  setBusyId(id);setError("");
  try{const response=await fetch("/api/admin/payments/"+id+"/verify",{method:"POST"});const result=await response.json();if(!response.ok)throw new Error(result.error||"Payment verification failed.");toast.success("Payment verified and posted",{description:result.financialReference});await load();}
  catch(reason){const message=reason instanceof Error?reason.message:"Payment verification failed.";setError(message);toast.error("Payment not verified",{description:message});}
  finally{setBusyId("");}
 }
 async function reconcile(id:string){
  setBusyId(id);setError("");
  try{const response=await fetch("/api/admin/payments/"+id+"/reconcile",{method:"POST"});const result=await response.json();if(!response.ok)throw new Error(result.error||"Payment reconciliation failed.");if(result.pending){toast.message("Payment is still pending",{description:"Paystack has not confirmed a successful or failed charge."});}else toast.success(result.alreadySettled?"Payment was already settled":"Paystack status reconciled");await load();}
  catch(reason){const message=reason instanceof Error?reason.message:"Payment reconciliation failed.";setError(message);toast.error("Payment not reconciled",{description:message});}
  finally{setBusyId("");}
 }
 async function reject(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!rejectId)return;setBusyId(rejectId);
  try{const response=await fetch("/api/admin/payments/"+rejectId+"/reject",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({reason:rejectReason})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Payment rejection failed.");toast.success("Receipt rejected");setRejectId("");setRejectReason("");await load();}
  catch(reason){const message=reason instanceof Error?reason.message:"Payment rejection failed.";setError(message);toast.error("Receipt not rejected",{description:message});}
  finally{setBusyId("");}
 }
 async function createDestination(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusyId("destination");
  try{const response=await fetch("/api/admin/bank-destinations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:destinationName,bankName,accountName,accountNumber,instructions})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Bank destination could not be saved.");toast.success("Bank destination saved");setBankName("");setAccountName("");setAccountNumber("");setInstructions("");await load();}
  catch(reason){const message=reason instanceof Error?reason.message:"Bank destination could not be saved.";setError(message);toast.error("Destination not saved",{description:message});}
  finally{setBusyId("");}
 }
 async function generateDues(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusyId("dues");
  try{const response=await fetch("/api/admin/dues/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({category,periodLabel:period,amountMinor:Math.round(Number(amount)*100),scope,graduatingSetId:scope==="SET"?setId:undefined,dueAt:dueAt?new Date(dueAt).toISOString():undefined})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Dues could not be generated.");toast.success("Dues obligations generated",{description:result.createdCount+" member records created"});setAmount("");}
  catch(reason){const message=reason instanceof Error?reason.message:"Dues could not be generated.";setError(message);toast.error("Dues not generated",{description:message});}
  finally{setBusyId("");}
 }

 return <section className="finance-management">
  <div className="finance-heading"><div><span className="workspace-kicker">TREASURY AND MEMBER CONTRIBUTIONS</span><h2>Every naira, properly accounted for.</h2><p>Review receipts, configure bank destinations and issue dues obligations.</p></div><span className="finance-ledger-mark"><Banknote size={20}/> DOUBLE ENTRY READY</span></div>
  <div className="finance-tabs">{[...(canReadPayments?["Payments"]:[]),...(canManageDues?["Dues"]:[]),...(canReadDestinations?["Bank destinations"]:[])].map(item=><button key={item} onClick={()=>setTab(item)} className={tab===item?"active":""}>{item}</button>)}</div>
  {error&&<p className="auth-error" role="alert">{error}</p>}
  {canReadPayments&&tab==="Payments"&&<section className="finance-panel"><div className="panel-heading"><div><span className="workspace-kicker">PAYMENT VERIFICATION QUEUE</span><h3>Submitted receipts</h3></div><Receipt size={18}/></div>{loading?<p className="workspace-empty">Loading payment records…</p>:payments.length===0?<p className="workspace-empty">There are no payment records yet.</p>:payments.map(payment=><article className="finance-payment-row" key={payment.id}><div className="finance-payment-avatar">{payment.memberName.split(" ").map(x=>x[0]).slice(0,2).join("")}</div><div className="finance-payment-main"><strong>{payment.memberName}</strong><small>Set {payment.graduationYear} · {payment.category.replaceAll("_"," ")} · {new Date(payment.submittedAt).toLocaleString("en-GB")}</small><small>{payment.email} · {payment.membershipNumber||"Membership ID pending"}</small><span className={"payment-state payment-state-"+payment.status.toLowerCase()}>{payment.status.replaceAll("_"," ")}</span></div><div className="finance-payment-amount"><strong>{money(payment.amountMinor,payment.currency)}</strong><small>{payment.method.replaceAll("_"," ")}</small></div><div className="finance-payment-actions">{payment.receiptAvailable&&<Link href={"/api/admin/payments/"+payment.id+"/receipt"} target="_blank" rel="noreferrer" title="View private receipt"><FileText size={15}/></Link>}{canVerifyPayments&&payment.status==="UNDER_REVIEW"&&<><button disabled={busyId===payment.id} onClick={()=>verify(payment.id)} title="Verify payment"><CheckCircle2 size={15}/></button><button className="reject-action" disabled={busyId===payment.id} onClick={()=>{setRejectId(payment.id);setRejectReason("");}} title="Reject receipt">×</button></>}{canVerifyPayments&&payment.status==="PENDING"&&payment.method==="PAYSTACK"&&payment.provider==="PAYSTACK"&&<button disabled={busyId===payment.id} onClick={()=>void reconcile(payment.id)} title="Reconcile with Paystack"><ArrowUpRight size={15}/> Reconcile</button>}</div>{rejectId===payment.id&&<form className="payment-reject-form" onSubmit={reject}><input required minLength={5} value={rejectReason} onChange={e=>setRejectReason(e.target.value)} placeholder="Reason for rejecting this receipt"/><button disabled={busyId===payment.id}>Confirm rejection</button><button type="button" onClick={()=>setRejectId("")}>Cancel</button></form>}</article>)}</section>}
  {canManageDues&&tab==="Dues"&&<section className="finance-panel"><span className="workspace-kicker">FLEXIBLE PAYMENT OBLIGATIONS</span><h3>Issue dues to members.</h3><p className="finance-intro">Create annual dues, monthly dues, levies or special contributions for the whole association or a graduating set.</p><form className="finance-form" onSubmit={generateDues}><label>Contribution category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="ANNUAL_DUES">Annual dues</option><option value="MONTHLY_DUES">Monthly dues</option><option value="REGISTRATION">Registration fee</option><option value="DEVELOPMENT_LEVY">Development levy</option><option value="WELFARE_CONTRIBUTION">Welfare contribution</option><option value="EVENT_CONTRIBUTION">Event contribution</option><option value="SPECIAL_DONATION">Special donation</option></select></label><label>Period or reference<input required value={period} onChange={e=>setPeriod(e.target.value)} placeholder="2027 or January 2027"/></label><label>Amount in naira<input required type="number" min="1" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="15000"/></label><label>Apply to<select value={scope} onChange={e=>setScope(e.target.value)}>{canManageGeneralDues&&<option value="ASSOCIATION">All eligible members</option>}<option value="SET">One graduating set</option></select></label>{scope==="SET"&&<label>Graduating set<select required value={setId} onChange={e=>setSetId(e.target.value)}><option value="">Choose a set</option>{sets.map(set=><option key={set.id} value={set.id}>Set {set.graduationYear}</option>)}</select></label>}{scope==="SET"&&sets.length===0&&<p className="workspace-empty">No graduating sets are available within your current finance permissions.</p>}<label>Due date <small>(optional)</small><input type="date" value={dueAt} onChange={e=>setDueAt(e.target.value)}/></label><button className="button button-dark" disabled={busyId==="dues"||(scope==="SET"&&!setId)}><Plus size={15}/> {busyId==="dues"?"Generating obligations":"Generate member obligations"}</button></form></section>}
  {canReadDestinations&&tab==="Bank destinations"&&<div className="finance-bank-grid"><section className="finance-panel"><span className="workspace-kicker">CURRENT DESTINATIONS</span><h3>Where members can pay.</h3>{destinations.length?destinations.map(destination=><div className="finance-bank-row" key={destination.id}><Building2 size={17}/><div><strong>{destination.name}</strong><small>{destination.bankName} · {destination.accountName}</small><b>{destination.accountNumber}</b></div><span>{destination.isActive?"ACTIVE":"INACTIVE"}</span></div>):<p className="workspace-empty">No bank destination has been configured.</p>}</section>{canManage&&<section className="finance-panel"><span className="workspace-kicker">ADD DESTINATION</span><h3>Association bank account.</h3><form className="finance-form" onSubmit={createDestination}><label>Account label<input required value={destinationName} onChange={e=>setDestinationName(e.target.value)}/></label><label>Bank name<input required value={bankName} onChange={e=>setBankName(e.target.value)}/></label><label>Account name<input required value={accountName} onChange={e=>setAccountName(e.target.value)}/></label><label>Account number<input required inputMode="numeric" minLength={10} maxLength={20} value={accountNumber} onChange={e=>setAccountNumber(e.target.value)}/></label><label>Transfer instructions<textarea rows={3} value={instructions} onChange={e=>setInstructions(e.target.value)}/></label><button className="button button-dark" disabled={busyId==="destination"}><Plus size={15}/> Save bank destination</button></form></section>}</div>}
 </section>;
}
