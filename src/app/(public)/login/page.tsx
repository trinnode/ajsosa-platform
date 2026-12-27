"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight, LockKeyhole, Mail } from "lucide-react";
import { authClient } from "@/lib/auth-client";

const AUTH_REQUEST_TIMEOUT_MS = 20_000;

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);

    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        authClient.signIn.email({ email: email.trim(), password }),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error("The sign-in request took too long. Check your connection and try again.")),
            AUTH_REQUEST_TIMEOUT_MS,
          );
        }),
      ]);

      if (result.error) {
        setError(result.error.message || "We could not sign you in. Check your details and try again.");
        return;
      }

      let destination = "/portal";
      try {
        const accessResponse = await fetch("/api/admin/access", { cache: "no-store" });
        if (accessResponse.ok) destination = "/admin";
      } catch {
        // Authentication succeeded; a temporary permissions lookup failure must not undo sign-in.
      }
      router.replace(destination);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error
        ? cause.message
        : "We could not reach the sign-in service. Please try again.");
    } finally {
      if (timeout) clearTimeout(timeout);
      setBusy(false);
    }
  }

  return <main className="auth-shell">
    <Link href="/" className="auth-back"><ArrowLeft size={15}/> AJSOSA public website</Link>
    <section className="auth-card">
      <div className="auth-symbol">A</div>
      <span className="eyebrow">MEMBER ACCESS</span>
      <h1>Welcome <em>back.</em></h1>
      <p>Sign in to your member space and stay close to the people and moments that matter.</p>
      <form className="auth-form" onSubmit={submit}>
        <label>Email address<span className="auth-input"><Mail size={16}/><input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></span></label>
        <label>Password<span className="auth-input"><LockKeyhole size={16}/><input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password"/></span></label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="button button-dark auth-submit" disabled={busy} aria-busy={busy}>
          {busy ? "Signing you in…" : "Sign in to AJSOSA"} <ArrowUpRight size={16}/>
        </button>
      </form>
      <div className="auth-divider"><span>NEW TO AJSOSA?</span></div>
      <Link href="/register" className="auth-secondary">Create your member account <ArrowUpRight size={15}/></Link>
      <small className="auth-privacy">Your account is protected. Association access is governed by assigned permissions.</small>
    </section>
  </main>;
}
