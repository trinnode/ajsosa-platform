"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, LoaderCircle } from "lucide-react";

type Announcement = {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  content: string;
  audience: string;
  publishedAt: string | null;
  media: { name: string; contentType: string; url: string }[];
};

export default function MemberAnnouncements() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/me/announcements", { cache: "no-store" })
      .then(async response => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Announcements could not be loaded.");
        return result;
      })
      .then(result => { if (active) setItems(result.announcements); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Announcements could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return <section className="member-announcements">
    <div className="member-management-heading"><div><span className="workspace-kicker">ASSOCIATION NOTICES</span><h2>Important things, kept in one place.</h2><p>Announcements shared with the public, all members or your graduating set.</p></div><Bell size={20}/></div>
    {error && <p className="auth-error" role="alert">{error}</p>}
    {loading ? <p className="workspace-empty"><LoaderCircle className="spin-icon" size={17}/> Loading announcements…</p> : items.length === 0 ? <div className="news-empty"><h3>No new announcements.</h3><p>Notices for your membership and graduating set will appear here.</p></div> : <div className="news-list">{items.map(item => <article className="news-card" key={item.id}>
      <span>{item.audience === "SET" ? "YOUR GRADUATING SET" : item.audience === "MEMBERS" ? "MEMBER NOTICE" : "PUBLIC NOTICE"} · {item.publishedAt ? new Date(item.publishedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" }) : ""}</span>
      <h2>{item.title}</h2>
      <p>{item.summary || item.content}</p>
      {item.media?.filter(Boolean).map((asset, index) => asset.contentType.startsWith("image/") ? <a key={index} href={asset.url} target="_blank" rel="noreferrer"><img className="content-cover-image" src={asset.url} alt={asset.name} loading="lazy"/></a> : <p key={index}><a href={asset.url} target="_blank" rel="noreferrer">Download attachment: {asset.name}</a></p>)}
      {item.audience === "PUBLIC" && <Link className="underlined-link" href={"/news/" + item.slug}>Read public notice ↗</Link>}
    </article>)}</div>}
  </section>;
}
