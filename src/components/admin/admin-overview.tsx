"use client";
import { useEffect, useState } from "react";
import { ArrowDownToLine, ArrowUpRight, Award, Banknote, CalendarDays, Fingerprint, ShieldCheck, Users, Wallet } from "lucide-react";

type Overview = {
  metrics: { registeredMembers: number; awaitingReview: number; attendanceRecords: number; verifiedPaymentsMinor: string; pendingApprovals: number };
  recentActivity: { id: string; action: string; entityType: string; actor: string; createdAt: string }[];
};

const actionLabels: Record<string,string> = {
  MEMBERSHIP_APPLICATION_SUBMITTED: "Membership application received",
  MEMBERSHIP_APPLICATION_APPROVED: "Membership application approved",
  MEMBERSHIP_NUMBER_AND_CREDENTIAL_ISSUED: "Membership identity issued",
  ATTENDANCE_SESSION_CREATED: "Attendance window opened",
  ATTENDANCE_CHECK_IN_RECORDED: "Member attendance recorded",
  INITIAL_ADMIN_ACCESS_BOOTSTRAPPED: "Initial administrator access assigned",
};

export default function AdminOverview({onNavigate}:{onNavigate:(section:string)=>void}) {
  const [data,setData]=useState<Overview|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    let active=true;
    fetch("/api/admin/overview",{cache:"no-store"}).then(async response=>{
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Overview unavailable");
      return result as Overview;
    }).then(result=>{if(active)setData(result);}).catch(reason=>{if(active)setError(reason instanceof Error?reason.message:"Overview unavailable");}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[]);
  const money=(Number(data?.metrics.verifiedPaymentsMinor||0)/100).toLocaleString("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:0});
  const metrics=data?.metrics;
  const quickActions=[["Review members",Users,"Members"],["Manage meetings",CalendarDays,"Meetings and attendance"],["Review payments",Wallet,"Finance and dues"],["Configure permissions",Fingerprint,"Governance settings"]] as const;
  return <><div className="admin-welcome"><div><p className="workspace-kicker">ASSOCIATION RECORDS</p><h2>The association, <em>at a glance.</em></h2><p>Current figures from the AJSOSA record system.</p></div><button className="admin-export" onClick={()=>onNavigate("Reports and exports")}><ArrowDownToLine size={15}/> Reports and exports</button></div>
    {error&&<p className="auth-error" role="alert">{error}</p>}
    <div className="admin-stats"><article><span>REGISTERED MEMBERS</span><strong>{loading?"…":metrics?.registeredMembers??0}</strong><small>{metrics?.awaitingReview??0} awaiting review</small></article><article><span>ATTENDANCE RECORDS</span><strong>{loading?"…":metrics?.attendanceRecords??0}</strong><small>Confirmed check ins</small></article><article><span>VERIFIED PAYMENTS</span><strong>{loading?"…":money}</strong><small>Verified payment records</small></article><article><span>PENDING APPROVALS</span><strong>{loading?"…":metrics?.pendingApprovals??0}</strong><small>Payments and governance requests</small></article></div>
    <div className="admin-content-grid"><section className="workspace-panel"><div className="panel-heading"><div><span className="workspace-kicker">AUDIT TRAIL</span><h3>Recent activity</h3></div><button onClick={()=>onNavigate("Reports and exports")}>Full activity <ArrowUpRight size={14}/></button></div>{loading?<p className="workspace-empty">Loading association activity…</p>:data?.recentActivity.length?data.recentActivity.map(event=><div className="admin-activity" key={event.id}><span className="admin-activity-icon"><ShieldCheck size={16}/></span><div><b>{actionLabels[event.action]||event.action.replaceAll("_"," ").toLowerCase()}</b><small>{event.actor} · {event.entityType} · {new Date(event.createdAt).toLocaleString("en-GB")}</small></div></div>):<p className="workspace-empty">No administrative activity has been recorded yet.</p>}</section>
    <section className="workspace-panel admin-quick"><span className="workspace-kicker">QUICK ACTIONS</span><h3>Move things forward.</h3>{quickActions.map(([label,Icon,target])=><button key={label as string} onClick={()=>onNavigate(target as string)}><Icon size={17}/>{label as string}<ArrowUpRight size={15}/></button>)}</section></div>
  </>;
}
