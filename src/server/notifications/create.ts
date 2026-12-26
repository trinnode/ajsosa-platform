import { Prisma, type NotificationType } from "@prisma/client";

type NotificationInput = {
  type: NotificationType;
  title: string;
  body: string;
  href?: string | null;
  dedupeKey: string;
};

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function notificationEmail(title: string, body: string, href: string | null) {
  const base = process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL;
  let link: string | null = null;
  if (href && base) {
    try {
      const origin = new URL(base);
      const target = new URL(href, origin);
      if (target.origin === origin.origin) link = target.toString();
    } catch {
      link = null;
    }
  }
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body);
  const safeLink = link ? escapeHtml(link) : null;
  const html = `<main style="font-family:Arial,sans-serif;max-width:600px;margin:32px auto;padding:24px;color:#241b2d"><p style="font-size:11px;letter-spacing:2px;color:#796a82">AJSOSA MEMBERSHIP</p><h1 style="font-size:24px;font-weight:600">${safeTitle}</h1><p style="line-height:1.65;white-space:pre-line">${safeBody}</p>${safeLink ? `<p><a href="${safeLink}" style="display:inline-block;padding:12px 18px;background:#2c1d3b;color:#fff;text-decoration:none">Open your portal</a></p>` : ""}<p style="font-size:12px;color:#777">This is a transactional notification from AJSOSA.</p></main>`;
  const text = [title, body, link ? `Open your portal: ${link}` : null, "This is a transactional notification from AJSOSA."].filter(Boolean).join("\n\n");
  return { html, text };
}

export async function createNotifications(
  tx: Prisma.TransactionClient,
  userIds: string[],
  input: NotificationInput,
) {
  const recipients = [...new Set(userIds.filter(Boolean))];
  if (!recipients.length) return 0;
  const href = input.href && input.href.startsWith("/") && !input.href.startsWith("//") ? input.href : null;
  const title = input.title.slice(0, 120);
  const body = input.body.slice(0, 500);
  const subject = title.replace(/[\r\n]+/g, " ").trim().slice(0, 160);
  const dedupeKeys = recipients.map(userId => input.dedupeKey + ":" + userId);
  const createdAt = new Date();
  const result = await tx.notification.createMany({
    data: recipients.map((userId, index) => ({
      userId,
      type: input.type,
      title,
      body,
      href,
      dedupeKey: dedupeKeys[index],
      createdAt,
    })),
    skipDuplicates: true,
  });

  if (result.count === 0) return 0;

  // Persist email work only for newly created notifications in the same transaction.
  // Existing deduplicated notifications must never be replayed as stale email.
  const notifications = await tx.notification.findMany({
    where: { dedupeKey: { in: dedupeKeys }, createdAt },
    include: { user: { select: { email: true, emailVerified: true, emailNotificationsEnabled: true } } },
  });
  const email = notificationEmail(title, body, href);
  const deliveries = notifications
    .filter(notification => notification.user.emailVerified && notification.user.emailNotificationsEnabled)
    .map(notification => ({
      notificationId: notification.id,
      userId: notification.userId,
      toEmail: notification.user.email,
      subject,
      html: email.html,
      text: email.text,
      createdAt,
      updatedAt: createdAt,
    }));
  if (deliveries.length > 0) {
    await tx.emailDelivery.createMany({ data: deliveries, skipDuplicates: true });
  }
  return result.count;
}
