import { NextResponse } from "next/server";
import { signOut } from "@/lib/auth";
import { assertMutationRequest } from "@/lib/auth/security";
export async function POST(request: Request) {
  try {
    assertMutationRequest(request);
    await signOut({ redirect: false });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Logout failed" }, { status: 400 });
  }
}
