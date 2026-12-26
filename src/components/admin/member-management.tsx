"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Fingerprint, LoaderCircle, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/dialog";
import { toast } from "sonner";

type MemberRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  membershipNumber: string | null;
  graduationYear: number;
  createdAt: string;
  approvedAt: string | null;
  registrationPaymentVerified: boolean;
  customFields?: Record<string, string | number | boolean> | null;
};

export default function MemberManagement({ canManage = false }: { canManage?: boolean }) {
  const [query,setQuery]=useState("");
  const [search,setSearch]=useState("");
  const [status,setStatus]=useState("");
  const [members,setMembers]=useState<MemberRow[]>([]);
  const [loading,setLoading]=useState(true);
  const [busyId,setBusyId]=useState("");
  const [error,setError]=useState("");
  const [statusTarget,setStatusTarget]=useState<MemberRow|null>(null);
  const [statusAction,setStatusAction]=useState<"SUSPEND"|"RESIGN"|"MARK_DECEASED"|"REINSTATE">("SUSPEND");
  const [statusReason,setStatusReason]=useState("");

  const load=useCallback(async()=>{
    setLoading(true);setError("");
    const params=new URLSearchParams();
    if(search)params.set("q",search);
    if(status)params.set("status",status);
    try{
      const response=await fetch("/api/admin/members?"+params.toString(),{cache:"no-store"});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Member records could not be loaded.");
      setMembers(result.members);
    }catch(reason){setError(reason instanceof Error?reason.message:"Member records could not be loaded.");}
    finally{setLoading(false);}
  },[search,status]);

  useEffect(()=>{void load();},[load]);

  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setSearch(query.trim());}

  async function perform(member:MemberRow,action:"approve"|"issue-membership"){
    setBusyId(member.id);setError("");
    try{
      const response=await fetch("/api/admin/members/"+member.id+"/"+action,{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"The member action could not be completed.");
      toast.success(action==="approve"?"Membership application approved":"Membership identity issued",{description:result.membershipNumber||member.name});
      await load();
    }catch(reason){const message=reason instanceof Error?reason.message:"The member action failed.";setError(message);toast.error("Action not completed",{description:message});}
    finally{setBusyId("");}
  }

  async function submitStatus(){
    if(!statusTarget||statusReason.trim().length<5)return;
    setBusyId(statusTarget.id);setError("");
    try{
      const response=await fetch("/api/admin/members/"+statusTarget.id+"/status",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:statusAction,reason:statusReason.trim()})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Membership status could not be changed.");
      toast.success("Membership status updated",{description:statusTarget.name+" · "+result.member.status});
      setStatusTarget(null);setStatusReason("");await load();
    }catch(reason){const message=reason instanceof Error?reason.message:"Membership status could not be changed.";setError(message);toast.error("Status not changed",{description:message});}
    finally{setBusyId("");}
  }

  return <section className="member-management">
    <div className="member-management-heading"><div><span className="workspace-kicker">MEMBERSHIP REGISTER</span><h2>Every member, one trusted record.</h2><p>Search by name, email, phone or permanent membership number.</p></div><span className="member-result-count">{members.length} RECORDS</span></div>
    <form className="member-search" onSubmit={submit}><span><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search the membership register"/></span><select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option><option value="PENDING">Pending</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="RESIGNED">Resigned</option><option value="DECEASED">Deceased</option></select><button className="button button-dark">Search records</button></form>
    {error&&<p className="auth-error" role="alert">{error}</p>}
    <div className="member-table-wrap"><table className="member-table"><thead><tr><th>MEMBER</th><th>GRADUATING SET</th><th>STATUS</th><th>MEMBERSHIP ID</th><th>APPLICATION</th><th>ACTIONS</th></tr></thead><tbody>
      {loading?<tr><td colSpan={6} className="member-table-empty"><LoaderCircle className="spin-icon" size={18}/> Loading member records</td></tr>:members.length===0?<tr><td colSpan={6} className="member-table-empty">No member records match these filters.</td></tr>:members.map(member=><tr key={member.id}><td><strong>{member.name}</strong><small>{member.email}</small>{member.customFields&&Object.keys(member.customFields).length>0&&<details className="member-custom-details"><summary>Additional details</summary>{Object.entries(member.customFields).map(([key,value])=><small key={key}>{key.replaceAll("_"," ")}: {typeof value==="boolean"?(value?"Yes":"No"):String(value)}</small>)}</details>}</td><td>Set {member.graduationYear}</td><td><span className={"member-state state-"+member.status.toLowerCase()}>{member.status}</span></td><td><span className="member-number">{member.membershipNumber||"Not issued"}</span></td><td><span className={member.registrationPaymentVerified?"payment-verified":"payment-pending"}>{member.registrationPaymentVerified?"PAYMENT VERIFIED":"PAYMENT PENDING"}</span></td><td><div className="member-actions">{canManage ? <>{!member.approvedAt&&<button disabled={busyId===member.id} onClick={()=>perform(member,"approve")} title="Approve application"><CheckCircle2 size={15}/></button>}{member.approvedAt&&member.registrationPaymentVerified&&!member.membershipNumber&&<button disabled={busyId===member.id} onClick={()=>perform(member,"issue-membership")} title="Issue membership ID"><Fingerprint size={15}/></button>}{member.membershipNumber&&<span title="Membership identity issued"><ShieldCheck size={16}/></span>}{member.status==="ACTIVE"&&<button disabled={busyId===member.id} onClick={()=>{setStatusTarget(member);setStatusAction("SUSPEND");setStatusReason("");}} title="Manage membership status"><AlertTriangle size={15}/></button>}{member.status==="SUSPENDED"&&<button disabled={busyId===member.id} onClick={()=>{setStatusTarget(member);setStatusAction("REINSTATE");setStatusReason("");}} title="Reinstate membership"><RefreshCw size={15}/></button>}</> : <span className="member-read-only">View only</span>}</div></td></tr>)}
    </tbody></table></div>
    <p className="member-table-note">Approval and membership issuance are separate actions. A permanent ID can only be issued after application approval and verified registration payment. Membership status changes are recorded in the audit trail and affect public credential verification.</p>
    {canManage && <ConfirmDialog open={Boolean(statusTarget)} onOpenChange={(open)=>{if(!open){setStatusTarget(null);setStatusReason("");}}} title="Change membership status" description={statusTarget?statusTarget.name+" · "+statusTarget.membershipNumber:""}>
      <div className="ajsosa-dialog-form">
        <label>Action<select value={statusAction} onChange={event=>setStatusAction(event.target.value as typeof statusAction)} disabled={statusTarget?.status==="SUSPENDED"}>{statusTarget?.status==="SUSPENDED"?<option value="REINSTATE">Reinstate suspended membership</option>:<><option value="SUSPEND">Suspend membership</option><option value="RESIGN">Record resignation</option><option value="MARK_DECEASED">Mark as deceased</option></>}</select></label>
        <label>Reason<textarea value={statusReason} onChange={event=>setStatusReason(event.target.value)} minLength={5} maxLength={500} rows={3} placeholder="Record the reason for this status change."/></label>
        <button type="button" className="button button-dark" disabled={!statusTarget||statusReason.trim().length<5||busyId===statusTarget.id} onClick={()=>void submitStatus()}>{busyId===statusTarget?.id?"Saving…":"Confirm status change"}</button>
      </div>
    </ConfirmDialog>}
  </section>;
}
