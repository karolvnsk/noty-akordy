// Aby aplikácia fungovala aj bez internetu. Modely na noty si ukladá čítačka sama (noty-modely-v1).
const APP = "app-v29", LIB = "lib-v1";
const SUBORY = ["./", "app.css", "app.js", "akordy.js", "citaj-akordy.js", "skladba.js", "obraz.js", "ruka.js", "rozlozenie.js", "pdf.js", "sklad.js", "zber.js", "noty.js", "partitura.js", "osnovy.js", "znacky.js", "hlavicky.js", "zluc.js", "rukopis.js", "rukopis.bin", "noty.worker.js", "model.worker.js", "dekoder.js", "strop.js", "pamat.js", "kresli.worker.js", "text-not.js", "riadky.js", "hlasuj.js", "obluky.js", "vstup-pdf.js", "citacka.js", "zalm.js", "zalm-noty.js", "zalm-strana.js", "zalm-kresli.js", "zalm-obrazovka.js", "zalm-vrstvy.js", "citaj-zalm.js", "spevnik.js", "moje.js", "zaradenie.js", "omsa.js", "omsa-obrazovka.js", "znacky-textu.js", "manifest.webmanifest", "ikona-180.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(APP).then((c) => c.addAll(SUBORY)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => /^(app|lib)-v/.test(x) && x !== APP && x !== LIB).map((x) => caches.delete(x)))).then(() => caches.open("noty-modely-v1")).then(async (c) => { for (const k of await c.keys()) if (k.url.includes("segnet")) await c.delete(k); }).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.includes("/modely/")) return;
  const lib = u.pathname.includes("/lib/");
  e.respondWith((async () => {
    const c = await caches.open(lib ? LIB : APP);
    if (lib) { const h = await c.match(e.request); if (h) return h; }
    try { const r = await fetch(e.request, lib ? {} : { cache: "no-cache" }); if (r.status === 200) e.waitUntil(c.put(e.request, r.clone())); return r; }
    catch (x) { const h = await c.match(e.request, { ignoreSearch: true }); if (h) return h; throw x; }
  })());
});
