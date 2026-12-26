import { Prisma, type NotificationType } from "@prisma/client";

type NotificationInput = {
  type: NotificationType;
  title: string;
  body: string;
  href?: string | null;
  dedupeKey: string;
};

export async function createNotifications(
  tx: Prisma.TransactionClient,
  userIds: string[],
  input: NotificationInput,
) {
  const recipients = [...new Set(userIds.filter(Boolean))];
  if (!recipients.length) return 0;
  const href = input.href && input.href.startsWith("/") && !input.href.startsWith("//") ? input.href : null;
  const result = await tx.notification.createMany({
    data: recipients.map(userId => ({
      userId,
      type: input.type,
      title: input.title.slice(0, 120),
      body: input.body.slice(0, 500),
      href,
      dedupeKey: input.dedupeKey + ":" + userId,
    })),
    skipDuplicates: true,
  });
  return result.count;
}
