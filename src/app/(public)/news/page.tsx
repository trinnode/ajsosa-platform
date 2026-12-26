import Link from "next/link";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function NewsPage() {
  const now = new Date();
  const announcements = await prisma.announcement.findMany({
    where: {
      status: "PUBLISHED",
      audience: "PUBLIC",
      publishedAt: { lte: now },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    orderBy: { publishedAt: "desc" },
    take: 30,
    select: { title: true, slug: true, summary: true, content: true, publishedAt: true },
  });

  return <main className="simple-page news-page">
    <span className="eyebrow">THE AJSOSA JOURNAL</span>
    <h1>News, notices<br />and <em>shared moments.</em></h1>
    <p>Official association announcements and community updates, published by the AJSOSA administration.</p>
    <div className="news-list">
      {announcements.length ? announcements.map(item => <article className="news-card" key={item.slug}>
        <span>{item.publishedAt?.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })}</span>
        <h2><Link href={"/news/" + item.slug}>{item.title}</Link></h2>
        <p>{item.summary || item.content.slice(0, 220) + (item.content.length > 220 ? "…" : "")}</p>
        <Link className="underlined-link" href={"/news/" + item.slug}>Read announcement ↗</Link>
      </article>) : <div className="news-empty"><h2>No public notices yet.</h2><p>New public announcements from the association will appear here.</p></div>}
    </div>
    <Link className="button button-dark" href="/">Return to AJSOSA ↗</Link>
  </main>;
}
