import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRedisConnection } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function GET() {
  const [database, redis] = await Promise.all([
    prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false),
    checkRedisConnection(),
  ]);

  const ready = database && redis;
  return NextResponse.json(
    {
      status: ready ? "ok" : "degraded",
      service: "ajsosa-web",
      checks: {
        database: database ? "connected" : "unavailable",
        redis: redis ? "connected" : "unavailable",
      },
    },
    { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
