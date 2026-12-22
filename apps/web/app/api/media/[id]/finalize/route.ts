import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/principal";
import { assertMutationRequest } from "@/lib/auth/security";
import { finalizeMedia } from "@/server/media/service";
import { failure, privateHeaders } from "@/server/http";
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertMutationRequest(request);
    const { ownerId } = await requireOwner();
    const asset = await finalizeMedia(ownerId, (await context.params).id);
    return NextResponse.json(
      { id: asset.id, url: `/api/media/${asset.id}` },
      { headers: privateHeaders },
    );
  } catch (error) {
    return failure(error);
  }
}
