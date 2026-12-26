import Link from "next/link";
import { prisma } from "@/lib/prisma";\nimport { createPrivateDownloadUrl } from "@/lib/storage";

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
    select: { title: true, slug: true, summary: true, content: true, publishedAt: true, media: true },
  });

  const cards = await Promise.all(announcements.map(async item => {\n    const media = Array.isArray(item.media) ? item.media : [];\n    const cover = media.find(value => value && typeof value === "object" && "objectKey" in value && typeof value.objectKey === "string" && "contentType" in value && typeof value.contentType === "string" && value.contentType.startsWith("image/"));\n    let coverUrl: string | null = null;\n    if (cover && typeof cover === "object" && "objectKey" in cover && typeof cover.objectKey === "string") { try { coverUrl = await createPrivateDownloadUrl(cover.objectKey); } catch { coverUrl = null; } }\n    return { ...item, coverUrl };\n  }));\n\n  return <main className="simple-page news-page">
    <span className="eyebrow">THE AJSOSA JOURNAL</span>
    <h1>News, notices<br />and <em>shared moments.</em></h1>
    <p>Official association announcements and community updates, published by the AJSOSA administration.</p>
    <div className="news-list">
      {cards.length ? cards.map(item => <article className="news-card" key={item.slug}>
        {item.coverUrl && <img className="content-cover-image" src={item.coverUrl} alt="" loading="lazy" />}\n        <span>{item.publishedAt?.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })}</span>
        <h2><Link href={"/news/" + item.slug}>{item.title}</Link></h2>
        <p>{item.summary || item.content.slice(0, 220) + (item.content.length > 220 ? "…" : "")}</p>
        <Link className="underlined-link" href={"/news/" + item.slug}>Read announcement ↗</Link>
      </article>) : <div className="news-empty"><h2>No public notices yet.</h2><p>New public announcements from the association will appear here.</p></div>}
    </div>
    <Link className="button button-dark" href="/">Return to AJSOSA ↗</Link>
  </main>;
}
