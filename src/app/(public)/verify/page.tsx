"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight, ScanLine, ShieldCheck } from "lucide-react";

export default function VerifyPage() {
  const [reference,setReference]=useState("");
  const router=useRouter();
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const token=reference.trim();
    if(token) router.push(`/verify/${encodeURIComponent(token)}`);
  }
  return <main className="auth-shell">
    <Link href="/" className="auth-back"><ArrowLeft size={15}/> AJSOSA public website</Link>
    <section className="auth-card verification-entry">
      <div className="auth-symbol"><ShieldCheck size={24}/></div>
      <span className="eyebrow">PUBLIC VERIFICATION CENTRE</span>
      <h1>Trust, made<br/><em>verifiable.</em></h1>
      <p>Check an AJSOSA membership certificate or attendance credential using its unique reference.</p>
      <form className="auth-form" onSubmit={submit}>
        <label>Credential reference<span className="auth-input"><ScanLine size={16}/><input required value={reference} onChange={e=>setReference(e.target.value)} placeholder="Enter the credential reference"/></span></label>
        <button className="button button-dark auth-submit">Verify credential <ArrowUpRight size={16}/></button>
      </form>
      <small className="auth-privacy">Verification confirms the issuing record and signature. Private member details are not displayed.</small>
    </section>
  </main>;
}
