"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award, Banknote, Bell, CalendarDays, ClipboardList, Fingerprint,
  LayoutDashboard, LogOut, Settings2, Users, Vote, Wallet, ShieldAlert,
} from "lucide-react";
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
import ElectionManagement from "@/components/admin/election-management";
import RegistrationFormManagement from "@/components/admin/registration-form-management";

type ModuleKey = "members" | "registration" | "sets" | "meetings" | "credentials" | "finance" | "withdrawals" | "elections" | "announcements" | "reports" | "governance";
type Capability = { user: { name: string; email: string }; positions: { name: string; code: string; scope: string }[]; modules: Record<ModuleKey, boolean>; permissions: Record<string, boolean> };

const links = [
  { name: "Members", key: "members", icon: Users },
  { name: "Registration form", key: "registration", icon: ClipboardList },
  { name: "Graduating sets", key: "sets", icon: Fingerprint },
  { name: "Meetings and attendance", key: "meetings", icon: CalendarDays },
  { name: "Credentials", key: "credentials", icon: Award },
  { name: "Finance and dues", key: "finance", icon: Wallet },
  { name: "Withdrawals", key: "withdrawals", icon: Banknote },
  { name: "Elections", key: "elections", icon: Vote },
  { name: "Announcements", key: "announcements", icon: Bell },
  { name: "Reports and exports", key: "reports", icon: ClipboardList },
  { name: "Governance settings", key: "governance", icon: Settings2 },
] as const;

export default function Admin() {
  const [active, setActive] = useState("Overview");
  const [capability, setCapability] = useState<Capability | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/capabilities", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Your administration permissions could not be loaded.");
        return result as Capability;
      })
      .then(result => {
        setCapability(result);
        setActive("Overview");
      })
      .catch(reason => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Administration access unavailable.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const availableLinks = useMemo(() => links.filter(link => capability?.modules?.[link.key]), [capability]);
  const canSeeOverview = true;
  const positionLabel = capability?.positions.map(position => position.name).filter((name, index, all) => all.indexOf(name) === index).join(" · ") || "Authorised officer";

  if (loading) return <main className="workspace admin-workspace"><section className="workspace-main"><div className="workspace-content"><p className="workspace-empty">Checking your active appointments and permissions…</p></div></section></main>;
  if (error || !capability) return <main className="workspace admin-workspace"><section className="workspace-main"><div className="workspace-content"><section className="workspace-panel" role="alert"><ShieldAlert/><h2>Administration access unavailable</h2><p>{error || "Your active officer permissions could not be confirmed."}</p><Link href="/portal">Return to member portal</Link></section></div></section></main>;

  const selectedLink = links.find(link => link.name === active);
  const permitted = active === "Overview" ? canSeeOverview : Boolean(selectedLink && capability.modules[selectedLink.key]);

  return <main className="workspace admin-workspace">
    <aside className="workspace-side">
      <Link href="/" className="workspace-brand"><span className="workspace-brand-mark">A</span><span>AJSOSA<small>ADMINISTRATION</small></span></Link>
      <div className="workspace-label">YOUR AUTHORISED WORKSPACE</div>
      <nav aria-label="Administration modules">
        {canSeeOverview && <button onClick={() => setActive("Overview")} className={active === "Overview" ? "workspace-nav active" : "workspace-nav"}><LayoutDashboard size={17}/>Overview</button>}
        {availableLinks.map(({ name, icon: Icon }) => <button key={name} onClick={() => setActive(name)} className={active === name ? "workspace-nav active" : "workspace-nav"}><Icon size={17}/>{name}</button>)}
      </nav>
      <div className="workspace-side-bottom"><div className="workspace-help"><span>ACCESS SCOPE</span><p>{positionLabel}</p><small>Actions are checked again by the server when submitted.</small></div><Link href="/portal" className="workspace-logout"><LogOut size={15}/> Return to member portal</Link></div>
    </aside>
    <section className="workspace-main">
      <header className="workspace-top"><div><span className="workspace-overline">AJSOSA / AUTHORISED WORKSPACE</span><h1>{active}</h1></div><div className="profile-chip"><span>{capability.user.name?.trim()?.charAt(0)?.toUpperCase() || "A"}</span><div><b>{capability.user.name || capability.user.email}</b><small>{positionLabel}</small></div></div></header>
      <div className="workspace-content">
        {!permitted ? <section className="workspace-panel" role="alert"><ShieldAlert/><h3>This module is not assigned to your active appointment.</h3><p>Only modules covered by your current association or graduating-set permissions are shown here.</p></section>
        : active === "Overview" ? <AdminOverview onNavigate={setActive}/>
        : active === "Members" ? <MemberManagement canManage={Boolean(capability.permissions["members.manage"])}/>
        : active === "Registration form" ? <RegistrationFormManagement/>
        : active === "Graduating sets" ? <SetManagement/>
        : active === "Credentials" ? <CredentialManagement/>
        : active === "Announcements" ? <AnnouncementManagement/>
        : active === "Elections" ? <ElectionManagement/>
        : active === "Meetings and attendance" ? <MeetingManagement/>
        : active === "Finance and dues" ? <FinanceManagement canManage={Boolean(capability.permissions["finance.manage"])} canManageDues={Boolean(capability.permissions["dues.manage"])} canVerifyPayments={Boolean(capability.permissions["finance.payments.verify"])}/>
        : active === "Withdrawals" ? <WithdrawalManagement/>
        : active === "Governance settings" ? <GovernanceManagement/>
        : active === "Reports and exports" ? <AnalyticsDashboard/>
        : <section className="workspace-panel"><h3>Module unavailable</h3><p>This module is not registered as an active workflow.</p></section>}
        <div className="workspace-footnote">Permissions are evaluated from active appointments and verified again by protected server actions. Navigation visibility is not a substitute for server-side access control.</div>
      </div>
    </section>
  </main>;
}
