"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, CheckCircle2, LockKeyhole, Mail, UserRound } from "lucide-react";
import { authClient } from "@/lib/auth-client";

const AUTH_REQUEST_TIMEOUT_MS = 20_000;

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);

    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        authClient.signUp.email({ name: name.trim(), email: email.trim(), password }),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error("Account creation took too long. Check your connection and try again.")),
            AUTH_REQUEST_TIMEOUT_MS,
          );
        }),
      ]);

      if (result.error) {
        setError(result.error.message || "Your account could not be created. Please try again.");
        return;
      }
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error
        ? cause.message
        : "We could not reach the registration service. Please try again.");
    } finally {
      if (timeout) clearTimeout(timeout);
      setBusy(false);
    }
  }

  return <main className="auth-shell">
    <Link href="/" className="auth-back"><ArrowLeft size={15}/> AJSOSA public website</Link>
    <section className="auth-card">
      <div className="auth-symbol">A</div>
      {sent ? <>
        <span className="auth-success-icon"><CheckCircle2 size={25}/></span>
        <span className="eyebrow">ONE STEP CLOSER</span>
        <h1>Your account is <em>ready.</em></h1>
        <p>Your account for <strong>{email}</strong> has been created. Email verification is temporarily paused while SMTP is being configured. You can now sign in and continue.</p>
        <Link href="/login" className="button button-dark auth-submit">Continue to sign in <ArrowUpRight size={16}/></Link>
      </> : <>
        <span className="eyebrow">BECOME A MEMBER</span>
        <h1>Your place in<br/><em>the story.</em></h1>
        <p>Create your secure account first. After registration, sign in to continue with your membership details.</p>
        <form className="auth-form" onSubmit={submit}>
          <label>Full name<span className="auth-input"><UserRound size={16}/><input required autoComplete="name" value={name} onChange={e=>setName(e.target.value)} placeholder="Your full name"/></span></label>
          <label>Email address<span className="auth-input"><Mail size={16}/><input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></span></label>
          <label>Create password<span className="auth-input"><LockKeyhole size={16}/><input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/></span></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="button button-dark auth-submit" disabled={busy} aria-busy={busy}>
            {busy ? "Creating account…" : "Create member account"} <ArrowUpRight size={16}/>
          </button>
        </form>
        <div className="auth-divider"><span>ALREADY REGISTERED?</span></div>
        <Link href="/login" className="auth-secondary">Sign in to your account <ArrowUpRight size={15}/></Link>
      </>}
      <small className="auth-privacy">AJSOSA only uses your information for association membership and administration.</small>
    </section>
  </main>;
}
