"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export default function EventRegistrationButton({ slug, registrationRequired, registrationStatus, registrationOpen = true }: { slug: string; registrationRequired: boolean; registrationStatus?: string | null; registrationOpen?: boolean }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function cancel() {\n    if (busy) return; setBusy(true);\n    try { const response = await fetch("/api/events/" + encodeURIComponent(slug) + "/register", { method: "DELETE" }); const result = await response.json(); if (!response.ok) throw new Error(result.error || "Registration could not be cancelled."); toast.success("Registration cancelled"); router.refresh(); }\n    catch (error) { toast.error("Cancellation unsuccessful", { description: error instanceof Error ? error.message : "Please try again." }); }\n    finally { setBusy(false); }\n  }\n  async function register() {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/events/" + encodeURIComponent(slug) + "/register", { method: "POST" });
      const result = await response.json();
      if (response.status === 401) { router.push(result.signInUrl || "/login?callbackURL=" + encodeURIComponent("/events/" + slug)); return; }
      if (!response.ok) throw new Error(result.error || "Registration could not be completed.");
      toast.success(result.registration.status === "WAITLISTED" ? "Added to the event waitlist" : "Event registration confirmed");
      router.refresh();
    } catch (error) {
      toast.error("Registration unsuccessful", { description: error instanceof Error ? error.message : "Please try again." });
    } finally { setBusy(false); }
  }
  if (registrationStatus === "CONFIRMED") return <div className="event-registration-status"><p>You are registered for this event.</p><button type="button" className="member-return-button" disabled={busy} onClick={() => void cancel()}>{busy ? "Updating…" : "Cancel registration"}</button></div>;\n  if (registrationStatus === "WAITLISTED") return <div className="event-registration-status"><p>You are on the event waitlist.</p><button type="button" className="member-return-button" disabled={busy} onClick={() => void cancel()}>{busy ? "Updating…" : "Leave waitlist"}</button></div>;\n  if (!registrationRequired) return <p>Registration is not required for this event.</p>;\n  if (!registrationOpen) return <p>Registration is not currently open for this event.</p>;
  return <button className="button button-dark" type="button" disabled={busy} onClick={() => void register()}>{busy ? "Processing…" : "Register for this event"}</button>;
}
