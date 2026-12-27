// Vyrovnanie riadkov textu: pri naklonenej alebo ohnutej strane riadky pod notami stúpajú či klesajú, a to nižšie na strane viac.
/** Súvislé čierne škvrny výrezu: [{ b, x0, x1, y0, y1 }]. Veľké plochy (tmavý okraj fotky) sa vynechajú. */
export function skvrny(d, w, h, PRAH = 150, NAJ = 0.02) {
  const m = new Uint8Array(w * h), zas = [], K = []; for (let z = 0; z < m.length; z++) { if (m[z] || d[z] >= PRAH) continue; m[z] = 1; zas.push(z); const b = []; let x0 = w, x1 = 0, y0 = h, y1 = 0;
    while (zas.length) { const p = zas.pop(), x = p % w, y = (p - x) / w; b.push(p); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) { const X = x + f, Y = y + e; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (!m[q] && d[q] < PRAH) { m[q] = 1; zas.push(q); } } }
    if (b.length < w * h * NAJ) K.push({ b, x0, x1, y0, y1 }); }
  return K;
}
const pismeno = (s) => (k) => k.y1 - k.y0 > s * 0.95 && k.y1 - k.y0 < s * 2.9 && k.x1 - k.x0 < s * 3 && k.x1 - k.x0 > s * 0.25;
/** Spodky písmen vo výreze: podľa nich sa pozná, ako riadky bežia. */
export const spodkyPismen = (d, w, h, s) => { const k = skvrny(d, w, h).filter(pismeno(s)); return [k.map((q) => (q.x0 + q.x1) / 2), k.map((q) => q.y1)]; };
/** Body na účiariach (xs, ys) vo výreze w × h, s = medzera osnovy. Vráti posun(x, y): o koľko nižšie leží bod oproti rovnému riadku. */
export function sklonRiadkov(xs, ys, w, h, s) {
  const n = xs.length, nula = () => 0; if (n < 40) return nula; const U = xs.map((x) => x / w * 2 - 1), V = ys;
  const B = s * 0.16, R = Math.ceil(h / B) + 80, hist = new Float32Array(R), pos = (p, u, v) => s * u * (p[0] + p[1] * u + v * (p[2] + p[3] * u) + p[4] * u * u + p[5] * v * v);
  // čím sú riadky rovnejšie, tým ostrejšie sú vrcholy súčtu po riadkoch
  const skore = (p) => { hist.fill(0); for (let i = 0; i < n; i++) { const r = (V[i] - pos(p, U[i], V[i] / h)) / B + 40, a = Math.floor(r), t = r - a; if (a >= 1 && a + 2 < R) { hist[a - 1] += (1 - t) / 2; hist[a] += 1 - t / 2; hist[a + 1] += (1 + t) / 2; hist[a + 2] += t / 2; } } let q = 0; for (const x of hist) q += x * x; for (const x of p) q *= 1 - Math.abs(x) * 0.004; return q; };
  const zac = []; for (let a = -3; a <= 3; a += 0.4) for (let b = -4; b <= 4; b += 0.5) { const p = [a, 0, b, 0, 0, 0]; zac.push({ p, q: skore(p) }); } zac.sort((a, b) => b.q - a.q); const s0 = skore([0, 0, 0, 0, 0, 0]); let naj = null;
  for (const z of [...zac.slice(0, 6), { p: [0, 0, 0, 0, 0, 0], q: s0 }]) { let { p, q } = z; for (const d of [0.6, 0.3, 0.15, 0.07]) for (let zm = true, k = 0; zm && k < 15; k++) { zm = false; for (let j = 0; j < 6; j++) for (const e of [d, -d]) { const r = [...p]; r[j] += e; if (Math.abs(r[j]) > 6) continue; const c = skore(r); if (c > q) { q = c; p = r; zm = true; } } } if (!naj || q > naj.q) naj = { p, q }; }
  return naj.q < s0 * 1.02 ? nula : (x, y) => pos(naj.p, x / w * 2 - 1, y / h);
}
/** Prekreslí výrez tak, aby riadky boli vodorovné. */
export function vyrovnajRiadky(d, w, h, posun) {
  const von = new Uint8Array(w * h).fill(255); for (let X = 0; X < w; X++) for (let Y = 0; Y < h; Y++) { const y = Y + posun(X, Y), a = Math.floor(y); if (a < 0 || a + 1 >= h) continue; const t = y - a; von[Y * w + X] = d[a * w + X] * (1 - t) + d[(a + 1) * w + X] * t; }
  return von;
}
/** Účiaria riadkov vyrovnaného výrezu: písmená na nich stoja, preto má veľa škvŕn spodok v jednej výške. */
export function uciariaRiadkov(d, w, h, s, K = skvrny(d, w, h)) {
  const H = new Float32Array(h + 1); for (const k of K.filter(pismeno(s))) H[k.y1]++;
  const okolo = Math.max(1, Math.round(s * 0.14)), S = H.map((_, y) => { let q = 0; for (let e = -okolo; e <= okolo; e++) q += H[y + e] ?? 0; return q; }), poradie = [...S.keys()].filter((y) => S[y] >= 9).sort((a, b) => S[b] - S[a]), U = [];
  for (const y of poradie) if (!U.some((q) => Math.abs(q - y) < s * 1.9)) U.push(y); return U.sort((a, b) => a - b);
}
/** Vo vyrovnanom výreze zmaže čiarky a oblúčiky pod riadkami, aby si ich čítanie nemýlilo s písmenami. Vráti účiaria riadkov. */
export function zmazPodciarknutia(d, w, h, s, PRAH = 150) {
  const K = skvrny(d, w, h, PRAH), U = uciariaRiadkov(d, w, h, s, K);
  for (const k of K) { const si = k.x1 - k.x0 + 1, vy = k.y1 - k.y0 + 1; if (vy > s * 1.7 || (vy > s * 1.05 && si < s * 1.9) || (si < s * 0.9 && vy > s * 0.45)) continue; const u = U.findLast((q) => k.y0 >= q + s * (si < s * 0.9 ? 0.12 : -0.12)); if (u === undefined || k.y0 > u + s * 1.9 || U.some((q) => q > u && Math.abs(k.y1 - q) < s * 0.3)) continue; // to, čo stojí na ďalšom účiarí, je písmeno
    if (U.some((q) => q > u && k.y0 > q - s * 2.9) && si < s * 1.2) continue; // dĺžeň alebo mäkčeň nad ďalším riadkom
    for (const p of k.b) for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) { const q = p + e * w + f; if (q >= 0 && q < d.length) d[q] = 255; } }
  return U;
}
