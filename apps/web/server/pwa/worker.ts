export function workerScript(version: string) {
  return String.raw`
const VERSION = ${JSON.stringify(version)};
const CACHE = "cropcare-shell-" + VERSION;
const SHELLS = ["/", "/account"];
const STATIC_PREFIX = "/_next/static/";
const PUBLIC = new Set([
  "/offline.html",
  "/manifest.webmanifest",
  "/icons/icon192.png",
  "/icons/icon512.png",
  "/icons/icon-maskable512.png",
]);
async function store(cache, request, response) {
  if (response.ok && response.type !== "opaque")
    await cache.put(request, response.clone());
  return response;
}
async function cacheShell(cache, response) {
  if (!response.ok) throw new Error("Shell unavailable");
  const html = await response.clone().text();
  const files = new Set(
    [...html.matchAll(/(?:src|href)="([^"#]+)"/g)]
      .map((match) => match[1].replaceAll("&amp;", "&"))
      .filter((url) => url.startsWith(STATIC_PREFIX)),
  );
  for (const file of PUBLIC) files.add(file);
  await Promise.all(
    [...files].map(async (file) => {
      const res = await fetch(file, { cache: "reload" });
      if (res.ok) {
        if (file.includes(".css")) {
          const css = await res.clone().text();
          for (const match of css.matchAll(/url\(["']?([^\)"']+)/g)) {
            const target = new URL(
              match[1],
              new URL(file, self.location.origin),
            );
            if (
              target.origin === self.location.origin &&
              target.pathname.startsWith(STATIC_PREFIX)
            ) {
              const font = await fetch(target.href);
              if (font.ok) await cache.put(target.href, font);
            }
          }
        }
        await cache.put(file, res);
      } else throw new Error("Shell asset unavailable");
    }),
  );
  await cache.put(response.url || SHELLS[0], response.clone());
  return response;
}
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(SHELLS.map((shell) => fetch(shell, { cache: "reload" }).then((response) => cacheShell(cache, response))));
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("cropcare-shell-") && key !== CACHE)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("message", (event) => {
  if (event.data?.type === "APPLY_UPDATE") self.skipWaiting();
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  // API/auth/share/media responses and signed transfer URLs never enter this cache.
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/share/"))
    return;
  const shell = request.mode === "navigate" && SHELLS.includes(url.pathname);
  const asset =
    url.pathname.startsWith(STATIC_PREFIX) || PUBLIC.has(url.pathname);
  if (!shell && !asset) {
    if (request.mode === "navigate")
      event.respondWith(
        fetch(request).catch(() => caches.match("/offline.html")),
      );
    return;
  }
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const key = shell ? url.pathname : request;
      try {
        const response = await fetch(request);
        return shell
          ? await cacheShell(cache, response)
          : await store(cache, key, response);
      } catch (error) {
        const saved = await cache.match(key);
        if (saved) return saved;
        if (shell) return cache.match("/offline.html");
        throw error;
      }
    })(),
  );
});
`;
}
