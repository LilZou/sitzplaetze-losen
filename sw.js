/* Nur für die Webadresse: Seite merken, damit sie auch ohne Netz startet.
   Mit Netz wird immer die neueste Fassung geladen. Klassen und Namen landen hier nicht. */
const LAGER = "sitzplaetze-losen-seite", SEITEN = ["./", "sitzplaetze.html"];

self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(LAGER).then(c => c.addAll(SEITEN.map(s => new Request(s, { cache: "reload" })))));
});
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const lager = await caches.open(LAGER), alt = await lager.match(e.request, { ignoreSearch: true });
    const neu = fetch(e.request.url, { cache: "no-cache" }).then(async a => {
      if (a.ok && !a.redirected) await lager.put(e.request, a.clone());
      return a.ok || !alt ? a : alt;
    });
    if (!alt) return neu;
    e.waitUntil(neu.catch(() => {}));
    // schwaches WLAN: nach 3 Sekunden lieber die gemerkte Fassung zeigen
    return Promise.race([neu.catch(() => alt), new Promise(ok => setTimeout(ok, 3000, alt))]);
  })());
});
