import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/principal";
import { assertMutationRequest } from "@/lib/auth/security";
import { allocateMedia } from "@/server/media/service";
import { failure, privateHeaders } from "@/server/http";
export async function POST(request: Request) {
  try {
    assertMutationRequest(request);
    const { ownerId } = await requireOwner();
    if(request.headers.has("x-cropcare-owner")&&request.headers.get("x-cropcare-owner")!==ownerId)throw new Error("owner_changed");
    const asset = await allocateMedia(ownerId, await request.json());
    return NextResponse.json(
      {
        id: asset.id,
        uploadUrl: `/api/media/${asset.id}/upload`,
        expiresAt: asset.expiresAt,
      },
      { status: 201, headers: privateHeaders },
    );
  } catch (error) {
    return failure(error);
  }
}
