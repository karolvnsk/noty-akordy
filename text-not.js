// Text piesne pri notách: vystrihnutie pásov okolo osnov, čítanie cez Tesseract a slabiky s polohou.
import { podielAkordov } from "./skladba.js";
import { sklonRiadkov, spodkyPismen, vyrovnajRiadky, uciariaRiadkov, zmazPodciarknutia } from "./riadky.js";
const PRAH = 150;

/** Jeden pás vyrovnaný podľa osnovy vz. od, po = vzdialenosť v medzerách čiar od okraja osnovy. */
function pas(o, os, kde, vz, od, po) {
  if (po - od < 1.4) return null; const s = vz.s, k = Math.min(3, Math.max(1, 24 / s)), dole = kde !== "nad", x0 = vz.x0 - s * 1.5, w = Math.round((vz.x1 - x0 + s * (kde === "slohy" ? 2 : 1)) * k), h = Math.round((po - od) * s * k); let d = new Uint8Array(w * h).fill(255);
  for (let X = 0; X < w; X++) { const x = x0 + X / k, y = vz.y(x), zac = dole ? y[4] + od * s : y[0] - po * s; for (let Y = 0; Y < h; Y++) { const yy = zac + Y / k, xi = Math.floor(x), yi = Math.floor(yy); if (xi < 0 || yi < 0 || xi >= o.w - 1 || yi >= o.h - 1) continue; const tx = x - xi, ty = yy - yi, p = yi * o.w + xi; d[Y * w + X] = (o.d[p] * (1 - tx) + o.d[p + 1] * tx) * (1 - ty) + (o.d[p + o.w] * (1 - tx) + o.d[p + o.w + 1] * tx) * ty; } }
  if (o.zalm && kde === "slohy" && h > s * k * 8) { const c = new Uint8Array(d); ocisti(c, w, h, s * k, true); d = vyrovnajRiadky(d, w, h, sklonRiadkov(...spodkyPismen(c, w, h, s * k), w, h, s * k)); }
  const surove = o.zalm && new Uint8Array(d); ocisti(d, w, h, s * k, kde === "slohy"); const hviezdy = kde === "slohy" && vyberHviezdy(d, w, h, s * k, surove ? uciariaRiadkov(d, w, h, s * k) : []); if (surove && hviezdy) zmazPodciarknutia(d, w, h, s * k); return { ...(surove && { surove }), os, kde, w, h, d, x0, k, s: s * k, ...(hviezdy && { hviezdy }) };
}
/** Osnova, pod ktorou sú slohy: posledná na strane. Malá ukážka nôt bokom od hlavných osnov sa neráta. */
export function osnovaSloh(osnovy) {
  const sir = (q) => q.x1 - q.x0, max = Math.max(...osnovy.map(sir)); for (let i = osnovy.length - 1; i >= 0; i--) { const q = osnovy[i]; if (sir(q) > max * 0.6 || !osnovy.some((r) => sir(r) > max * 0.6 && Math.min(q.x1, r.x1) - Math.max(q.x0, r.x0) < sir(q) * 0.5)) return q; }
  return osnovy.at(-1);
}
/** Text pod poslednou osnovou strany: slohy vytlačené bez nôt. sama = posledná sústava má jednu osnovu a jej text je hneď pod ňou. */
export function pasSloh(o, vz, sama) { const po = Math.min(120, (o.h - vz.y((vz.x0 + vz.x1) / 2)[4]) / vz.s - 0.5); return pas(o, 0, "slohy", vz, sama ? 8 : 1, po); }

/** Slohy vytlačené medzi dvoma riadkami nôt (verše 3, 5, 7 medzi dvoma časťami žalmu). dolna = posledná osnova, dalsia = prvá osnova pod ňou. */
export function pasMedzi(o, dolna, dalsia, sama) {
  if (!dalsia) return null; const x = (Math.max(dolna.x0, dalsia.x0) + Math.min(dolna.x1, dalsia.x1)) / 2, medzera = (dalsia.y(x)[0] - dolna.y(x)[4]) / dolna.s, od = sama ? 8 : 1.2; return medzera < od + 10 ? null : pas(o, 0, "slohy", dolna, od, medzera - 6.6);
}
/** Slohy z viacerých miest strany: opraví zle prečítané čísla podľa poradia a zoradí ich. */
export function zoradSlohy(vsetky) {
  const videne = new Set(), slohy = vsetky.filter((t) => { const k = t.normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase(); if (k.length < 24) return true; return !videne.has(k) && videne.add(k); }); // medzi osnovami aj pod nimi sa tá istá sloha môže prečítať dvakrát
  const c = slohy.map((t) => { const m = /^(\d{1,2})\. /.exec(t); return m ? { n: +m[1], t: t.slice(m[0].length) } : { n: null, t }; });
  c.forEach((q, i) => { const p = c[i - 1]?.n, d = c[i + 1]?.n; if (q.n > 9 && p != null && q.n > p + 2 && [p + 1, p + 2].includes(q.n % 10)) q.n %= 10; else if (q.n > 20 && p == null && d != null && q.n % 10 < d) q.n %= 10; else if (q.n != null && p != null && d != null && q.n <= p && d === p + 2) q.n = p + 1; });
  const cisla = c.map((q) => q.n); if (cisla.every((n) => n != null) && new Set(cisla).size === cisla.length) c.sort((a, b) => a.n - b.n);
  return c.map((q) => (q.n != null ? `${q.n}. ` : "") + q.t.replace(/^1 (?=\p{Ll})/u, "I ").replace(/([*+] )4 (?=\p{Ll})/gu, "$1a ").replace(/\s*[([]?\d{1,2}[.,]?\)$/, "").trim());
}

/** Pásy s textom jednej sústavy. sus = osnovy zhora nadol, pred a za = susedné osnovy na strane. */
export function pasyTextu(o, sus, pred, za) {
  const von = [], str = (q) => (q.x0 + q.x1) / 2, pridaj = (...a) => { const p = pas(o, ...a); if (p) von.push(p); };
  sus.forEach((q, i) => {
    const dalsia = sus[i + 1] ?? za, medzera = dalsia ? (dalsia.y(str(q))[0] - q.y(str(q))[4]) / q.s : 9;
    if (i === 0) { const m = pred ? (q.y(str(q))[0] - pred.y(str(q))[4]) / q.s : 9; pridaj(0, "nad", q, 0.4, Math.min(7, m - 0.6)); }
    if (i + 1 < sus.length) pridaj(i, "medzi", q, 0.4, medzera - 0.4); else if (sus.length === 1) pridaj(i, "pod", q, 0.4, Math.min(8, medzera - 0.6));
  });
  return von;
}
/** Hviezdičky (*) uprostred veršov: Tesseract ich číta ako náhodné znaky. Nájdu sa podľa ramien, zmažú sa a vráti sa ich poloha. */
export function vyberHviezdy(d, w, h, s, ucia = []) {
  const m = new Uint8Array(w * h), zas = [], von = []; for (let z = 0; z < m.length; z++) { if (m[z] || d[z] >= PRAH) continue; m[z] = 1; zas.push(z); const b = []; let x0 = w, x1 = 0, y0 = h, y1 = 0;
    while (zas.length) { const p = zas.pop(), x = p % w, y = (p - x) / w; b.push(p); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) { const X = x + f, Y = y + e; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (!m[q] && d[q] < PRAH) { m[q] = 1; zas.push(q); } } }
    const si = x1 - x0 + 1, vy = y1 - y0 + 1; if (si < s * 0.9 || si > s * 3.4 || vy < s * 0.9 || vy > s * 3.4 || si / vy < 0.7 || si / vy > 1.3) continue;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, tma = (x, y) => d[Math.round(y) * w + Math.round(x)] < PRAH; let stred = 0; for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) stred += tma(cx + f, cy + e); if (stred < 6) continue;
    let ramena = 0; for (let i = 0, pred = tma(cx + si * 0.36, cy); i < 72; i++) { const u = (i + 1) / 72 * 2 * Math.PI, t = tma(cx + Math.cos(u) * si * 0.36, cy + Math.sin(u) * vy * 0.36); if (t && !pred) ramena++; pred = t; }
    const plus = ramena === 4 && b.length < si * vy * 0.36 && [[0.38, 0], [-0.38, 0], [0, 0.38], [0, -0.38]].every(([a, e]) => [-2, 0, 2].some((f) => tma(cx + a * si + (a ? 0 : f), cy + e * vy + (e ? 0 : f)))) && [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, e]) => !tma(cx + a * si * 0.28, cy + e * vy * 0.28));
    if (!plus && (ramena < 5 || ramena > 7 || si > s * 2.2 || vy > s * 2.4)) continue;
    if (!plus && ucia.some((u) => Math.abs(y1 - u) < s * 0.35)) continue; // hviezdička je vytlačená vyššie, na účiarí stojí písmeno
    let sused = false; for (let y = y0; y <= y1 && !sused; y++) for (let e = 3; e <= s * (plus ? 0.55 : 0.8); e++) { const a = x0 - e, z2 = x1 + e; if ((a >= 0 && d[y * w + Math.round(a)] < PRAH) || (z2 < w && d[y * w + Math.round(z2)] < PRAH)) { sused = true; break; } } if (sused) continue; // písmeno v slove, hviezdička stojí sama
    von.push({ x: cx, y: cy, z: plus ? "+" : "*" }); for (const p of b) for (let e = -2; e <= 2; e++) for (let f = -2; f <= 2; f++) { const q = p + e * w + f; if (q >= 0 && q < d.length) d[q] = 255; } }
  return von;
}
/** Zmaže, čo nie je písmo: nožičky, taktové čiary, oblúčiky, podčiarknutia a kúsky osnovy. */
function ocisti(d, w, h, s, slohy) {
  const m = new Uint8Array(w * h), zas = []; for (let z = 0; z < m.length; z++) { if (m[z] || d[z] >= PRAH) continue; m[z] = 1; zas.push(z); const b = []; let x0 = w, x1 = 0, y0 = h, y1 = 0;
    while (zas.length) { const p = zas.pop(), x = p % w, y = (p - x) / w; b.push(p); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) { const X = x + f, Y = y + e; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (!m[q] && d[q] < PRAH) { m[q] = 1; zas.push(q); } } }
    const si = x1 - x0 + 1, vy = y1 - y0 + 1, tah = b.length / Math.hypot(si, vy); // v slohách sa mažú aj šikmé čiarky a oblúčiky pod slabikami a hrubé zvislé značky; písmo tam býva väčšie
    let rovna = false; if (slohy && si > s * 1.05 && si > vy * 1.4) { let sx = 0, sy = 0, xx = 0, xy = 0; for (const p of b) { const x = p % w, y = (p - x) / w; sx += x; sy += y; xx += x * x; xy += x * y; } const n = b.length, k = (n * xy - sx * sy) / (n * xx - sx * sx || 1), q = (sy - k * sx) / n; rovna = b.every((p) => { const x = p % w; return Math.abs((p - x) / w - k * x - q) < s * 0.36; }); } // rovná čiarka, písmeno je vyššie
    const vykricnik = slohy && si < s * 0.75 && vy > s * 1.2 && (() => { let n = 0; for (let y = y1 + Math.ceil(s * 0.12); y <= y1 + s * 0.75; y++) for (let x = x0; x <= x1; x++) n += y < h && d[y * w + x] < PRAH; return n > s * s * 0.03; })(); if (vykricnik) continue; // pod ťahom je bodka
    const dvojica = si > s * 1.7 && si < s * 4.6 && vy < s * 3.7; // „ky“ sa v tlači dotýka, nie je to nožička noty
    if (slohy && si > s * 7 && vy > s * 0.75) { const st = new Map(); for (const p of b) { const x = p % w; if (!st.has(x)) st.set(x, []); st.get(x).push((p - x) / w); } // dlhá linka sa dotkla písmena: zmaže sa len linka
      for (const [x, v] of st) { v.sort((p, q) => p - q); for (let i = 0; i < v.length;) { let j = i; while (j + 1 < v.length && v[j + 1] === v[j] + 1) j++; if (j - i + 1 <= s * 0.36) for (let y = v[i] - 1; y <= v[j] + 1; y++) if (y >= 0 && y < h) d[y * w + x] = 255; i = j + 1; } } continue; }
    if (rovna || vy > s * (slohy ? 4 : dvojica ? 3.7 : 2.7) || (vy > s * 1.9 && si < s * 0.35) || (si > s * 1.05 && vy < s * 0.75) || si > s * 7 || (slohy && (x0 <= 1 || (si > s * 1.05 && si > vy * 1.4 && tah < s * 0.36) || (vy > s * 1.5 && vy > si * 2.6 && b.length > si * vy * 0.8)))) for (const p of b) for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) { const q = p + e * w + f; if (q >= 0 && q < d.length) d[q] = 255; } }
}

/** Slabiky z jedného riadka textu: [{ t, x0, x1 }]. Rozdelené slovo má na konci slabiky spojovník. */
export function slabiky(slova, s = 0) {
  const von = []; let spoj = false; for (const w of slova) { let a = null; const uloz = (sp) => { if (a) von.push({ ...a, t: a.t + (sp ? "-" : "") }); else if (sp && von.length && !von.at(-1).t.endsWith("-")) von.at(-1).t += "-"; a = null; };
    for (const z of w.znaky) { if (s && a && /^[aikosuvz]$/i.test(a.t) && z === w.znaky[1] && z.x0 - a.x1 > s * 0.33 && /[\p{L}\p{N}]/u.test(z.text)) uloz(false); if (/^[-–—‐]+$/.test(z.text)) { uloz(true); continue; } if (a && /\p{Ll}$/u.test(a.t) && /^\p{Lu}/u.test(z.text)) uloz(false); if (a) { a.t += z.text; a.x1 = z.x1; } else a = { t: z.text, x0: z.x0, x1: z.x1 }; } uloz(false); }
  return von.filter((q) => /[\p{L}\p{N}]/u.test(q.t) || q.t.length > 1);
}
export const jeText = (slova) => { const t = slova.map((w) => w.text).join(" "), pism = (t.match(/\p{Ll}/gu) ?? []).length, istota = slova.reduce((a, w) => a + w.istota * w.text.length, 0) / slova.reduce((a, w) => a + w.text.length, 0); return pism >= 4 && pism > t.replace(/\s/g, "").length * 0.45 && istota > 45 && podielAkordov(slova) < 0.5 && !/^\W*man\W*$/i.test(t); };

/** Riadky textu -> slohy, každá na jednom riadku. Pokračovanie slohy sa pripojí k predošlému riadku. */
export function zlozSlohy(riadky) {
  const von = []; for (const r of riadky) { const w = r.filter((z, i) => !/^[_|lI!¦—–.:;,„“"'‚‘’-]+$/.test(z.text) && (/^\d{1,2}[.,]?$/.test(z.text) && r.indexOf(z) < 2 || !(z.istota < 40 && z.text.length < 3))), t = w.map((z) => z.text).join(" ").replace(/_+/g, " ").replace(/\s+/g, " ").replace(/^[1l\]]{1,2}[\]l]?\.(?= )/, "1.").replace(/^(\d{1,2}\.)H[rv]{2}i(?=\p{Ll})/u, "$1 Hvi").replace(/ Ť(?= |$)/g, " +").replace(/^[^\p{L}\d„]+(?=\d{1,2}[.,])/u, "").replace(/^S\.(?= )/, "5.").replace(/^(\d{1,2}) (?=\p{Lu})/u, "$1. ").replace(/^[Aa]\.(?= \p{Lu})/u, "4.").replace(/([,.])[l!|]+(?= |$)/g, "$1").replace(/(\p{Ll})[\]|](?= |$)/gu, "$1").replace(/(^| )J(?=zr)/g, "$1I").replace(/ \.(?=\p{L})/gu, " ").trim(); if (!w.length || !jeText(w)) continue; const nova = /^(\p{L}+: ?)?\d{1,2}\s?[.,]/u.test(t);
    if (nova || !von.length || / R\.$/.test(von.at(-1))) von.push(t.replace(/^(\d{1,2})\s?[.,]\s*/, "$1. ").replace(/([.!?“”"]) ?[.—– -]*R[A-Z]?R?\.?( \p{Ll})?$/u, "$1 — R.")); else von[von.length - 1] += (/\p{L}-$/u.test(von.at(-1)) ? "" : " ") + t; }
  return von;
}

/** Bodkočiarku číta Tesseract ako čiarku. Rozhodne bodka nad ňou v obraze. */
export function bodkociarka(p, o, z) {
  const g = z.symbols?.at(-1); if (!g || !/^[,:;]$/.test(g.text) || !z.text.endsWith(g.text) || z.text.length < 3) return z.text;
  const tma = (x, y) => x >= 0 && y >= 0 && x < p.w && y < p.h && p.d[y * p.w + x] < PRAH, dno = Math.round(z.bbox.y1 - o + p.s * 0.2), stlp = (x) => { for (let y = dno; y > dno - p.s * 2.4; y--) if (tma(x, y)) return true; return false; }, useky = []; let zac = null;
  let x1 = Math.round(z.bbox.x1 - o + 2); for (let i = 0; i < p.s * 0.8 && !stlp(x1); i++) x1--; let x0 = x1; while (x1 - x0 < p.s && stlp(x0 - 1)) x0--; if (x1 - x0 > p.s * 0.55) x0 = x1 - Math.round(p.s * 0.32); // písmeno siaha nad čiarku
  for (let y = dno; y > dno - p.s * 2.4; y--) { let t = 0; for (let x = x0; x <= x1; x++) t += tma(x, y); if (t && zac === null) zac = y; else if (!t && zac !== null) { useky.push([y + 1, zac]); zac = null; } }
  const casti = useky.filter(([a, b]) => b - a >= p.s * 0.06), [d1, d2] = casti, m = d2 ? d1[0] - d2[1] : 0, bodka = d2 ? d2[1] - d2[0] + 1 : 0, spodok = d1 ? d1[1] - d1[0] + 1 : 0, dve = m > p.s * 0.12 && m < p.s * 0.9 && bodka > p.s * 0.1 && bodka < p.s * 0.45;
  return !dve || g.text === ";" ? z.text : z.text.slice(0, -1) + (spodok > p.s * 0.58 || g.text === "," ? ";" : ":");
}
/** Riadky textu pri notách: slabiky s polohou na strane. */
export function riadkyPriNotach(data, p, o) { const nax = (v) => p.x0 + (v - o) / p.k; return (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((z) => z.lines)).map((l) => l.words.filter((z, i) => /\p{L}/u.test(z.text) || /^[-–—‐]+$/.test(z.text) || (i === 0 && /\d/.test(z.text)) || (i < 3 && /^\d{1,2}[.,]$/.test(z.text))).filter((z, i, v) => z.text.length > 1 || z.confidence >= 30 || /^\W$/.test(z.text) || /^[-–—‐]/.test(v[i + 1]?.text ?? "")).map((z) => ({ text: z.text, istota: z.confidence, y: (z.bbox.y0 + z.bbox.y1) / 2, znaky: z.symbols.map((g, gi) => ({ text: gi === z.symbols.length - 1 && bodkociarka(p, o, z).endsWith(";") ? ";" : g.text, x0: nax(g.bbox.x0), x1: nax(g.bbox.x1) })) }))).filter((l) => l.length && jeText(l)).map((l) => slabiky(l, p.s / p.k)); }
/** Prečíta pásy. Vráti ku každému riadky [[{ t, x0, x1 }]] v súradniciach strany. */
export async function precitajText(pasy, hlas = () => {}) {
  const LIB = new URL("./lib/tesseract/", import.meta.url).href, { default: T } = await import("./lib/tesseract/tesseract.esm.min.js");
  const w = await T.createWorker("slk", 1, { workerPath: LIB + "worker.min.js", corePath: LIB, langPath: LIB, workerBlobURL: false, cacheMethod: "none", gzip: true }), von = [];
  try {
    await w.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
    for (const [i, p] of pasy.entries()) {
      hlas(`Čítam text ${i + 1} / ${pasy.length}`); const o = 16, c = Object.assign(document.createElement("canvas"), { width: p.w + 2 * o, height: p.h + 2 * o }), x = c.getContext("2d"), q = x.createImageData(p.w, p.h); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); for (let a = 0; a < p.d.length; a++) { q.data[a * 4] = q.data[a * 4 + 1] = q.data[a * 4 + 2] = p.d[a]; q.data[a * 4 + 3] = 255; } x.putImageData(q, o, o);
      let ciernych = 0; for (const v of p.d) ciernych += v < PRAH; if (ciernych < p.s * p.s) { von.push([]); continue; }
      const { data } = await w.recognize(c, {}, { blocks: true, text: false }); if (p.kde !== "slohy") c.width = c.height = 0;
      if (p.kde === "slohy") { const stlpce = (r) => r.data.blocks.flatMap((b) => b.paragraphs.flatMap((z) => z.lines)); let r = stlpce({ data });
        // „5.“ uprostred riadka za medzerou: slohy sú vytlačené v stĺpcoch vedľa seba
        const zac = r.flatMap((l) => l.words.filter((z, i) => i > 1 && /^\d{1,2}\.[\p{L},;]*$/u.test(z.text) && z.bbox.x0 > c.width * 0.2 && z.bbox.x0 - l.words[i - 1].bbox.x1 > p.s * 0.3 && l.words.length - i > 2).map((z) => z.bbox.x0 - p.s * 0.8)).sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > c.width * 0.15);
        if (zac.length) r = [0, ...zac].flatMap((od, i) => r.map((l) => ({ bbox: l.bbox, words: l.words.filter((z) => z.bbox.x0 >= od && z.bbox.x0 < (zac[i] ?? 1e9)) })).filter((l) => l.words.length));
        const hv = p.hviezdy.map((q) => ({ z: q.z, x: q.x + o, y: q.y + o + p.s * 0.6 })), rr = r.map((l) => ({ l, y: (l.bbox.y0 + l.bbox.y1) / 2, w: l.words.map((z) => ({ text: bodkociarka(p, o, z), istota: z.confidence, x: z.bbox.x0 })) }));
        for (const q of hv) { const naj = rr.filter((l) => l.w.length).sort((a, b) => Math.abs(a.y - q.y) - Math.abs(b.y - q.y))[0]; if (!naj || Math.abs(naj.y - q.y) > p.s * 2) continue; const i = naj.w.findIndex((z) => z.x > q.x); naj.w.splice(i < 0 ? naj.w.length : i, 0, { text: q.z, istota: 95, x: q.x }); }
        c.width = c.height = 0; von.push(zlozSlohy(rr.map((l) => l.w))); continue; }
      von.push(riadkyPriNotach(data, p, o));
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
  if (p.kde === "nad" && riadky[0]) { const r = riadky[0], i = r.findIndex((q) => (q.x0 + q.x1) / 2 > ciele[0].x - medzera * 2.2), pred = r.slice(0, i).map((q) => q.t).join(""); if (i > 0 && i < 5 && /[:.]/.test(pred) | !/\d/.test(pred)) r.splice(0, i, { t: /\d/.test(pred) ? pred.replace(/^\D*(\d{1,2})\D*$/, "$1.") : "R.:", x0: r[0].x0, x1: r[i - 1].x1 }); }
  // podčiarknuté písmená rovnakého tvaru sa čítajú ako veľké
  for (const r of riadky) r.forEach((q, i) => { const pr = r[i - 1]?.t; if (pr && (pr.endsWith("-") || (!/[.!?:"“”„]$/.test(pr) && /^[OSVZŽUCWXPK]{1,3}-$/.test(q.t)))) q.t = q.t.toLowerCase(); });
  if (riadky.length > 1 && riadky.some((r) => /^\d\./.test(r[0]?.t))) riadky.forEach((r, v) => { if (r[0]) r[0].t = r[0].t.replace(/^(\d\.?|R\.)(?=\p{L}|$)/u, `${v + 1}. `).trim(); });
  riadky.forEach((r, v) => { let posl = 0; for (const q of r) { const s = (q.x0 + q.x1) / 2; let naj = 0; ciele.forEach((c, i) => { if (Math.abs(c.x - s) < Math.abs(ciele[naj].x - s)) naj = i; });
      if (Math.abs(ciele[naj].x - s) > Math.max(medzera * 1.5, (q.x1 - q.x0) * 0.55) && ciele[naj].x > s && naj > 0) naj--; naj = Math.max(naj, posl); posl = naj;
      const c = ciele[naj]; c.text ??= { os: p.os, r: [] }; while (c.text.r.length < v) c.text.r.push(""); const m = c.text.r[v] ?? ""; c.text.r[v] = m + (m && !m.endsWith("-") ? " " : "") + (m.endsWith("-") ? "" : "") + q.t; } });
  // „— R.“ na konci verša sa občas prečíta ako „RR.“ alebo „RAR.“
  for (const c of ciele.slice(-3)) if (c.text) c.text.r = c.text.r.map((t) => t.replace(/(^|[\s.!?“”"])[—–-]?\s?R[A-Z]?R\.?$/, "$1 — R.").replace(/\s+/g, " ").trim());
  // slabiky spojené pod jednou notou sa píšu bez spojovníka
  for (const c of ciele) if (c.text) c.text.r = c.text.r.map((t) => t.replace(/-(?=.)/g, "").replace(/(?<=\p{L}[aeiouyáéíóúý])x-$/u, "-").replace(/\s+/g, " ").trim()); // „e-“ sa občas prečíta ako „ex-“
}

/** Sloha vytlačená aj pod notami, aj medzi slohami: písmená sedia, interpunkcia sa vezme zo súvislého textu, tam sa číta spoľahlivejšie. */
export function opravInterpunkciu(slohy, sekcie) {
  const pis = (t) => t.toLowerCase().replace(/[^\p{L}]/gu, "");
  for (const s of sekcie) { const st = s.stlpce.filter((c) => c.text); for (let v = 0; v < Math.max(0, ...st.map((c) => c.text.r.length)); v++) { const cely = st.map((c) => pis(c.text.r[v] ?? "")).join("");
    const sl = cely.length > 12 && slohy.find((q) => pis(q.replace(/ ?—? ?R\.$/, "")) === cely); if (!sl) continue;
    const znak = new Map(); let n = 0; for (const w of sl.replace(/ ?—? ?R\.$/, "").split(" ")) { const d = pis(w).length; if (!d) continue; n += d; znak.set(n, w.match(/[^\p{L}\p{N}]*$/u)[0]); }
    n = 0; for (const c of st) if (c.text.r[v]) c.text.r[v] = c.text.r[v].split(" ").map((w) => { n += pis(w).length; return pis(w) && !w.endsWith("-") && znak.has(n) ? w.replace(/[^\p{L}\p{N}]*$/u, "") + znak.get(n) : w; }).join(" "); } }
}
/** Vynechá slohy, ktoré už celé sú pod notami. */
export function bezOpakovania(slohy, sekcie) {
  const pis = (t) => t.toLowerCase().replace(/[^\p{L}]/gu, ""), pod = []; for (const s of sekcie) for (const c of s.stlpce) (c.text?.r ?? []).forEach((t, i) => (pod[i] = (pod[i] ?? "") + pis(t)));
  return slohy.filter((t) => { const x = pis(t.replace(/ ?—? ?R\.$/, "")); return x.length < 24 || !pod.some((p) => { const i = p.indexOf(x.slice(0, 9)); return i >= 0 && p.indexOf(x.slice(-7), i) - i < x.length * 1.2 && p.indexOf(x.slice(-7), i) > 0; }); });
}
