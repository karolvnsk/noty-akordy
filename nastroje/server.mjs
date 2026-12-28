// Jednoduchý server len pre tento počítač. Úmyselne bez hlavičiek COOP/COEP, rovnako ako GitHub Pages.
import { createReadStream, statSync } from "node:fs"; import { createServer } from "node:http"; import { extname, join, normalize, sep } from "node:path"; import { fileURLToPath } from "node:url";
const TYP = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".wasm": "application/wasm", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".webmanifest": "application/manifest+json" };
export function spusti(korene, port = 8123) {
  return new Promise((ok) => { const s = createServer((q, r) => {
    const cesta = decodeURIComponent(new URL(q.url, "http://x").pathname);
    const k = Object.keys(korene).filter((x) => cesta.startsWith(x)).sort((a, b) => b.length - a.length)[0];
    const koren = normalize(korene[k]), f = normalize(join(koren, cesta.slice(k.length) || "index.html"));
    try { if (!f.startsWith(koren + sep)) throw 0; const st = statSync(f); if (!st.isFile()) throw 0; r.writeHead(200, { "content-type": TYP[extname(f)] ?? "application/octet-stream", "content-length": st.size }); createReadStream(f).pipe(r); }
    catch { r.writeHead(404); r.end(); } }); s.listen(port, "127.0.0.1", () => ok(s)); });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { await spusti({ "/": join(fileURLToPath(import.meta.url), "../../web") }); console.log("http://localhost:8123"); }
