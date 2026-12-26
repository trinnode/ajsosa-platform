"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, FileBadge, LoaderCircle, Search, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ui/dialog";

type Credential = {
  id: string;
  publicId: string;
  type: string;
  issuedAt: string;
  revokedAt: string | null;
  signatureValid: boolean;
  revocationNote: string | null;
  member: { name: string; email: string; membershipNumber: string | null; graduationYear: number; status: string };
  attendance: { meetingTitle: string; meetingDate: string } | null;
};

export default function CredentialManagement() {
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [target, setTarget] = useState<Credential | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    if (type) params.set("type", type);
    if (status) params.set("status", status);
    try {
      const response = await fetch("/api/admin/credentials?" + params.toString(), { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Credential records could not be loaded.");
      setCredentials(result.credentials);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Credential records could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [search, status, type]);

  useEffect(() => { void load(); }, [load]);

  async function revoke() {
    if (!target || reason.trim().length < 5) return;
    setBusy(target.id);
    try {
      const response = await fetch("/api/admin/credentials/" + target.publicId + "/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Credential could not be revoked.");
      toast.success("Credential revoked", { description: target.member.name });
      setTarget(null);
      setReason("");
      await load();
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "Credential could not be revoked.";
      setError(message);
      toast.error("Credential not revoked", { description: message });
    } finally {
      setBusy("");
    }
  }

  return <section className="credential-management">
    <div className="member-management-heading"><div><span className="workspace-kicker">DIGITAL IDENTITY REGISTER</span><h2>Credentials that can be verified.</h2><p>Review issued membership and attendance credentials, and revoke records when required.</p></div><span className="member-result-count">{credentials.length} RECORDS</span></div>
    <form className="member-search" onSubmit={event => { event.preventDefault(); setSearch(query.trim()); }}>
      <span><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search member, membership ID or credential reference"/></span>
      <select value={type} onChange={event => setType(event.target.value)}><option value="">All types</option><option value="MEMBERSHIP">Membership</option><option value="ATTENDANCE">Attendance</option></select>
      <select value={status} onChange={event => setStatus(event.target.value)}><option value="">All states</option><option value="VALID">Not revoked</option><option value="REVOKED">Revoked</option></select>
      <button className="button button-dark">Search</button>
    </form>
    {error && <p className="auth-error" role="alert">{error}</p>}
    <div className="credential-admin-list">
      {loading ? <p className="workspace-empty"><LoaderCircle className="spin-icon" size={17}/> Loading credential records…</p> : credentials.length === 0 ? <p className="workspace-empty">No credentials match these filters.</p> : credentials.map(credential => {
        const inactive = credential.type === "MEMBERSHIP" && credential.member.status !== "ACTIVE";
        const revoked = Boolean(credential.revokedAt);
        const valid = !revoked && !inactive && credential.signatureValid;
        return <article className="credential-admin-row" key={credential.id}>
          <span className="credential-admin-icon">{valid ? <ShieldCheck size={20}/> : <ShieldAlert size={20}/>}</span>
          <div className="credential-admin-main">
            <div><strong>{credential.member.name}</strong><span className={valid ? "credential-admin-state valid" : "credential-admin-state invalid"}>{revoked ? "REVOKED" : inactive ? "MEMBERSHIP INACTIVE" : !credential.signatureValid ? "SIGNATURE INVALID" : "VALID"}</span></div>
            <small>{credential.member.membershipNumber || "No membership number"} · Set {credential.member.graduationYear} · {credential.type}</small>
            <small>{credential.attendance?.meetingTitle || "Membership credential"} · Issued {new Date(credential.issuedAt).toLocaleDateString("en-GB")}</small>
            <code>{credential.publicId}</code>
            {credential.revocationNote && <small>Reason: {credential.revocationNote}</small>}
          </div>
          <div className="credential-admin-actions">
            <Link href={"/verify/" + credential.publicId} target="_blank" rel="noreferrer" title="Verify credential"><ExternalLink size={15}/> Verify</Link>
            <Link href={"/api/credentials/" + credential.publicId + "/artwork"} target="_blank" rel="noreferrer" title="Open credential artwork"><FileBadge size={15}/> Artwork</Link>
            {!revoked && <button onClick={() => { setTarget(credential); setReason(""); }}>Revoke</button>}
          </div>
        </article>;
      })}
    </div>
    <ConfirmDialog open={Boolean(target)} onOpenChange={open => { if (!open) { setTarget(null); setReason(""); } }} title="Revoke credential" description={target ? target.member.name + " · " + target.publicId : ""}>
      <div className="ajsosa-dialog-form">
        <p>This action invalidates the public verification result. It does not delete the historical record.</p>
        <label>Reason<textarea rows={3} minLength={5} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} placeholder="Explain why this credential is being revoked."/></label>
        <button className="button button-dark" type="button" disabled={!target || reason.trim().length < 5 || busy === target.id} onClick={() => void revoke()}>{busy === target?.id ? "Revoking…" : "Confirm revocation"}</button>
      </div>
    </ConfirmDialog>
  </section>;
}
