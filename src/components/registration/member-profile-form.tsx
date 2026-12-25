"use client";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, CalendarDays, GraduationCap, Phone } from "lucide-react";

export default function MemberProfileForm() {
  const [graduationYear,setGraduationYear]=useState("");
  const [phone,setPhone]=useState("");
  const [dateOfBirth,setDateOfBirth]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const router=useRouter();

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    setBusy(true);
    setError("");
    const response=await fetch("/api/members/register",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({graduationYear:Number(graduationYear),phone,dateOfBirth:dateOfBirth||undefined})});
    const result=await response.json();
    setBusy(false);
    if(!response.ok){setError(result.error||"Your application could not be submitted.");return;}
    router.push("/portal");
    router.refresh();
  }

  return <form className="auth-form" onSubmit={submit}>
    <label>Graduating year<span className="auth-input"><GraduationCap size={16}/><input type="number" inputMode="numeric" min="1950" max={new Date().getFullYear()+1} required value={graduationYear} onChange={e=>setGraduationYear(e.target.value)} placeholder="For example, 2003"/></span></label>
    <label>Phone number<span className="auth-input"><Phone size={16}/><input type="tel" autoComplete="tel" required value={phone} onChange={e=>setPhone(e.target.value)} placeholder="Your active phone number"/></span></label>
    <label>Date of birth <small>(optional)</small><span className="auth-input"><CalendarDays size={16}/><input type="date" value={dateOfBirth} onChange={e=>setDateOfBirth(e.target.value)}/></span></label>
    {error&&<p className="auth-error" role="alert">{error}</p>}
    <button className="button button-dark auth-submit" disabled={busy}>{busy?"Submitting application…":"Submit membership details"} <ArrowUpRight size={16}/></button>
  </form>;
}
