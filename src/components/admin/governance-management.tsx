"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Crown, Fingerprint, Plus, ShieldCheck, UserRoundCog, Users, X } from "lucide-react";
import { toast } from "sonner";

type Position={id:string;code:string;name:string;scope:string;isActive:boolean;permissionKeys:string[];assignments:{id:string;userId:string;name:string;email:string;scopeType:string;scopeId:string|null;startsAt:string;endsAt:string|null}[]};
type Permission={key:string;description:string|null};
type Member={id:string;name:string;email:string;graduationYear:number};
type SetOption={id:string;graduationYear:number};
type Policy={id:string;name:string;version:number;requiredApprovals:number;allowedPositionCodes:string[];initiatorMayApprove:boolean;minimumAmountMinor:string|null;maximumAmountMinor:string|null};

export default function GovernanceManagement(){
 const [tab,setTab]=useState("Appointments");
 const [positions,setPositions]=useState<Position[]>([]);
 const [permissions,setPermissions]=useState<Permission[]>([]);
 const [members,setMembers]=useState<Member[]>([]);
 const [sets,setSets]=useState<SetOption[]>([]);
 const [policy,setPolicy]=useState<Policy|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState("");
 const [memberId,setMemberId]=useState("");
 const [positionId,setPositionId]=useState("");
 const [scopeId,setScopeId]=useState("");
 const [positionCode,setPositionCode]=useState("");
 const [positionName,setPositionName]=useState("");
 const [positionScope,setPositionScope]=useState("ASSOCIATION");
 const [selectedPermissions,setSelectedPermissions]=useState<string[]>([]);
 const [requiredApprovals,setRequiredApprovals]=useState(2);
 const [allowedCodes,setAllowedCodes]=useState<string[]>(["PRESIDENT","TREASURER","SECRETARY"]);
 const [initiatorMayApprove,setInitiatorMayApprove]=useState(false);
 const [minimumAmount,setMinimumAmount]=useState("");
 const [maximumAmount,setMaximumAmount]=useState("");

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const [positionResponse,memberResponse,meetingResponse,policyResponse]=await Promise.all([
    fetch("/api/admin/governance/positions",{cache:"no-store"}),
    fetch("/api/admin/members?limit=100",{cache:"no-store"}),
    fetch("/api/admin/meetings",{cache:"no-store"}),
    fetch("/api/admin/governance/approval-policies/withdrawal",{cache:"no-store"}),
   ]);
   const [positionData,memberData,meetingData,policyData]=await Promise.all([positionResponse.json(),memberResponse.json(),meetingResponse.json(),policyResponse.json()]);
   if(!positionResponse.ok)throw new Error(positionData.error||"Governance records unavailable.");
   setPositions(positionData.positions);setPermissions(positionData.permissions);
   if(memberResponse.ok)setMembers(memberData.members);
   if(meetingResponse.ok)setSets(meetingData.sets);
   if(policyResponse.ok&&policyData.policy){
    setPolicy(policyData.policy);setRequiredApprovals(policyData.policy.requiredApprovals);setAllowedCodes(policyData.policy.allowedPositionCodes);
    setInitiatorMayApprove(policyData.policy.initiatorMayApprove);
    setMinimumAmount(policyData.policy.minimumAmountMinor?String(Number(policyData.policy.minimumAmountMinor)/100):"");
    setMaximumAmount(policyData.policy.maximumAmountMinor?String(Number(policyData.policy.maximumAmountMinor)/100):"");
   }
  }catch(reason){setError(reason instanceof Error?reason.message:"Governance records unavailable.");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);

 const selectedPosition=positions.find(item=>item.id===positionId);
 async function assign(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy("assign");setError("");
  try{
   const response=await fetch("/api/admin/governance/assignments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({userId:memberId,positionId,scopeType:selectedPosition?.scope||"ASSOCIATION",scopeId:selectedPosition?.scope==="SET"?scopeId:undefined})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Appointment could not be created.");
   toast.success("Executive appointment recorded",{description:result.assignment.name+" · "+result.assignment.position});
   setMemberId("");setPositionId("");setScopeId("");await load();
  }catch(reason){const message=reason instanceof Error?reason.message:"Appointment failed.";setError(message);toast.error("Appointment not saved",{description:message});}
  finally{setBusy("");}
 }
 async function revoke(id:string){
  setBusy(id);
  try{const response=await fetch("/api/admin/governance/assignments/"+id+"/revoke",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({reason:"Appointment ended by association administration."})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Appointment could not be revoked.");toast.success("Appointment revoked");await load();}
  catch(reason){const message=reason instanceof Error?reason.message:"Appointment could not be revoked.";setError(message);toast.error("Revocation failed",{description:message});}
  finally{setBusy("");}
 }
 async function createPosition(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy("position");
  try{const response=await fetch("/api/admin/governance/positions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:positionCode,name:positionName,scope:positionScope,permissionKeys:selectedPermissions})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Position could not be created.");toast.success("Executive position created");setPositionCode("");setPositionName("");setSelectedPermissions([]);await load();}
  catch(reason){const message=reason instanceof Error?reason.message:"Position could not be created.";setError(message);toast.error("Position not saved",{description:message});}
  finally{setBusy("");}
 }
 async function savePolicy(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy("policy");
  try{const response=await fetch("/api/admin/governance/approval-policies/withdrawal",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({requiredApprovals,allowedPositionCodes:allowedCodes,initiatorMayApprove,minimumAmountMinor:minimumAmount?Math.round(Number(minimumAmount)*100):undefined,maximumAmountMinor:maximumAmount?Math.round(Number(maximumAmount)*100):undefined})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Approval policy could not be saved.");toast.success("Withdrawal policy version "+result.policy.version+" published");await load();}
  catch(reason){const message=reason instanceof Error?reason.message:"Policy update failed.";setError(message);toast.error("Policy not saved",{description:message});}
  finally{setBusy("");}
 }
 function togglePermission(key:string){setSelectedPermissions(current=>current.includes(key)?current.filter(item=>item!==key):[...current,key]);}
 function togglePosition(code:string){setAllowedCodes(current=>current.includes(code)?current.filter(item=>item!==code):[...current,code]);}

 return <section className="governance-management">
  <div className="governance-heading"><div><span className="workspace-kicker">ASSOCIATION GOVERNANCE</span><h2>Leadership with clear authority.</h2><p>Appointments, position permissions and financial approval policies.</p></div><span className="governance-shield"><ShieldCheck size={16}/> VERSIONED CONTROL</span></div>
  <div className="finance-tabs">{["Appointments","Positions","Withdrawal policy"].map(item=><button key={item} onClick={()=>setTab(item)} className={tab===item?"active":""}>{item}</button>)}</div>
  {error&&<p className="auth-error" role="alert">{error}</p>}
  {loading?<p className="workspace-empty">Loading governance records…</p>:tab==="Appointments"?<>
   <section className="finance-panel"><span className="workspace-kicker">APPOINT AN EXISTING MEMBER</span><h3>Assign an association office.</h3><form className="finance-form" onSubmit={assign}><label>Member<select required value={memberId} onChange={e=>setMemberId(e.target.value)}><option value="">Find a registered member</option>{members.map(member=><option key={member.id} value={member.id}>{member.name} · Set {member.graduationYear} · {member.email}</option>)}</select></label><label>Executive position<select required value={positionId} onChange={e=>setPositionId(e.target.value)}><option value="">Choose an office</option>{positions.filter(item=>item.isActive).map(item=><option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></label>{selectedPosition?.scope==="SET"&&<label>Graduating set<select required value={scopeId} onChange={e=>setScopeId(e.target.value)}><option value="">Choose a set</option>{sets.map(set=><option key={set.id} value={set.id}>Set {set.graduationYear}</option>)}</select></label>}<button className="button button-dark" disabled={busy==="assign"}><Plus size={15}/> {busy==="assign"?"Recording appointment":"Assign position"}</button></form></section>
   {positions.map(position=><section className="position-group" key={position.id}><div className="position-group-heading"><div><span className="workspace-kicker">{position.scope}</span><h3>{position.name}</h3></div><span>{position.code}</span></div><div className="position-permissions">{position.permissionKeys.map(key=><span key={key}>{key}</span>)}</div>{position.assignments.length?position.assignments.map(assignment=><div className="appointment-row" key={assignment.id}><div><strong>{assignment.name}</strong><small>{assignment.email} · {assignment.scopeType==="SET"?"Set scope": "Association wide"}</small></div><small>{new Date(assignment.startsAt).toLocaleDateString("en-GB")}</small><button disabled={busy===assignment.id} onClick={()=>void revoke(assignment.id)} title="Revoke appointment"><X size={15}/></button></div>):<p className="workspace-empty">No current appointment.</p>}</section>)}
  </>:tab==="Positions"?<section className="finance-panel"><span className="workspace-kicker">CUSTOM EXECUTIVE STRUCTURE</span><h3>Create an office or committee role.</h3><form className="finance-form" onSubmit={createPosition}><label>Position name<input required value={positionName} onChange={e=>setPositionName(e.target.value)} placeholder="For example, Public Relations Officer"/></label><label>Unique position code<input required value={positionCode} onChange={e=>setPositionCode(e.target.value.toUpperCase().replaceAll(" ","_"))} placeholder="PUBLIC_RELATIONS_OFFICER"/></label><label>Position scope<select value={positionScope} onChange={e=>setPositionScope(e.target.value)}><option value="ASSOCIATION">Association</option><option value="SET">Graduating set</option><option value="COMMITTEE">Committee</option></select></label><div className="permission-picker"><span className="workspace-kicker">PERMISSIONS</span><div>{permissions.map(permission=><label key={permission.key}><input type="checkbox" checked={selectedPermissions.includes(permission.key)} onChange={()=>togglePermission(permission.key)}/><span><b>{permission.key}</b><small>{permission.description}</small></span></label>)}</div></div><button className="button button-dark" disabled={busy==="position"}><Plus size={15}/> Create position</button></form></section>:<section className="finance-panel"><span className="workspace-kicker">WITHDRAWAL APPROVAL POLICY · VERSION {policy?.version||"NOT SET"}</span><h3>Configure the signature threshold.</h3><p className="finance-intro">Choose how many distinct authorised officers must approve a withdrawal and which offices can sign.</p><form className="finance-form" onSubmit={savePolicy}><label>Required approvals<input type="number" min="1" max="10" required value={requiredApprovals} onChange={e=>setRequiredApprovals(Number(e.target.value))}/></label><label>Minimum withdrawal in naira<input type="number" min="0" step="0.01" value={minimumAmount} onChange={e=>setMinimumAmount(e.target.value)} placeholder="No minimum"/></label><label>Maximum withdrawal in naira<input type="number" min="0" step="0.01" value={maximumAmount} onChange={e=>setMaximumAmount(e.target.value)} placeholder="No maximum"/></label><div className="permission-picker"><span className="workspace-kicker">AUTHORised SIGNATORY POSITIONS</span><div>{positions.filter(position=>position.isActive&&position.scope==="ASSOCIATION").map(position=><label key={position.code}><input type="checkbox" checked={allowedCodes.includes(position.code)} onChange={()=>togglePosition(position.code)}/><span><b>{position.name}</b><small>{position.code}</small></span></label>)}</div></div><label className="policy-initiator-toggle"><input type="checkbox" checked={initiatorMayApprove} onChange={e=>setInitiatorMayApprove(e.target.checked)}/> Permit the person who initiated the withdrawal to approve it</label><button className="button button-dark" disabled={busy==="policy"}><ShieldCheck size={15}/> Publish new policy version</button></form></section>}
  <p className="governance-note">Each appointment and policy change is versioned and audited. Existing approval requests retain the policy version active when they were initiated.</p>
 </section>;
}
