"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { BadgeCheck, LockKeyhole, Save } from "lucide-react";

type MemberProfile = {
  name:string;email:string;phone:string|null;dateOfBirth:string|null;customFields:Record<string,string|number|boolean>|null;membershipNumber:string|null;status:string;
  graduationYear:number;joinedAt:string|null;membershipCredentialReference:string|null;
  directoryVisible:boolean;directoryEmailVisible:boolean;directoryPhoneVisible:boolean;
  duesStatus:string;
};

export default function MyMembership({member}:{member:MemberProfile}) {
  const [directoryVisible,setDirectoryVisible]=useState(member.directoryVisible);
  const [emailVisible,setEmailVisible]=useState(member.directoryEmailVisible);
  const [phoneVisible,setPhoneVisible]=useState(member.directoryPhoneVisible);
  const [saving,setSaving]=useState(false);
  async function savePrivacy(){
    setSaving(true);
    try{
      const response=await fetch("/api/me/privacy",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({directoryVisible,directoryEmailVisible:directoryVisible&&emailVisible,directoryPhoneVisible:directoryVisible&&phoneVisible})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Privacy settings could not be saved.");
      toast.success("Directory preferences saved");
    }catch(reason){toast.error("Preferences not saved",{description:reason instanceof Error?reason.message:"Try again."});}
    finally{setSaving(false);}
  }

  return <section className="my-membership">
    <div className="member-management-heading"><div><span className="workspace-kicker">YOUR MEMBERSHIP RECORD</span><h2>Your place in the AJSOSA community.</h2><p>Review your registered details and decide what other verified members can see.</p></div><BadgeCheck size={22}/></div>
    <section className="membership-profile-card">
      <div className="membership-profile-mark">A</div>
      <div className="membership-profile-main"><span className="workspace-kicker">MEMBERSHIP NUMBER</span><strong>{member.membershipNumber||"Not yet issued"}</strong><h3>{member.name}</h3><span className={"membership-profile-status "+member.status.toLowerCase()}>{member.status.replaceAll("_"," ")}</span></div>
      <div className="membership-profile-details">
        <div><span>GRADUATING SET</span><strong>{member.graduationYear}</strong></div>
        <div><span>MEMBER SINCE</span><strong>{member.joinedAt?new Date(member.joinedAt).toLocaleDateString("en-GB",{day:"2-digit",month:"long",year:"numeric"}):"Pending approval"}</strong></div>
        <div><span>DUES POSITION</span><strong>{member.duesStatus}</strong></div>
      </div>
    </section>
    <section className="workspace-panel membership-contact-panel">
      <div className="panel-heading"><div><span className="workspace-kicker">PRIVATE ACCOUNT DETAILS</span><h3>Information on your record.</h3></div><LockKeyhole size={18}/></div>
      <div className="membership-contact-grid"><div><span>EMAIL ADDRESS</span><strong>{member.email}</strong></div><div><span>PHONE NUMBER</span><strong>{member.phone||"Not provided"}</strong></div><div><span>DATE OF BIRTH</span><strong>{member.dateOfBirth?new Date(member.dateOfBirth).toLocaleDateString("en-GB"):"Not provided"}</strong></div></div>
      <p className="member-table-note">These details are private and are not displayed in the member directory unless you separately enable the relevant visibility settings.</p>
    </section>
    {member.customFields&&Object.keys(member.customFields).length>0&&<section className="workspace-panel"><div className="panel-heading"><div><span className="workspace-kicker">ADDITIONAL REGISTRATION DETAILS</span><h3>Your submitted information.</h3></div></div><div className="membership-contact-grid">{Object.entries(member.customFields).map(([key,value])=><div key={key}><span>{key.replaceAll("_"," ").toUpperCase()}</span><strong>{typeof value==="boolean"?(value?"Yes":"No"):String(value)}</strong></div>)}</div></section>}
    <section className="workspace-panel membership-privacy-panel">
      <div className="panel-heading"><div><span className="workspace-kicker">DIRECTORY PRIVACY</span><h3>Choose how other members find you.</h3></div><LockKeyhole size={18}/></div>
      <label className="privacy-toggle"><input type="checkbox" checked={directoryVisible} disabled={member.status!=="ACTIVE"&&!directoryVisible} onChange={event=>{setDirectoryVisible(event.target.checked);if(!event.target.checked){setEmailVisible(false);setPhoneVisible(false);}}}/><span><strong>Show my profile in the alumni directory</strong><small>Other active members can see your name and graduating set.</small></span></label>
      <label className="privacy-toggle"><input type="checkbox" checked={emailVisible} disabled={!directoryVisible} onChange={event=>setEmailVisible(event.target.checked)}/><span><strong>Show my email address</strong><small>Only visible to signed in active members.</small></span></label>
      <label className="privacy-toggle"><input type="checkbox" checked={phoneVisible} disabled={!directoryVisible||!member.phone} onChange={event=>setPhoneVisible(event.target.checked)}/><span><strong>Show my phone number</strong><small>{member.phone?"Only visible to signed in active members.":"Add a phone number before enabling this option."}</small></span></label>
      <button className="button button-dark" disabled={saving} onClick={()=>void savePrivacy()}><Save size={15}/>{saving?"Saving preferences…":"Save privacy preferences"}</button>
    </section>
    {member.membershipCredentialReference&&<section className="workspace-panel membership-credential-panel"><div><span className="workspace-kicker">VERIFIABLE MEMBERSHIP</span><h3>Your official credential.</h3><p>Open the public verification page or print your A4 certificate and save it as a PDF.</p></div><div><Link href={"/verify/"+member.membershipCredentialReference}>Verify credential ↗</Link><Link href={"/portal/credentials/"+member.membershipCredentialReference}>Print / Save PDF ↗</Link></div></section>}
  </section>;
}
