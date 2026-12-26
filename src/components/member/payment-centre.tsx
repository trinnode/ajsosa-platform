"use client";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Building2, CheckCircle2, Clock3, Copy, CreditCard, FileImage, LoaderCircle, Receipt, Wallet } from "lucide-react";
import { toast } from "sonner";

type Obligation={id:string;category:string;periodLabel:string;amountMinor:string;allocatedMinor:string;remainingMinor:string;currency:string;dueAt:string|null};
type Payment={id:string;amountMinor:string;currency:string;category:string;status:string;method:string;submittedAt:string};
type Destination={id:string;name:string;bankName:string;accountName:string;accountNumber:string;currency:string;instructions:string|null};
type Data={obligations:Obligation[];payments:Payment[];destinations:Destination[];onlinePaymentAvailable:boolean};

const money=(minor:string,currency="NGN")=>(Number(minor)/100).toLocaleString("en-NG",{style:"currency",currency,maximumFractionDigits:2});

export default function PaymentCentre(){
 const [data,setData]=useState<Data>({obligations:[],payments:[],destinations:[],onlinePaymentAvailable:false});
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [onlineBusy,setOnlineBusy]=useState(false);
 const [selected,setSelected]=useState("");
 const [selectedDestination,setSelectedDestination]=useState("");
 const [amount,setAmount]=useState("");
 const [file,setFile]=useState<File|null>(null);
 const [error,setError]=useState("");

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{const response=await fetch("/api/me/payments",{cache:"no-store"});const result=await response.json();if(!response.ok)throw new Error(result.error||"Payment information could not be loaded.");setData(result);setSelected(current=>current||result.obligations.find((o:Obligation)=>Number(o.remainingMinor)>0)?.id||"");setSelectedDestination(current=>current||result.destinations[0]?.id||"");}
  catch(reason){setError(reason instanceof Error?reason.message:"Payment information could not be loaded.");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);

 const selectedObligation=data.obligations.find(item=>item.id===selected);
 const remaining=selectedObligation?Number(selectedObligation.remainingMinor):0;
 const outstanding=data.obligations.reduce((sum,item)=>sum+Number(item.remainingMinor),0);

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!selectedObligation||!file||!selectedDestination){setError("Choose an outstanding obligation, bank destination and attach your transfer receipt.");return;}
  const amountMinor=Math.round(Number(amount)*100);
  if(!Number.isFinite(amountMinor)||amountMinor<=0||amountMinor>remaining){setError("Enter an amount within the outstanding balance.");return;}
  setBusy(true);setError("");
  try{
   const presign=await fetch("/api/uploads/receipt/presign",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({fileName:file.name,contentType:file.type,fileSize:file.size})});
   const uploadInfo=await presign.json();if(!presign.ok)throw new Error(uploadInfo.error||"Receipt upload could not be prepared.");
   const upload=await fetch(uploadInfo.uploadUrl,{method:"PUT",headers:{"Content-Type":file.type},body:file});
   if(!upload.ok)throw new Error("Receipt upload failed. Check your connection and try again.");
   const response=await fetch("/api/payments/manual",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({obligationId:selected,destinationId:selectedDestination,amountMinor,receiptObjectKey:uploadInfo.objectKey})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Payment submission failed.");
   toast.success("Receipt submitted for review",{description:"The treasurer can now verify your transfer."});
   setAmount("");setFile(null);await load();
  }catch(reason){const message=reason instanceof Error?reason.message:"Payment submission failed.";setError(message);toast.error("Payment not submitted",{description:message});}
  finally{setBusy(false);}
 }

 async function payOnline(){
  if(!data.onlinePaymentAvailable){setError("Online payments are not configured yet. Use the bank transfer option and submit your receipt.");return;}
  if(!selectedObligation){setError("Choose a payment obligation first.");return;}
  const amountMinor=Math.round(Number(amount)*100);
  if(!Number.isFinite(amountMinor)||amountMinor<=0||amountMinor>remaining){setError("Enter an amount within the outstanding balance.");return;}
  setOnlineBusy(true);setError("");
  try{
   const response=await fetch("/api/payments/paystack/initialize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({obligationId:selected,amountMinor})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Online payment could not be started.");
   window.location.assign(result.authorizationUrl);
  }catch(reason){const message=reason instanceof Error?reason.message:"Online payment could not be started.";setError(message);toast.error("Payment could not be started",{description:message});setOnlineBusy(false);}
 }

 return <section className="payment-centre">
  <div className="payment-centre-heading"><div><span className="workspace-kicker">YOUR FINANCIAL RECORD</span><h2>Contributions, clearly recorded.</h2><p>Review your dues and submit a transfer receipt for verification.</p></div><div className="payment-outstanding"><small>TOTAL OUTSTANDING</small><strong>{money(String(outstanding))}</strong></div></div>
  {error&&<p className="auth-error" role="alert">{error}</p>}
  {data.obligations.some(item=>item.category==="MONTHLY_DUES")&&<section className="payment-panel monthly-tracker"><div className="panel-heading"><div><span className="workspace-kicker">MONTHLY CONTRIBUTION RECORD</span><h3>Your months, accounted for.</h3></div><span className="monthly-paid-count">{data.obligations.filter(item=>item.category==="MONTHLY_DUES"&&Number(item.remainingMinor)===0).length} PAID</span></div><div className="monthly-period-grid">{data.obligations.filter(item=>item.category==="MONTHLY_DUES").map(item=>{const paid=Number(item.remainingMinor)===0;const pending=Number(item.allocatedMinor)>0&&!paid;return <div className={"monthly-period "+(paid?"is-paid":pending?"is-pending":"is-due")} key={item.id}>{paid?<CheckCircle2 size={15}/>:<Clock3 size={14}/>}<strong>{item.periodLabel}</strong><small>{paid?"Paid":pending?"Under review":"Outstanding"}</small></div>;})}</div></section>}
  <div className="payment-centre-grid"><section className="payment-panel"><div className="panel-heading"><div><span className="workspace-kicker">YOUR OBLIGATIONS</span><h3>Dues and contributions</h3></div><Wallet size={18}/></div>
   {loading?<p className="workspace-empty">Loading your financial record…</p>:data.obligations.length===0?<p className="workspace-empty">No payment obligations have been assigned to your account yet.</p>:data.obligations.map(item=><article className="obligation-row" key={item.id}><div><strong>{item.category.replaceAll("_"," ")}</strong><small>{item.periodLabel}{item.dueAt?" · Due "+new Date(item.dueAt).toLocaleDateString("en-GB"):""}</small><div className="obligation-progress"><span style={{width:Math.min(100,Number(item.allocatedMinor)/Math.max(1,Number(item.amountMinor))*100)+"%"}}/></div></div><div><b>{money(item.remainingMinor,item.currency)}</b><small>of {money(item.amountMinor,item.currency)}</small></div></article>)}
  </section><section className="payment-panel bank-panel"><span className="workspace-kicker">OFFICIAL BANK DESTINATION</span><h3>Make your transfer.</h3>{data.destinations.length?data.destinations.map(destination=><div className="bank-destination" key={destination.id}><div className="bank-destination-icon"><Building2 size={18}/></div><div><small>{destination.name}</small><strong>{destination.bankName}</strong><span>{destination.accountName}</span><b>{destination.accountNumber}</b>{destination.instructions&&<p>{destination.instructions}</p>}</div><button onClick={()=>{void navigator.clipboard.writeText(destination.accountNumber);toast.success("Account number copied");}} aria-label="Copy account number"><Copy size={15}/></button></div>):<p className="workspace-empty">The association has not configured a bank destination yet.</p>}</section></div>
  <section className="payment-panel payment-submit-panel"><div className="panel-heading"><div><span className="workspace-kicker">BANK TRANSFER SUBMISSION</span><h3>Upload your payment evidence.</h3></div><Receipt size={19}/></div><form className="payment-submit-form" onSubmit={submit}><label>Payment obligation<select required value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose an outstanding item</option>{data.obligations.filter(item=>Number(item.remainingMinor)>0).map(item=><option key={item.id} value={item.id}>{item.category.replaceAll("_"," ")} · {item.periodLabel} · {money(item.remainingMinor,item.currency)} remaining</option>)}</select></label><label>Pay into association account<select required value={selectedDestination} onChange={e=>setSelectedDestination(e.target.value)}><option value="">Choose bank destination</option>{data.destinations.map(destination=><option key={destination.id} value={destination.id}>{destination.bankName} · {destination.accountName} · {destination.accountNumber}</option>)}</select></label><label>Amount transferred in naira<input type="number" min="1" step="0.01" required value={amount} onChange={e=>setAmount(e.target.value)} placeholder="For example, 15000"/></label><label className="receipt-file-label">Transfer receipt<span className="receipt-file-control"><FileImage size={18}/><span>{file?file.name:"Choose JPG, PNG or PDF, up to 5 MB"}</span><input type="file" accept="image/jpeg,image/png,application/pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/></span></label><div className="payment-submit-actions"><button type="button" className="button button-online" onClick={()=>void payOnline()} disabled={onlineBusy||!data.onlinePaymentAvailable||!selectedObligation||remaining===0}>{onlineBusy?<LoaderCircle size={15} className="spin-icon"/>:<CreditCard size={15}/>} {onlineBusy?"Opening secure payment":data.onlinePaymentAvailable?"Pay securely online":"Online payment unavailable"}</button><button className="button button-dark" disabled={busy||!selectedObligation||!selectedDestination||remaining===0}>{busy?<LoaderCircle className="spin-icon" size={15}/>:<ArrowUpRight size={15}/>} {busy?"Uploading and submitting":"Submit transfer receipt"}</button></div></form>{!data.onlinePaymentAvailable&&<p className="payment-provider-note">Online checkout will appear when the association connects its Paystack account. You can still submit a bank transfer receipt for verification.</p>}<p className="payment-review-note"><Clock3 size={14}/> Your receipt remains pending until an authorised finance officer verifies the transfer. A screenshot alone does not mark dues as paid.</p></section>
  <section className="payment-panel"><div className="panel-heading"><div><span className="workspace-kicker">PAYMENT HISTORY</span><h3>Recent submissions</h3></div><Receipt size={18}/></div>{data.payments.length?data.payments.map(payment=><div className="payment-history-row" key={payment.id}><span className="payment-history-icon"><Receipt size={16}/></span><div><strong>{payment.category.replaceAll("_"," ")}</strong><small>{new Date(payment.submittedAt).toLocaleDateString("en-GB")} · {payment.method.replaceAll("_"," ")}</small></div><b>{money(payment.amountMinor,payment.currency)}</b><span className={"payment-state payment-state-"+payment.status.toLowerCase()}>{payment.status.replaceAll("_"," ")}</span></div>):<p className="workspace-empty">Your submitted payments will appear here.</p>}</section>
 </section>;
}
