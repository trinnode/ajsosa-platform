"use client";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { CalendarPlus, FileText, ImagePlus, LoaderCircle, MapPin, UploadCloud } from "lucide-react";
import { toast } from "sonner";

type SetOption = { id: string; graduationYear: number };
type Asset = { objectKey: string; name: string; contentType: "image/jpeg" | "image/png" | "image/webp" | "application/pdf"; fileSize: number };
type EventRow = { id: string; title: string; slug: string; status: string; audience: string; startsAt: string; venue: string | null; graduatingSet?: { graduationYear: number } | null; _count: { registrations: number } };

function slugify(value: string) { return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

export default function EventManagement() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [sets, setSets] = useState<SetOption[]>([]);
  const [canManageGeneral, setCanManageGeneral] = useState(false);
  const [audience, setAudience] = useState<"PUBLIC" | "MEMBERS" | "SET">("PUBLIC");
  const [setId, setSetId] = useState("");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [venue, setVenue] = useState("");
  const [venueAddress, setVenueAddress] = useState("");
  const [registrationOpensAt, setRegistrationOpensAt] = useState("");
  const [registrationClosesAt, setRegistrationClosesAt] = useState("");
  const [capacity, setCapacity] = useState("");
  const [registrationRequired, setRegistrationRequired] = useState(true);
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const seq = useRef(0);
  const lock = useRef(false);

  const load = useCallback(async () => {
    const id = ++seq.current; setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/events", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Events could not be loaded.");
      if (seq.current !== id) return;
      setEvents(result.events); setSets(result.sets); setCanManageGeneral(Boolean(result.canManageGeneral));
      if (!result.canManageGeneral) { setAudience("SET"); setSetId(result.sets[0]?.id || ""); }
    } catch (e) { if (seq.current === id) setError(e instanceof Error ? e.message : "Events could not be loaded."); }
    finally { if (seq.current === id) setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function uploadMedia(): Promise<Asset[]> {
    const assets: Asset[] = [];
    for (const file of files) {
      const contentType = file.type as Asset["contentType"];
      if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(contentType) || file.size > 10 * 1024 * 1024) throw new Error("Use JPG, PNG, WebP or PDF files up to 10 MB each.");
      const presign = await fetch("/api/uploads/content/presign", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "EVENT", audience, graduatingSetId: audience === "SET" ? setId : undefined, contentType, fileSize: file.size }) });
      const signed = await presign.json(); if (!presign.ok) throw new Error(signed.error || "Media upload could not be prepared.");
      const upload = await fetch(signed.uploadUrl, { method: "PUT", headers: { "Content-Type": contentType }, body: file });
      if (!upload.ok) throw new Error("Upload failed for " + file.name + ". Check bucket CORS and retry.");
      assets.push({ objectKey: signed.objectKey, name: file.name, contentType, fileSize: file.size });
    }
    return assets;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (lock.current) return; lock.current = true; setBusy(true); setError("");
    try {
      if (audience === "SET" && !setId) throw new Error("Choose the graduating set for this event.");
      const media = await uploadMedia();
      const response = await fetch("/api/admin/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        title, slug: slugify(slug || title), summary: summary || undefined, description, audience, graduatingSetId: audience === "SET" ? setId : undefined,
        startsAt: new Date(startsAt).toISOString(), endsAt: endsAt ? new Date(endsAt).toISOString() : undefined,
        venue: venue || undefined, venueAddress: venueAddress || undefined, registrationRequired,
        registrationOpensAt: registrationOpensAt ? new Date(registrationOpensAt).toISOString() : undefined,
        registrationClosesAt: registrationClosesAt ? new Date(registrationClosesAt).toISOString() : undefined,
        capacity: capacity ? Number(capacity) : undefined, status: "PUBLISHED", media,
      }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || "Event could not be published.");
      toast.success("Event published", { description: title });
      setTitle(""); setSlug(""); setSummary(""); setDescription(""); setStartsAt(""); setEndsAt(""); setVenue(""); setVenueAddress(""); setRegistrationOpensAt(""); setRegistrationClosesAt(""); setCapacity(""); setFiles([]);
      await load();
    } catch (e) { const message = e instanceof Error ? e.message : "Event could not be published."; setError(message); toast.error("Event not published", { description: message }); }
    finally { lock.current = false; setBusy(false); }
  }

  return <section className="event-management">
    <div className="member-management-heading"><div><span className="workspace-kicker">EVENTS AND REGISTRATION</span><h2>Bring the community together.</h2><p>Publish gatherings with posters, schedules, venue details and member registration.</p></div><span className="member-result-count">{events.length} EVENTS</span></div>
    <section className="finance-panel">
      <span className="workspace-kicker">EVENT PUBLISHER</span><h3>Create an event.</h3>
      <form className="finance-form announcement-form" onSubmit={submit}>
        <label>Event title<input required minLength={4} maxLength={160} disabled={busy} value={title} onChange={e => { setTitle(e.target.value); if (!slug) setSlug(slugify(e.target.value)); }}/></label>
        <label>URL slug<input required value={slug} disabled={busy} onChange={e => setSlug(slugify(e.target.value))}/></label>
        <label>Short introduction<input maxLength={280} disabled={busy} value={summary} onChange={e => setSummary(e.target.value)}/></label>
        <label>Audience<select disabled={busy} value={audience} onChange={e => { setAudience(e.target.value as typeof audience); setSetId(""); }}><option value="PUBLIC" disabled={!canManageGeneral}>Public</option><option value="MEMBERS" disabled={!canManageGeneral}>All active members</option><option value="SET">Graduating set</option></select></label>
        {audience === "SET" && <label>Graduating set<select required disabled={busy} value={setId} onChange={e => setSetId(e.target.value)}><option value="">Choose a set</option>{sets.map(set => <option key={set.id} value={set.id}>Set {set.graduationYear}</option>)}</select></label>}
        <label>Full event details<textarea required minLength={20} maxLength={12000} rows={7} disabled={busy} value={description} onChange={e => setDescription(e.target.value)}/></label>
        <div className="form-grid-two"><label>Starts (local time)<input required type="datetime-local" disabled={busy} value={startsAt} onChange={e => setStartsAt(e.target.value)}/></label><label>Ends (optional)<input type="datetime-local" disabled={busy} value={endsAt} onChange={e => setEndsAt(e.target.value)}/></label></div>
        <label>Venue<input maxLength={180} disabled={busy} value={venue} onChange={e => setVenue(e.target.value)} placeholder="Venue name"/></label>
        <label>Venue address<input maxLength={300} disabled={busy} value={venueAddress} onChange={e => setVenueAddress(e.target.value)} placeholder="Address or location details"/></label>
        <label className="event-checkbox"><input type="checkbox" checked={registrationRequired} disabled={busy} onChange={e => setRegistrationRequired(e.target.checked)}/> Require member registration</label>
        {registrationRequired && <><div className="form-grid-two"><label>Registration opens<input type="datetime-local" disabled={busy} value={registrationOpensAt} onChange={e => setRegistrationOpensAt(e.target.value)}/></label><label>Registration closes<input type="datetime-local" disabled={busy} value={registrationClosesAt} onChange={e => setRegistrationClosesAt(e.target.value)}/></label></div><label>Capacity (optional)<input type="number" min="1" max="100000" disabled={busy} value={capacity} onChange={e => setCapacity(e.target.value)}/><small className="registration-field-help">When capacity is reached, additional eligible members are placed on a waitlist.</small></label></>}
        <label>Event media and attachments<input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} onChange={e => setFiles(Array.from(e.target.files || []).slice(0,8))}/><small className="registration-field-help">Up to 8 JPG, PNG, WebP or PDF files, 10 MB each. Files are stored privately and delivered through expiring links.</small></label>
        {files.length > 0 && <div className="event-selected-files">{files.map(file => <span key={file.name}><FileText size={14}/>{file.name}</span>)}</div>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="button button-dark" disabled={busy || loading || (audience === "SET" && !setId)}><CalendarPlus size={16}/>{busy ? "Publishing event…" : "Publish event"}</button>
      </form>
    </section>
    <section className="announcement-admin-list"><h3>Published and scheduled events</h3>{loading ? <p className="workspace-empty"><LoaderCircle className="spin-icon" size={17}/> Loading events…</p> : error && events.length === 0 ? <p className="workspace-empty">{error} <button onClick={() => void load()}>Retry</button></p> : events.length === 0 ? <p className="workspace-empty">No events have been created yet.</p> : events.map(item => <article className="announcement-admin-row" key={item.id}><div><span className={"announcement-status "+item.status.toLowerCase()}>{item.status}</span><h3>{item.title}</h3><p>{item.startsAt ? new Date(item.startsAt).toLocaleString("en-GB") : ""} · {item.venue || "Venue to be confirmed"}</p><small>{item.audience === "SET" ? "Set " + (item.graduatingSet?.graduationYear || "") : item.audience === "PUBLIC" ? "Public" : "Members"} · {item._count.registrations} registrations</small></div><a className="underlined-link" href={"/events/"+item.slug} target="_blank" rel="noreferrer">View ↗</a></article>)}</section>
  </section>;
}
