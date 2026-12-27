// Strana so žalmom: ktoré osnovy sú hlavné, ktorá je len ukážka bokom, a kusy textu mimo nôt a veršov (nadpis, číslo žalmu, zdroj, aleluja, man.).
const PRAH = 145, sir = (q) => q.x1 - q.x0;
/** Hlavné osnovy sú široké, malá ukážka („...Siona, aby“) stojí vľavo mimo nich. */
export function hlavneOsnovy(osnovy) {
  const max = Math.max(...osnovy.map(sir)); return osnovy.filter((q) => sir(q) > max * 0.42 || !osnovy.some((r) => sir(r) > max * 0.6 && Math.min(q.x1, r.x1) - Math.max(q.x0, r.x0) < sir(q) * 0.5));
}
function vyrez(o, x0, y0, x1, y1, s) {
  x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); x1 = Math.min(o.w - 1, Math.round(x1)); y1 = Math.min(o.h - 1, Math.round(y1)); const k = Math.min(3, Math.max(1, 24 / s)), w = Math.max(1, Math.round((x1 - x0) * k)), h = Math.max(1, Math.round((y1 - y0) * k)), d = new Uint8Array(w * h);
  for (let Y = 0; Y < h; Y++) for (let X = 0; X < w; X++) { const x = x0 + X / k, y = y0 + Y / k, xi = Math.min(o.w - 2, Math.floor(x)), yi = Math.min(o.h - 2, Math.floor(y)), tx = x - xi, ty = y - yi, p = yi * o.w + xi; d[Y * w + X] = (o.d[p] * (1 - tx) + o.d[p + 1] * tx) * (1 - ty) + (o.d[p + o.w] * (1 - tx) + o.d[p + o.w + 1] * tx) * ty; }
  return { w, h, d, s: s * k, x: x0, y: y0, W: x1 - x0, H: y1 - y0 };
}
/** Bloky textu vľavo od nôt. Vráti [{ w, h, d, x, y, W, H, hore }] v súradniciach strany a kúsky „man.“ */
export function kusyStrany(o, skupiny, hlavne) {
  if (!hlavne.length) return []; const s = hlavne[0].s, sust = skupiny.map((g) => g.flat()), hl = sust.filter((g) => hlavne.includes(g[0])), refren = hl[0][0], podRefrenom = hl.filter((g) => g[0].y(g[0].x0)[0] > hl[0].at(-1).y(refren.x0)[4]), napev = (podRefrenom[0] ?? hl[0])[0], L = Math.min(...podRefrenom.map((g) => g[0].x0), refren.x0), zlom = napev.y(napev.x0)[0] - s * 8, von = [];
  const boky = sust.filter((g) => !hlavne.includes(g[0])).map((g) => ({ x0: g[0].x0 - s * 3.2, x1: g[0].x1 + s * 2, y0: g[0].y(g[0].x0)[0] - s * 7, y1: g.at(-1).y(g[0].x0)[4] + s * 2.5 }));
  const spodok = hl.at(-1).at(-1).y(L)[4] + s * 5, hranica = (y) => y > spodok ? L + s * 4.9 : (hl.length > 1 && y < zlom ? refren.x0 : L) - s * 2.4;
  // malé čierne škvrny (písmená) naľavo od nôt
  const { w, h, d } = o, m = new Uint8Array(w * h), zn = []; const X1 = Math.min(w, Math.round(Math.max(refren.x0, L + s * 30))), vpravo = [];
  for (let y0 = 2; y0 < h - 2; y0++) for (let x0 = 2; x0 < X1; x0++) { const z = y0 * w + x0; if (m[z] || d[z] >= PRAH) continue; m[z] = 1; const zas = [z]; let n = 0, a = w, b = 0, c = h, e = 0, vela = false;
    while (zas.length) { const p = zas.pop(), x = p % w, y = (p - x) / w; n++; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y); if (x < 2 || y < 2 || x > w - 3 || y > h - 3) vela = true; for (const q of [p - 1, p + 1, p - w, p + w, p - w - 1, p - w + 1, p + w - 1, p + w + 1]) if (q >= 0 && q < m.length && !m[q] && d[q] < PRAH) { m[q] = 1; zas.push(q); } }
    const W = b - a + 1, H = e - c + 1; if (vela || W > s * (H > s * 1.2 && H < s * 4 ? 12 : 5) || H > s * 5 || Math.max(W, H) < s * 0.22 || n > s * s * 9) continue; if (b > hranica((c + e) / 2) && (c + e) / 2 > spodok) { vpravo.push({ a, b, c, e }); continue; } if (b > hranica((c + e) / 2) || boky.some((q) => b > q.x0 && a < q.x1 && e > q.y0 && c < q.y1)) continue; zn.push({ a, b, c, e }); }
  const sk = zn.map((_, i) => i), koren = (i) => { while (sk[i] !== i) i = sk[i] = sk[sk[i]]; return i; }, M = s * 1.7; zn.sort((p, q) => p.a - q.a);
  for (let i = 0; i < zn.length; i++) for (let j = i + 1; j < zn.length && zn[j].a - M <= zn[i].b + s * 5; j++) if (zn[j].a - M <= zn[i].b && zn[j].c - M <= zn[i].e && zn[i].c - M <= zn[j].e) sk[koren(j)] = koren(i);
  const bl = new Map(); zn.forEach((q, i) => { const k = koren(i), b = bl.get(k); if (b) { b.a = Math.min(b.a, q.a); b.b = Math.max(b.b, q.b); b.c = Math.min(b.c, q.c); b.e = Math.max(b.e, q.e); b.n++; } else bl.set(k, { ...q, n: 1 }); });
  // bloky, ktoré sa prekrývajú, patria k sebe; škvrny z okraja fotky sú sivé, písmo je čierne
  const B = [...bl.values()]; for (let zm = true; zm;) { zm = false; for (let i = 0; i < B.length && !zm; i++) for (let j = i + 1; j < B.length; j++) { const p = B[i], q = B[j]; if (p.a <= q.b + s && q.a <= p.b + s && p.c <= q.e && q.c <= p.e) { p.a = Math.min(p.a, q.a); p.b = Math.max(p.b, q.b); p.c = Math.min(p.c, q.c); p.e = Math.max(p.e, q.e); p.n += q.n; B.splice(j, 1); zm = true; break; } } }
  // odkaz pod notami môže byť dlhší: pokračuje písmenami v tom istom riadku
  vpravo.sort((p, q) => p.a - q.a); for (const b of B) if (b.c > spodok && b.e - b.c < s * 6 && b.n >= 4) for (const q of vpravo) if (q.a > b.b - s && q.a - b.b < s * 2 && (q.c + q.e) / 2 > b.c - s * 0.6 && (q.c + q.e) / 2 < b.e + s * 0.6) { b.b = Math.max(b.b, q.b); b.c = Math.min(b.c, q.c); b.e = Math.max(b.e, q.e); b.n++; }
  // slová nadpisu bývajú ďaleko od seba: čo stojí v jednom riadku alebo tesne pod sebou, je jeden nadpis
  const spoj = (p, q) => { p.a = Math.min(p.a, q.a); p.b = Math.max(p.b, q.b); p.c = Math.min(p.c, q.c); p.e = Math.max(p.e, q.e); p.n += q.n; };
  const susedia = (p, q) => { const vx = Math.max(p.a, q.a) - Math.min(p.b, q.b), vy = Math.max(p.c, q.c) - Math.min(p.e, q.e), nizky = Math.min(p.e - p.c, q.e - q.c) + 1; return (vx < s * 5.5 && -vy > nizky * 0.5) || (vx < 0 && vy < s * 2.4); };
  const nadpis = (b) => b.c < zlom && b.e - b.c < (b.b - b.a) * 3 + s * 2; for (let zm = true; zm;) { zm = false; for (let i = 0; i < B.length && !zm; i++) for (let j = i + 1; j < B.length; j++) if (nadpis(B[i]) && nadpis(B[j]) && susedia(B[i], B[j])) { spoj(B[i], B[j]); B.splice(j, 1); zm = true; break; } }
  const pismo = (b) => { let cierne = 0, sede = 0, biele = 0; for (let y = b.c; y <= b.e; y++) for (let x = b.a; x <= b.b; x++) { const v = d[y * w + x]; if (v < 90) cierne++; else if (v < 215) sede++; else biele++; } return cierne > sede * 0.55 && biele > (cierne + sede) * 1.2; };
  for (const b of B.filter((q) => q.n >= 3 && pismo(q)).sort((p, q) => q.n - p.n).slice(0, 12)) von.push({ druh: "blok", hore: b.c < zlom, ...vyrez(o, b.a - s, b.c - s, b.b + s, b.e + s, s) });
  for (const g of hl.slice(1)) { const q = g.at(-1), y = q.y(q.x0)[4]; von.push({ druh: "man", ...vyrez(o, q.x0 - s, y + s * 0.8, q.x0 + s * 24, y + s * 4.6, s) }); }
  return von.sort((a, b) => a.y - b.y);
}
