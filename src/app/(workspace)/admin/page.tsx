"use client";
import { useState } from "react";
import Link from "next/link";
import { Award, Banknote, Bell, CalendarDays, ClipboardEdit, ClipboardList, Fingerprint, LayoutDashboard, LogOut, Settings2, Users, Vote, Wallet } from "lucide-react";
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

export default function Admin() {
  const [active,setActive]=useState("Overview");
  const links=[["Overview",LayoutDashboard],["Members",Users],["Registration form",ClipboardEdit],["Graduating sets",Fingerprint],["Meetings and attendance",CalendarDays],["Credentials",Award],["Finance and dues",Wallet],["Withdrawals",Banknote],["Elections",Vote],["Announcements",Bell],["Reports and exports",ClipboardList],["Governance settings",Settings2]] as const;
  return <main className="workspace admin-workspace">
    <aside className="workspace-side">
      <Link href="/" className="workspace-brand"><span className="workspace-brand-mark">A</span><span>AJSOSA<small>ADMINISTRATION</small></span></Link>
      <div className="workspace-label">ASSOCIATION OFFICE</div>
      <nav>{links.map(([name,Icon])=><button key={name} onClick={()=>setActive(name)} className={active===name?"workspace-nav active":"workspace-nav"}><Icon size={17}/>{name}</button>)}</nav>
      <div className="workspace-side-bottom"><div className="workspace-help"><span>GOVERNANCE STATUS</span><p>Your actions are recorded.</p><small>Permissions follow active appointments.</small></div><Link href="/" className="workspace-logout"><LogOut size={15}/> Return to website</Link></div>
    </aside>
    <section className="workspace-main">
      <header className="workspace-top"><div><span className="workspace-overline">AJSOSA / ADMINISTRATION</span><h1>{active}</h1></div><div className="profile-chip"><span>A</span><div><b>Association officer</b><small>AUTHORISED ACCESS</small></div></div></header>
      <div className="workspace-content">
        {active==="Overview"?<AdminOverview onNavigate={setActive}/>:active==="Members"?<MemberManagement/>:active==="Registration form"?<RegistrationFormManagement/>:active==="Graduating sets"?<SetManagement/>:active==="Credentials"?<CredentialManagement/>:active==="Announcements"?<AnnouncementManagement/>:active==="Elections"?<ElectionManagement/>:active==="Meetings and attendance"?<MeetingManagement/>:active==="Finance and dues"?<FinanceManagement/>:active==="Withdrawals"?<WithdrawalManagement/>:active==="Governance settings"?<GovernanceManagement/>:active==="Reports and exports"?<AnalyticsDashboard/>:<section className="workspace-panel member-section-placeholder"><span className="workspace-kicker">ASSOCIATION OFFICE</span><h3>{active}</h3><p>This administrative area is being connected to its live records and permission controlled workflows. Actions will become available as each module is completed.</p><button className="member-return-button" onClick={()=>setActive("Overview")}>Return to overview <span>↗</span></button></section>}
        <div className="workspace-footnote">Administrative data is loaded from AJSOSA records. Every protected action is checked against active officer permissions and recorded in the audit trail.</div>
      </div>
    </section>
  </main>;
}
