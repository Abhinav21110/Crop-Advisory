import { NextResponse } from "next/server";
import { getPrincipal } from "@/lib/auth/principal";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { cookies } from "next/headers";
import { hashSecret } from "@/lib/auth/security";
export async function GET() {
  const p = await getPrincipal();
  const session = await auth();
  if (!p)
    return NextResponse.json(
      { principal: null },
      { headers: { "Cache-Control": "no-store" } },
    );
  let guestRecords: number | undefined;
  const token = (await cookies()).get("cropcare_guest")?.value;
  if (token && p.kind === "user") {
    const guest = await prisma.guestOwner.findUnique({
      where: { tokenHash: hashSecret(token) },
    });
    if (guest && guest.expiresAt > new Date()) {
      guestRecords =
        (await prisma.field.count({ where: { ownerId: guest.userId } })) +
        (await prisma.season.count({ where: { ownerId: guest.userId } })) +
        (await prisma.observation.count({ where: { ownerId: guest.userId } })) +
        (await prisma.concern.count({ where: { ownerId: guest.userId } })) +
        (await prisma.task.count({ where: { ownerId: guest.userId } }));
    }
  }
  return NextResponse.json(
    {
      principal: {
        ...p,
        email: session?.user?.email ?? null,
        ...(guestRecords !== undefined ? { guestRecords } : {}),
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
