import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRedisConnection } from "@/lib/redis";
import { signCredential, verifyCredential } from "@/server/credentials/signing";
import { checkMalwareScanner } from "@/lib/storage";

export const dynamic = "force-dynamic";

function checkCredentialKeys(): boolean {
  try {
    const challenge = { issuer: "AJSOSA", purpose: "health-check" };
    const signed = signCredential(challenge);
    return verifyCredential(challenge, signed.signature, signed.signingKeyId);
  } catch {
    return false;
  }
}

export async function GET() {
  const [database, redis, malwareScanner] = await Promise.all([
    prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false),
    checkRedisConnection(),
    checkMalwareScanner(),
  ]);

  const configuration = {
    authentication: Boolean(process.env.BETTER_AUTH_SECRET && (process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL)),
    credentialSigning: checkCredentialKeys(),
    privateStorage: Boolean(process.env.S3_ENDPOINT && process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY),
    emailDelivery: Boolean(process.env.SMTP_HOST && process.env.SMTP_PORT && process.env.SMTP_USER && process.env.SMTP_PASSWORD && process.env.SMTP_FROM),\n    malwareScanning: malwareScanner,
  };
  const ready = database && redis && Object.values(configuration).every(Boolean);

  return NextResponse.json(
    {
      status: ready ? "ok" : "degraded",
      service: "ajsosa-web",
      checks: {
        database: database ? "connected" : "unavailable",
        redis: redis ? "connected" : "unavailable",
        configuration: Object.fromEntries(Object.entries(configuration).map(([key, value]) => [key, value ? "configured" : "missing"])),
      },
    },
    { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
