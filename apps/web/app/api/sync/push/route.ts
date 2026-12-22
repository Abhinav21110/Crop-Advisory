import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/auth/principal";
import { assertMutationRequest } from "@/lib/auth/security";
import { pushOperations } from "@/server/sync/service";
import { failure, privateHeaders } from "@/server/http";
export async function POST(request: Request) {
  try {
    assertMutationRequest(request);
    const { ownerId } = await requireOwner();
    if (request.headers.get("x-cropcare-owner") !== ownerId)
      return NextResponse.json(
        { error: "owner_changed" },
        { status: 409, headers: privateHeaders },
      );
    const body = z
      .object({ operations: z.array(z.unknown()).min(1).max(100) })
      .strict()
      .parse(await request.json());
    return NextResponse.json(
      { results: await pushOperations(ownerId, body.operations) },
      { headers: privateHeaders },
    );
  } catch (error) {
    if (error instanceof Error && error.message === "operation_id_reused")
      return NextResponse.json(
        { error: "operation_id_reused" },
        { status: 409, headers: privateHeaders },
      );
    return failure(error);
  }
}
