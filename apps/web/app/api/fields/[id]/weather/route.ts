import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/principal";
import { getRecord } from "@/server/services/core";
import { failure, privateHeaders } from "@/server/http";
import { fetchForecast } from "@/server/weather";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { ownerId } = await requireOwner();
    if (request.headers.get("x-cropcare-owner") !== ownerId)
      return NextResponse.json(
        { error: "owner_changed" },
        { status: 409, headers: privateHeaders },
      );
    const field = await getRecord("field", ownerId, (await context.params).id);
    if (
      request.headers.get("x-cropcare-field-version") !== String(field.version)
    )
      return NextResponse.json(
        { error: "field_changed" },
        { status: 409, headers: privateHeaders },
      );
    const { latitude, longitude, timezone } = field;
    if (latitude == null || longitude == null || typeof timezone !== "string")
      return NextResponse.json(
        { error: "location_required" },
        { status: 422, headers: privateHeaders },
      );
    try {
      const forecast = await fetchForecast(
        Number(latitude),
        Number(longitude),
        timezone,
      );
      return NextResponse.json(forecast, { headers: privateHeaders });
    } catch {
      return NextResponse.json(
        { error: "weather_unavailable" },
        { status: 503, headers: privateHeaders },
      );
    }
  } catch (error) {
    return failure(error);
  }
}
