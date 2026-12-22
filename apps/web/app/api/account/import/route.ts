import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { getPrincipal } from "@/lib/auth/principal";
import { assertMutationRequest, hashSecret } from "@/lib/auth/security";
export async function POST(request: Request) {
  try {
    assertMutationRequest(request);
    const p = await getPrincipal();
    if (!p || p.kind !== "user")
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    const jar = await cookies();
    const token = jar.get("cropcare_guest")?.value;
    if (!token)
      return NextResponse.json({
        imported: false,
        counts: {
          fields: 0,
          seasons: 0,
          observations: 0,
          concerns: 0,
          tasks: 0,
        },
      });
    const body = await request
      .clone()
      .json()
      .catch(() => ({}));
    if (body.confirm !== true)
      return NextResponse.json(
        { error: "Explicit confirmation required" },
        { status: 400 },
      );
    const hash = hashSecret(token);
    const result = await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SET CONSTRAINTS ALL DEFERRED`;
        const rows = await tx.$queryRaw<
          Array<{ id: string; user_id: string; expires_at: Date }>
        >`SELECT id, user_id, expires_at FROM guest_owners WHERE token_hash = ${hash} FOR UPDATE`;
        if (
          !rows[0] ||
          rows[0].expires_at <= new Date() ||
          rows[0].user_id === p.ownerId
        )
          throw new Error("Guest workspace unavailable");
        const gid = rows[0].user_id;
        await tx.$queryRaw`SELECT id FROM "User" WHERE id IN (${gid}::uuid,${p.ownerId}::uuid) ORDER BY id FOR UPDATE`;
        const counts = {
          fields: await tx.field.count({ where: { ownerId: gid } }),
          seasons: await tx.season.count({ where: { ownerId: gid } }),
          observations: await tx.observation.count({ where: { ownerId: gid } }),
          concerns: await tx.concern.count({ where: { ownerId: gid } }),
          tasks: await tx.task.count({ where: { ownerId: gid } }),
        };
        // Ownership keys move together; composite constraints are checked at commit.
        await tx.mediaAsset.updateMany({
          where: { ownerId: gid },
          data: { ownerId: p.ownerId, version: { increment: 1 } },
        });
        await tx.timelineEntry.updateMany({
          where: { ownerId: gid },
          data: { ownerId: p.ownerId, version: { increment: 1 } },
        });
        await tx.task.updateMany({
          where: { ownerId: gid },
          data: { ownerId: p.ownerId, version: { increment: 1 } },
        });
        await tx.concern.updateMany({
          where: { ownerId: gid },
          data: { ownerId: p.ownerId, version: { increment: 1 } },
        });
        await tx.observation.updateMany({
          where: { ownerId: gid },
          data: { ownerId: p.ownerId, version: { increment: 1 } },
        });
        await tx.season.updateMany({
          where: { ownerId: gid },
          data: { ownerId: p.ownerId, version: { increment: 1 } },
        });
        await tx.field.updateMany({
          where: { ownerId: gid },
          data: { ownerId: p.ownerId, version: { increment: 1 } },
        });
        await tx.legacyImportReceipt.updateMany({
          where: { ownerId: gid },
          data: { ownerId: p.ownerId },
        });
        await tx.guestOwner.deleteMany({ where: { userId: gid } });
        await tx.user.delete({ where: { id: gid } });
        return counts;
      },
      { isolationLevel: "Serializable" },
    );
    const out = NextResponse.json({ imported: true, counts: result });
    out.cookies.delete("cropcare_guest");
    return out;
  } catch {
    return NextResponse.json({ error: "Guest import failed" }, { status: 400 });
  }
}
