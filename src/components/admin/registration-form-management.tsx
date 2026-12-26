"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { ClipboardList, Plus, ToggleLeft, ToggleRight } from "lucide-react";
import { toast } from "sonner";

type Field={id:string;label:string;key:string;type:string;required:boolean;helpText:string|null;options:unknown;isActive:boolean;sortOrder:number};
const types=["TEXT","TEXTAREA","EMAIL","PHONE","DATE","NUMBER","SELECT","CHECKBOX"];

export default function RegistrationFormManagement(){
 const [fields,setFields]=useState<Field[]>([]);
 const [label,setLabel]=useState("");
 const [key,setKey]=useState("");
 const [type,setType]=useState("TEXT");
 const [required,setRequired]=useState(false);
 const [helpText,setHelpText]=useState("");
 const [options,setOptions]=useState("");
 const [sortOrder,setSortOrder]=useState("0");
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState("");
 const [error,setError]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{const response=await fetch("/api/admin/registration-fields",{cache:"no-store"});const result=await response.json();if(!response.ok)throw new Error(result.error||"Registration fields could not be loaded.");setFields(result.fields);}
  catch(reason){setError(reason instanceof Error?reason.message:"Registration fields could not be loaded.");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);

 async function createField(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy("create");setError("");
  try{
   const response=await fetch("/api/admin/registration-fields",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({label,key:key.trim().toLowerCase(),type,required,helpText:helpText||undefined,options:type==="SELECT"?options.split("\n").map(value=>value.trim()).filter(Boolean):undefined,sortOrder:Number(sortOrder)})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Field could not be created.");
   toast.success("Registration field added");setLabel("");setKey("");setType("TEXT");setRequired(false);setHelpText("");setOptions("");setSortOrder(String(fields.length+1));await load();
  }catch(reason){const message=reason instanceof Error?reason.message:"Field could not be created.";setError(message);toast.error(message);}
  finally{setBusy("");}
 }

 async function updateField(field:Field,patch:Partial<Field>){
  setBusy(field.id);setError("");
  const next={...field,...patch};
  try{
   const response=await fetch("/api/admin/registration-fields",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:field.id,label:next.label,required:next.required,helpText:next.helpText??"",options:next.type==="SELECT"?(Array.isArray(next.options)?next.options:[]):undefined,sortOrder:next.sortOrder,isActive:next.isActive})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Field could not be updated.");
   toast.success("Registration field updated");await load();
  }catch(reason){const message=reason instanceof Error?reason.message:"Field could not be updated.";setError(message);toast.error(message);}
  finally{setBusy("");}
 }

 return <section className="registration-form-management">
  <div className="member-management-heading"><div><span className="workspace-kicker">MEMBERSHIP APPLICATION SETTINGS</span><h2>Shape the registration form.</h2><p>Add optional or required questions for new applicants. Field keys and types remain fixed after creation so saved member data stays consistent.</p></div><ClipboardList size={22}/></div>
  {error&&<p className="auth-error" role="alert">{error}</p>}
  <form className="workspace-panel registration-field-create" onSubmit={createField}>
   <div className="panel-heading"><div><span className="workspace-kicker">NEW CUSTOM FIELD</span><h3>Add an application question.</h3></div><Plus size={18}/></div>
   <div className="registration-field-grid">
    <label>Field label<input required minLength={2} maxLength={80} value={label} onChange={event=>setLabel(event.target.value)} placeholder="e.g. Preferred contact method"/></label>
    <label>Permanent field key<input required pattern="[a-z][a-z0-9_]*" maxLength={40} value={key} onChange={event=>setKey(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g,""))} placeholder="preferred_contact"/></label>
    <label>Field type<select value={type} onChange={event=>setType(event.target.value)}>{types.map(item=><option key={item} value={item}>{item.replaceAll("_"," ")}</option>)}</select></label>
    <label>Display order<input type="number" min="0" max="1000" value={sortOrder} onChange={event=>setSortOrder(event.target.value)}/></label>
    <label className="registration-field-wide">Help text<input maxLength={200} value={helpText} onChange={event=>setHelpText(event.target.value)} placeholder="Optional instructions shown to applicants"/></label>
    {type==="SELECT"&&<label className="registration-field-wide">Select options<textarea rows={4} value={options} onChange={event=>setOptions(event.target.value)} placeholder={"One option per line\nEmail\nPhone\nWhatsApp"}/></label>}
    <label className="registration-required-toggle"><input type="checkbox" checked={required} onChange={event=>setRequired(event.target.checked)}/> Require applicants to answer this field</label>
   </div>
   <button className="button button-dark" disabled={busy==="create"}><Plus size={14}/>{busy==="create"?"Adding field…":"Add registration field"}</button>
  </form>
  <section className="workspace-panel"><div className="panel-heading"><div><span className="workspace-kicker">FORM STRUCTURE</span><h3>Active and archived fields.</h3></div><span>{fields.length} FIELDS</span></div>
   {loading?<p className="workspace-empty">Loading registration form…</p>:fields.length===0?<p className="workspace-empty">No custom fields have been added. The standard graduation year, phone and date of birth fields remain available.</p>:<div className="registration-field-list">{fields.map(field=><article className={"registration-field-row "+(!field.isActive?"is-disabled":"")} key={field.id}><div className="registration-field-edit"><input aria-label="Field label" defaultValue={field.label} disabled={busy===field.id} onBlur={event=>{const value=event.target.value.trim();if(value.length>=2&&value!==field.label)void updateField(field,{label:value});}}/><small>{field.key} · {field.type.replaceAll("_"," ")}</small><input aria-label="Field help text" defaultValue={field.helpText||""} disabled={busy===field.id} onBlur={event=>{const value=event.target.value;if(value!==(field.helpText||""))void updateField(field,{helpText:value});}}/>{field.type==="SELECT"&&<textarea aria-label="Select options, one per line" rows={2} defaultValue={Array.isArray(field.options)?field.options.join("\n"):""} disabled={busy===field.id} onBlur={event=>{const values=event.target.value.split("\n").map(value=>value.trim()).filter(Boolean);if(values.length>=2&&JSON.stringify(values)!==JSON.stringify(field.options))void updateField(field,{options:values});}}/>}</div><div className="registration-field-actions"><label><input type="checkbox" checked={field.required} disabled={busy===field.id||!field.isActive} onChange={event=>void updateField(field,{required:event.target.checked})}/> Required</label><button type="button" className="button button-quiet" disabled={busy===field.id} onClick={()=>void updateField(field,{isActive:!field.isActive})}>{field.isActive?<ToggleRight size={15}/>:<ToggleLeft size={15}/>} {field.isActive?"Deactivate":"Reactivate"}</button></div></article>)}</div>}
  </section>
 </section>;
}
