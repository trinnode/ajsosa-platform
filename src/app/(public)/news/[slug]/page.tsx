import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createPrivateDownloadUrl } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function AnnouncementPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const now = new Date();
  const announcement = await prisma.announcement.findFirst({
    where: {
      slug,
      status: "PUBLISHED",
      audience: "PUBLIC",
      publishedAt: { lte: now },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
  });
  if (!announcement) notFound();
  const media = Array.isArray(announcement.media) ? await Promise.all(announcement.media.map(async item => {
    if (!item || typeof item !== "object" || !("objectKey" in item) || typeof item.objectKey !== "string" || !("name" in item) || typeof item.name !== "string" || !("contentType" in item) || typeof item.contentType !== "string") return null;
    try { return { name: item.name, contentType: item.contentType, url: await createPrivateDownloadUrl(item.objectKey, 900) }; } catch { return null; }
  })) : [];

  return <main className="simple-page news-detail">
    <span className="eyebrow">AJSOSA OFFICIAL ANNOUNCEMENT</span>
    <h1>{announcement.title}</h1>
    {announcement.publishedAt && <p className="news-date">Published {announcement.publishedAt.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })}</p>}
    {announcement.summary && <p className="news-summary">{announcement.summary}</p>}
    <article className="news-content">{announcement.content}</article>
    {media.filter(Boolean).length > 0 && <section className="event-media"><h2>Attachments and gallery</h2>{media.filter(Boolean).map((asset, index) => asset && (asset.contentType.startsWith("image/") ? <figure key={index}><a href={asset.url} target="_blank" rel="noreferrer"><img src={asset.url} alt={asset.name} loading="lazy"/></a><figcaption>{asset.name}</figcaption></figure> : <p key={index}><a href={asset.url} target="_blank" rel="noreferrer">Download document: {asset.name}</a></p>))}</section>}
    <Link className="underlined-link" href="/news">← All announcements</Link>
  </main>;
}
