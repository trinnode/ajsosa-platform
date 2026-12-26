"use client";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { CalendarPlus, FileText, LoaderCircle, Edit3, Users, Ban, X, Download } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/dialog";
import { toast } from "sonner";

type SetOption = { id: string; graduationYear: number };
type Asset = { objectKey: string; name: string; contentType: "image/jpeg" | "image/png" | "image/webp" | "application/pdf"; fileSize: number };
type EventRow = { id: string; title: string; slug: string; summary: string | null; description: string; status: string; audience: "PUBLIC" | "MEMBERS" | "SET"; graduatingSetId: string | null; startsAt: string; endsAt: string | null; venue: string | null; venueAddress: string | null; registrationRequired: boolean; registrationOpensAt: string | null; registrationClosesAt: string | null; capacity: number | null; media: Asset[] | null; updatedAt: string; graduatingSet?: { graduationYear: number } | null; _count: { registrations: number } };
type RegistrationRow = { id: string; status: string; registeredAt: string; member: { name: string; membershipNumber: string | null; graduationYear: number } };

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
  const [eventStatus, setEventStatus] = useState<"DRAFT" | "PUBLISHED">("PUBLISHED");
  const [files, setFiles] = useState<File[]>([]);
  const [existingMedia, setExistingMedia] = useState<Asset[]>([]);
  const [editingId, setEditingId] = useState("");
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState("");
  const [attendeeEventId, setAttendeeEventId] = useState("");
  const [attendees, setAttendees] = useState<RegistrationRow[]>([]);
  const [attendeeCounts, setAttendeeCounts] = useState({ confirmed: 0, waitlisted: 0, cancelled: 0 });
  const [attendeesLoading, setAttendeesLoading] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<EventRow | null>(null);
  const [cancelRegistrationTarget, setCancelRegistrationTarget] = useState<RegistrationRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const seq = useRef(0);
  const attendeeSeq = useRef(0);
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

  function toLocalInput(value: string | null) {
    if (!value) return "";
    const date = new Date(value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }

  function resetForm() {
    setEditingId(""); setExpectedUpdatedAt(""); setTitle(""); setSlug(""); setSummary(""); setDescription("");
    setStartsAt(""); setEndsAt(""); setVenue(""); setVenueAddress(""); setRegistrationOpensAt(""); setRegistrationClosesAt("");
    setCapacity(""); setRegistrationRequired(true); setEventStatus("PUBLISHED"); setFiles([]); setExistingMedia([]);
    setAudience(canManageGeneral ? "PUBLIC" : "SET"); setSetId(canManageGeneral ? "" : sets[0]?.id || "");
  }

  function editEvent(item: EventRow) {
    setEditingId(item.id); setExpectedUpdatedAt(item.updatedAt); setTitle(item.title); setSlug(item.slug);
    setSummary(item.summary || ""); setDescription(item.description); setAudience(item.audience); setSetId(item.graduatingSetId || "");
    setStartsAt(toLocalInput(item.startsAt)); setEndsAt(toLocalInput(item.endsAt)); setVenue(item.venue || "");
    setVenueAddress(item.venueAddress || ""); setRegistrationRequired(item.registrationRequired);
    setRegistrationOpensAt(toLocalInput(item.registrationOpensAt)); setRegistrationClosesAt(toLocalInput(item.registrationClosesAt));
    setCapacity(item.capacity ? String(item.capacity) : ""); setEventStatus(item.status === "DRAFT" ? "DRAFT" : "PUBLISHED"); setExistingMedia(item.media || []); setFiles([]);
    setError(""); window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function loadRegistrations(item: EventRow) {
    const requestId = ++attendeeSeq.current;
    setAttendeeEventId(item.id); setAttendeesLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/events/" + encodeURIComponent(item.id) + "/registrations", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Attendee list could not be loaded.");
      if (attendeeSeq.current !== requestId) return;
      setAttendees(result.registrations); setAttendeeCounts(result.counts);
    } catch (reason) {
      if (attendeeSeq.current !== requestId) return;
      setError(reason instanceof Error ? reason.message : "Attendee list could not be loaded.");
      setAttendees([]);
    } finally { if (attendeeSeq.current === requestId) setAttendeesLoading(false); }
  }

  async function cancelEvent() {
    if (!cancelTarget || lock.current) return;
    lock.current = true; setBusy(true);
    try {
      const response = await fetch("/api/admin/events/" + encodeURIComponent(cancelTarget.id), {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", expectedUpdatedAt: cancelTarget.updatedAt }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Event could not be cancelled.");
      toast.success("Event cancelled", { description: cancelTarget.title });
      setCancelTarget(null); await load();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Event could not be cancelled.";
      setError(message); toast.error("Cancellation unsuccessful", { description: message });
    } finally { lock.current = false; setBusy(false); }
  }

  async function cancelRegistration() {
    if (!cancelRegistrationTarget || !attendeeEventId || lock.current) return;
    lock.current = true; setBusy(true);
    try {
      const response = await fetch("/api/admin/events/" + encodeURIComponent(attendeeEventId) + "/registrations/" + encodeURIComponent(cancelRegistrationTarget.id), {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "cancel" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Registration could not be cancelled.");
      toast.success("Registration cancelled", { description: result.promoted ? "The next waitlisted member has been promoted." : cancelRegistrationTarget.member.name });
      setCancelRegistrationTarget(null);
      const selectedEvent = events.find(item => item.id === attendeeEventId);
      if (selectedEvent) await loadRegistrations(selectedEvent);
      await load();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Registration could not be cancelled.";
      setError(message); toast.error("Registration cancellation unsuccessful", { description: message });
    } finally { lock.current = false; setBusy(false); }
  }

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
      const uploadedMedia = await uploadMedia();
      const media = [...existingMedia, ...uploadedMedia];
      if (media.length > 8) throw new Error("An event can contain up to 8 attachments.");
      const payload = {
        ...(editingId ? { expectedUpdatedAt } : {}),
        title, slug: slugify(slug || title), summary: summary || undefined, description, audience, graduatingSetId: audience === "SET" ? setId : undefined,
        startsAt: new Date(startsAt).toISOString(), endsAt: endsAt ? new Date(endsAt).toISOString() : undefined,
        venue: venue || undefined, venueAddress: venueAddress || undefined, registrationRequired,
        registrationOpensAt: registrationOpensAt ? new Date(registrationOpensAt).toISOString() : undefined,
        registrationClosesAt: registrationClosesAt ? new Date(registrationClosesAt).toISOString() : undefined,
        capacity: capacity ? Number(capacity) : undefined, status: eventStatus, media,
      };
      const response = await fetch(editingId ? "/api/admin/events/" + encodeURIComponent(editingId) : "/api/admin/events", {
        method: editingId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || "Event could not be saved.");
      toast.success(editingId ? "Event updated" : "Event published", { description: title });
      resetForm();
      await load();
    } catch (e) { const message = e instanceof Error ? e.message : "Event could not be published."; setError(message); toast.error("Event not published", { description: message }); }
    finally { lock.current = false; setBusy(false); }
  }

  return <section className="event-management">
    <div className="member-management-heading"><div><span className="workspace-kicker">EVENTS AND REGISTRATION</span><h2>Bring the community together.</h2><p>Publish gatherings with posters, schedules, venue details and member registration.</p></div><span className="member-result-count">{events.length} EVENTS</span></div>
    <section className="finance-panel">
      <span className="workspace-kicker">{editingId ? "EVENT EDITOR" : "EVENT PUBLISHER"}</span><h3>{editingId ? "Update event details." : "Create an event."}</h3>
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
        <label>Publication state<select disabled={busy} value={eventStatus} onChange={e => setEventStatus(e.target.value as typeof eventStatus)}>{(!editingId || events.find(item => item.id === editingId)?.status === "DRAFT") && <option value="DRAFT">Save as draft</option>}<option value="PUBLISHED">Publish now</option></select></label>
        <label className="event-checkbox"><input type="checkbox" checked={registrationRequired} disabled={busy} onChange={e => setRegistrationRequired(e.target.checked)}/> Require member registration</label>
        {registrationRequired && <><div className="form-grid-two"><label>Registration opens<input type="datetime-local" disabled={busy} value={registrationOpensAt} onChange={e => setRegistrationOpensAt(e.target.value)}/></label><label>Registration closes<input type="datetime-local" disabled={busy} value={registrationClosesAt} onChange={e => setRegistrationClosesAt(e.target.value)}/></label></div><label>Capacity (optional)<input type="number" min="1" max="100000" disabled={busy} value={capacity} onChange={e => setCapacity(e.target.value)}/><small className="registration-field-help">When capacity is reached, additional eligible members are placed on a waitlist.</small></label></>}
        <label>Event media and attachments<input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} onChange={e => setFiles(Array.from(e.target.files || []).slice(0, Math.max(0, 8 - existingMedia.length)))}/><small className="registration-field-help">Up to 8 JPG, PNG, WebP or PDF files, 10 MB each. Files are stored privately and delivered through expiring links.</small></label>
        {existingMedia.length > 0 && <div className="event-selected-files">{existingMedia.map((file, index) => <span key={file.objectKey}><FileText size={14}/>{file.name}<button type="button" aria-label={"Remove " + file.name} disabled={busy} onClick={() => setExistingMedia(current => current.filter((_, i) => i !== index))}><X size={13}/></button></span>)}</div>}
        {files.length > 0 && <div className="event-selected-files">{files.map(file => <span key={file.name}><FileText size={14}/>{file.name}</span>)}</div>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <div className="announcement-form-actions"><button className="button button-dark" disabled={busy || loading || (audience === "SET" && !setId)}><CalendarPlus size={16}/>{busy ? "Saving event…" : editingId ? "Save event changes" : eventStatus === "DRAFT" ? "Save draft" : "Publish event"}</button>{editingId && <button type="button" className="member-return-button" disabled={busy} onClick={resetForm}>Cancel edit</button>}</div>
      </form>
    </section>
    <section className="announcement-admin-list"><h3>Published and scheduled events</h3>{loading ? <p className="workspace-empty"><LoaderCircle className="spin-icon" size={17}/> Loading events…</p> : error && events.length === 0 ? <p className="workspace-empty">{error} <button onClick={() => void load()}>Retry</button></p> : events.length === 0 ? <p className="workspace-empty">No events have been created yet.</p> : events.map(item => <article className="announcement-admin-row" key={item.id}><div><span className={"announcement-status "+item.status.toLowerCase()}>{item.status}</span><h3>{item.title}</h3><p>{item.startsAt ? new Date(item.startsAt).toLocaleString("en-GB") : ""} · {item.venue || "Venue to be confirmed"}</p><small>{item.audience === "SET" ? "Set " + (item.graduatingSet?.graduationYear || "") : item.audience === "PUBLIC" ? "Public" : "Members"} · {item._count.registrations} registrations{item.capacity ? " / " + item.capacity + " places" : ""}</small></div><div className="event-row-actions"><a className="underlined-link" href={"/events/"+item.slug} target="_blank" rel="noreferrer">View ↗</a><button type="button" disabled={busy || item.status === "CANCELLED" || item.status === "COMPLETED"} onClick={() => editEvent(item)}><Edit3 size={14}/> Edit</button><button type="button" disabled={busy} onClick={() => void loadRegistrations(item)}><Users size={14}/> Attendees</button>{item.status !== "CANCELLED" && item.status !== "COMPLETED" && <button type="button" disabled={busy} onClick={() => setCancelTarget(item)}><Ban size={14}/> Cancel</button>}</div></article>)}</section>
    {attendeeEventId && <section className="finance-panel event-attendee-panel"><div className="member-management-heading"><div><span className="workspace-kicker">EVENT REGISTRATION</span><h3>Attendee register</h3><p>{events.find(item => item.id === attendeeEventId)?.title || "Selected event"}</p></div><div className="event-row-actions"><a className="member-return-button" href={"/api/admin/events/" + encodeURIComponent(attendeeEventId) + "/registrations/export"}><Download size={14}/> Export CSV</a><button type="button" className="member-return-button" onClick={() => { attendeeSeq.current += 1; setAttendeeEventId(""); setAttendeesLoading(false); }}>Close</button></div></div><div className="event-attendee-counts"><span>{attendeeCounts.confirmed} confirmed</span><span>{attendeeCounts.waitlisted} waitlisted</span><span>{attendeeCounts.cancelled} cancelled</span></div>{attendeesLoading ? <p className="workspace-empty"><LoaderCircle className="spin-icon" size={17}/> Loading registrations…</p> : attendees.length === 0 ? <p className="workspace-empty">No registrations have been recorded for this event.</p> : <div className="event-attendee-list">{attendees.map(item => <article key={item.id}><div><strong>{item.member.name}</strong><small>{item.member.membershipNumber || "Membership number pending"} · Set {item.member.graduationYear}</small></div><div className="event-row-actions"><span className={"announcement-status "+item.status.toLowerCase()}>{item.status}</span><time>{new Date(item.registeredAt).toLocaleString("en-GB")}</time>{["CONFIRMED", "WAITLISTED"].includes(item.status) && <button type="button" disabled={busy || attendeesLoading} onClick={() => setCancelRegistrationTarget(item)}><Ban size={13}/> Cancel registration</button>}</div></article>)}</div>}</section>}
    <ConfirmDialog open={Boolean(cancelTarget)} onOpenChange={open => { if (!open) setCancelTarget(null); }} title="Cancel this event?" description={cancelTarget ? "Members who registered will be notified that “" + cancelTarget.title + "” has been cancelled. This action cannot be undone." : undefined}>
      <div className="announcement-form-actions"><button type="button" className="button button-dark" disabled={busy} onClick={() => void cancelEvent()}>{busy ? "Cancelling…" : "Confirm cancellation"}</button><button type="button" className="member-return-button" disabled={busy} onClick={() => setCancelTarget(null)}>Keep event</button></div>
    </ConfirmDialog>
    <ConfirmDialog open={Boolean(cancelRegistrationTarget)} onOpenChange={open => { if (!open) setCancelRegistrationTarget(null); }} title="Cancel this member's registration?" description={cancelRegistrationTarget ? (cancelRegistrationTarget.status === "CONFIRMED" ? "This will release the confirmed place. The next eligible waitlisted member will be promoted automatically when a place is available." : "This will remove the member from the event waitlist.") : undefined}>
      <div className="announcement-form-actions"><button type="button" className="button button-dark" disabled={busy} onClick={() => void cancelRegistration()}>{busy ? "Cancelling…" : "Confirm cancellation"}</button><button type="button" className="member-return-button" disabled={busy} onClick={() => setCancelRegistrationTarget(null)}>Keep registration</button></div>
    </ConfirmDialog>
  </section>;
}
