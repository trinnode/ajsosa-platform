"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, Banknote, Bell, CalendarDays, ClipboardList, Fingerprint, LayoutDashboard, LogOut, Menu, Settings2, Users, Vote, Wallet, X } from "lucide-react";
import AdminOverview from "@/components/admin/admin-overview";
import MemberManagement from "@/components/admin/member-management";
import MeetingManagement from "@/components/admin/meeting-management";
import FinanceManagement from "@/components/admin/finance-management";
import WithdrawalManagement from "@/components/admin/withdrawal-management";
import GovernanceManagement from "@/components/admin/governance-management";
import AnalyticsDashboard from "@/components/admin/analytics-dashboard";
import SetManagement from "@/components/admin/set-management";
import CredentialManagement from "@/components/admin/credential-management";
import AnnouncementManagement from "@/components/admin/announcement-management";
import EventManagement from "@/components/admin/event-management";
import ElectionManagement from "@/components/admin/election-management";
import RegistrationFormManagement from "@/components/admin/registration-form-management";

const OFFICER_LINKS = [
  ["Overview", LayoutDashboard, "overview"],
  ["Members", Users, "members"],
  ["Registration form", ClipboardList, "registration"],
  ["Graduating sets", Fingerprint, "sets"],
  ["Meetings and attendance", CalendarDays, "meetings"],
  ["Events", CalendarDays, "events"],
  ["Credentials", Award, "credentials"],
  ["Finance and dues", Wallet, "finance"],
  ["Withdrawals", Banknote, "withdrawals"],
  ["Elections", Vote, "elections"],
  ["Announcements", Bell, "announcements"],
  ["Reports and exports", ClipboardList, "reports"],
  ["Governance settings", Settings2, "governance"],
] as const;

type Access = {
  user: { name: string; email: string };
  roles: { position: string; code: string; scopeType: string; scopeId: string | null; permissions: string[] }[];
  allowed: Record<string, boolean>;
};

export default function Admin() {
  const [active, setActive] = useState("Overview");
  const [navOpen, setNavOpen] = useState(false);
  const [access, setAccess] = useState<Access | null>(null);
  const [accessLoading, setAccessLoading] = useState(true);
  const [accessError, setAccessError] = useState("");

  useEffect(() => {
    let current = true;
    fetch("/api/admin/access", { cache: "no-store" })
      .then(async response => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Officer access could not be loaded.");
        return result as Access;
      })
      .then(result => { if (current) { setAccess(result); setAccessError(""); } })
      .catch(error => { if (current) setAccessError(error instanceof Error ? error.message : "Officer access could not be loaded."); })
      .finally(() => { if (current) setAccessLoading(false); });
    return () => { current = false; };
  }, []);

  const visibleLinks = OFFICER_LINKS.filter(([, , key]) => access?.allowed[key]);
  useEffect(() => {
    if (access && !OFFICER_LINKS.some(([name, , key]) => name === active && access.allowed[key])) setActive("Overview");
  }, [access, active]);

  const roles = access?.roles.map(role => role.position).filter((value, index, array) => array.indexOf(value) === index).join(" · ");

  return <main className="workspace admin-workspace">
    <aside id="workspace-navigation" className={`workspace-side${navOpen ? " workspace-side-open" : ""}`}>
      <Link href="/" className="workspace-brand"><span className="workspace-brand-mark">A</span><span>AJSOSA<small>OFFICER WORKSPACE</small></span></Link>
      <div className="workspace-label">ASSOCIATION OFFICE</div>
      <nav>{visibleLinks.map(([name, Icon]) => <button key={name} onClick={() => { setActive(name); setNavOpen(false); }} className={active === name ? "workspace-nav active" : "workspace-nav"}><Icon size={17}/>{name}</button>)}</nav>
      <div className="workspace-side-bottom"><div className="workspace-help"><span>GOVERNANCE STATUS</span><p>Your actions are recorded.</p><small>Permissions follow active appointments.</small></div><Link href="/" className="workspace-logout"><LogOut size={15}/> Return to website</Link></div>
    </aside>
    {navOpen && <button type="button" className="workspace-nav-backdrop" aria-label="Close navigation" onClick={() => setNavOpen(false)} />}
    <section className="workspace-main">
      <header className="workspace-top">
        <button type="button" className="workspace-mobile-toggle" aria-label={navOpen ? "Close navigation" : "Open navigation"} aria-expanded={navOpen} aria-controls="workspace-navigation" onClick={() => setNavOpen(value => !value)}>{navOpen ? <X size={20}/> : <Menu size={20}/>}</button><div><span className="workspace-overline">AJSOSA / OFFICER WORKSPACE</span><h1>{active}</h1></div><div className="profile-chip"><span>{access?.user.name.split(" ").map(part => part[0]).slice(0, 2).join("") || "A"}</span><div><b>{roles || "Officer"}</b><small>AUTHORISED ACCESS</small></div></div></header>
      <div className="workspace-content">
        {accessLoading ? <div className="workspace-loading"><span/><span/><span/></div> : accessError ? <section className="workspace-panel"><h3>Officer workspace unavailable</h3><p>{accessError}</p></section> :
          active === "Overview" ? <AdminOverview onNavigate={setActive}/> :
          active === "Members" ? <MemberManagement canManage={Boolean(access?.allowed.membersManage)}/> :
          active === "Registration form" ? <RegistrationFormManagement/> :
          active === "Graduating sets" ? <SetManagement/> :
          active === "Credentials" ? <CredentialManagement/> :
          active === "Announcements" ? <AnnouncementManagement/> :
          active === "Events" ? <EventManagement/> :
          active === "Elections" ? <ElectionManagement/> :
          active === "Meetings and attendance" ? <MeetingManagement/> :
          active === "Finance and dues" ? <FinanceManagement canManage={Boolean(access?.allowed.financeManage)} canManageDues={Boolean(access?.allowed.duesManage)} canVerifyPayments={Boolean(access?.allowed.financeVerifyPayments)} canReadPayments={Boolean(access?.allowed.financeRead)} canReadDestinations={Boolean(access?.allowed.financeDestinationsRead)} canManageGeneralDues={Boolean(access?.allowed.duesManageGeneral)}/> :
          active === "Withdrawals" ? <WithdrawalManagement/> :
          active === "Governance settings" ? <GovernanceManagement/> :
          active === "Reports and exports" ? <AnalyticsDashboard/> :
          <section className="workspace-panel"><h3>This section is not available to this appointment.</h3><p>Your current permissions do not include this workspace.</p><button className="member-return-button" onClick={() => setActive("Overview")}>Return to overview</button></section>}
        {!accessLoading && !accessError && <div className="workspace-footnote">Your workspace is tailored to active officer appointments. Every protected action is checked against its association or graduating set scope and recorded in the audit trail.</div>}
      </div>
    </section>
  </main>;
}
