"use client";
import { useEffect, useMemo, useState } from "react";
import { Activity, Clock3, Copy, QrCode, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { CredentialQr } from "@/components/credentials/qr-code";

type SessionResult = { id: string; startsAt: string; expiresAt: string; code: string };

export default function AttendanceSessionPanel({ meetingId }: { meetingId: string }) {
  const [session,setSession]=useState<SessionResult|null>(null);
  const [busy,setBusy]=useState(false);
  const [now,setNow]=useState(Date.now());
  const [error,setError]=useState("");

  useEffect(()=>{
    const timer=window.setInterval(()=>setNow(Date.now()),1000);
    return ()=>window.clearInterval(timer);
  },[]);

  const remaining=useMemo(()=>session?Math.max(0,Math.ceil((new Date(session.expiresAt).getTime()-now)/1000)):0,[session,now]);
  const minutes=String(Math.floor(remaining/60)).padStart(2,"0");
  const seconds=String(remaining%60).padStart(2,"0");
  const checkInUrl=session?(process.env.NEXT_PUBLIC_APP_URL||"https://ajsosa.org")+"/check-in/"+meetingId+"?code="+encodeURIComponent(session.code)+"&source=QR":"";

  async function generate(){
    setBusy(true);setError("");
    try{
      const response=await fetch("/api/meetings/"+meetingId+"/attendance/sessions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({validityMinutes:10})});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error||"An attendance session could not be created.");
      setSession(result.attendanceSession);
      toast.success("Attendance window opened",{description:"The code is valid for ten minutes."});
    }catch(reason){
      const message=reason instanceof Error?reason.message:"Unable to generate attendance.";
      setError(message);toast.error("Attendance could not be opened",{description:message});
    }finally{setBusy(false);}
  }

  async function copyCode(){
    if(!session)return;
    await navigator.clipboard.writeText(session.code);
    toast.success("Meeting code copied");
  }

  return <section className="attendance-session-panel">
    <div className="attendance-session-heading"><div><span className="workspace-kicker">LIVE CHECK IN CONTROL</span><h2>Open attendance</h2><p>Generate a one time code and QR for members at the meeting.</p></div><span className="attendance-secure"><ShieldCheck size={15}/> SERVER VALIDATED</span></div>
    {session&&remaining>0?<div className="attendance-live">
      <div className="attendance-code-area"><span>MEETING CODE</span><strong>{session.code}</strong><button onClick={copyCode}><Copy size={14}/> Copy code</button><div className="attendance-countdown"><Clock3 size={15}/><strong>{minutes}:{seconds}</strong><span>TIME REMAINING</span></div></div>
      <div className="attendance-qr-area"><CredentialQr value={checkInUrl} size={170} title="Temporary meeting attendance QR code"/><span>SCAN TO CHECK IN</span></div>
    </div>:<div className="attendance-closed"><div className="attendance-closed-icon"><QrCode size={25}/></div><h3>{session?"Attendance window expired":"No active attendance window"}</h3><p>{session?"Generate a new code if the meeting is still accepting attendance.":"The code will remain valid for ten minutes after it is generated."}</p></div>}
    {error&&<p className="auth-error" role="alert">{error}</p>}
    <button className="button button-dark attendance-generate" onClick={generate} disabled={busy}>{busy?<RefreshCw size={15} className="spin-icon"/>:<Activity size={15}/>} {busy?"Generating secure code":session&&remaining>0?"Replace active code":"Generate attendance code"}</button>
    <small className="attendance-security-note">Codes are generated on the server, stored as hashes and checked against server time. Each member can check in once per meeting.</small>
  </section>;
}
