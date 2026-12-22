import { workerScript } from "@/server/pwa/worker";
export const dynamic = "force-dynamic";
export function GET() {
  return new Response(
    workerScript(process.env.NEXT_PUBLIC_CROPCARE_BUILD ?? "phase3"),
    {
      headers: {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "no-store, max-age=0",
        "Service-Worker-Allowed": "/",
      },
    },
  );
}
