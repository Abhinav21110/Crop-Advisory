import { requireOwner } from "@/lib/auth/principal";
import { ownedMedia } from "@/server/media/service";
import { readPrivate } from "@/server/media/storage";
import { failure, privateHeaders } from "@/server/http";
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await requireOwner();
    if(request.headers.has("x-cropcare-owner")&&request.headers.get("x-cropcare-owner")!==ownerId)throw new Error("owner_changed");
    const asset = await ownedMedia(ownerId, (await context.params).id);
    if (asset.status !== "ready") throw new Error("not_found");
    return new Response(Buffer.from(await readPrivate(asset.storageKey)), {
      headers: {
        ...privateHeaders,
        "Content-Type": asset.contentType,
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
      },
    });
  } catch (error) {
    return failure(error);
  }
}
