import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getPrincipal } from "@/lib/auth/principal";
import {
  assertMutationRequest,
  newGuestToken,
  hashSecret,
} from "@/lib/auth/security";
import { failure, privateHeaders } from "@/server/http";
export async function POST(request: Request) {
  try {
    assertMutationRequest(request);
    if (await getPrincipal())
      return NextResponse.json({ ok: true }, { headers: privateHeaders });
    const token = newGuestToken();
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      const key = "global:guests";
      await tx.$executeRaw`INSERT INTO auth_rate_limits(key,window_start,count) VALUES (${key},${now},0) ON CONFLICT(key) DO NOTHING`;
      await tx.$queryRaw`SELECT key FROM auth_rate_limits WHERE key=${key} FOR UPDATE`;
      const rate = await tx.authRateLimit.findUniqueOrThrow({ where: { key } });
      if (
        now.valueOf() - rate.windowStart.valueOf() < 60000 &&
        rate.count >= 100
      )
        throw new Error("rate_limited");
      await tx.authRateLimit.update({
        where: { key },
        data:
          now.valueOf() - rate.windowStart.valueOf() >= 60000
            ? { windowStart: now, count: 1 }
            : { count: { increment: 1 } },
      });
      await tx.user.create({
        data: {
          isGuest: true,
          guestOwner: {
            create: {
              tokenHash: hashSecret(token),
              expiresAt: new Date(now.valueOf() + 30 * 86400000),
            },
          },
        },
      });
    });
    const out = NextResponse.json({ ok: true }, { headers: privateHeaders });
    out.cookies.set("cropcare_guest", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 30 * 86400,
    });
    return out;
  } catch (error) {
    return failure(error);
  }
}
