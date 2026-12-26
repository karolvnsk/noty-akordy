// Text piesne pri notách: vystrihnutie pásov okolo osnov, čítanie cez Tesseract a slabiky s polohou.
import { podielAkordov } from "./skladba.js";
const PRAH = 150;

/** Pásy s textom jednej sústavy. sus = osnovy zhora nadol, pred a za = susedné osnovy na strane. Pás je vyrovnaný podľa najbližšej osnovy. */
export function pasyTextu(o, sus, pred, za) {
  const von = [], str = (q) => (q.x0 + q.x1) / 2, pas = (os, kde, vz, od, po) => { // od, po = vzdialenosť v medzerách čiar od okraja osnovy vz
    if (po - od < 1.4) return; const s = vz.s, k = Math.min(3, Math.max(1, 24 / s)), dole = kde !== "nad", x0 = vz.x0 - s * 1.5, w = Math.round((vz.x1 - x0 + s) * k), h = Math.round((po - od) * s * k), d = new Uint8Array(w * h).fill(255);
    for (let X = 0; X < w; X++) { const x = x0 + X / k, y = vz.y(x), zac = dole ? y[4] + od * s : y[0] - po * s; for (let Y = 0; Y < h; Y++) { const yy = zac + Y / k, xi = Math.floor(x), yi = Math.floor(yy); if (xi < 0 || yi < 0 || xi >= o.w - 1 || yi >= o.h - 1) continue; const tx = x - xi, ty = yy - yi, p = yi * o.w + xi; d[Y * w + X] = (o.d[p] * (1 - tx) + o.d[p + 1] * tx) * (1 - ty) + (o.d[p + o.w] * (1 - tx) + o.d[p + o.w + 1] * tx) * ty; } }
    ocisti(d, w, h, s * k); von.push({ os, kde, w, h, d, x0, k, s: s * k }); };
  sus.forEach((q, i) => {
    const dalsia = sus[i + 1] ?? za, medzera = dalsia ? (dalsia.y(str(q))[0] - q.y(str(q))[4]) / q.s : 9;
    if (i === 0) { const m = pred ? (q.y(str(q))[0] - pred.y(str(q))[4]) / q.s : 9; pas(0, "nad", q, 0.4, Math.min(7, m - 0.6)); }
    if (i + 1 < sus.length) pas(i, "medzi", q, 0.4, medzera - 0.4); else if (sus.length === 1) pas(i, "pod", q, 0.4, Math.min(8, medzera - 0.6));
  });
  return von;
}
/** Zmaže, čo nie je písmo: nožičky, taktové čiary, oblúčiky, podčiarknutia a kúsky osnovy. */
function ocisti(d, w, h, s) {
  const m = new Uint8Array(w * h), zas = []; for (let z = 0; z < m.length; z++) { if (m[z] || d[z] >= PRAH) continue; m[z] = 1; zas.push(z); const b = []; let x0 = w, x1 = 0, y0 = h, y1 = 0;
    while (zas.length) { const p = zas.pop(), x = p % w, y = (p - x) / w; b.push(p); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) { const X = x + f, Y = y + e; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (!m[q] && d[q] < PRAH) { m[q] = 1; zas.push(q); } } }
    const si = x1 - x0 + 1, vy = y1 - y0 + 1; if (vy > s * 2.7 || (vy > s * 1.9 && si < s * 0.35) || (si > s * 1.05 && vy < s * 0.75) || si > s * 7) for (const p of b) for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) { const q = p + e * w + f; if (q >= 0 && q < d.length) d[q] = 255; } }
}

/** Slabiky z jedného riadka textu: [{ t, x0, x1 }]. Rozdelené slovo má na konci slabiky spojovník. */
export function slabiky(slova, s = 0) {
  const von = []; let spoj = false; for (const w of slova) { let a = null; const uloz = (sp) => { if (a) von.push({ ...a, t: a.t + (sp ? "-" : "") }); else if (sp && von.length && !von.at(-1).t.endsWith("-")) von.at(-1).t += "-"; a = null; };
    for (const z of w.znaky) { if (s && a && /^[aikosuvz]$/i.test(a.t) && z === w.znaky[1] && z.x0 - a.x1 > s * 0.33 && /[\p{L}\p{N}]/u.test(z.text)) uloz(false); if (/^[-–—‐]+$/.test(z.text)) { uloz(true); continue; } if (a) { a.t += z.text; a.x1 = z.x1; } else a = { t: z.text, x0: z.x0, x1: z.x1 }; } uloz(false); }
  return von.filter((q) => /[\p{L}\p{N}]/u.test(q.t) || q.t.length > 1);
}
const jeText = (slova) => { const t = slova.map((w) => w.text).join(" "), pism = (t.match(/\p{Ll}/gu) ?? []).length, istota = slova.reduce((a, w) => a + w.istota * w.text.length, 0) / slova.reduce((a, w) => a + w.text.length, 0); return pism >= 4 && pism > t.replace(/\s/g, "").length * 0.45 && istota > 45 && podielAkordov(slova) < 0.5 && !/^\W*man\W*$/i.test(t); };

/** Prečíta pásy. Vráti ku každému riadky [[{ t, x0, x1 }]] v súradniciach strany. */
export async function precitajText(pasy, hlas = () => {}) {
  const LIB = new URL("./lib/tesseract/", import.meta.url).href, { default: T } = await import("./lib/tesseract/tesseract.esm.min.js");
  const w = await T.createWorker("slk", 1, { workerPath: LIB + "worker.min.js", corePath: LIB, langPath: LIB, workerBlobURL: false, cacheMethod: "none", gzip: true }), von = [];
  try {
    await w.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
    for (const [i, p] of pasy.entries()) {
      hlas(`Čítam text ${i + 1} / ${pasy.length}`); const o = 16, c = Object.assign(document.createElement("canvas"), { width: p.w + 2 * o, height: p.h + 2 * o }), x = c.getContext("2d"), q = x.createImageData(p.w, p.h); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); for (let a = 0; a < p.d.length; a++) { q.data[a * 4] = q.data[a * 4 + 1] = q.data[a * 4 + 2] = p.d[a]; q.data[a * 4 + 3] = 255; } x.putImageData(q, o, o);
      let ciernych = 0; for (const v of p.d) ciernych += v < PRAH; if (ciernych < p.s * p.s) { von.push([]); continue; }
      const { data } = await w.recognize(c, {}, { blocks: true, text: false }); c.width = c.height = 0; const nax = (v) => p.x0 + (v - o) / p.k;
      von.push((data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((z) => z.lines)).map((l) => l.words.filter((z, i) => /\p{L}/u.test(z.text) || /^[-–—‐]+$/.test(z.text) || (i === 0 && /\d/.test(z.text))).filter((z, i, v) => z.text.length > 1 || z.confidence >= 30 || /^\W$/.test(z.text) || /^[-–—‐]/.test(v[i + 1]?.text ?? "")).map((z) => ({ text: z.text, istota: z.confidence, y: (z.bbox.y0 + z.bbox.y1) / 2, znaky: z.symbols.map((g) => ({ text: g.text, x0: nax(g.bbox.x0), x1: nax(g.bbox.x1) })) }))).filter((l) => l.length && jeText(l)).map((l) => slabiky(l, p.s / p.k)));
    }
  } finally { await w.terminate(); }
  return von;
}

/**
 * Priradí slabiky k stĺpcom sústavy. stlpce = [{ x, noty, ... }], medzera = vzdialenosť čiar na strane.
 * Slabika patrí note, nad ktorou stojí. Text medzi notami patrí predošlej (recitačnej) note.
 */
export function priradText(stlpce, pasy, medzera) {
  const dl = (r) => r.reduce((a, q) => a + q.t.length, 0); pasy = pasy.map((p) => { const m = Math.max(0, ...p.riadky.map(dl)); return { ...p, riadky: p.riadky.filter((r) => dl(r) >= m * 0.4) }; }); // krátke zvyšky nie sú sloha
  const pouzi = pasy.filter((p) => p.riadky.length), body = (p) => dl((p.kde === "nad" ? p.riadky.slice(-1) : p.riadky).flat()), nad = Math.max(0, ...pouzi.filter((p) => p.kde === "nad").map(body)), hlavne = pouzi.filter((p) => p.kde !== "nad" && body(p) >= Math.max(8, nad * 0.6));
  const zvolene = hlavne.length ? hlavne.filter((p) => body(p) >= Math.max(...hlavne.map(body)) * 0.5) : pouzi; if (!zvolene.length) return; const p = zvolene[0];
  const ciele = stlpce.filter((c) => c.noty?.some((n) => n.os === p.os && !n.pomlcka)); if (!ciele.length) return;
  const riadky = p.kde === "nad" ? p.riadky.slice(-1) : p.riadky.slice(0, 6);
  // „R.:“ a čísla slôh sa čítajú zle najčastejšie, dajú sa odvodiť
  if (p.kde === "nad" && riadky[0]) { const r = riadky[0], i = r.findIndex((q) => (q.x0 + q.x1) / 2 > ciele[0].x - medzera * 2.2), pred = r.slice(0, i).map((q) => q.t).join(""); if (i > 0 && i < 5 && /[:.]/.test(pred) | !/\d/.test(pred)) r.splice(0, i, { t: /\d/.test(pred) ? pred : "R.:", x0: r[0].x0, x1: r[i - 1].x1 }); }
  // podčiarknuté písmená rovnakého tvaru sa čítajú ako veľké
  for (const r of riadky) r.forEach((q, i) => { const pr = r[i - 1]?.t; if (pr && (pr.endsWith("-") || (!/[.!?:"“”„]$/.test(pr) && /^[OSVZŽUCWXPK]{1,3}-$/.test(q.t)))) q.t = q.t.toLowerCase(); });
  if (riadky.length > 1 && riadky.some((r) => /^\d\./.test(r[0]?.t))) riadky.forEach((r, v) => { if (r[0]) r[0].t = r[0].t.replace(/^(\d\.?|R\.)(?=\p{L}|$)/u, `${v + 1}. `).trim(); });
  riadky.forEach((r, v) => { let posl = 0; for (const q of r) { const s = (q.x0 + q.x1) / 2; let naj = 0; ciele.forEach((c, i) => { if (Math.abs(c.x - s) < Math.abs(ciele[naj].x - s)) naj = i; });
      if (Math.abs(ciele[naj].x - s) > Math.max(medzera * 1.5, (q.x1 - q.x0) * 0.55) && ciele[naj].x > s && naj > 0) naj--; naj = Math.max(naj, posl); posl = naj;
      const c = ciele[naj]; c.text ??= { os: p.os, r: [] }; while (c.text.r.length < v) c.text.r.push(""); const m = c.text.r[v] ?? ""; c.text.r[v] = m + (m && !m.endsWith("-") ? " " : "") + (m.endsWith("-") ? "" : "") + q.t; } });
  // slabiky spojené pod jednou notou sa píšu bez spojovníka
  for (const c of ciele) if (c.text) c.text.r = c.text.r.map((t) => t.replace(/-(?=.)/g, "").replace(/\s+/g, " ").trim());
}
