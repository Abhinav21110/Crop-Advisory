import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/principal";
import { pullChanges } from "@/server/sync/service";
import { failure, privateHeaders } from "@/server/http";
export async function GET(request: Request) {
  try {
    const { ownerId } = await requireOwner();
    if (request.headers.get("x-cropcare-owner") !== ownerId)
      return NextResponse.json(
        { error: "owner_changed" },
        { status: 409, headers: privateHeaders },
      );
    const url = new URL(request.url);
    return NextResponse.json(
      await pullChanges(
        ownerId,
        url.searchParams.get("cursor") || undefined,
        Number(url.searchParams.get("limit") ?? 100),
      ),
      { headers: privateHeaders },
    );
  } catch (error) {
    if (error instanceof Error && error.message === "cursor_expired")
      return NextResponse.json(
        { error: "cursor_expired", reset: true },
        { status: 410, headers: privateHeaders },
      );
    return failure(error);
  }
}
