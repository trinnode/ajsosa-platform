import { randomInt } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function issueMembershipNumber(memberId: string): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const member = await tx.memberProfile.findUnique({
            where: { id: memberId },
            include: {
              graduatingSet: true,
              payments: {
                where: { category: "REGISTRATION", status: "VERIFIED" },
                take: 1,
              },
            },
          });

          if (!member) throw new Error("MEMBER_NOT_FOUND");
          if (member.membershipNumber) return member.membershipNumber;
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

          await tx.auditLog.create({
            data: {
              action: "MEMBERSHIP_NUMBER_ISSUED",
              entityType: "MemberProfile",
              entityId: member.id,
              metadata: { membershipNumber },
            },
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
