"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Award, Download, ShieldAlert, ShieldCheck } from "lucide-react";

type CredentialItem={publicId:string;type:string;issuedAt:string;revoked:boolean;signatureValid:boolean;valid:boolean;meeting:{title:string;startsAt:string;scope:string}|null};

export default function CredentialGallery(){
 const [items,setItems]=useState<CredentialItem[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{const response=await fetch("/api/me/credentials",{cache:"no-store"});const result=await response.json();if(!response.ok)throw new Error(result.error||"Credentials could not be loaded.");setItems(result.credentials);}
  catch(reason){setError(reason instanceof Error?reason.message:"Credentials could not be loaded.");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);

 return <section className="credential-gallery">
  <div className="credential-gallery-heading"><div><span className="workspace-kicker">YOUR VERIFIED RECORDS</span><h2>Proof of belonging.</h2><p>Membership and participation credentials issued by AJSOSA.</p></div><span className="credential-count">{items.length} CREDENTIALS</span></div>
  {error&&<p className="auth-error" role="alert">{error}</p>}
  {loading?<p className="workspace-empty">Loading your credentials…</p>:items.length===0?<div className="meeting-empty"><Award size={28}/><h3>Your first credential is on its way.</h3><p>Your membership credential and confirmed attendance awards will appear here.</p></div>:<div className="credential-grid">{items.map(item=>{
   const valid=item.valid;
   const title=item.type==="MEMBERSHIP"?"AJSOSA membership":item.meeting?.title||"AJSOSA attendance";
   return <article className="credential-tile" key={item.publicId}><div className="credential-art">{valid?<img src={"/api/credentials/"+item.publicId+"/artwork"} alt={title+" credential artwork"}/>:<div className="credential-art-placeholder"><ShieldAlert size={24}/><span>Credential unavailable</span></div>}<span className={valid?"credential-valid":"credential-invalid"}>{valid?<ShieldCheck size={13}/>:<ShieldAlert size={13}/>} {item.revoked?"REVOKED":item.type==="MEMBERSHIP"&&item.signatureValid?"MEMBERSHIP INACTIVE":item.signatureValid?"REVOKED":"SIGNATURE INVALID"}</span></div><div className="credential-tile-body"><span className="workspace-kicker">{item.type==="MEMBERSHIP"?"MEMBERSHIP":"ATTENDANCE"}</span><h3>{title}</h3><small>Issued {new Date(item.issuedAt).toLocaleDateString("en-GB",{day:"2-digit",month:"long",year:"numeric"})}</small><div className="credential-tile-actions"><Link href={"/verify/"+item.publicId}>Verify <ArrowUpRight size={14}/></Link><Link href={"/api/credentials/"+item.publicId+"/artwork"} target="_blank" rel="noreferrer"><Download size={14}/> Artwork</Link>{valid&&<Link href={"/portal/credentials/"+item.publicId}>Print / PDF</Link>}</div></div></article>;
  })}</div>}
 </section>;
}
