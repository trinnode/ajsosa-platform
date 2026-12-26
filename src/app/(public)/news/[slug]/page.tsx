import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";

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

  return <main className="simple-page news-detail">
    <span className="eyebrow">AJSOSA OFFICIAL ANNOUNCEMENT</span>
    <h1>{announcement.title}</h1>
    {announcement.publishedAt && <p className="news-date">Published {announcement.publishedAt.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })}</p>}
    {announcement.summary && <p className="news-summary">{announcement.summary}</p>}
    <article className="news-content">{announcement.content}</article>
    <Link className="underlined-link" href="/news">← All announcements</Link>
  </main>;
}
