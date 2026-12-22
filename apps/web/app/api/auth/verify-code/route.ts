import { NextResponse } from "next/server";
import { signIn } from "@/lib/auth";
import { assertMutationRequest } from "@/lib/auth/security";
export async function POST(request: Request) {
  try {
    assertMutationRequest(request);
    const b = await request.json();
    const email = String(b.email ?? "")
      .trim()
      .toLowerCase();
    const code = String(b.code ?? "");
    if (!/^\d{6}$/.test(code))
      return NextResponse.json(
        { error: "Invalid or expired code" },
        { status: 400 },
      );
    await signIn("otp", { email, code, redirect: false });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Invalid or expired code" },
      { status: 400 },
    );
  }
}
