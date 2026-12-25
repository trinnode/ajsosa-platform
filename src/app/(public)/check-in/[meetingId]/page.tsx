"use client";
import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CalendarCheck, CheckCircle2, Clock3, QrCode, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { CredentialQr } from "@/components/credentials/qr-code";

export default function MeetingCheckInPage() {
  const params=useParams<{meetingId:string}>();
  const router=useRouter();
  const [code,setCode]=useState("");
  const [verificationMethod,setVerificationMethod]=useState<"MANUAL_CODE"|"DYNAMIC_QR">("MANUAL_CODE");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [success,setSuccess]=useState<{attendanceId:string;meetingTitle:string;checkedInAt:string;memberName:string;credentialReference:string|null}|null>(null);

  useEffect(()=>{
    const url=new URL(window.location.href);
    const incoming=url.searchParams.get("code");
    if(url.searchParams.get("source")==="QR")setVerificationMethod("DYNAMIC_QR");
    if(incoming){setCode(incoming);url.searchParams.delete("code");url.searchParams.delete("source");window.history.replaceState({}, "", url.pathname);}
  },[]);

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError("");
    try{
      const response=await fetch("/api/meetings/"+params.meetingId+"/attendance/check-in",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code,verificationMethod})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Attendance could not be recorded.");
      setSuccess(result.attendance);
      toast.success("Your attendance is confirmed");
    }catch(reason){
      const message=reason instanceof Error?reason.message:"Attendance could not be recorded.";
      setError(message);toast.error("Check in unsuccessful",{description:message});
    }finally{setBusy(false);}
  }

  return <main className="attendance-checkin-shell">
    <Link href="/" className="auth-back"><ArrowLeft size={15}/> AJSOSA public website</Link>
    <section className="attendance-checkin-card">
      {success?<><div className="checkin-success-mark"><CheckCircle2 size={32}/></div><span className="eyebrow">ATTENDANCE CONFIRMED</span><h1>You are <em>present.</em></h1><p>Your attendance has been recorded against the meeting. Keep this reference for your records.</p>{success.credentialReference?<div className="attendance-award"><div className="attendance-award-top"><span>AJSOSA</span><span>VERIFIABLE CREDENTIAL</span></div><div className="attendance-award-seal">A</div><span className="eyebrow">OFFICIAL ATTENDANCE</span><h2>Presence, <em>recognised.</em></h2><strong>{success.memberName}</strong><p>{success.meetingTitle}</p><div className="attendance-award-foot"><CredentialQr value={(process.env.NEXT_PUBLIC_APP_URL||"http://localhost:3000")+"/verify/"+success.credentialReference} size={86}/><div><small>CREDENTIAL REFERENCE</small><b>{success.credentialReference}</b><small>{new Date(success.checkedInAt).toLocaleString("en-GB")}</small><Link href={"/verify/"+success.credentialReference}>Verify credential ↗</Link><Link href={"/api/credentials/"+success.credentialReference+"/artwork"} target="_blank" rel="noreferrer">Open credential artwork ↗</Link></div></div></div>:<div className="checkin-reference"><small>ATTENDANCE REFERENCE</small><strong>{success.attendanceId}</strong><small>{success.meetingTitle}</small><small>{new Date(success.checkedInAt).toLocaleString("en-GB")}</small></div>}<Link href="/portal" className="button button-dark auth-submit">Go to member space ↗</Link></>:<><div className="auth-symbol"><CalendarCheck size={23}/></div><span className="eyebrow">AJSOSA MEETING CHECK IN</span><h1>Make your<br/><em>presence count.</em></h1><p>Enter the temporary code displayed by the meeting organiser. Your member account must be active.</p><form className="auth-form" onSubmit={submit}><label>Meeting attendance code<span className="auth-input"><QrCode size={16}/><input required minLength={6} maxLength={16} value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="ABCDE-12345"/></span></label>{error&&<p className="auth-error" role="alert">{error}</p>}<button className="button button-dark auth-submit" disabled={busy}>{busy?"Checking your attendance…":"Confirm attendance"} <ShieldCheck size={16}/></button></form><div className="checkin-note"><Clock3 size={15}/> Codes expire automatically. Each member can check in once per meeting.</div><Link href="/login" className="auth-secondary">Sign in to your member account ↗</Link></>}
    </section>
  </main>;
}
