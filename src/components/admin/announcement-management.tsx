"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Archive, Edit3, LoaderCircle, Plus, Send } from "lucide-react";
import { toast } from "sonner";

type SetOption = { id: string; graduationYear: number };
type Announcement = {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  content: string;
  audience: "PUBLIC" | "MEMBERS" | "SET";
  graduatingSetId: string | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  publishedAt: string | null;
  updatedAt: string;
  expiresAt: string | null;
};

function slugify(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export default function AnnouncementManagement() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [sets, setSets] = useState<SetOption[]>([]);
  const [editingId, setEditingId] = useState("");
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState("");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [audience, setAudience] = useState<"PUBLIC" | "MEMBERS" | "SET">("MEMBERS");
  const [canManageAssociation, setCanManageAssociation] = useState(false);
  const [expiresAt, setExpiresAt] = useState("");
  const [graduatingSetId, setGraduatingSetId] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "PUBLISHED" | "ARCHIVED">("DRAFT");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/announcements", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Announcements could not be loaded.");
      setItems(result.announcements);
      setSets(result.sets);
      setCanManageAssociation(Boolean(result.canManageAssociation));
      if (!result.canManageAssociation) setAudience("SET");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Announcements could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function reset() {
    setEditingId("");
    setExpectedUpdatedAt("");
    setTitle("");
    setSlug("");
    setSummary("");
    setContent("");
    setAudience(canManageAssociation ? "MEMBERS" : "SET");
    setGraduatingSetId("");
    setExpiresAt("");
    setStatus("DRAFT");
  }

  function edit(item: Announcement) {
    setEditingId(item.id);
    setExpectedUpdatedAt(item.updatedAt);
    setTitle(item.title);
    setSlug(item.slug);
    setSummary(item.summary || "");
    setContent(item.content);
    setAudience(item.audience);
    setGraduatingSetId(item.graduatingSetId || "");
    setExpiresAt(item.expiresAt ? new Date(item.expiresAt).toISOString().slice(0, 16) : "");
    setStatus(item.status);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const payload = {
      ...(editingId ? { id: editingId, expectedUpdatedAt } : {}),
      title: title.trim(),
      slug: slugify(slug || title),
      summary: summary.trim() || undefined,
      content: content.trim(),
      audience,
      graduatingSetId: audience === "SET" ? graduatingSetId : undefined,
      status,
      expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
    };
    try {
      const response = await fetch("/api/admin/announcements", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Announcement could not be saved.");
      toast.success(status === "PUBLISHED" ? "Announcement published" : "Announcement saved", { description: title });
      reset();
      await load();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Announcement could not be saved.";
      setError(message);
      toast.error("Announcement not saved", { description: message });
    } finally {
      setBusy(false);
    }
  }

  async function archive(item: Announcement) {
    setEditingId(item.id);
    setExpectedUpdatedAt(item.updatedAt);
    setTitle(item.title);
    setSlug(item.slug);
    setSummary(item.summary || "");
    setContent(item.content);
    setAudience(item.audience);
    setGraduatingSetId(item.graduatingSetId || "");
    setExpiresAt(item.expiresAt ? new Date(item.expiresAt).toISOString().slice(0, 16) : "");
    setStatus("ARCHIVED");
    setBusy(true);
    try {
      const response = await fetch("/api/admin/announcements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id, expectedUpdatedAt: item.updatedAt, title: item.title, slug: item.slug, summary: item.summary || undefined,
          content: item.content, audience: item.audience, graduatingSetId: item.graduatingSetId || undefined,
          status: "ARCHIVED", expiresAt: item.expiresAt ?? undefined, expiresAt: item.expiresAt ?? undefined,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Announcement could not be archived.");
      toast.success("Announcement archived", { description: item.title });
      reset();
      await load();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Announcement could not be archived.";
      setError(message);
      toast.error("Announcement not archived", { description: message });
    } finally {
      setBusy(false);
    }
  }

  return <section className="announcement-management">
    <div className="member-management-heading"><div><span className="workspace-kicker">OFFICIAL COMMUNICATIONS</span><h2>One trusted place for association notices.</h2><p>Publish public updates, member notices or graduating set announcements.</p></div><span className="member-result-count">{items.length} RECORDS</span></div>
    <section className="finance-panel">
      <span className="workspace-kicker">{editingId ? "EDIT ANNOUNCEMENT" : "NEW ANNOUNCEMENT"}</span>
      <h3>{editingId ? "Update the notice." : "Prepare an official notice."}</h3>
      <form className="finance-form announcement-form" onSubmit={submit}>
        <label>Title<input required minLength={4} maxLength={160} value={title} onChange={event => { setTitle(event.target.value); if (!editingId) setSlug(slugify(event.target.value)); }} /></label>
        <label>Public URL slug<input required minLength={3} maxLength={180} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={slug} onChange={event => setSlug(slugify(event.target.value))} /></label>
        <label>Short summary<input maxLength={280} value={summary} onChange={event => setSummary(event.target.value)} placeholder="A short introduction for the announcement list" /></label>
        {canManageAssociation ? {canManageAssociation ? <label>Audience<select value={audience} onChange={event => setAudience(event.target.value as typeof audience)}><option value="PUBLIC">Everyone, including the public</option><option value="MEMBERS">Verified members</option><option value="SET">One graduating set</option></select></label> : <label>Audience<input value="Graduating set only" readOnly aria-readonly="true"/></label>} : <label>Audience<input value="Graduating set only" readOnly aria-readonly="true"/></label>}
        {audience === "SET" && <label>Graduating set<select required value={graduatingSetId} onChange={event => setGraduatingSetId(event.target.value)}><option value="">Choose a set</option>{sets.map(set => <option key={set.id} value={set.id}>Set {set.graduationYear}</option>)}</select></label>}
        <label>Announcement content<textarea required minLength={20} maxLength={20000} rows={8} value={content} onChange={event => setContent(event.target.value)} placeholder="Write the full official notice. Plain text is supported." /></label>
        <label>Optional expiry date<input type="datetime-local" value={expiresAt} min={new Date(Date.now() + 60000).toISOString().slice(0,16)} onChange={event => setExpiresAt(event.target.value)}/></label>
        <label>Optional expiry date<input type="datetime-local" value={expiresAt} min={new Date(Date.now() + 60000).toISOString().slice(0,16)} onChange={event => setExpiresAt(event.target.value)}/></label>
        <label>Publication state<select value={status} onChange={event => setStatus(event.target.value as typeof status)}><option value="DRAFT">Save as draft</option><option value="PUBLISHED">Publish now</option><option value="ARCHIVED">Archive</option></select></label>
        <div className="announcement-form-actions"><button className="button button-dark" disabled={busy}><Send size={15}/>{busy ? "Saving…" : status === "PUBLISHED" ? "Publish announcement" : "Save announcement"}</button>{editingId && <button type="button" className="member-return-button" onClick={reset}>Cancel edit</button>}</div>
      </form>
    </section>
    {error && <p className="auth-error" role="alert">{error}</p>}
    <section className="announcement-admin-list">
      {loading ? <p className="workspace-empty"><LoaderCircle className="spin-icon" size={17}/> Loading announcements…</p> : items.length === 0 ? <p className="workspace-empty">No announcements have been created.</p> : items.map(item => <article className="announcement-admin-row" key={item.id}>
        <div><span className={"announcement-status "+item.status.toLowerCase()}>{item.status}</span><h3>{item.title}</h3><p>{item.summary || item.content.slice(0, 180)}</p><small>{item.audience === "SET" ? "Graduating set" : item.audience === "PUBLIC" ? "Public" : "Members"} · Updated {new Date(item.updatedAt).toLocaleDateString("en-GB")}</small></div>
        <div><button onClick={() => edit(item)}><Edit3 size={14}/> Edit</button>{item.status !== "ARCHIVED" && <button disabled={busy} onClick={() => void archive(item)}><Archive size={14}/> Archive</button>}</div>
      </article>)}
    </section>
  </section>;
}
