import { NextResponse } from "next/server";
import { ZodError } from "zod";
export const privateHeaders = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
};
export function failure(error: unknown) {
  const message = error instanceof Error ? error.message : "request_failed";
  const status =
    error instanceof ZodError
      ? 400
      : message === "unauthorized"
        ? 401
        : message === "forbidden"
          ? 403
          : message === "not_found"
            ? 404
            : message === "rate_limited"
              ? 429
              : message === "expired_upload"
                ? 410
                : [
                      "owner_changed",
                      "version_conflict",
                      "closed_season",
                      "unfinished_work",
                      "season_has_records",
                    ].includes(message) ||
                    (error as { code?: string })?.code === "P2002"
                  ? 409
                  : 400;
  return NextResponse.json(
    {
      error:
        status === 400
          ? "invalid_request"
          : status === 409
            ? message === "owner_changed" ? "owner_changed" : "record_conflict"
            : message,
    },
    { status, headers: privateHeaders },
  );
}
