"use client";

import { useEffect, useState } from "react";
import { ArrowDownToLine, ArrowUpRight, CalendarDays, Fingerprint, ShieldCheck, Users, Wallet, Vote, Bell, ClipboardCheck, Banknote } from "lucide-react";

type Overview = {
  officer: { name: string; positions: string[]; scopes: string[] };
  permissions: Record<string, boolean>;
  metrics: {
    registeredMembers: number | null;
    awaitingReview: number | null;
    attendanceRecords: number | null;
    verifiedPaymentsMinor: string | null;
    verifiedPaymentCount: number | null;
    pendingPayments: number | null;
    pendingApprovals: number | null;
  };
  recentActivity: { id: string; action: string; entityType: string; actor: string; createdAt: string }[];
};

const actionLabels: Record<string, string> = {
  MEMBERSHIP_APPLICATION_SUBMITTED: "Membership application received",
  MEMBERSHIP_APPLICATION_APPROVED: "Membership application approved",
  MEMBERSHIP_NUMBER_AND_CREDENTIAL_ISSUED: "Membership identity issued",
  ATTENDANCE_SESSION_CREATED: "Attendance window opened",
  ATTENDANCE_CHECK_IN_RECORDED: "Member attendance recorded",
  ANNOUNCEMENT_PUBLISHED: "Official announcement published",
  PAYMENT_VERIFIED: "Member payment verified",
};

export default function AdminOverview({ onNavigate }: { onNavigate: (section: string) => void }) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/overview", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Overview unavailable");
        return result as Overview;
      })
      .then(setData)
      .catch(reason => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Overview unavailable");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const metrics = data?.metrics;
  const can = data?.permissions ?? {};
  const money = metrics?.verifiedPaymentsMinor === null || metrics?.verifiedPaymentsMinor === undefined
    ? null
    : (Number(metrics.verifiedPaymentsMinor) / 100).toLocaleString("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });

  const cards = [
    ...(can["members.read"] || can["members.manage"] ? [{ label: "REGISTERED MEMBERS", value: metrics?.registeredMembers, note: metrics?.awaitingReview === null ? "Member records" : `${metrics?.awaitingReview ?? 0} awaiting review`, icon: Users }] : []),
    ...(can["meetings.manage"] || can["meetings.attendance.manage"] ? [{ label: "ATTENDANCE RECORDS", value: metrics?.attendanceRecords, note: "Confirmed check-ins", icon: CalendarDays }] : []),
    ...(can["finance.read"] || can["finance.manage"] || can["finance.payments.verify"] ? [{ label: "VERIFIED PAYMENTS", value: money, note: metrics?.verifiedPaymentCount === null ? "Verified transactions" : `${metrics?.verifiedPaymentCount ?? 0} verified transactions`, icon: Wallet }] : []),
    ...(metrics?.pendingApprovals !== null && (can["finance.withdrawals.manage"] || can["finance.withdrawals.approve"] || can["governance.manage"]) ? [{ label: "PENDING APPROVALS", value: metrics?.pendingApprovals, note: metrics?.pendingPayments === null ? "Awaiting authorised review" : `${metrics?.pendingPayments ?? 0} payments pending`, icon: ClipboardCheck }] : []),
  ];

  const actions = [
    { label: "Review members", target: "Members", icon: Users, allowed: can["members.read"] || can["members.manage"] },
    { label: "Manage meetings", target: "Meetings and attendance", icon: CalendarDays, allowed: can["meetings.manage"] || can["meetings.attendance.manage"] },
    { label: "Review payments", target: "Finance and dues", icon: Wallet, allowed: can["finance.read"] || can["finance.manage"] || can["finance.payments.verify"] },
    { label: "Manage announcements", target: "Announcements", icon: Bell, allowed: can["announcements.manage"] },
    { label: "Review withdrawals", target: "Withdrawals", icon: Banknote, allowed: can["finance.withdrawals.manage"] || can["finance.withdrawals.approve"] },\n    { label: "Manage elections", target: "Elections", icon: Vote, allowed: can["elections.manage"] },
    { label: "Manage credentials", target: "Credentials", icon: Fingerprint, allowed: can["credentials.manage"] },
    { label: "Review reports", target: "Reports and exports", icon: ArrowDownToLine, allowed: can["reports.read"] && can["reports.export"] },
  ].filter(action => action.allowed);

  const role = data?.officer.positions.join(" · ") || "Authorised officer";
  return <>
    <div className="admin-welcome">
      <div>
        <p className="workspace-kicker">OFFICER DASHBOARD · {role.toUpperCase()}</p>
        <h2>Your responsibilities, <em>at a glance.</em></h2>
        <p>Live association information limited to the permissions on your active appointment.</p>
      </div>
      {(can["reports.read"] && can["reports.export"]) && <button className="admin-export" onClick={() => onNavigate("Reports and exports")}><ArrowDownToLine size={15}/> Reports and exports</button>}
    </div>
    {error && <p className="auth-error" role="alert">{error}</p>}
    {loading && <p className="workspace-empty" aria-live="polite">Loading your authorised dashboard metrics…</p>}
    {!loading && !error && cards.length === 0 && <section className="workspace-panel"><h3>No dashboard metrics assigned</h3><p>Your appointment grants access to specific modules, but no summary metrics are currently assigned. Use the authorised navigation to carry out your duties.</p></section>}
    {cards.length > 0 && <div className="admin-stats">{cards.map(({ label, value, note, icon: Icon }) => <article key={label}><span>{label}</span><div className="admin-stat-icon"><Icon size={16}/></div><strong>{loading ? "…" : value ?? "—"}</strong><small>{note}</small></article>)}</div>}
    <div className="admin-content-grid">
      {can["audit.read.global"] && <section className="workspace-panel">
        <div className="panel-heading"><div><span className="workspace-kicker">AUDIT TRAIL</span><h3>Recent activity</h3></div><button onClick={() => onNavigate("Reports and exports")}>Full activity <ArrowUpRight size={14}/></button></div>
        {loading ? <p className="workspace-empty">Loading authorised activity…</p> : data?.recentActivity.length ? data.recentActivity.map(event => <div className="admin-activity" key={event.id}><span className="admin-activity-icon"><ShieldCheck size={16}/></span><div><b>{actionLabels[event.action] || event.action.replaceAll("_", " ").toLowerCase()}</b><small>{event.actor} · {event.entityType} · {new Date(event.createdAt).toLocaleString("en-GB")}</small></div></div>) : <p className="workspace-empty">No activity is available within your reporting permissions.</p>}
      </section>}
      <section className="workspace-panel admin-quick"><span className="workspace-kicker">AUTHORISED ACTIONS</span><h3>Continue your work.</h3>{actions.length ? actions.map(({ label, target, icon: Icon }) => <button key={target} onClick={() => onNavigate(target)}><Icon size={17}/>{label}<ArrowUpRight size={15}/></button>) : <p className="workspace-empty">No quick actions are assigned to this appointment.</p>}</section>
    </div>
  </>;
}
