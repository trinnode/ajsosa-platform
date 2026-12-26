"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
import EventRegistrationButton from "@/components/member/event-registration-button";

type EventItem = { id: string; title: string; slug: string; summary: string | null; startsAt: string; endsAt: string | null; venue: string | null; audience: string; registrationRequired: boolean; registrationOpensAt: string | null; registrationClosesAt: string | null; registrations: { status: string }[] };
export default function MemberEvents() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/events", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Events could not be loaded.");
      setEvents(result.events);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Events could not be loaded."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return <section className="member-events">
    <div className="member-management-heading"><div><span className="workspace-kicker">AJSOSA CALENDAR</span><h2>Events and gatherings.</h2><p>Public association events and gatherings available to your membership or graduating set.</p></div><span className="member-result-count">{events.length} EVENTS</span></div>
    {loading ? <div className="workspace-loading"><span/><span/><span/></div> : error ? <div className="workspace-panel"><p role="alert">{error}</p><button onClick={() => void load()}>Try again</button></div> : events.length === 0 ? <div className="workspace-panel workspace-empty"><CalendarDays size={28}/><h3>No upcoming events</h3><p>New association and set events will appear here when published.</p><Link className="underlined-link" href="/events">Browse public events ↗</Link></div> : <div className="member-event-grid">{events.map(event => <article className="workspace-panel member-event-card" key={event.id}><span className="workspace-kicker">{event.audience === "SET" ? "YOUR SET" : event.audience === "MEMBERS" ? "MEMBERS" : "PUBLIC EVENT"}</span><h3>{event.title}</h3><p>{event.summary || "AJSOSA community gathering."}</p><small><CalendarDays size={14}/>{new Date(event.startsAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</small>{event.venue && <small><MapPin size={14}/>{event.venue}</small>}<Link className="underlined-link" href={"/events/"+event.slug}>Full event details ↗</Link><EventRegistrationButton slug={event.slug} registrationRequired={event.registrationRequired} registrationStatus={event.registrations[0]?.status ?? null} registrationOpen={event.registrationRequired && new Date(event.startsAt).getTime() > Date.now() && (!event.registrationOpensAt || new Date(event.registrationOpensAt).getTime() <= Date.now()) && (!event.registrationClosesAt || new Date(event.registrationClosesAt).getTime() > Date.now())}/></article>)}</div>}
  </section>;
}
