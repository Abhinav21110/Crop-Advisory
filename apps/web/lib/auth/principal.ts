import { cookies } from "next/headers";
import { auth } from "./index";
import { prisma } from "@/lib/db";
import { hashSecret } from "./security";

export type Principal = { ownerId: string; kind: "user" | "guest" };
export async function getPrincipal(): Promise<Principal | null> {
  const session = await auth();
  if (session?.user?.id) {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
    });
    if (user && !user.isGuest) return { ownerId: user.id, kind: "user" };
  }
  const token = (await cookies()).get("cropcare_guest")?.value;
  if (!token) return null;
  const guest = await prisma.guestOwner.findUnique({
    where: { tokenHash: hashSecret(token) },
  });
  return guest && guest.expiresAt > new Date()
    ? { ownerId: guest.userId, kind: "guest" }
    : null;
}
export async function requireOwner() {
  const p = await getPrincipal();
  if (!p) throw new Error("unauthorized");
  return p;
}
