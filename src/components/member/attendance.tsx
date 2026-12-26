"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, CheckCircle2, Clock3, MapPin, Send } from "lucide-react";
import { toast } from "sonner";

type AttendanceItem={id:string;status:string;checkedInAt:string;meeting:{id:string;title:string;description:string|null;scope:string;startsAt:string;endsAt:string|null;venue:string|null};credentialReference:string|null};
type Meeting={id:string;title:string;description:string|null;scope:string;startsAt:string;endsAt:string|null;attendanceOpensAt:string|null;attendanceClosesAt:string|null;venue:string|null;status:string};
type Data={attendance:AttendanceItem[];upcoming:Meeting[]};

export default function MemberAttendance(){
 const [data,setData]=useState<Data>({attendance:[],upcoming:[]});
 const [codes,setCodes]=useState<Record<string,string>>({});
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState("");
 const [error,setError]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{const response=await fetch("/api/me/attendance",{cache:"no-store"});const result=await response.json();if(!response.ok)throw new Error(result.error||"Attendance records could not be loaded.");setData(result);}
  catch(reason){setError(reason instanceof Error?reason.message:"Attendance records could not be loaded.");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 async function checkIn(event:FormEvent<HTMLFormElement>,meeting:Meeting){
  event.preventDefault();setBusy(meeting.id);setError("");
  try{const response=await fetch("/api/meetings/"+meeting.id+"/attendance/check-in",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:codes[meeting.id]||"",verificationMethod:"MANUAL_CODE"})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Attendance could not be recorded.");toast.success("Attendance recorded",{description:meeting.title});setCodes(current=>({...current,[meeting.id]:""}));await load();}
  catch(reason){const message=reason instanceof Error?reason.message:"Attendance could not be recorded.";setError(message);toast.error("Check in unsuccessful",{description:message});}
  finally{setBusy("");}
 }
 return <section className="member-attendance">
  <div className="member-management-heading"><div><span className="workspace-kicker">YOUR PARTICIPATION RECORD</span><h2>Every meeting, properly recorded.</h2><p>Check in with the temporary meeting code and review your verified attendance history.</p></div><CalendarDays size={22}/></div>
  {error&&<p className="auth-error" role="alert">{error}</p>}
  {loading?<p className="workspace-empty">Loading attendance records…</p>:<>
   <section className="workspace-panel"><div className="panel-heading"><div><span className="workspace-kicker">MEETINGS OPEN FOR ATTENDANCE</span><h3>Check in to a meeting.</h3></div><Clock3 size={18}/></div>
    {data.upcoming.length?data.upcoming.map(meeting=><article className="member-checkin-card" key={meeting.id}>
      <div className="member-checkin-heading"><div><strong>{meeting.title}</strong><small>{meeting.scope==="SET"?"Your graduating set":"Association wide"} · {new Date(meeting.startsAt).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"})}</small>{meeting.venue&&<small><MapPin size={12}/>{meeting.venue}</small>}</div><span className={"meeting-status status-"+meeting.status.toLowerCase()}>{meeting.status}</span></div>
      {meeting.description&&<p>{meeting.description}</p>}
      <form onSubmit={event=>void checkIn(event,meeting)}><label>Temporary meeting code<input required minLength={6} maxLength={16} autoComplete="one-time-code" value={codes[meeting.id]||""} onChange={event=>setCodes(current=>({...current,[meeting.id]:event.target.value.toUpperCase()}))} placeholder="Enter the code shared at the meeting"/></label><button className="button button-dark" disabled={busy===meeting.id||meeting.status!=="OPEN"}><Send size={14}/>{busy===meeting.id?"Checking in…":"Check in"}</button></form>
      {meeting.status!=="OPEN"&&<small className="member-checkin-note">Check in becomes available when the organiser opens attendance.</small>}
    </article>):<p className="workspace-empty">There are no upcoming or currently open meetings for your membership scope.</p>}
   </section>
   <section className="workspace-panel"><div className="panel-heading"><div><span className="workspace-kicker">VERIFIED ATTENDANCE</span><h3>Your attendance history.</h3></div><span>{data.attendance.length} RECORDS</span></div>
    {data.attendance.length?data.attendance.map(record=><article className="member-attendance-row" key={record.id}><span className="activity-check"><CheckCircle2 size={15}/></span><div><strong>{record.meeting.title}</strong><small>{new Date(record.meeting.startsAt).toLocaleDateString("en-GB",{day:"2-digit",month:"long",year:"numeric"})} · {record.meeting.scope.toLowerCase()}</small><small>Checked in {new Date(record.checkedInAt).toLocaleString("en-GB")}</small>{record.credentialReference&&<Link href={"/verify/"+record.credentialReference}>Verify attendance credential ↗</Link>}</div><span className="activity-present">{record.status}</span></article>):<p className="workspace-empty">Your confirmed attendance will appear here.</p>}
   </section>
  </>}
 </section>;
}
