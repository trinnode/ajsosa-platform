"use client";

import { useEffect, useState } from "react";
import { CalendarDays, MapPin, Users } from "lucide-react";

type SetData={set:{id:string;name:string|null;graduationYear:number;activeMemberCount:number;upcomingMeetings:{id:string;title:string;startsAt:string;venue:string|null;status:string}[]};members:{id:string;name:string;email:string|null;phone:string|null}[]};

export default function MySet(){
 const [data,setData]=useState<SetData|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 useEffect(()=>{
  fetch("/api/me/set",{cache:"no-store"}).then(async response=>{const result=await response.json();if(!response.ok)throw new Error(result.error||"Graduating set information could not be loaded.");return result as SetData;}).then(setData).catch(reason=>setError(reason instanceof Error?reason.message:"Graduating set information could not be loaded.")).finally(()=>setLoading(false));
 },[]);
 return <section className="my-set">
  <div className="member-management-heading"><div><span className="workspace-kicker">YOUR GRADUATING SET</span><h2>A lifelong connection to your class.</h2><p>Meet your fellow alumni and keep up with activities for your graduating year.</p></div><Users size={22}/></div>
  {error&&<p className="auth-error" role="alert">{error}</p>}
  {loading?<p className="workspace-empty">Loading your graduating set…</p>:data&&<>
   <section className="my-set-hero"><span>CLASS OF</span><strong>{data.set.graduationYear}</strong><h3>{data.set.name||"The "+data.set.graduationYear+" Set"}</h3><p>{data.set.activeMemberCount} active members in this graduating group.</p></section>
   <section className="workspace-panel"><div className="panel-heading"><div><span className="workspace-kicker">SET ACTIVITIES</span><h3>Upcoming set meetings.</h3></div><CalendarDays size={18}/></div>
    {data.set.upcomingMeetings.length?data.set.upcomingMeetings.map(meeting=><article className="set-meeting-row" key={meeting.id}><div><strong>{meeting.title}</strong><small>{new Date(meeting.startsAt).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"})}</small>{meeting.venue&&<small><MapPin size={12}/>{meeting.venue}</small>}</div><span>{meeting.status}</span></article>):<p className="workspace-empty">No upcoming set meetings have been scheduled.</p>}
   </section>
   <section className="workspace-panel"><div className="panel-heading"><div><span className="workspace-kicker">YOUR FELLOW ALUMNI</span><h3>Members who opted in.</h3></div><span className="member-table-note">Only opted in profiles are shown.</span></div>
    {data.members.length? <div className="directory-grid">{data.members.map(person=><article className="directory-card" key={person.id}><span className="directory-monogram">{person.name.split(" ").map(part=>part[0]).slice(0,2).join("")}</span><div><strong>{person.name}</strong>{person.email&&<a href={"mailto:"+person.email}>{person.email}</a>}{person.phone&&<a href={"tel:"+person.phone}>{person.phone}</a>}</div></article>)}</div>:<p className="workspace-empty">No members in your set have opted in to the directory yet.</p>}
   </section>
  </>}
 </section>;
}
