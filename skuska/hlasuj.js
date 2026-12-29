// Ten istý riadok prečítaný viackrát z mierne upravených kópií: čo sa nezhoduje, rozhodne väčšina.
import { podozrive, takty } from "./partitura.js";
/** Kópie výrezu: pôvodný, trochu zmenšený a posunutý. Model na každom robí iné chyby. */
export function kopie(o) {
  const uprav = (k, dx, dy) => { const r = new Uint8Array(o.d.length).fill(255), cy = o.h / 2; for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) { const X = (x - dx) / k, Y = (y - cy - dy) / k + cy, a = Math.floor(X), b = Math.floor(Y); if (a < 0 || b < 0 || a >= o.w - 1 || b >= o.h - 1) continue; const t = X - a, u = Y - b, p = b * o.w + a; r[y * o.w + x] = (o.d[p] * (1 - t) + o.d[p + 1] * t) * (1 - u) + (o.d[p + o.w] * (1 - t) + o.d[p + o.w + 1] * t) * u; } return r; };
  return [o.d, uprav(0.93, 0, 0), uprav(1, 9, 6)];
}
/** Spojí čítania jedného riadka do jedného výsledku. zluc = funkcia zo zluc.js. */
export function spojCitania(zluc, v, zn, citania) {
  const prvy = zluc(v, zn, citania[0], citania.slice(1)); if (prvy.bezNoziciek && prvy.kluc.length === 2) return prvy; // žalm s doprovodom hlasy počíta už vnútri
  return hlasuj([prvy, ...citania.slice(1).map((q, i) => zluc(v, zn, q, citania.filter((_, j) => j !== i + 1)))]);
}

const kluc = (q) => q.pomlcka ? `p${q.os}` : `${q.os}|${q.vyska}`, druh = (c) => c.noty ? "n" : c.ciara ? "c" : "t";
const podobne = (a, b) => { if (druh(a) !== druh(b)) return -1; if (!a.noty) return 0.6; const z = [...b.noty]; let k = 0; for (const q of a.noty) { let i = z.findIndex((r) => kluc(r) === kluc(q) && r.dlzka === q.dlzka && r.lift === q.lift), v = 1; if (i < 0) { i = z.findIndex((r) => kluc(r) === kluc(q)); v = 0.7; } if (i >= 0) { k += v; z.splice(i, 1); } } if (!k && a.x != null && b.x != null && Math.abs(a.x - b.x) < 6) k = 0.2; return k ? k - 0.1 * (a.noty.length + b.noty.length - 2 * k) : -0.5; };
/** Zarovná stĺpce B k stĺpcom A. Vráti { par: index v A -> stĺpec B, navyse: [[pozícia v A, stĺpec]], skore }. */
function zarovnaj(A, B) {
  const n = A.length, m = B.length, T = Array.from({ length: n + 1 }, () => new Float32Array(m + 1)), Z = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) { const p = podobne(A[i - 1], B[j - 1]); let b = T[i - 1][j], k = 2; if (T[i][j - 1] > b) { b = T[i][j - 1]; k = 3; } if (p > -0.4 && T[i - 1][j - 1] + p >= b) { b = T[i - 1][j - 1] + p; k = 1; } T[i][j] = b; Z[i][j] = k; }
  const par = new Map(), navyse = []; let i = n, j = m; while (i || j) { const k = !i ? 3 : !j ? 2 : Z[i][j]; if (k === 1) par.set(--i, B[--j]); else if (k === 2) i--; else navyse.unshift([i, B[--j]]); }
  return { par, navyse, skore: T[n][m] };
}
const vaha = (r) => r.stlpce.reduce((a, c) => a + (c.noty?.length ?? 0.6), 0);
const zhoda = (a, b) => 2 * zarovnaj(a.stlpce, b.stlpce).skore / Math.max(1, vaha(a) + vaha(b));

const vacsina = (v, prvy) => { const p = new Map(); for (const x of v) p.set(x, (p.get(x) ?? 0) + 1); let naj = prvy; for (const [x, n] of p) if (n > (p.get(naj) ?? 0)) naj = x; return { x: naj, n: p.get(naj) ?? 0 }; };
/** Z viacerých výsledkov zluc() urobí jeden. */
export function hlasuj(v) {
  if (v.length === 1) return v[0]; const N = v.length;
  const sucet = v.map((a) => v.reduce((s, b) => s + (a === b ? 0 : zhoda(a, b)), 0)), zi = sucet.indexOf(Math.max(...sucet)), Z = v[zi], ost = v.filter((_, i) => i !== zi).map((r) => zarovnaj(Z.stlpce, r.stlpce));
  const spoj = (stl) => { // stĺpce, ktoré si zodpovedajú; prvý je základ
    const z = stl[0]; if (!z.noty) return z; const mapa = new Map(); stl.forEach((c) => { const poc = {}; for (const q of c.noty) { const k0 = kluc(q), k = `${k0}#${poc[k0] = (poc[k0] ?? 0) + 1}`; if (!mapa.has(k)) mapa.set(k, []); mapa.get(k).push(q); } });
    const zak = new Set(); { const poc = {}; for (const q of z.noty) { const k0 = kluc(q); zak.add(`${k0}#${poc[k0] = (poc[k0] ?? 0) + 1}`); } }
    const noty = []; for (const [k, q] of mapa) { if (q.length * 2 < N || (q.length * 2 === N && !zak.has(k))) continue; const d = vacsina(q.map((r) => r.dlzka), q[0].dlzka), l = vacsina(q.map((r) => r.lift), q[0].lift), vz = q.find((r) => r.dlzka === d.x && r.lift === l.x) ?? q[0]; noty.push({ ...vz, dlzka: d.x, lift: l.x, neiste: q.length < N * 0.8 || d.n < q.length * 0.8 || l.n < q.length * 0.8 }); }
    return { ...z, x: z.x ?? stl.find((c) => c.x != null)?.x ?? null, noty };
  };
  const von = [], vloz = (i) => { // stĺpce, ktoré v základe chýbajú
    const sk = []; ost.forEach((r, o) => { for (const [p, c] of r.navyse) if (p === i) { const g = sk.find((g) => !g.kto.has(o) && podobne(g.stl[0], c) > 0.3); if (g) { g.stl.push(c); g.kto.add(o); } else sk.push({ stl: [c], kto: new Set([o]) }); } });
    for (const g of sk) if (g.stl.length * 2 > N) { const c = spoj(g.stl); if (!c.noty || c.noty.length) von.push(c); } };
  Z.stlpce.forEach((c, i) => { vloz(i); const stl = [c, ...ost.map((r) => r.par.get(i)).filter(Boolean)]; if (stl.length * 2 < N) return; const q = spoj(stl); if (!q.noty || q.noty.length) von.push(q); }); vloz(Z.stlpce.length);
  return opravDoby({ ...Z, tonina: vacsina(v.map((r) => r.tonina), Z.tonina).x, stlpce: von }, v);
}
/** Stĺpce rozdelené na takty (čiara patrí na koniec taktu). */
const deliacky = (s) => { const t = [[]]; for (const c of s.stlpce) { t.at(-1).push(c); if (c.ciara) t.push([]); } return t; };
/** Keď po hlasovaní v takte nesedí počet dôb a v niektorom čítaní sedí, platí to čítanie. Len pre piesne s pravidelným taktom. */
function opravDoby(s, v) {
  if (s.bezNoziciek) return s; const D = deliacky(s), noty = (t) => t.some((c) => c.noty), dlzka = (t) => { const q = { ...s, casti: [s.kluc.map((_, i) => i)], stlpce: t.filter((c) => c.noty) }; return { d: takty(q)[0]?.dlzka ?? 0, ok: !podozrive(q).size }; };
  const L = D.map((t) => noty(t) ? dlzka(t) : null), poc = new Map(); for (const l of L) if (l) poc.set(l.d, (poc.get(l.d) ?? 0) + 1);
  const [bezna, kolko] = [...poc].sort((a, b) => b[1] - a[1])[0] ?? [], spolu = L.filter(Boolean).length; if (spolu < 4 || kolko < spolu * 0.6) return s;
  const ine = v.map(deliacky).filter((t) => t.length === D.length); let zmena = false;
  L.forEach((l, i) => { if (!l || (l.d === bezna && l.ok)) return; const n = ine.map((t) => t[i]).find((t) => { if (!noty(t)) return false; const q = dlzka(t); return q.d === bezna && q.ok; }); if (n) { const vz = D[i].flatMap((c) => c.noty ?? []), vsetky = [...vz]; // doby z tohto čítania, posuvky ostanú z hlasovania
    const nota = (q) => { const j = vz.findIndex((r) => kluc(r) === kluc(q)), r = j < 0 ? vsetky.find((r) => kluc(r) === kluc(q)) : vz.splice(j, 1)[0]; if (!r) return { ...q, neiste: true }; const u = { ...q, neiste: true }; for (const k of ["lift", "alter"]) if (r[k] === undefined) delete u[k]; else u[k] = r[k]; return u; };
    D[i] = n.map((c) => c.noty ? { ...c, noty: c.noty.map(nota) } : c); zmena = true; } });
  return zmena ? { ...s, stlpce: D.flat() } : s;
}
