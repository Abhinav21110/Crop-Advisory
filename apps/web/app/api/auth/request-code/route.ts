import { NextResponse } from "next/server";
import { assertMutationRequest } from "@/lib/auth/security";
import { issueCode } from "@/lib/auth/codes";
import { failure, privateHeaders } from "@/server/http";
export async function POST(request: Request) {
  try {
    assertMutationRequest(request);
    const body = await request.json();
    await issueCode(body.email);
    return NextResponse.json({ ok: true }, { headers: privateHeaders });
  } catch (error) {
    return failure(error);
  }
}
