"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, ChevronRight, Clock3 } from "lucide-react";
import { toast } from "sonner";

type NotificationItem={id:string;type:string;title:string;body:string;href:string|null;readAt:string|null;createdAt:string};

export default function NotificationCentre(){
 const router=useRouter();
 const [items,setItems]=useState<NotificationItem[]>([]);
 const [unreadCount,setUnreadCount]=useState(0);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState("");
 const [error,setError]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{const response=await fetch("/api/me/notifications",{cache:"no-store"});const result=await response.json();if(!response.ok)throw new Error(result.error||"Notifications could not be loaded.");setItems(result.notifications);setUnreadCount(result.unreadCount);}
  catch(reason){setError(reason instanceof Error?reason.message:"Notifications could not be loaded.");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);

 async function markRead(item:NotificationItem){
  if(!item.readAt){
   setBusy(item.id);
   try{const response=await fetch("/api/me/notifications/"+item.id,{method:"PATCH"});if(!response.ok)throw new Error("Could not update notification status.");setItems(current=>current.map(row=>row.id===item.id?{...row,readAt:new Date().toISOString()}:row));setUnreadCount(count=>Math.max(0,count-1));}
   catch{toast.error("Could not update notification status");}
   finally{setBusy("");}
  }
  if(item.href)router.push(item.href);
 }
 async function markAll(){
  setBusy("all");
  try{const response=await fetch("/api/me/notifications",{method:"PATCH"});if(!response.ok)throw new Error("Could not mark notifications as read.");const now=new Date().toISOString();setItems(current=>current.map(item=>({...item,readAt:item.readAt||now})));setUnreadCount(0);toast.success("All notifications marked as read");}
  catch(reason){toast.error(reason instanceof Error?reason.message:"Could not update notifications");}
  finally{setBusy("");}
 }

 return <section className="notification-centre">
  <div className="member-management-heading"><div><span className="workspace-kicker">YOUR INBOX</span><h2>Keep up with the association.</h2><p>Important membership, meeting, finance and election updates are collected here.</p></div><div className="notification-count"><Bell size={19}/><strong>{unreadCount}</strong><small>UNREAD</small></div></div>
  <div className="workspace-panel"><div className="panel-heading"><div><span className="workspace-kicker">RECENT ACTIVITY</span><h3>Notifications.</h3></div><button className="button button-quiet" disabled={!unreadCount||busy==="all"} onClick={()=>void markAll()}><CheckCheck size={14}/>{busy==="all"?"Updating…":"Mark all read"}</button></div>
   {error&&<p className="auth-error" role="alert">{error}</p>}
   {loading?<p className="workspace-empty">Loading your notifications…</p>:items.length===0?<div className="news-empty"><h3>You are all caught up.</h3><p>New association updates will appear here.</p></div>:<div className="notification-list">{items.map(item=><button type="button" className={"notification-item "+(item.readAt?"is-read":"is-unread")} key={item.id} disabled={busy===item.id} onClick={()=>void markRead(item)}><span className="notification-icon"><Bell size={16}/></span><span className="notification-copy"><strong>{item.title}</strong><span>{item.body}</span><small><Clock3 size={12}/>{new Date(item.createdAt).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"})} · {item.type.toLowerCase().replaceAll("_"," ")}</small></span><span className="notification-trailing">{!item.readAt&&<i/>}{item.href&&<ChevronRight size={16}/>}</span></button>)}</div>}
  </div>
 </section>;
}
