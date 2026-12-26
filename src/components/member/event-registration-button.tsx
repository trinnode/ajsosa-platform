"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export default function EventRegistrationButton({ slug, registrationRequired }: { slug: string; registrationRequired: boolean }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function register() {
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
  if (!registrationRequired) return <p>Registration is not required for this event.</p>;
  return <button className="button button-dark" type="button" disabled={busy} onClick={() => void register()}>{busy ? "Processing…" : "Register for this event"}</button>;
}
