"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Archive, Edit3, LoaderCircle, Send } from "lucide-react";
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
  graduatingSet?: { graduationYear: number } | null;
  media?: { objectKey: string; name: string; contentType: string; fileSize: number }[] | null;
};

function slugify(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export default function AnnouncementManagement() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [sets, setSets] = useState<SetOption[]>([]);
  const [editingId, setEditingId] = useState("");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [audience, setAudience] = useState<"PUBLIC" | "MEMBERS" | "SET">("MEMBERS");
  const [graduatingSetId, setGraduatingSetId] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "PUBLISHED" | "ARCHIVED">("DRAFT");
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [existingMedia, setExistingMedia] = useState<{ objectKey: string; name: string; contentType: string; fileSize: number }[]>([]);
  const [canManageGeneral, setCanManageGeneral] = useState(false);
  const requestSequence = useRef(0);
  const mutationLock = useRef(false);

  const load = useCallback(async () => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError("");
    try {
      const uploadedMedia = await uploadMedia();
      const media = [...existingMedia, ...uploadedMedia];
      if (media.length > 8) throw new Error("An announcement can contain up to 8 attachments.");
      const response = await fetch("/api/admin/announcements", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Announcements could not be loaded.");
      if (sequence !== requestSequence.current) return;
      setLoaded(true);
      setItems(result.announcements);
      setSets(result.sets);
      setCanManageGeneral(Boolean(result.canManageGeneral));
      if (!result.canManageGeneral) {
        setAudience("SET");
        setGraduatingSetId((current) => current || result.sets[0]?.id || "");
      }
    } catch (reason) {
      if (sequence === requestSequence.current) setError(reason instanceof Error ? reason.message : "Announcements could not be loaded.");
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function reset() {
    setEditingId("");
    setTitle("");
    setSlug("");
    setSummary("");
    setContent("");
    setFiles([]);
    setExistingMedia([]);
    setAudience(canManageGeneral ? "MEMBERS" : "SET");
    setGraduatingSetId(canManageGeneral ? "" : sets[0]?.id || "");
    setStatus("DRAFT");
  }

  function edit(item: Announcement) {
    setEditingId(item.id);
    setTitle(item.title);
    setSlug(item.slug);
    setSummary(item.summary || "");
    setContent(item.content);
    setExistingMedia(item.media || []);
    setFiles([]);
    setAudience(item.audience);
    setGraduatingSetId(item.graduatingSetId || "");
    setStatus(item.status);
  }

  async function uploadMedia() {
    const assets: { objectKey: string; name: string; contentType: string; fileSize: number }[] = [];
    for (const file of files) {
      if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error("Use JPG, PNG, WebP or PDF files up to 10 MB each.");
      const presign = await fetch("/api/uploads/content/presign", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "ANNOUNCEMENT", audience, graduatingSetId: audience === "SET" ? graduatingSetId : undefined, contentType: file.type, fileSize: file.size }) });
      const signed = await presign.json(); if (!presign.ok) throw new Error(signed.error || "Media upload could not be prepared.");
      const upload = await fetch(signed.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
      if (!upload.ok) throw new Error("Upload failed for " + file.name + ". Check storage CORS and retry.");
      assets.push({ objectKey: signed.objectKey, name: file.name, contentType: file.type, fileSize: file.size });
    }
    return assets;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutationLock.current) return;
    mutationLock.current = true;
    setBusy(true);
    setError("");
    const payload = {
      ...(editingId ? { id: editingId } : {}),
      title: title.trim(),
      slug: slugify(slug || title),
      summary: summary.trim() || undefined,
      content: content.trim(),
      audience,
      graduatingSetId: audience === "SET" ? graduatingSetId : undefined,
      status,
    };
    try {
      const uploadedMedia = await uploadMedia();
      const media = [...existingMedia, ...uploadedMedia];
      if (media.length > 8) throw new Error("An announcement can contain up to 8 attachments.");
      const response = await fetch("/api/admin/announcements", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, media }),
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
      mutationLock.current = false;
      setBusy(false);
    }
  }

  async function archive(item: Announcement) {
    if (mutationLock.current) return;
    mutationLock.current = true;
    setEditingId(item.id);
    setTitle(item.title);
    setSlug(item.slug);
    setSummary(item.summary || "");
    setContent(item.content);
    setExistingMedia(item.media || []);
    setFiles([]);
    setAudience(item.audience);
    setGraduatingSetId(item.graduatingSetId || "");
    setStatus("ARCHIVED");
    setBusy(true);
    try {
      const uploadedMedia = await uploadMedia();
      const media = [...existingMedia, ...uploadedMedia];
      if (media.length > 8) throw new Error("An announcement can contain up to 8 attachments.");
      const response = await fetch("/api/admin/announcements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id, title: item.title, slug: item.slug, summary: item.summary || undefined,
          content: item.content, audience: item.audience, graduatingSetId: item.graduatingSetId || undefined,
          status: "ARCHIVED", media: item.media || [], media: item.media || [],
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
      mutationLock.current = false;
      setBusy(false);
    }
  }

  return <section className="announcement-management">
    <div className="member-management-heading"><div><span className="workspace-kicker">OFFICIAL COMMUNICATIONS</span><h2>One trusted place for association notices.</h2><p>{canManageGeneral ? "Publish public updates, association wide member notices or graduating set announcements." : "You can publish notices only to the graduating sets covered by your active appointment."}</p></div><span className="member-result-count">{items.length} RECORDS</span></div>
    <section className="finance-panel">
      <span className="workspace-kicker">{editingId ? "EDIT ANNOUNCEMENT" : "NEW ANNOUNCEMENT"}</span>
      <h3>{editingId ? "Update the notice." : "Prepare an official notice."}</h3>
      <form className="finance-form announcement-form" onSubmit={submit}>
        <label>Title<input disabled={busy || loading || !loaded} required minLength={4} maxLength={160} value={title} onChange={event => { setTitle(event.target.value); if (!editingId) setSlug(slugify(event.target.value)); }} /></label>
        <label>Notice reference slug<input disabled={busy || loading} required minLength={3} maxLength={180} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={slug} onChange={event => setSlug(slugify(event.target.value))} /></label>
        <label>Short summary<input disabled={busy || loading || false} maxLength={280} value={summary} onChange={event => setSummary(event.target.value)} placeholder="A short introduction for the announcement list" /></label>
        <label>Audience<select disabled={busy || loading} value={audience} onChange={event => { setAudience(event.target.value as typeof audience); setGraduatingSetId(""); }}><option value="SET">Graduating set notice</option>{canManageGeneral && <><option value="MEMBERS">All verified members</option><option value="PUBLIC">Everyone, including the public</option></>}</select></label>
        {audience === "SET" && <label>Graduating set<select disabled={busy || loading} required value={graduatingSetId} onChange={event => setGraduatingSetId(event.target.value)}><option value="">Choose a set</option>{sets.map(set => <option key={set.id} value={set.id}>Set {set.graduationYear}</option>)}</select>{!canManageGeneral && <small className="registration-field-help">Only sets assigned to your officer appointment are available.</small>}{sets.length === 0 && <small className="auth-error">No active graduating set is assigned to your appointment. Ask an administrator to review your scope.</small>}</label>}
        <label>Media and supporting documents<input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy || loading} onChange={event => setFiles(Array.from(event.target.files || []).slice(0, Math.max(0, 8 - existingMedia.length)))} /><small className="registration-field-help">Up to 8 images or PDFs, 10 MB each. Files are stored privately and served with expiring links.</small></label>
        {existingMedia.length > 0 && <p className="registration-field-help">Already attached: {existingMedia.map(file => file.name).join(", ")}. These remain attached unless removed in a future edit.</p>}
        {files.length > 0 && <p className="registration-field-help">Selected: {files.map(file => file.name).join(", ")}</p>}
        <label>Announcement content<textarea disabled={busy || loading || Boolean(error)} required minLength={20} maxLength={20000} rows={8} value={content} onChange={event => setContent(event.target.value)} placeholder="Write the full official notice. Plain text is supported." /></label>
        <label>Publication state<select disabled={busy || loading || Boolean(error)} value={status} onChange={event => setStatus(event.target.value as typeof status)}><option value="DRAFT">Save as draft</option><option value="PUBLISHED">Publish now</option><option value="ARCHIVED">Archive</option></select></label>
        <div className="announcement-form-actions"><button className="button button-dark" disabled={busy || loading || Boolean(error)}><Send size={15}/>{busy ? "Saving…" : status === "PUBLISHED" ? "Publish announcement" : "Save announcement"}</button>{editingId && <button type="button" className="member-return-button" onClick={reset} disabled={busy}>Cancel edit</button>}</div>
      </form>
    </section>
    {error && <div className="auth-error" role="alert">{error}{!loaded && <button type="button" className="member-return-button" onClick={() => void load()}>Try again</button>}</div>}
    <section className="announcement-admin-list">
      {loading ? <p className="workspace-empty"><LoaderCircle className="spin-icon" size={17}/> Loading announcements…</p> : items.length === 0 ? <p className="workspace-empty">No announcements have been created.</p> : items.map(item => <article className="announcement-admin-row" key={item.id}>
        <div><span className={"announcement-status "+item.status.toLowerCase()}>{item.status}</span><h3>{item.title}</h3><p>{item.summary || item.content.slice(0, 180)}</p><small>{item.audience === "SET" ? "Set " + (item.graduatingSet?.graduationYear ?? "notice") : item.audience === "PUBLIC" ? "Public" : "Members"} · Updated {new Date(item.updatedAt).toLocaleDateString("en-GB")}</small></div>
        <div><button disabled={busy || loading} onClick={() => edit(item)}><Edit3 size={14}/> Edit</button>{item.status !== "ARCHIVED" && <button disabled={busy} onClick={() => void archive(item)}><Archive size={14}/> Archive</button>}</div>
      </article>)}
    </section>
  </section>;
}
