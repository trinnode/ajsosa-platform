"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownToLine, ArrowUpRight, BarChart3, CalendarDays, CreditCard, Users } from "lucide-react";
import {
 ResponsiveContainer,BarChart,Bar,LineChart,Line,PieChart,Pie,Cell,
 CartesianGrid,XAxis,YAxis,Tooltip,Legend,
} from "recharts";

type Analytics={
 metrics:{totalMembers:number;activeMembers:number;pendingMembers:number;attendanceRecords:number;verifiedPaymentsMinor:string};
 setDistribution:{year:number;members:number}[];
 monthlyActivity:{key:string;month:string;attendance:number;paymentsMinor:number}[];
 paymentsByCategory:{category:string;amountMinor:string;amount:number}[];
 recentMeetings:{id:string;title:string;scope:string;startsAt:string;attendance:number}[];
};
const chartColours=["#74548b","#c2a36e","#24364e","#9b789f","#7d9b83","#c57a72"];
const money=(minor:string)=>(Number(minor)/100).toLocaleString("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:0});

export default function AnalyticsDashboard(){
 const [data,setData]=useState<Analytics|null>(null);
 const [sets,setSets]=useState<{id:string;graduationYear:number}[]>([]);
 const [setId,setSetId]=useState("");
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [canExport,setCanExport]=useState(false);
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const [analyticsResponse,setResponse,accessResponse]=await Promise.all([fetch("/api/admin/analytics",{cache:"no-store"}),fetch("/api/admin/dues/sets",{cache:"no-store"}),fetch("/api/admin/access",{cache:"no-store"})]);
   const [analyticsData,setResponseData,accessData]=await Promise.all([analyticsResponse.json(),setResponse.json(),accessResponse.json()]);
   if(!analyticsResponse.ok)throw new Error(analyticsData.error||"Analytics unavailable.");
   if(!accessResponse.ok)throw new Error(accessData.error||"Officer permissions could not be loaded.");
   setData(analyticsData);if(setResponse.ok)setSets(setResponseData.sets);setCanExport(Boolean(accessData.allowed?.reportsExport));
  }catch(reason){setError(reason instanceof Error?reason.message:"Analytics could not be loaded.");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 const membersUrl="/api/admin/reports/export?type=members"+(setId?"&setId="+encodeURIComponent(setId):"");
 const attendanceUrl="/api/admin/reports/export?type=attendance"+(setId?"&setId="+encodeURIComponent(setId):"");
 const paymentsUrl="/api/admin/reports/export?type=payments"+(setId?"&setId="+encodeURIComponent(setId):"");

 return <section className="analytics-dashboard">
  <div className="analytics-heading"><div><span className="workspace-kicker">ASSOCIATION INTELLIGENCE</span><h2>See the whole association.</h2><p>Membership, participation and verified financial activity.</p></div><span className="analytics-period"><CalendarDays size={14}/> LAST 12 MONTHS</span></div>
  {error&&<p className="auth-error" role="alert">{error}</p>}
  {loading?<div className="workspace-loading"><span/><span/><span/></div>:data&&<>
   <div className="analytics-kpis"><article><span><Users size={16}/></span><small>REGISTERED MEMBERS</small><strong>{data.metrics.totalMembers.toLocaleString("en-NG")}</strong><em>{data.metrics.activeMembers} active</em></article><article><span><CalendarDays size={16}/></span><small>ATTENDANCE RECORDS</small><strong>{data.metrics.attendanceRecords.toLocaleString("en-NG")}</strong><em>Last twelve months</em></article><article><span><CreditCard size={16}/></span><small>VERIFIED CONTRIBUTIONS</small><strong>{money(data.metrics.verifiedPaymentsMinor)}</strong><em>Last twelve months</em></article><article><span><BarChart3 size={16}/></span><small>APPLICATIONS PENDING</small><strong>{data.metrics.pendingMembers.toLocaleString("en-NG")}</strong><em>Awaiting membership review</em></article></div>
   <div className="analytics-chart-grid"><section className="analytics-panel analytics-panel-wide"><div className="analytics-panel-heading"><div><span className="workspace-kicker">MEMBER PARTICIPATION</span><h3>Attendance through the year.</h3></div><span>12 MONTHS</span></div><div className="analytics-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.monthlyActivity} margin={{top:12,right:14,left:-16,bottom:0}}><CartesianGrid stroke="#eae4eb" strokeDasharray="3 5" vertical={false}/><XAxis dataKey="month" tick={{fontSize:9,fill:"#8e8291"}} axisLine={false} tickLine={false}/><YAxis tick={{fontSize:9,fill:"#8e8291"}} axisLine={false} tickLine={false}/><Tooltip contentStyle={{border:"1px solid #e4dce6",borderRadius:0,fontSize:11}}/><Line type="monotone" dataKey="attendance" name="Attendance records" stroke="#74548b" strokeWidth={3} dot={{r:3,fill:"#74548b",strokeWidth:0}} activeDot={{r:6}}/></LineChart></ResponsiveContainer></div></section>
   <section className="analytics-panel"><div className="analytics-panel-heading"><div><span className="workspace-kicker">GRADUATING SETS</span><h3>Member distribution.</h3></div></div><div className="analytics-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.setDistribution} layout="vertical" margin={{top:8,right:12,left:4,bottom:0}}><CartesianGrid stroke="#eae4eb" strokeDasharray="3 5" horizontal={false}/><XAxis type="number" tick={{fontSize:8,fill:"#8e8291"}} axisLine={false} tickLine={false}/><YAxis type="category" dataKey="year" tick={{fontSize:8,fill:"#6c5a72"}} axisLine={false} tickLine={false} width={42}/><Tooltip contentStyle={{border:"1px solid #e4dce6",borderRadius:0,fontSize:11}}/><Bar dataKey="members" name="Members" fill="#74548b" radius={[0,4,4,0]} barSize={12}/></BarChart></ResponsiveContainer></div></section>
   <section className="analytics-panel"><div className="analytics-panel-heading"><div><span className="workspace-kicker">VERIFIED FINANCE</span><h3>Contributions by category.</h3></div></div><div className="analytics-chart analytics-donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.paymentsByCategory} dataKey="amount" nameKey="category" innerRadius={56} outerRadius={86} paddingAngle={3} stroke="none">{data.paymentsByCategory.map((entry,index)=><Cell key={entry.category} fill={chartColours[index%chartColours.length]}/>)}</Pie><Tooltip formatter={(value)=>money(String(Number(value)))} contentStyle={{border:"1px solid #e4dce6",borderRadius:0,fontSize:11}}/><Legend verticalAlign="bottom" height={42} iconType="circle" wrapperStyle={{fontSize:8}}/></PieChart></ResponsiveContainer></div></section>
   <section className="analytics-panel analytics-panel-wide"><div className="analytics-panel-heading"><div><span className="workspace-kicker">MEETING REGISTER</span><h3>Recent association activity.</h3></div><Link href="/admin">Administration <ArrowUpRight size={13}/></Link></div>{data.recentMeetings.length?data.recentMeetings.map(meeting=><div className="analytics-meeting-row" key={meeting.id}><div><strong>{meeting.title}</strong><small>{meeting.scope} · {new Date(meeting.startsAt).toLocaleDateString("en-GB")}</small></div><b>{meeting.attendance} <small>present</small></b></div>):<p className="workspace-empty">No meetings recorded in this period.</p>}</section></div>
   {canExport&&<section className="analytics-export-panel"><div><span className="workspace-kicker">DATA THAT TRAVELS WITH YOU</span><h3>Association reports.</h3><p>Generate Excel workbooks from current records. Exports are permission checked and generated on request.</p></div><label>Filter by graduating set<select value={setId} onChange={e=>setSetId(e.target.value)}><option value="">All graduating sets</option>{sets.map(set=><option key={set.id} value={set.id}>Set {set.graduationYear}</option>)}</select></label><div className="analytics-export-links"><Link href={membersUrl}><ArrowDownToLine size={14}/> Members workbook</Link><Link href={attendanceUrl}><ArrowDownToLine size={14}/> Attendance workbook</Link><Link href={paymentsUrl}><ArrowDownToLine size={14}/> Payments workbook</Link></div></section>}
  </>}
 </section>;
}
