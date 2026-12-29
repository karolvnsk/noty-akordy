// Rukou písané akordy: rozdelenie na znaky, porovnanie tvarov a pamäť písma používateľa.
import { tvary, vyrez } from "./obraz.js";
const N = 28, SIROKY = 1.35;

/** Znaky na plátne s perom: { x0, y0, x1, y1, tvar }. Blízke časti patria k jednému akordu. */
export function znakyPera(platno) {
  const z = tvary(platno, 190).zoznam.filter((k) => k.n > 12).map((k) => ({ ...k })), v = [...z].map((k) => k.y1 - k.y0).sort((a, b) => a - b)[Math.floor(z.length / 2)] ?? 0;
  const vv = z.map((k) => k.y1 - k.y0).sort((a, b) => a - b)[Math.floor(z.length * 0.75)] ?? 0; // výška bežného písmena bez bodiek
  for (let zmena = true; zmena;) { zmena = false;
    for (let i = 0; i < z.length && !zmena; i++) for (let j = i + 1; j < z.length; j++) { const a = z[i], b = z[j], dx = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1), dy = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1);
      if (dx < v * 0.4 && dy < -Math.min(a.y1 - a.y0, b.y1 - b.y0) * 0.3 || dx < 0 && dy < v * 0.2 && !(a.y1 - a.y0 > vv * 0.6 && b.y1 - b.y0 > vv * 0.6 && dy > -vv * 0.3) || dx < -Math.min(a.x1 - a.x0, b.x1 - b.x0) * 0.5 && dy < vv * 0.35 && Math.max(a.y1, b.y1) - Math.min(a.y0, b.y0) < vv * 1.4) { z[i] = { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), n: a.n + b.n }; z.splice(j, 1); zmena = true; break; } } }
  return z.filter((k) => k.y1 - k.y0 > v * 0.45).map((k) => ({ ...k, tvar: celyTvar(platno, k) }));
}

// Pri dlhšom akorde (F#m, C#m) rozhoduje prvé písmeno, preto sa zapamätá aj zvlášť.
function celyTvar(platno, k) {
  const t = tvar(platno, k), w = k.x1 - k.x0 + 1, h = k.y1 - k.y0 + 1; if (w > h * SIROKY) t.z = tvar(platno, { ...k, x1: Math.round(k.x0 + h * 0.62) }).a; return t;
}

// Zmenšený rozmazaný obrázok znaku, nezávislý od veľkosti a hrúbky pera
function tvar(platno, k) {
  const w = k.x1 - k.x0 + 1, h = k.y1 - k.y0 + 1, m = Math.max(w, h), q = vyrez(platno, k.x0, k.y0, w, h, 60 / m, 6), c = document.createElement("canvas"); c.width = c.height = N; const x = c.getContext("2d", { willReadFrequently: true });
  x.fillStyle = "#fff"; x.fillRect(0, 0, N, N); x.imageSmoothingQuality = "high"; const s = (N - 4) / 72; x.drawImage(q, (N - q.width * s) / 2, (N - q.height * s) / 2, q.width * s, q.height * s);
  const d = x.getImageData(0, 0, N, N).data; let a = Float32Array.from({ length: N * N }, (_, i) => Math.min(1, (255 - d[i * 4]) / 110)); a = rozmaz(rozmaz(a)); q.width = c.width = 0;
  const l = Math.hypot(...a) || 1; return { p: w / h, a: Array.from(a, (e) => Math.round(e / l * 1000)) };
}
const rozmaz = (a) => { const b = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, v = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (y + j >= 0 && y + j < N && x + i >= 0 && x + i < N) { const g = (i ? 1 : 2) * (j ? 1 : 2); s += g * a[(y + j) * N + x + i]; v += g; } b[y * N + x] = s / v; } return b; };

/** Rozdiel dvoch tvarov: 0 = rovnaké, 1 = nič spoločné. Malý posun sa toleruje. */
export function rozdiel(t, u) {
  const cele = 1 - zhoda(t.a, u.a) + 0.12 * Math.abs(Math.log(t.p / u.p));
  return t.z && u.z ? Math.max(cele, (1 - zhoda(t.z, u.z)) * 0.8) : cele;
}
function zhoda(a, b) {
  let naj = 0; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { let s = 0; for (let y = Math.max(0, -j); y < Math.min(N, N - j); y++) for (let x = Math.max(0, -i); x < Math.min(N, N - i); x++) s += a[y * N + x] * b[(y + j) * N + x + i]; if (s > naj) naj = s; }
  return naj / 1e6;
}

export const PRAH = 0.13; // pod touto hranicou ide o ten istý akord
export const najblizsi = (t, vzory) => { let naj = null; for (const v of vzory) { if (t.z && !v.tvar.z && v.tvar.p > SIROKY * 1.1) continue; const r = rozdiel(t, v.tvar); if (!naj || r < naj.r) naj = { r, text: v.text }; } return naj; };

/** Neznáme znaky rozdelí do skupín rovnakých tvarov, najväčšia skupina je prvá. */
export function skupiny(znaky) {
  const s = []; for (const k of znaky) { const k1 = s.filter((q) => q.some((e) => rozdiel(e.tvar, k.tvar) < 0.11)); const nova = [k, ...k1.flat()]; for (const q of k1) s.splice(s.indexOf(q), 1); s.push(nova); }
  return s.flatMap(rozdel).sort((a, b) => b.length - a.length);
}

// Podobné písmená (C a G) môže do jednej skupiny spojiť jediný nevydarený tvar. Ak sú v nej dve veľké, od seba vzdialené časti, rozdelí sa.
function rozdel(sk) {
  if (sk.length < 10) return [sk]; const r = sk.map((a) => sk.map((b) => rozdiel(a.tvar, b.tvar))), pr = (a, b) => { let n = 0, c = 0; for (const i of a) for (const j of b) if (i !== j) { n += (r[i][j] + r[j][i]) / 2; c++; } return c ? n / c : 0; };
  let v = sk.map((_, i) => [i]), vysl = null; // platí posledné vyhovujúce rozdelenie, vtedy sú časti úplné
  while (v.length > 1) { let naj = null; for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) { const e = pr(v[i], v[j]); if (!naj || e < naj.e) naj = { i, j, e }; }
    if (v.length <= 5) { const [a, b] = [...v].sort((x, y) => y.length - x.length), m = pr(a, b); if (b.length >= 5 && m > 0.17 && m > (pr(a, a) + pr(b, b)) / 2 * 1.6) { const A = new Set(a), von = [[], []]; sk.forEach((k, i) => von[A.has(i) || !b.includes(i) && pr([i], a) < pr([i], b) ? 0 : 1].push(k)); vysl = von; } }
    v[naj.i] = [...v[naj.i], ...v[naj.j]]; v.splice(naj.j, 1); }
  return vysl ?? [sk];
}

/** Pridá do pamäte nové ukážky akordu, ale len také, ktoré sa od známych líšia. */
export function nauc(vzory, text, tvary) {
  for (const t of tvary) { for (let i = vzory.length - 1; i >= 0; i--) if (vzory[i].text !== text && rozdiel(t, vzory[i].tvar) < 0.05) vzory.splice(i, 1); // oprava staršieho omylu
    const rovnake = vzory.filter((v) => v.text === text); if (rovnake.some((v) => rozdiel(t, v.tvar) < 0.05)) continue; if (rovnake.length >= 30) vzory.splice(vzory.indexOf(rovnake[0]), 1); vzory.push({ text, tvar: t }); }
  return vzory;
}
