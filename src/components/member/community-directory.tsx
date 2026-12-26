"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Mail, Phone, Search, Users } from "lucide-react";

type DirectoryMember={id:string;name:string;graduationYear:number;setName:string|null;email:string|null;phone:string|null};

export default function CommunityDirectory(){
 const [members,setMembers]=useState<DirectoryMember[]>([]);
 const [query,setQuery]=useState("");
 const [search,setSearch]=useState("");
 const [year,setYear]=useState("");
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  const params=new URLSearchParams();if(search)params.set("q",search);if(year)params.set("graduationYear",year);
  try{const response=await fetch("/api/me/directory?"+params.toString(),{cache:"no-store"});const result=await response.json();if(!response.ok)throw new Error(result.error||"Directory could not be loaded.");setMembers(result.members);}
  catch(reason){setError(reason instanceof Error?reason.message:"Directory could not be loaded.");}
  finally{setLoading(false);}
 },[search,year]);
 useEffect(()=>{void load();},[load]);
 function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setSearch(query.trim());}
 return <section className="community-directory">
  <div className="member-management-heading"><div><span className="workspace-kicker">OPT IN ALUMNI DIRECTORY</span><h2>Find your fellow old students.</h2><p>Only active members who have chosen to appear are listed. Contact details are shown only when separately permitted.</p></div><Users size={22}/></div>
  <form className="member-search" onSubmit={submit}><span><Search size={16}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search by member name"/></span><input aria-label="Graduating year" type="number" min="1950" max="2100" placeholder="Graduation year" value={year} onChange={event=>setYear(event.target.value)}/><button className="button button-dark">Search directory</button></form>
  {error&&<p className="auth-error" role="alert">{error}</p>}
  {loading?<p className="workspace-empty">Loading the member directory…</p>:members.length===0?<div className="news-empty"><h3>No members found.</h3><p>Try another name or graduating year. Members must opt in before their profiles appear.</p></div>:<div className="directory-grid">{members.map(member=><article className="directory-card" key={member.id}><span className="directory-monogram">{member.name.split(" ").map(part=>part[0]).slice(0,2).join("")}</span><div><strong>{member.name}</strong><small>{member.setName||"Graduating set"} · {member.graduationYear}</small>{member.email&&<a href={"mailto:"+member.email}><Mail size={13}/>{member.email}</a>}{member.phone&&<a href={"tel:"+member.phone}><Phone size={13}/>{member.phone}</a>}</div></article>)}</div>}
 </section>;
}
