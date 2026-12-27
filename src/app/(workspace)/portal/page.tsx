"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Award, Bell, CalendarDays, Check, CircleDollarSign, Fingerprint, GraduationCap, LayoutDashboard, LogOut, Menu, Inbox, ShieldCheck, Users, Vote, Wallet, Mail, X } from "lucide-react";
import { CredentialQr } from "@/components/credentials/qr-code";
import PaymentCentre from "@/components/member/payment-centre";
import CredentialGallery from "@/components/member/credential-gallery";
import MemberAnnouncements from "@/components/member/announcements";
import ElectionCentre from "@/components/member/election-centre";
import MyMembership from "@/components/member/my-membership";
import CommunityDirectory from "@/components/member/community-directory";
import MySet from "@/components/member/my-set";
import MemberAttendance from "@/components/member/attendance";
import NotificationCentre from "@/components/member/notification-centre";
import MemberEvents from "@/components/member/events";
import EmailPreferences from "@/components/member/email-preferences";

type MemberSummary = {
  name: string;
  email: string;
  phone: string | null;
  dateOfBirth: string | null;
  customFields: Record<string, string | number | boolean> | null;
  directoryVisible: boolean;
  directoryEmailVisible: boolean;
  directoryPhoneVisible: boolean;
  membershipNumber: string | null;
  status: string;
  graduationYear: number;
  joinedAt: string | null;
  meetingsAttended: number;
  credentialsEarned: number;
  duesStatus: string;
  membershipCredentialReference: string | null;
  recentAttendance: { id: string; title: string; date: string; scope: string; status: string; credentialReference: string | null }[];
};
type DashboardData = { member: MemberSummary; upcomingMeeting: { title: string; startsAt: string; venue: string | null } | null };

export default function Portal() {
  const router=useRouter();
  const [tab,setTab]=useState("Overview");
  const [navOpen,setNavOpen]=useState(false);
  const [data,setData]=useState<DashboardData|null>(null);
  const [loading,setLoading]=useState(true);
  const [loadError,setLoadError]=useState("");
  const links=[["Overview",LayoutDashboard],["Notifications",Inbox],["My membership",Fingerprint],["Payments and dues",Wallet],["Meetings and attendance",CalendarDays],["My credentials",Award],["My set",GraduationCap],["Community directory",Users],["Announcements",Bell],["Events",CalendarDays],["Elections",Vote],["Email preferences",Mail]] as const;

  useEffect(()=>{
    let active=true;
    async function loadWorkspace(){
      try {
        const accessResponse=await fetch("/api/admin/access",{cache:"no-store"});
        if(accessResponse.ok){if(active)router.replace("/admin");return;}
      } catch {
        // A member can still use the portal if the officer access check is temporarily unavailable.
      }
      try {
        const response=await fetch("/api/me",{cache:"no-store"});
        const result=await response.json();
        if(!response.ok) throw new Error(result.error||"Member information could not be loaded.");
        if(active)setData(result as DashboardData);
      } catch(error) {
        if(active)setLoadError(error instanceof Error?error.message:"Unable to load member information.");
      } finally {
        if(active)setLoading(false);
      }
    }
    void loadWorkspace();
    return ()=>{active=false;};
  },[router]);

  const member=data?.member;
  const formatDate=(value:string)=>new Date(value).toLocaleDateString("en-GB",{day:"2-digit",month:"long",year:"numeric"});
  const statusLabel=member?.status==="ACTIVE"?"ACTIVE MEMBER":member?.status==="PENDING"?"APPLICATION IN REVIEW":member?.status||"MEMBER STATUS";

  return <main className="workspace">
    <aside id="workspace-navigation" className={`workspace-side${navOpen ? " workspace-side-open" : ""}`}>
      <Link href="/" className="workspace-brand"><span className="workspace-brand-mark">A</span><span>AJSOSA<small>MEMBER SPACE</small></span></Link>
      <div className="workspace-label">YOUR SPACE</div>
      <nav>{links.map(([name,Icon])=><button key={name} onClick={()=>{setTab(name);setNavOpen(false);}} className={tab===name?"workspace-nav active":"workspace-nav"}><Icon size={17}/>{name}</button>)}</nav>
      <div className="workspace-side-bottom"><div className="workspace-help"><span>NEED A HAND?</span><p>Your association is here to help.</p><Link href="/contact">Contact support ↗</Link></div><Link href="/" className="workspace-logout"><LogOut size={15}/> Return to website</Link></div>
    </aside>
    {navOpen&&<button type="button" className="workspace-nav-backdrop" aria-label="Close navigation" onClick={()=>setNavOpen(false)}/>}
    <section className="workspace-main">
      <header className="workspace-top">
        <button type="button" className="workspace-mobile-toggle" aria-label={navOpen?"Close navigation":"Open navigation"} aria-expanded={navOpen} aria-controls="workspace-navigation" onClick={()=>setNavOpen(value=>!value)}>{navOpen?<X size={20}/>:<Menu size={20}/>}</button><div><span className="workspace-overline">AJSOSA / MEMBER SPACE</span><h1>{tab}</h1></div><div className="profile-chip"><span>{member?.name?.split(" ").map(part=>part[0]).slice(0,2).join("")||"A"}</span><div><b>{member?.name||"Member"}</b><small>SET {member?.graduationYear||"Not set"}</small></div></div></header>
      <div className="workspace-content">
        {loading?<div className="workspace-loading"><span/><span/><span/></div>:loadError?<div className="workspace-panel"><h3>Member information unavailable</h3><p>{loadError}</p></div>:member&&tab==="Overview"?<>
          <div className="welcome-row"><div><p className="workspace-kicker">YOUR AJSOSA MEMBER SPACE</p><h2>Good to have you here, <em>{member.name.split(" ")[0]}.</em></h2><p>Your membership and participation records, in one place.</p></div><span className="member-status"><i/> {statusLabel}</span></div>
          <div className="member-identity-card"><div className="identity-watermark">A</div><div className="identity-head"><span className="identity-monogram">A</span><span>OLD STUDENTS ASSOCIATION<br/><b>KAFANCHAN</b></span><span className="identity-verified"><ShieldCheck size={15}/> {member.status==="ACTIVE"?"VERIFIED":"IN REVIEW"}</span></div><div className="identity-main"><small>YOUR MEMBERSHIP NUMBER</small><strong>{member.membershipNumber||"APPLICATION PENDING"}</strong><p>{member.name}</p></div><div className="identity-foot"><span>GRADUATING SET {member.graduationYear}</span><span>{member.joinedAt?"MEMBER SINCE "+formatDate(member.joinedAt):"AWAITING APPROVAL"}</span>{member.membershipCredentialReference&&<span className="identity-qr"><CredentialQr value={(process.env.NEXT_PUBLIC_APP_URL||"http://localhost:3000")+"/verify/"+member.membershipCredentialReference} size={42}/></span>}</div>{member.membershipNumber&&member.status==="ACTIVE"&&<img className="member-code128" src="/api/membership/barcode" alt="Code 128 membership barcode"/>}</div>
          <div className="member-stats"><article><span><CalendarDays size={17}/></span><small>MEETINGS ATTENDED</small><strong>{member.meetingsAttended}</strong><em>Recorded attendance</em></article><article><span><Award size={17}/></span><small>CREDENTIALS EARNED</small><strong>{member.credentialsEarned}</strong><em>Issued by AJSOSA</em></article><article><span><CircleDollarSign size={17}/></span><small>DUES STATUS</small><strong className="stat-word">{member.duesStatus}</strong><em>Based on verified allocations</em></article><article><span><Users size={17}/></span><small>GRADUATING SET</small><strong>{member.graduationYear}</strong><em>Your alumni community</em></article></div>
          <div className="member-lower-grid"><section className="workspace-panel"><div className="panel-heading"><div><span className="workspace-kicker">YOUR PARTICIPATION</span><h3>Recent attendance</h3></div><button onClick={()=>setTab("Meetings and attendance")}>View all <ArrowUpRight size={14}/></button></div>{member.recentAttendance.length?member.recentAttendance.map(record=><div className="activity-item" key={record.id}><span className="activity-check"><Check size={15}/></span><div><b>{record.title}</b><small>{formatDate(record.date)} · {record.scope.toLowerCase()}</small><small className="activity-ref">{record.credentialReference||"Attendance recorded"}</small></div><span className="activity-present">{record.status}</span></div>):<p className="workspace-empty">Your confirmed meeting and activity attendance will appear here.</p>}</section>
          <section className="workspace-panel next-panel"><span className="workspace-kicker">NEXT IN THE COMMUNITY</span>{data.upcomingMeeting?<><div className="next-date"><span>{new Date(data.upcomingMeeting.startsAt).toLocaleDateString("en-GB",{month:"short"}).toUpperCase()}</span><strong>{new Date(data.upcomingMeeting.startsAt).getDate()}</strong></div><h3>{data.upcomingMeeting.title}</h3><p>{data.upcomingMeeting.venue||"Meeting details will be shared by the organiser."}</p></>:<><div className="next-date"><CalendarDays size={35}/></div><h3>No upcoming meeting</h3><p>New association and set activities will appear here when published.</p></>}<button onClick={()=>setTab("Meetings and attendance")}>Explore meeting records <ArrowUpRight size={14}/></button></section></div>
        </>:member&&tab==="Payments and dues"?<PaymentCentre/>:member&&tab==="My credentials"?<CredentialGallery/>:member&&tab==="Announcements"?<MemberAnnouncements/>:member&&tab==="Elections"?<ElectionCentre/>:member&&tab==="My membership"?<MyMembership member={member}/>:member&&tab==="Community directory"?<CommunityDirectory/>:member&&tab==="My set"?<MySet/>:member&&tab==="Meetings and attendance"?<MemberAttendance/>:member&&tab==="Notifications"?<NotificationCentre/>:member&&tab==="Events"?<MemberEvents/>:member&&tab==="Email preferences"?<EmailPreferences/>:<section className="workspace-panel member-section-placeholder"><span className="workspace-kicker">AJSOSA MEMBER SERVICES</span><h3>{tab}</h3><p>This section is being connected to live association records. Your information will appear here as each service is released.</p><button className="member-return-button" onClick={()=>setTab("Overview")}>Return to overview <ArrowUpRight size={14}/></button></section>}
        <div className="workspace-footnote">Membership and financial status are sourced from association records. Contact the secretary if a record needs correction.</div>
      </div>
    </section>
  </main>;
}
