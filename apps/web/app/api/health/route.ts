export function GET() {
  return Response.json(
    { status: "ok", service: "cropcare-web", stage: "foundation" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
