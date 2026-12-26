import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createPrivateDownloadUrl } from "@/lib/storage";
import EventRegistrationButton from "@/components/member/event-registration-button";

export const dynamic = "force-dynamic";

export default async function EventDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await prisma.associationEvent.findFirst({
    where: { slug, status: "PUBLISHED", publishedAt: { lte: new Date() } },
    include: { graduatingSet: { select: { graduationYear: true } } },
  });
  if (!event) notFound();
  const session = await auth.api.getSession({ headers: await headers() });
  if (event.audience !== "PUBLIC") {
    if (!session) redirect("/login?callbackURL=" + encodeURIComponent("/events/" + slug));
    const member = await prisma.memberProfile.findUnique({ where: { userId: session.user.id }, select: { status: true, graduatingSetId: true } });
    if (!member || member.status !== "ACTIVE" || (event.audience === "SET" && member.graduatingSetId !== event.graduatingSetId)) notFound();
  }
  const now = new Date();
  const registrationOpen = event.registrationRequired && event.startsAt > now && (!event.registrationOpensAt || event.registrationOpensAt <= now) && (!event.registrationClosesAt || event.registrationClosesAt > now);
  const currentMember = session ? await prisma.memberProfile.findUnique({ where: { userId: session.user.id }, select: { id: true } }) : null;
  const registration = currentMember ? await prisma.eventRegistration.findUnique({ where: { eventId_memberId: { eventId: event.id, memberId: currentMember.id } }, select: { status: true } }) : null;
  const media = Array.isArray(event.media) ? await Promise.all(event.media.map(async (item) => {
    if (!item || typeof item !== "object" || !("objectKey" in item) || typeof item.objectKey !== "string" || !("name" in item) || typeof item.name !== "string" || !("contentType" in item) || typeof item.contentType !== "string") return null;
    try { return { name: item.name, contentType: item.contentType, url: await createPrivateDownloadUrl(item.objectKey, 900) }; } catch { return null; }
  })) : [];
  return <main className="simple-page news-detail">
    <span className="eyebrow">AJSOSA COMMUNITY EVENT</span>
    <h1>{event.title}</h1>
    <p className="news-date">{event.startsAt.toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: event.timezone })}{event.venue ? " · " + event.venue : ""}</p>
    {event.summary && <p className="news-summary">{event.summary}</p>}
    <article className="news-content">{event.description}</article>
    {media.filter(Boolean).length > 0 && <section className="event-media"><h2>Event information and downloads</h2>{media.filter(Boolean).map((asset, index) => asset && (asset.contentType.startsWith("image/") ? <figure key={index}><a href={asset.url} target="_blank" rel="noreferrer"><img src={asset.url} alt={asset.name} loading="lazy"/></a><figcaption>{asset.name}</figcaption></figure> : <p key={index}><a href={asset.url} target="_blank" rel="noreferrer">Download document: {asset.name}</a></p>))}</section>}
    <section className="workspace-panel event-registration-panel">
      <span className="workspace-kicker">TAKE PART</span>
      <h2>{event.registrationRequired ? "Reserve your place." : "Join the gathering."}</h2>
      {event.audience === "SET" && <p>Available to active members of graduating set {event.graduatingSet?.graduationYear}.</p>}
      {event.registrationClosesAt && <p>Registration closes {event.registrationClosesAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: event.timezone })}.</p>}
      <EventRegistrationButton slug={event.slug} registrationRequired={event.registrationRequired} registrationStatus={registration?.status ?? null} registrationOpen={registrationOpen}/>
      {!session && <p>Sign in or create a member account to register.</p>}
    </section>
    <Link className="underlined-link" href="/events">← All events</Link>
  </main>;
}
