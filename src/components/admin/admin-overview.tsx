"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpRight, CalendarDays, Fingerprint, ShieldCheck, Users, Wallet, Bell, RotateCw } from "lucide-react";

type Overview = {
  roles: { name: string; code: string; scopeType: string; scopeId: string | null; permissions: string[] }[];
  permissions: { admin: boolean; members: boolean; manageMembers: boolean; finance: boolean; manageFinance: boolean; meetings: boolean; manageMeetings: boolean; announcements: boolean; withdrawals: boolean; reports: boolean; governance: boolean };
  metrics: { registeredMembers: number; activeMembers: number; awaitingReview: number; attendanceRecords: number; verifiedPaymentsMinor: string; verifiedPaymentCount: number; pendingPayments: number; pendingApprovals: number; upcomingMeetings: number };
  upcomingMeetings: { id: string; title: string; startsAt: string; scope: string; graduationYear: number | null; attendance: number }[];
  recentMeetings: { id: string; title: string; startsAt: string; scope: string; graduationYear: number | null; attendance: number }[];
  recentActivity: { id: string; action: string; entityType: string; actor: string; createdAt: string }[];
};

const actionLabels: Record<string, string> = {
  MEMBERSHIP_APPLICATION_SUBMITTED: "Membership application received",
  MEMBERSHIP_APPLICATION_APPROVED: "Membership application approved",
  MEMBERSHIP_NUMBER_AND_CREDENTIAL_ISSUED: "Membership identity issued",
  ATTENDANCE_SESSION_CREATED: "Attendance window opened",
  ATTENDANCE_CHECK_IN_RECORDED: "Member attendance recorded",
  ANNOUNCEMENT_PUBLISHED: "Official announcement published",
  EXECUTIVE_POSITION_ASSIGNED: "Officer appointment recorded",
};

const money = (minor: string) => (Number(minor || 0) / 100).toLocaleString("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
const dateTime = (value: string) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date(value));

export default function AdminOverview({ onNavigate }: { onNavigate: (section: string) => void }) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const sequence = useRef(0);

  const load = useCallback(async () => {
    const current = ++sequence.current;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/overview", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Officer dashboard unavailable.");
      if (current === sequence.current) setData(result as Overview);
    } catch (reason) {
      if (current === sequence.current) setError(reason instanceof Error ? reason.message : "Officer dashboard unavailable.");
    } finally {
      if (current === sequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); return () => { sequence.current += 1; }; }, [load]);

  const roles = data?.roles.map(role => role.name + (role.scopeType === "SET" ? " · Set officer" : "")).filter((value, index, array) => array.indexOf(value) === index) ?? [];
  const can = data?.permissions;
  const metrics = data?.metrics ?? { registeredMembers: 0, activeMembers: 0, awaitingReview: 0, attendanceRecords: 0, verifiedPaymentsMinor: "0", verifiedPaymentCount: 0, pendingPayments: 0, pendingApprovals: 0, upcomingMeetings: 0 };
  const quickActions = [
    ...(can?.manageMembers ? [["Review members", Users, "Members"] as const] : []),
    ...(can?.manageMeetings ? [["Manage meetings", CalendarDays, "Meetings and attendance"] as const] : []),
    ...(can?.manageFinance ? [["Review payments", Wallet, "Finance and dues"] as const] : []),
    ...(can?.announcements ? [["Publish notices", Bell, "Announcements"] as const] : []),
    ...(can?.withdrawals ? [["Review withdrawal approvals", Wallet, "Withdrawals"] as const] : []),
    ...(can?.governance ? [["Officer permissions", Fingerprint, "Governance settings"] as const] : []),
    ...(can?.reports ? [["View reports", ArrowDownToLine, "Reports and exports"] as const] : []),
  ];

  return <section className="officer-overview">
    <div className="admin-welcome"><div><p className="workspace-kicker">OFFICER PERFORMANCE</p><h2>Your responsibilities, <em>at a glance.</em></h2><p>{roles.length ? roles.join(" · ") : "Current figures available to your active appointment."}</p></div>{can?.reports && <button className="admin-export" onClick={() => onNavigate("Reports and exports")}><ArrowDownToLine size={15}/> Reports and exports</button>}</div>
    {error && <div className="workspace-panel" role="alert"><p className="auth-error">{error}</p><button className="member-return-button" onClick={() => void load()} disabled={loading}><RotateCw size={14}/> Try again</button></div>}
    {loading ? <div className="workspace-loading"><span/><span/><span/></div> : data && <>
      <div className="admin-stats">
        {can?.members && <article><span>MEMBERS IN YOUR SCOPE</span><strong>{metrics.registeredMembers.toLocaleString("en-NG")}</strong><small>{metrics.activeMembers} active · {metrics.awaitingReview} awaiting review</small></article>}
        {can?.meetings && <article><span>CONFIRMED ATTENDANCE</span><strong>{metrics.attendanceRecords.toLocaleString("en-NG")}</strong><small>{metrics.upcomingMeetings} upcoming meetings</small></article>}
        {can?.finance && <article><span>VERIFIED CONTRIBUTIONS</span><strong>{money(metrics.verifiedPaymentsMinor)}</strong><small>{metrics.verifiedPaymentCount} verified payments · {metrics.pendingPayments} awaiting review</small></article>}
        {(can?.admin || can?.governance || can?.withdrawals) && <article><span>PENDING APPROVALS</span><strong>{metrics.pendingApprovals.toLocaleString("en-NG")}</strong><small>Requests awaiting an authorised decision</small></article>}
        {can?.announcements && <article><span>COMMUNICATIONS</span><strong>{data.roles.some(role => role.scopeType === "ASSOCIATION" && role.permissions.includes("announcements.manage")) ? "GENERAL" : "SET"}</strong><small>{data.roles.some(role => role.scopeType === "ASSOCIATION" && role.permissions.includes("announcements.manage")) ? "Association wide publishing access" : "Graduating set publishing access"}</small></article>}
      </div>
      <div className="admin-content-grid">
        {can?.meetings && <section className="workspace-panel"><div className="panel-heading"><div><span className="workspace-kicker">MEETING SCHEDULE</span><h3>What is coming up.</h3></div><button onClick={() => onNavigate("Meetings and attendance")}>Meetings <ArrowUpRight size={14}/></button></div>{data.upcomingMeetings.length ? data.upcomingMeetings.map(meeting => <div className="admin-activity" key={meeting.id}><span className="admin-activity-icon"><CalendarDays size={16}/></span><div><b>{meeting.title}</b><small>{dateTime(meeting.startsAt)} · {meeting.graduationYear ? "Set " + meeting.graduationYear : "Association wide"}</small></div><strong>{meeting.attendance}</strong></div>) : <p className="workspace-empty">No upcoming meetings have been scheduled for your scope.</p>}</section>}
        {(can?.admin || can?.reports) && <section className="workspace-panel"><div className="panel-heading"><div><span className="workspace-kicker">AUDIT TRAIL</span><h3>Recent association activity.</h3></div>{can?.reports && <button onClick={() => onNavigate("Reports and exports")}>Full activity <ArrowUpRight size={14}/></button>}</div>{data.recentActivity.length ? data.recentActivity.map(event => <div className="admin-activity" key={event.id}><span className="admin-activity-icon"><ShieldCheck size={16}/></span><div><b>{actionLabels[event.action] || event.action.replaceAll("_", " ").toLowerCase()}</b><small>{event.actor} · {event.entityType} · {dateTime(event.createdAt)}</small></div></div>) : <p className="workspace-empty">No administrative activity has been recorded yet.</p>}</section>}
        <section className="workspace-panel admin-quick"><span className="workspace-kicker">YOUR WORKSPACE</span><h3>Continue with an action.</h3>{quickActions.length ? quickActions.map(([label, Icon, target]) => <button key={label} onClick={() => onNavigate(target)}><Icon size={17}/>{label}<ArrowUpRight size={15}/></button>) : <p className="workspace-empty">No additional actions are assigned to this appointment.</p>}</section>
      </div>
      {can?.meetings && data.recentMeetings.length > 0 && <section className="workspace-panel officer-recent-meetings"><div className="panel-heading"><div><span className="workspace-kicker">RECENTLY COMPLETED</span><h3>Meeting participation.</h3></div></div>{data.recentMeetings.map(meeting => <div className="analytics-meeting-row" key={meeting.id}><div><strong>{meeting.title}</strong><small>{dateTime(meeting.startsAt)} · {meeting.graduationYear ? "Set " + meeting.graduationYear : "Association"}</small></div><b>{meeting.attendance} <small>attendance records</small></b></div>)}</section>}
    </>}
  </section>;
}
