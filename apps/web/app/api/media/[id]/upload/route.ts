import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/principal";
import { assertMutationRequest } from "@/lib/auth/security";
import { uploadMedia } from "@/server/media/service";
import { failure, privateHeaders } from "@/server/http";
export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertMutationRequest(request);
    const { ownerId } = await requireOwner();
    if(request.headers.has("x-cropcare-owner")&&request.headers.get("x-cropcare-owner")!==ownerId)throw new Error("owner_changed");
    await uploadMedia(ownerId, (await context.params).id, request);
    return NextResponse.json({ ok: true }, { headers: privateHeaders });
  } catch (error) {
    return failure(error);
  }
}
