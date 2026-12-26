import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { createPrivateDownloadUrl } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const now = new Date();
  const events = await prisma.associationEvent.findMany({
    where: { status: "PUBLISHED", audience: "PUBLIC", publishedAt: { lte: now }, OR: [{ startsAt: { gte: now } }, { endsAt: { gte: now } }, { endsAt: null, startsAt: { gte: new Date(now.getTime() - 86400000) } }] },
    orderBy: { startsAt: "asc" },
    take: 30,
    select: { title: true, slug: true, summary: true, startsAt: true, venue: true, media: true },
  });
  const cards = await Promise.all(events.map(async event => {
    const media = Array.isArray(event.media) ? event.media : [];
    const cover = media.find(item => item && typeof item === "object" && "objectKey" in item && typeof item.objectKey === "string" && "contentType" in item && typeof item.contentType === "string" && item.contentType.startsWith("image/"));
    let coverUrl: string | null = null;
    if (cover && typeof cover === "object" && "objectKey" in cover && typeof cover.objectKey === "string") { try { coverUrl = await createPrivateDownloadUrl(cover.objectKey, 900); } catch { coverUrl = null; } }
    return { ...event, coverUrl };
  }));
  return <main className="simple-page news-page">
    <span className="eyebrow">GATHER, CONNECT, TAKE PART</span>
    <h1>There is always<br/><em>room at the table.</em></h1>
    <p>Discover association gatherings, reunions and community activities. Event registration is available to eligible members.</p>
    <div className="news-list">
      {cards.length ? cards.map(event => <article className="news-card" key={event.slug}>
        {event.coverUrl && <img className="content-cover-image" src={event.coverUrl} alt="" loading="lazy"/>}\n        <span>{event.startsAt.toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "long", year: "numeric" })}</span>
        <h2><Link href={"/events/" + event.slug}>{event.title}</Link></h2>
        <p>{event.summary || event.venue || "A new AJSOSA community event."}</p>
        <Link className="underlined-link" href={"/events/" + event.slug}>View event and registration ↗</Link>
      </article>) : <div className="news-empty"><h2>No public events scheduled.</h2><p>Published association events will appear here.</p></div>}
    </div>
    <Link className="button button-dark" href="/">Return to AJSOSA ↗</Link>
  </main>;
}
