const name = "vouch-shell-v4";
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(name);
      await c.addAll([
        "/",
        "/rules.wasm",
        "/mark.svg",
        "/parcels.png",
        "/stable.png",
        "/manifest.webmanifest",
      ]);
      const html = await (await c.match("/")).text();
      const urls = [
        ...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g),
      ].map((x) => x[1]);
      await c.addAll([...new Set(urls)]);
      for (const path of urls.filter((x) => x.endsWith(".css"))) {
        const css = await (await c.match(path)).text();
        const fonts = Array.from(
          css.matchAll(/url\(["']?([^"')]+\.woff2)/g),
          (m) => new URL(m[1], new URL(path, location.origin)).href,
        );
        await c.addAll([...new Set(fonts)]);
      }
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("vouch-shell-") && key !== name).map(key => caches.delete(key)))).then(() => self.clients.claim())),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    u.origin !== location.origin ||
    e.request.method !== "GET" ||
    u.pathname.startsWith("/api/")
  )
    return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(name);
      const saved = await cache.match(
        e.request.mode === "navigate" ? "/" : e.request,
      );
      if (saved && e.request.mode !== "navigate") return saved;
      try {
        const res = await fetch(e.request);
        if (!res.ok && saved) return saved;
        if (res.ok && u.pathname.startsWith("/_next/static/"))
          await cache.put(e.request, res.clone());
        return res;
      } catch {
        return saved || Response.error();
      }
    })(),
  );
});
