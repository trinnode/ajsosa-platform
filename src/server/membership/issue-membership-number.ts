import { randomBytes, randomInt } from "node:crypto";
import { signCredential } from "@/server/credentials/signing";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createNotifications } from "@/server/notifications/create";

export async function issueMembershipNumber(memberId: string, issuerUserId: string): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const member = await tx.memberProfile.findUnique({
            where: { id: memberId },
            include: {
              user: true,
              graduatingSet: true,
              payments: {
                where: { category: "REGISTRATION", status: "VERIFIED" },
                take: 1,
              },
            },
          });

          if (!member) throw new Error("MEMBER_NOT_FOUND");
          if (member.membershipNumber) return member.membershipNumber;
          if (member.status !== "PENDING") throw new Error("MEMBERSHIP_NOT_ELIGIBLE");
          if (!member.user.emailVerified) throw new Error("EMAIL_NOT_VERIFIED");
          if (!member.approvedAt) throw new Error("REGISTRATION_NOT_APPROVED");
          if (member.payments.length === 0) throw new Error("REGISTRATION_PAYMENT_NOT_VERIFIED");

          const serial = randomInt(0, 1_000_000).toString().padStart(6, "0");
          const membershipNumber = `AJSOSA-${member.graduatingSet.graduationYear}-${serial}`;

          await tx.memberProfile.update({
            where: { id: member.id },
            data: {
              membershipNumber,
              status: "ACTIVE",
              joinedAt: new Date(),
            },
          });

          const publicId = randomBytes(24).toString("base64url");
          const issuedAt = new Date().toISOString();
          const payload = {
            issuer: "AJSOSA",
            credentialId: publicId,
            credentialType: "AJSOSA_MEMBERSHIP",
            subject: {
              fullName: member.user.name,
              membershipNumber,
              graduationYear: member.graduatingSet.graduationYear,
            },
            issuedAt,
          };
          const signed = signCredential(payload);

          await tx.credential.create({
            data: {
              publicId,
              type: "MEMBERSHIP",
              memberId: member.id,
              payload,
              signature: signed.signature,
              signingKeyId: signed.signingKeyId,
            },
          });

          await tx.auditLog.create({
            data: {
              actorId: issuerUserId,
              action: "MEMBERSHIP_NUMBER_AND_CREDENTIAL_ISSUED",
              entityType: "MemberProfile",
              entityId: member.id,
              metadata: { membershipNumber, credentialPublicId: publicId },
            },
          });
          await createNotifications(tx, [member.userId], {
            type: "MEMBERSHIP",
            title: "Your AJSOSA membership is now active",
            body: "Your membership number has been issued and your digital membership certificate is ready to verify and print.",
            href: "/portal",
            dedupeKey: "membership-issued:" + member.id,
          });

          return membershipNumber;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        continue;
      }
      throw error;
    }
  }

  throw new Error("MEMBERSHIP_NUMBER_ALLOCATION_FAILED");
}
