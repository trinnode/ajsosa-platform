"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, Clock3, Lock, MapPin, Play, Plus, Users, XCircle } from "lucide-react";
import { toast } from "sonner";

type Meeting={id:string;title:string;scope:string;status:string;startsAt:string;venue:string|null;graduatingYear:number|null;attendanceCount:number};
type SetOption={id:string;graduationYear:number};
type Payload={meetings:Meeting[];sets:SetOption[]};

export default function MeetingManagement(){
 const [data,setData]=useState<Payload>({meetings:[],sets:[]});
 const [loading,setLoading]=useState(true);
 const [creating,setCreating]=useState(false);
 const [changingId,setChangingId]=useState("");
 const [showForm,setShowForm]=useState(false);
 const [error,setError]=useState("");
 const [title,setTitle]=useState("");
 const [description,setDescription]=useState("");
 const [scope,setScope]=useState("ASSOCIATION");
 const [graduatingSetId,setGraduatingSetId]=useState("");
 const [startsAt,setStartsAt]=useState("");
 const [endsAt,setEndsAt]=useState("");
 const [venue,setVenue]=useState("");
 const [credentialEnabled,setCredentialEnabled]=useState(true);
 const [credentialTitle,setCredentialTitle]=useState("");
 const [credentialSubtitle,setCredentialSubtitle]=useState("");
 const [credentialTheme,setCredentialTheme]=useState("AUBERGINE");

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{const response=await fetch("/api/admin/meetings",{cache:"no-store"});const result=await response.json();if(!response.ok)throw new Error(result.error||"Meetings could not be loaded.");setData(result);}
  catch(reason){setError(reason instanceof Error?reason.message:"Meetings could not be loaded.");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);

 async function changeStatus(meeting:Meeting,action:"OPEN"|"CLOSE"|"CANCEL"){
  setChangingId(meeting.id);setError("");
  try{
   const response=await fetch("/api/admin/meetings/"+meeting.id+"/status",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,reason:action==="CANCEL"?"Meeting cancelled by association administration.":undefined})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Meeting status could not be updated.");
   toast.success("Meeting "+result.meeting.status.toLowerCase(),{description:meeting.title});await load();
  }catch(reason){const message=reason instanceof Error?reason.message:"Meeting status could not be updated.";setError(message);toast.error("Meeting status unchanged",{description:message});}
  finally{setChangingId("");}
 }

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setCreating(true);setError("");
  try{
   const response=await fetch("/api/admin/meetings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    title,description,scope,graduatingSetId:scope==="SET"?graduatingSetId:undefined,
    startsAt:new Date(startsAt).toISOString(),endsAt:endsAt?new Date(endsAt).toISOString():undefined,venue,
    attendanceCredentialEnabled:credentialEnabled,attendanceCredentialTitle:credentialTitle||undefined,attendanceCredentialSubtitle:credentialSubtitle||undefined,attendanceCredentialTheme:credentialTheme,
   })});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Meeting could not be created.");
   toast.success("Meeting created",{description:result.meeting.title});
   setTitle("");setDescription("");setVenue("");setStartsAt("");setEndsAt("");setCredentialTitle("");setCredentialSubtitle("");setCredentialEnabled(true);setShowForm(false);await load();
  }catch(reason){const message=reason instanceof Error?reason.message:"Meeting could not be created.";setError(message);toast.error("Meeting not created",{description:message});}
  finally{setCreating(false);}
 }

 return <section className="meeting-management">
  <div className="meeting-management-heading"><div><span className="workspace-kicker">ASSOCIATION CALENDAR</span><h2>Meetings with a clear record.</h2><p>Create association wide and graduating set meetings.</p></div><button className="button button-dark" onClick={()=>setShowForm(!showForm)}><Plus size={15}/>{showForm?"Close form":"Create meeting"}</button></div>
  {showForm&&<form className="meeting-create-form" onSubmit={submit}>
   <div className="meeting-form-title"><span className="workspace-kicker">NEW MEETING</span><h3>Set the details.</h3></div>
   <label>Meeting title<input required minLength={4} maxLength={140} value={title} onChange={e=>setTitle(e.target.value)} placeholder="For example, AJSOSA general assembly"/></label>
   <label>Description<textarea value={description} onChange={e=>setDescription(e.target.value)} rows={3} placeholder="Purpose, agenda or member information"/></label>
   <div className="meeting-form-grid"><label>Meeting scope<select value={scope} onChange={e=>setScope(e.target.value)}><option value="ASSOCIATION">Association wide</option><option value="SET">Graduating set</option></select></label>{scope==="SET"&&<label>Graduating set<select required value={graduatingSetId} onChange={e=>setGraduatingSetId(e.target.value)}><option value="">Choose a set</option>{data.sets.map(set=><option value={set.id} key={set.id}>Set {set.graduationYear}</option>)}</select></label>}</div>
   <div className="meeting-form-grid"><label>Start date and time<input type="datetime-local" required value={startsAt} onChange={e=>setStartsAt(e.target.value)}/></label><label>End date and time <small>(optional)</small><input type="datetime-local" value={endsAt} onChange={e=>setEndsAt(e.target.value)}/></label></div>
   <label>Venue<input value={venue} onChange={e=>setVenue(e.target.value)} placeholder="Meeting venue or online location"/></label>
   <div className="meeting-credential-config"><div><span className="workspace-kicker">ATTENDANCE EVIDENCE</span><strong>Issue a personal attendance credential</strong><small>Each confirmed attendee receives a signed, verifiable award.</small></div><label className="meeting-toggle"><input type="checkbox" checked={credentialEnabled} onChange={e=>setCredentialEnabled(e.target.checked)}/><span>{credentialEnabled?"Enabled":"Disabled"}</span></label></div>
   {credentialEnabled&&<><label>Credential title<input maxLength={100} value={credentialTitle} onChange={e=>setCredentialTitle(e.target.value)} placeholder="For example, AJSOSA General Assembly 2027"/></label><label>Credential subtitle<input maxLength={160} value={credentialSubtitle} onChange={e=>setCredentialSubtitle(e.target.value)} placeholder="For example, Official attendance recognition"/></label><label>Credential artwork theme<select value={credentialTheme} onChange={e=>setCredentialTheme(e.target.value)}><option value="AUBERGINE">Aubergine and gold</option><option value="NAVY">Midnight navy</option><option value="FOREST">Forest green</option><option value="VIOLET">Royal violet</option></select></label></>}
   {error&&<p className="auth-error" role="alert">{error}</p>}
   <button className="button button-dark" disabled={creating}>{creating?"Saving meeting…":"Save meeting"} <ArrowUpRight size={15}/></button>
  </form>}
  {error&&!showForm&&<p className="auth-error" role="alert">{error}</p>}
  <div className="meeting-list-heading"><span className="workspace-kicker">SCHEDULED AND PAST MEETINGS</span><span>{data.meetings.length} RECORDS</span></div>
  {loading?<p className="workspace-empty">Loading meeting records…</p>:data.meetings.length===0?<div className="meeting-empty"><CalendarDays size={25}/><h3>No meetings published yet.</h3><p>Create the first association meeting or graduating set gathering.</p></div>:<div className="meeting-list">{data.meetings.map(meeting=><article className="meeting-row" key={meeting.id}><div className="meeting-date"><span>{new Date(meeting.startsAt).toLocaleDateString("en-GB",{month:"short"}).toUpperCase()}</span><strong>{new Date(meeting.startsAt).getDate()}</strong></div><div className="meeting-row-main"><span className="meeting-scope">{meeting.scope==="SET"?"SET "+meeting.graduatingYear:meeting.scope}</span><h3>{meeting.title}</h3><div className="meeting-row-meta"><span><Clock3 size={13}/>{new Date(meeting.startsAt).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"})}</span><span><MapPin size={13}/>{meeting.venue||"Venue not set"}</span><span><Users size={13}/>{meeting.attendanceCount} present</span></div></div><div className="meeting-row-actions"><span className={"meeting-status status-"+meeting.status.toLowerCase()}>{meeting.status}</span><Link href={"/admin/meetings/"+meeting.id+"/attendance"}>Attendance control <ArrowUpRight size={14}/></Link>{meeting.status==="SCHEDULED"&&<button disabled={changingId===meeting.id} onClick={()=>void changeStatus(meeting,"OPEN")} title="Open meeting"><Play size={14}/> Open</button>}{meeting.status==="OPEN"&&<button disabled={changingId===meeting.id} onClick={()=>void changeStatus(meeting,"CLOSE")} title="Close meeting"><Lock size={14}/> Close</button>}{(meeting.status==="SCHEDULED"||meeting.status==="OPEN")&&<button disabled={changingId===meeting.id} onClick={()=>void changeStatus(meeting,"CANCEL")} title="Cancel meeting"><XCircle size={14}/> Cancel</button>}</div></article>)}</div>}
 </section>;
}
