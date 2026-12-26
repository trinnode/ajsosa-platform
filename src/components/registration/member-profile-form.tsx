"use client";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, CalendarDays, GraduationCap, Phone } from "lucide-react";

type RegistrationField={
 id:string;key:string;label:string;type:"TEXT"|"TEXTAREA"|"EMAIL"|"PHONE"|"DATE"|"NUMBER"|"SELECT"|"CHECKBOX";
 required:boolean;helpText:string|null;options:string[];
};

export default function MemberProfileForm({fields=[]}:{fields?:RegistrationField[]}) {
  const [graduationYear,setGraduationYear]=useState("");
  const [phone,setPhone]=useState("");
  const [dateOfBirth,setDateOfBirth]=useState("");
  const [customFields,setCustomFields]=useState<Record<string,string|number|boolean>>({});
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const router=useRouter();

  function updateField(key:string,value:string|number|boolean){
    setCustomFields(current=>({...current,[key]:value}));
  }

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError("");
    try{
      const response=await fetch("/api/members/register",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({graduationYear:Number(graduationYear),phone,dateOfBirth:dateOfBirth||undefined,customFields})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Your application could not be submitted.");
      router.push("/portal");router.refresh();
    }catch(reason){setError(reason instanceof Error?reason.message:"Your application could not be submitted.");}
    finally{setBusy(false);}
  }

  return <form className="auth-form" onSubmit={submit}>
    <label>Graduating year<span className="auth-input"><GraduationCap size={16}/><input type="number" inputMode="numeric" min="1950" max={new Date().getFullYear()+1} required value={graduationYear} onChange={e=>setGraduationYear(e.target.value)} placeholder="For example, 2003"/></span></label>
    <label>Phone number<span className="auth-input"><Phone size={16}/><input type="tel" autoComplete="tel" required value={phone} onChange={e=>setPhone(e.target.value)} placeholder="Your active phone number"/></span></label>
    <label>Date of birth <small>(optional)</small><span className="auth-input"><CalendarDays size={16}/><input type="date" value={dateOfBirth} onChange={e=>setDateOfBirth(e.target.value)}/></span></label>
    {fields.length>0&&<div className="registration-custom-fields"><span className="eyebrow">ADDITIONAL MEMBERSHIP DETAILS</span>{fields.map(field=><label className="registration-custom-field" key={field.id}>{field.label}{field.required&&<span className="registration-required">REQUIRED</span>}
      {field.type==="TEXTAREA"?<textarea required={field.required} maxLength={3000} value={String(customFields[field.key]??"")} onChange={event=>updateField(field.key,event.target.value)} placeholder={field.helpText||"Enter "+field.label.toLowerCase()}/>:field.type==="SELECT"?<select required={field.required} value={String(customFields[field.key]??"")} onChange={event=>updateField(field.key,event.target.value)}><option value="">Select an option</option>{field.options.map(option=><option key={option} value={option}>{option}</option>)}</select>:field.type==="CHECKBOX"?<span className="registration-checkbox"><input type="checkbox" required={field.required} checked={Boolean(customFields[field.key]??false)} onChange={event=>updateField(field.key,event.target.checked)}/><small>{field.helpText||"Select to confirm"}</small></span>:<input required={field.required} type={field.type==="EMAIL"?"email":field.type==="PHONE"?"tel":field.type==="DATE"?"date":field.type==="NUMBER"?"number":"text"} value={String(customFields[field.key]??"")} onChange={event=>updateField(field.key,field.type==="NUMBER"?(event.target.value===""?"":Number(event.target.value)):event.target.value)} placeholder={field.helpText||"Enter "+field.label.toLowerCase()}/>}
      {field.helpText&&field.type!=="CHECKBOX"&&<small className="registration-field-help">{field.helpText}</small>}
    </label>)}</div>}
    {error&&<p className="auth-error" role="alert">{error}</p>}
    <button className="button button-dark auth-submit" disabled={busy}>{busy?"Submitting application…":"Submit membership details"} <ArrowUpRight size={16}/></button>
  </form>;
}
