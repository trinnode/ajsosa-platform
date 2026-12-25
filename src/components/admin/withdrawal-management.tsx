"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Banknote, CheckCircle2, Clock3, LockKeyhole, Plus, ShieldCheck, XCircle } from "lucide-react";
import { toast } from "sonner";

type Withdrawal={id:string;amountMinor:string;currency:string;bankName:string;accountName:string;accountNumber:string;purpose:string;status:string;createdAt:string;requiredApprovals:number;approvals:number;decisions:{name:string;decision:string;note:string|null;decidedAt:string}[]};
type Approval={id:string;withdrawalId:string;amountMinor:string;currency:string;purpose:string;bankName:string;accountName:string;accountNumber:string;requiredApprovals:number;approvalCount:number;createdAt:string;expiresAt:string|null;decisions:{name:string;decision:string;note:string|null;decidedAt:string}[]};
const money=(minor:string,currency="NGN")=>(Number(minor)/100).toLocaleString("en-NG",{style:"currency",currency,maximumFractionDigits:2});

export default function WithdrawalManagement(){
 const [tab,setTab]=useState("Requests");
 const [withdrawals,setWithdrawals]=useState<Withdrawal[]>([]);
 const [approvals,setApprovals]=useState<Approval[]>([]);
 const [canManage,setCanManage]=useState(false);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState("");
 const [error,setError]=useState("");
 const [amount,setAmount]=useState("");
 const [bankName,setBankName]=useState("");
 const [bankCode,setBankCode]=useState("");
 const [accountName,setAccountName]=useState("");
 const [accountNumber,setAccountNumber]=useState("");
 const [purpose,setPurpose]=useState("");

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  const [requestResponse,approvalResponse]=await Promise.all([
   fetch("/api/admin/withdrawals",{cache:"no-store"}),
   fetch("/api/me/approvals",{cache:"no-store"}),
  ]);
  const [requestData,approvalData]=await Promise.all([requestResponse.json(),approvalResponse.json()]);
  if(requestResponse.ok){setWithdrawals(requestData.withdrawals);setCanManage(true);}else{setCanManage(false);if(requestResponse.status!==403)setError(requestData.error||"Withdrawal records unavailable.");}
  if(approvalResponse.ok)setApprovals(approvalData.approvals);
  else if(approvalResponse.status!==403)setError(approvalData.error||"Approval requests unavailable.");
  setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);

 async function create(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy("create");setError("");
  try{
   const response=await fetch("/api/admin/withdrawals",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({amountMinor:Math.round(Number(amount)*100),bankName,bankCode,accountName,accountNumber,purpose})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Withdrawal request could not be created.");
   toast.success("Withdrawal sent for approval",{description:result.requiredApprovals+" authorised signatures required."});
   setAmount("");setBankName("");setBankCode("");setAccountName("");setAccountNumber("");setPurpose("");await load();
  }catch(reason){const message=reason instanceof Error?reason.message:"Withdrawal request failed.";setError(message);toast.error("Withdrawal not submitted",{description:message});}
  finally{setBusy("");}
 }

 async function decide(id:string,decision:"APPROVE"|"REJECT"){
  setBusy(id);setError("");
  try{
   const response=await fetch("/api/approvals/"+id+"/decision",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({decision})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Your decision could not be recorded.");
   toast.success(decision==="APPROVE"?"Approval recorded":"Withdrawal rejected",{description:result.status==="APPROVED"?"The required approval threshold has been reached.":result.status==="PENDING"?"More authorised signatures are required.":"Request closed."});
   await load();
  }catch(reason){const message=reason instanceof Error?reason.message:"Approval decision failed.";setError(message);toast.error("Decision not recorded",{description:message});}
  finally{setBusy("");}
 }

 return <section className="withdrawal-management">
  <div className="withdrawal-heading"><div><span className="workspace-kicker">ASSOCIATION TREASURY</span><h2>Every withdrawal, accountable.</h2><p>Requests move through the configured executive approval threshold before payout.</p></div><span className="withdrawal-lock"><LockKeyhole size={15}/> MULTI SIGNATURE CONTROL</span></div>
  <div className="finance-tabs">{["Requests","My approvals"].map(item=><button key={item} onClick={()=>setTab(item)} className={tab===item?"active":""}>{item}</button>)}</div>
  {error&&<p className="auth-error" role="alert">{error}</p>}
  {tab==="Requests"&&<>{canManage&&<section className="finance-panel"><span className="workspace-kicker">NEW WITHDRAWAL REQUEST</span><h3>Initiate a treasury transfer.</h3><p className="finance-intro">The request will be routed to the active withdrawal approval policy. The initiator cannot sign their own request unless the policy explicitly permits it.</p><form className="finance-form" onSubmit={create}><label>Amount in naira<input type="number" min="1" step="0.01" required value={amount} onChange={e=>setAmount(e.target.value)} placeholder="250000"/></label><label>Bank name<input required value={bankName} onChange={e=>setBankName(e.target.value)} placeholder="Receiving bank"/></label><label>Bank code<input required value={bankCode} onChange={e=>setBankCode(e.target.value)} placeholder="Paystack bank code"/></label><label>Account name<input required value={accountName} onChange={e=>setAccountName(e.target.value)} placeholder="Beneficiary name"/></label><label>Account number<input required inputMode="numeric" minLength={10} maxLength={20} value={accountNumber} onChange={e=>setAccountNumber(e.target.value)} placeholder="Account number"/></label><label>Purpose and supporting reason<textarea required minLength={8} rows={3} value={purpose} onChange={e=>setPurpose(e.target.value)} placeholder="Explain the purpose of this withdrawal"/></label><button className="button button-dark" disabled={busy==="create"}><Plus size={15}/>{busy==="create"?"Submitting request":"Submit for executive approval"}</button></form></section>}
  <section className="finance-panel"><div className="panel-heading"><div><span className="workspace-kicker">WITHDRAWAL REGISTER</span><h3>Request history</h3></div><Banknote size={18}/></div>{loading?<p className="workspace-empty">Loading withdrawal records…</p>:!canManage?<p className="workspace-empty">Your current office does not have permission to initiate or view all withdrawal requests. Signatory requests appear under My approvals.</p>:withdrawals.length===0?<p className="workspace-empty">No withdrawal requests have been initiated.</p>:withdrawals.map(item=><article className="withdrawal-row" key={item.id}><div className="withdrawal-row-main"><strong>{money(item.amountMinor,item.currency)}</strong><span>{item.purpose}</span><small>{item.bankName} · {item.accountName} · {item.accountNumber}</small><small>{new Date(item.createdAt).toLocaleString("en-GB")}</small></div><div className="withdrawal-row-status"><span className={"meeting-status status-"+item.status.toLowerCase()}>{item.status.replaceAll("_"," ")}</span><div className="approval-progress"><span style={{width:Math.min(100,item.approvals/item.requiredApprovals*100)+"%"}}/></div><small>{item.approvals} of {item.requiredApprovals} signatures</small></div></article>)}</section></>}
  {tab==="My approvals"&&<section className="finance-panel"><div className="panel-heading"><div><span className="workspace-kicker">YOUR SIGNATORY DESK</span><h3>Requests awaiting your decision.</h3></div><ShieldCheck size={18}/></div>{loading?<p className="workspace-empty">Loading approval requests…</p>:approvals.length===0?<p className="workspace-empty">There are no withdrawal requests awaiting your signature.</p>:approvals.map(item=><article className="approval-card" key={item.id}><div className="approval-card-top"><span className="workspace-kicker">WITHDRAWAL APPROVAL</span><span><Clock3 size={12}/> {item.expiresAt?"Expires "+new Date(item.expiresAt).toLocaleDateString("en-GB"):"No expiry"}</span></div><strong className="approval-amount">{money(item.amountMinor,item.currency)}</strong><p>{item.purpose}</p><div className="approval-bank-details"><span>{item.bankName}</span><strong>{item.accountName}</strong><b>{item.accountNumber}</b></div><div className="approval-progress"><span style={{width:Math.min(100,item.approvalCount/item.requiredApprovals*100)+"%"}}/></div><small className="approval-count">{item.approvalCount} of {item.requiredApprovals} required signatures recorded</small>{item.decisions.map((decision,index)=><small className="approval-decision" key={index}>{decision.name} · {decision.decision}</small>)}<div className="approval-actions"><button disabled={busy===item.id} onClick={()=>void decide(item.id,"APPROVE")}><CheckCircle2 size={15}/> Approve</button><button disabled={busy===item.id} onClick={()=>void decide(item.id,"REJECT")}><XCircle size={15}/> Reject</button></div></article>)}</section>}
  <p className="withdrawal-disclaimer">Approval completion authorises the request. Bank payout execution and provider reconciliation must be enabled separately before money is transferred.</p>
 </section>;
}
