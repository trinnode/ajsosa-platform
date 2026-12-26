"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Archive, CheckCircle2, LoaderCircle, Plus, RefreshCw, Users } from "lucide-react";
import { toast } from "sonner";

type SetRecord = {
  id: string;
  graduationYear: number;
  name: string | null;
  isActive: boolean;
  memberCount: number;
  meetingCount: number;
  createdAt: string;
};

export default function SetManagement() {
  const [sets, setSets] = useState<SetRecord[]>([]);
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/sets", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Graduating sets could not be loaded.");
      setSets(result.sets);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Graduating sets could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("create");
    setError("");
    try {
      const response = await fetch("/api/admin/sets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graduationYear: Number(year), name: name.trim() || undefined }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Graduating set could not be created.");
      toast.success("Graduating set created", { description: "Set " + result.set.graduationYear });
      setName("");
      await load();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Graduating set could not be created.";
      setError(message);
      toast.error("Set not created", { description: message });
    } finally {
      setBusy("");
    }
  }

  async function toggle(set: SetRecord) {
    setBusy(set.id);
    setError("");
    try {
      const response = await fetch("/api/admin/sets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: set.id, isActive: !set.isActive }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Graduating set could not be updated.");
      toast.success(result.set.isActive ? "Set registration reopened" : "Set registration closed", { description: "Set " + set.graduationYear });
      await load();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Graduating set could not be updated.";
      setError(message);
      toast.error("Set not updated", { description: message });
    } finally {
      setBusy("");
    }
  }

  return <section className="set-management">
    <div className="member-management-heading">
      <div><span className="workspace-kicker">ALUMNI COHORTS</span><h2>Every graduating set, accounted for.</h2><p>Create a year group and control whether new membership applications can join it.</p></div>
      <span className="member-result-count">{sets.length} SETS</span>
    </div>
    <section className="finance-panel">
      <span className="workspace-kicker">CREATE A GRADUATING SET</span>
      <h3>Add a year group.</h3>
      <form className="finance-form set-create-form" onSubmit={create}>
        <label>Graduation year<input required type="number" min="1950" max={new Date().getFullYear() + 1} value={year} onChange={event => setYear(event.target.value)} /></label>
        <label>Set name <small>(optional)</small><input maxLength={100} value={name} onChange={event => setName(event.target.value)} placeholder="For example, The Pioneer Set" /></label>
        <button className="button button-dark" disabled={busy === "create"}><Plus size={15} /> {busy === "create" ? "Creating…" : "Create set"}</button>
      </form>
    </section>
    {error && <p className="auth-error" role="alert">{error}</p>}
    <section className="set-list">
      {loading ? <p className="workspace-empty"><LoaderCircle className="spin-icon" size={17} /> Loading graduating sets…</p> : sets.length === 0 ? <p className="workspace-empty">No graduating sets have been created.</p> : sets.map(set => <article className="set-card" key={set.id}>
        <div className="set-card-year"><span>GRADUATING SET</span><strong>{set.graduationYear}</strong></div>
        <div className="set-card-main"><h3>{set.name || "Class of " + set.graduationYear}</h3><div><span><Users size={14} /> {set.memberCount} member records</span><span><CheckCircle2 size={14} /> {set.meetingCount} meetings</span></div></div>
        <div className="set-card-actions"><span className={set.isActive ? "set-active" : "set-inactive"}>{set.isActive ? "REGISTRATION OPEN" : "ARCHIVED"}</span><button disabled={busy === set.id} onClick={() => void toggle(set)} title={set.isActive ? "Close registration" : "Reopen registration"}>{busy === set.id ? <RefreshCw size={15} className="spin-icon" /> : set.isActive ? <Archive size={15} /> : <RefreshCw size={15} />}{set.isActive ? "Close" : "Reopen"}</button></div>
      </article>)}
    </section>
    <p className="member-table-note">Closing a set stops new membership applications. Existing members, attendance history and financial records are retained.</p>
  </section>;
}
