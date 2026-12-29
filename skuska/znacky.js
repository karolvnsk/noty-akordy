// Úprava výrezu pred čítaním: značky, ktoré model nepozná.
// ‖o‖ a |●| (recitačné noty žalmov) sa zmenia na obyčajné noty a zapamätajú sa, z (♮) sa zmažú zátvorky.
const PRAH = 140;

/** v = výsledok z vystrihni(). Zmení v.obraz a vráti { recitacne: [{ x, y, plna }], zatvorky }. */
export function upravZnacky(v) {
  const { w, h, d } = v.obraz, s = v.s, ciary = v.ciary.flatMap((y) => [0, 1, 2, 3, 4].map((k) => y + k * s)), T = Math.max(1, Math.round(s * 0.14));
  const tma = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[y * w + x] < PRAH, naCiare = (y) => ciary.some((c) => Math.abs(y - c) <= T);
  // --- zvislé čiarky primeranej výšky
  const behy = []; for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) if (tma(x, y)) { let k = y, diera = 0; while (k < h && (tma(x, k) || diera++ < 1)) k++; let y1 = k - 1; while (!tma(x, y1)) y1--; const dl = y1 - y + 1; if (dl >= s * 0.95 && dl <= s * 2.7) behy.push({ x, y0: y, y1 }); y = k; }
  const ciarky = []; for (const b of behy) { const p = ciarky.find((c) => c.x1 >= b.x - 1 && c.x1 < b.x + 1 && Math.abs(c.y0 - b.y0) < s * 0.45 && Math.abs(c.y1 - b.y1) < s * 0.45); if (p) p.x1 = b.x; else ciarky.push({ x0: b.x, x1: b.x, y0: b.y0, y1: b.y1 }); }
  const uzke = ciarky.filter((c) => c.x1 - c.x0 + 1 <= Math.max(3, s * 0.42)), stred = (c) => (c.x0 + c.x1) / 2, rovn = (a, b, t = 0.4) => Math.abs(a.y0 - b.y0) < s * t && Math.abs(a.y1 - b.y1) < s * t;
  const hustota = (x0, x1, y0, y1) => { let n = 0, c = 0; for (let y = Math.round(y0); y <= y1; y++) for (let x = Math.round(x0); x <= x1; x++) { c++; n += tma(x, y); } return c ? n / c : 0; };
  // z vonkajšej strany čiarky smú byť len čiary osnovy
  const volno = (c, k) => { let n = 0, z = 0; for (let y = c.y0; y <= c.y1; y++) { if (naCiare(y)) continue; z++; const x = k < 0 ? c.x0 - 2 : c.x1 + 2; n += tma(x, y) || tma(x + k, y); } return n <= z * 0.15; };
  const recitacne = [], zmaz = [];
  // dvojité čiarky z oboch strán: ‖o‖
  for (const a of uzke) { if (a.hotova || a.y1 - a.y0 < s * 1.4 || !volno(a, -1)) continue; const a2 = uzke.find((c) => stred(c) - stred(a) > s * 0.2 && stred(c) - stred(a) < s * 0.75 && rovn(a, c)); if (!a2) continue;
    for (const b of uzke) { const r = stred(b) - stred(a); if (r < s * 2.5 || r > s * 3.9 || !rovn(a, b, 0.3) || !volno(b, 1)) continue; const b2 = uzke.find((c) => stred(b) - stred(c) > s * 0.2 && stred(b) - stred(c) < s * 0.75 && rovn(b, c)); if (!b2 && hustota(b.x0 - s * 0.75, b.x0 - 1, b.y0, b.y1) < 0.3) continue;
      const q = hustota(a2.x1 + 1, (b2 ?? b).x0 - 1, a.y0, a.y1); if (q < 0.18) continue; recitacne.push({ x: (stred(a) + stred(b)) / 2, y: (a.y0 + a.y1) / 2, y0: a.y0, y1: a.y1, plna: false }); for (const c of [a, a2, b, b2]) if (c) { c.hotova = true; zmaz.push(c); } break; } }
  // jedna čiarka z každej strany plnej hlavičky: |●|
  for (const a of uzke) { if (a.hotova || a.y1 - a.y0 > s * 1.6 || !volno(a, -1)) continue; const b = uzke.find((c) => !c.hotova && c !== a && stred(c) - stred(a) > s * 1.35 && stred(c) - stred(a) < s * 2.35 && rovn(a, c, 0.35) && volno(c, 1)); if (!b) continue;
    const m = (stred(a) + stred(b)) / 2, y = (a.y0 + a.y1) / 2; if (hustota(m - s * 0.35, m + s * 0.35, y - s * 0.28, y + s * 0.28) < 0.85) continue;
    recitacne.push({ x: m, y, y0: a.y0, y1: a.y1, plna: true }); a.hotova = b.hotova = true; zmaz.push(a, b); }
  for (const c of zmaz) for (let y = c.y0; y <= c.y1; y++) { if (naCiare(y)) continue; const m = recitacne.reduce((q, r) => Math.abs(r.x - stred(c)) < Math.abs(q.x - stred(c)) ? r : q), k = stred(c) < m.x ? 1 : -1;
    for (let x = c.x0 - 1; x <= c.x1 + 1; x++) { // čo pokračuje do hlavičky, ostane
      const dnu = k > 0 ? c.x1 + 2 : c.x0 - 2; if (tma(dnu, y) && tma(dnu + k, y)) continue; d[y * w + x] = 255; } }
  // --- zátvorky okolo posuvky: súvislé oblúky bez čiar osnovy
  const m = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (tma(x, y)) { let ok = 1; if (naCiare(y)) { let a = y, b = y; while (tma(x, a - 1)) a--; while (tma(x, b + 1)) b++; if (b - a + 1 <= T * 2 + 1) ok = 0; } m[y * w + x] = ok; }
  const obluky = [], zas = []; for (let z = 0; z < m.length; z++) if (m[z] === 1) { m[z] = 2; zas.push(z); const b = []; while (zas.length) { const p = zas.pop(); b.push(p); const px = p % w, py = (p - px) / w; for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) { const X = px + f, Y = py + e * 1; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (m[q] === 1) { m[q] = 2; zas.push(q); } } }
    let x0 = w, x1 = 0, y0 = h, y1 = 0; for (const p of b) { const px = p % w, py = (p / w) | 0; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
    const vy = y1 - y0 + 1, si = x1 - x0 + 1; if (vy < s * 1.5 || vy > s * 2.9 || si < s * 0.25 || si > s * 1 || b.length > vy * s * 0.4) continue;
    const t = [[0, 0], [0, 0], [0, 0]]; for (const p of b) { const k = Math.min(2, Math.floor((((p / w) | 0) - y0) / vy * 3)); t[k][0] += p % w; t[k][1]++; } if (t.some((q) => !q[1])) continue; const [q0, q1, q2] = t.map((q) => q[0] / q[1]), o = (q0 + q2) / 2 - q1; if (Math.abs(q0 - q2) > s * 0.3) continue;
    if (Math.abs(o) > s * 0.07) obluky.push({ x0, x1, y0, y1, b, lava: o > 0 }); }
  let zatvorky = 0; const zatvorkyXY = []; for (const a of obluky) if (a.lava) { const b = obluky.find((c) => !c.lava && c.x0 - a.x1 > s * 0.3 && c.x0 - a.x1 < s * 1.9 && Math.abs(c.y0 - a.y0) < s * 0.6); if (!b) continue; zatvorky++; zatvorkyXY.push({ x: (a.x0 + b.x1) / 2, y: (a.y0 + a.y1) / 2 }); for (const c of [a, b]) for (const p of c.b) { if (naCiare((p / w) | 0)) continue; for (const e of [-1, 0, 1]) d[p + e] = 255; } }
  recitacne.sort((a, b) => a.x - b.x); return { recitacne, zatvorky, zatvorkyXY };
}
