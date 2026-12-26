"use client";

import { useEffect, useState } from "react";

type Preferences = {
  email: string;
  emailVerified: boolean;
  emailNotificationsEnabled: boolean;
};

export default function EmailPreferences() {
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/me/email-preferences", { cache: "no-store" })
      .then(async response => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Email preferences could not be loaded.");
        return result as Preferences;
      })
      .then(result => { if (active) setPreferences(result); })
      .catch(error => { if (active) setMessage(error instanceof Error ? error.message : "Email preferences could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function update(enabled: boolean) {
    if (!preferences || saving) return;
    const previous = preferences;
    setSaving(true);
    setMessage("");
    setPreferences({ ...previous, emailNotificationsEnabled: enabled });
    try {
      const response = await fetch("/api/me/email-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Email preferences could not be saved.");
      setPreferences(result.preferences as Preferences);
      setMessage(enabled ? "Email notifications enabled." : "Email notifications disabled.");
    } catch (error) {
      setPreferences(previous);
      setMessage(error instanceof Error ? error.message : "Email preferences could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <section className="workspace-panel"><p>Loading email preferences…</p></section>;
  if (!preferences) return <section className="workspace-panel"><h3>Email preferences unavailable</h3><p role="alert">{message}</p></section>;

  return <section className="workspace-panel">
    <span className="workspace-kicker">YOUR COMMUNICATION SETTINGS</span>
    <h3>Email notifications</h3>
    <p>Choose whether AJSOSA may send association updates and transactional notifications to your verified email address.</p>
    <p><strong>{preferences.email}</strong> · {preferences.emailVerified ? "Verified" : "Not verified"}</p>
    <label className="email-preference-control">
      <input
        type="checkbox"
        checked={preferences.emailNotificationsEnabled}
        disabled={saving || !preferences.emailVerified}
        onChange={event => update(event.target.checked)}
      />
      <span>Send me email notifications about announcements, meetings, events, membership and account activity.</span>
    </label>
    {!preferences.emailVerified && <p role="note">Verify your email address before enabling notifications.</p>}
    {message && <p role="status" aria-live="polite">{message}</p>}
    {saving && <p>Saving your preference…</p>}
    <p>You can change this setting at any time. Essential account security and email verification messages remain separate. A message already accepted by the mail provider cannot be recalled.</p>
  </section>;
}
