// Podrobnosti nôt v žalme, ktoré model neprečíta alebo pomieša: ktorému hlasu nota patrí, trámce, tenutá, klinčeky,
// oblúčiky nad trámcami, malá nota a krátka čiarka za recitačnou notou. Všetko sa overuje v obraze riadka.
import { takty, trvanie } from "./partitura.js";
import { oblukMedzi } from "./obluky.js";
import { vyberHviezdy } from "./text-not.js";
const PRAH = 140, Q = 192;
const citac = (v) => { const { w, h, d } = v.obraz; return (x, y) => { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < w && y < h && d[y * w + x] < PRAH; }; };

/** Koniec nožičky noty: smer -1 hore, 1 dole. Vráti { x, y, dlzka v medzerách } alebo null. */
export function nozicka(v, hl, smer) {
  const tma = citac(v), s = v.s; let naj = null;
  for (let dx = 0.25; dx <= 1.06; dx += 0.06) { const x = hl.x + (smer < 0 ? 1 : -1) * dx * s; let y = hl.y + smer * s * 0.35, diera = 0, posl = y; if (!tma(x, y) && !tma(x, y + smer * 2)) continue;
    for (; diera < 2.5 && y > 0 && y < v.obraz.h; y += smer) if (tma(x, y)) { diera = 0; posl = y; } else diera++;
    const dl = Math.abs(posl - hl.y) / s; if (!naj || dl > naj.dlzka) naj = { x, y: posl, dlzka: dl }; }
  return naj && naj.dlzka >= 1.9 ? naj : null;
}
/** Spája konce dvoch nožičiek hrubý trámec? */
function tramec(v, a, b, smer) {
  const tma = citac(v), s = v.s; let ok = 0, n = 0; for (const f of [0.2, 0.35, 0.5, 0.65, 0.8]) { const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f; n++; let naj = 0; for (let o = -0.9; o <= 1.1; o += 0.1) { let k = 0; while (k < s * 1.1 && tma(x, y - smer * (o * s + k))) k++; naj = Math.max(naj, k); } if (naj >= s * 0.3 && naj <= s * 1.2) ok++; } return ok >= n - 2;
}
/** Ako dobre sedí prázdna hlavička (celá nota) na výške y: plný obrys a prázdny stred. */
export function sedi(v, x, y) {
  const tma = citac(v), s = v.s; let naj = -1; for (let dx = -2; dx <= 2; dx++) for (let dy = -1; dy <= 1; dy++) { let n = 0, k = 0, d = 0, e = 0; for (let i = 0; i < 40; i++) { const u = i / 40 * 2 * Math.PI; k++; n += tma(x + dx + Math.cos(u) * s * 0.68, y + dy + Math.sin(u) * s * 0.4); if (i % 2) { e++; d += tma(x + dx + Math.cos(u) * s * 0.95, y + dy + Math.sin(u) * s * 0.72); } } naj = Math.max(naj, n / k - d / e * 0.7); } return naj;
}
/** Oblúčik nad trámcom: tenká čiara, medzi ňou a trámcom je biele miesto a v strede je najvyššie. Vráti 0 až 1. */
function nadTramcom(v, a, b) {
  const tma = citac(v), s = v.s, vys = []; for (const f of [0.25, 0.35, 0.5, 0.65, 0.75]) { const x = a.x + (b.x - a.x) * f, y0 = a.y + (b.y - a.y) * f; let y = y0 + s * 0.5, naj = null, bolo = false; for (; y > Math.max(0, y0 - s * 2.6); y--) { if (!tma(x, y)) { bolo ||= y < y0 - s * 0.1; continue; } if (!bolo) continue; let k = 0; while (tma(x, y - k)) k++; const st = y - (k - 1) / 2; if (k <= s * 0.4 && [0, 1, 2, 3, 4].some((l) => Math.abs(st - v.ciary[0] - l * s) < s * 0.22)) { y -= k; continue; } if (k <= s * 0.62) { naj = (y0 - y) / s; break; } y -= k; } vys.push(naj); }
  const je = vys.filter((z) => z !== null); if (je.length < 4 || vys[2] === null) return 0; const kraj = Math.min(vys[0] ?? 9, vys[4] ?? 9); return vys[2] > kraj + 0.03 ? 0.9 : 0;
}
/** Dlhá väzba je plochá a často ide cez notové čiary. Meria sa len mimo nich, zvlášť pri oboch krajoch. Vráti [zhoda 0 až 1, počet meraní pri krajoch]. */
function dlhaVazba(v, a, b, smer) {
  const tma = citac(v), s = v.s, L = b.x - a.x; let naj = [0, 0]; if (L < s * 2.5) return naj; const linky = v.ciary.flatMap((y) => [0, 1, 2, 3, 4].map((l) => y + l * s)), naLinke = (y) => linky.some((l) => Math.abs(l - y) <= Math.max(2, s * 0.2));
  for (let o = 0.5; o <= 1.3; o += 0.1) for (let hl = 0.4; hl <= Math.min(1.6, L / s * 0.2); hl += 0.08) for (const kr of [0.3, 0.65, 1]) { const x0 = a.x + kr * s, x1 = b.x - kr * s; let n = 0, k = 0, kn = 0, kk = 0;
    for (let x = x0; x <= x1; x += 2) { const u = (x - x0) / (x1 - x0), y = a.y + (b.y - a.y) * u + smer * s * (o + hl * (1 - (2 * u - 1) ** 2)); if (naLinke(y)) continue; k++; let je = false; if ([-1, 0, 1].some((e) => tma(x, y + e))) { let hr = 0; for (const e of [-1, 1]) for (let q = y; hr < s && tma(x, q + e); q += e) hr++; je = hr < s * 0.62; } n += je; if (u < 0.2 || u > 0.8) { kk++; kn += je; } }
    const r = k > (x1 - x0) * 0.15 && kk >= 4 ? Math.min(n / k, kn / kk) : 0; if (r > naj[0]) naj = [r, kk]; }
  return naj;
}
/** Oba hlasy v jednej osnove musia nadväzovať v čase a sedieť s nožičkami. */
function rozdelHlasy(v, tk, os) {
  const st = tk.stlpce.map((c) => ({ t: c.t, n: c.noty.filter((q) => q.os === os && !q.pomlcka).sort((a, b) => b.vyska - a.vyska) })).filter((c) => c.n.length); if (!st.length) return;
  const cena = (q, h) => { if (q.patri !== undefined) return q.patri === h ? 0 : 9; if (!q.h) return 0; const hore = nozicka(v, q.h, -1), dole = nozicka(v, q.h, 1); return h === 0 ? (hore ? 0 : 0.8) + (dole && !hore ? 0.7 : 0) : (dole ? 0 : 0.8) + (hore && !dole ? 0.7 : 0); };
  let stavy = new Map([["0|0", { f: [0, 0], c: 0, v: [] }]]);
  for (const c of st) { const nove = new Map(), n = c.n, moz = n.length === 1 ? [[0], [1]] : [n.map((_, i) => (i ? 1 : 0))]; if (n.length === 2 && n[0].vyska === n[1].vyska) moz.push([1, 0]); if (n.length > 2) moz.push(n.map((_, i) => (i === n.length - 1 ? 1 : 0)));
    for (const z of stavy.values()) for (const m of moz) { const f = [...z.f]; let k = z.c; for (const h of [0, 1]) { const g = n.filter((_, i) => m[i] === h); if (!g.length) continue; const r = (c.t - f[h]) / Q; k += r < -0.01 ? 2 + Math.min(2, -r) : Math.min(2, r); f[h] = c.t + Math.max(...g.map((q) => trvanie(q.dlzka))); for (const q of g) k += cena(q, h); }
      const kl = f.join("|"), p = nove.get(kl); if (!p || k < p.c) nove.set(kl, { f, c: k, v: [...z.v, m] }); } stavy = nove; }
  const naj = [...stavy.values()].map((z) => ({ ...z, c: z.c + z.f.reduce((a, f) => a + (f ? Math.min(2, Math.abs(tk.dlzka - f) / Q) : 0), 0) })).sort((a, b) => a.c - b.c)[0];
  st.forEach((c, i) => c.n.forEach((q, j) => (q.hlas = naj.v[i][j])));
}
const DLZKY = ["16", "8", "8.", "4", "4.", "2", "2.", "1"];
/** Nota, ktorá presahuje do ďalšej noty svojho hlasu alebo k nej nedosiahne, dostane dĺžku podľa času ostatných hlasov. */
function dorovnaj(tk, os) {
  for (const h of [0, 1]) { const v = tk.stlpce.map((c) => ({ t: c.t, n: c.noty.filter((q) => q.os === os && q.hlas === h && !q.pomlcka) })).filter((c) => c.n.length);
    v.forEach((c, i) => { const kon = v[i + 1]?.t ?? tk.dlzka, chce = kon - c.t; for (const q of c.n) { const je = trvanie(q.dlzka); if (je === chce || q.h?.typ === undefined) continue; const d = DLZKY.find((z) => trvanie(z) === chce); if (d && (/^[12]/.test(d) === /^[12]/.test(q.dlzka))) { q.dlzka = d; q.neiste = true; } } }); }
}
/** Drobné znaky nad vrchnou osnovou: tenuto a klinček. */
function znakyNad(v, bezRytmu) {
  const { w, h, d } = v.obraz, s = v.s, dno = Math.round(v.ciary[0] - s * 0.12), m = new Uint8Array(w * h), von = [];
  for (let y0 = 0; y0 < dno; y0++) for (let x0 = 0; x0 < w; x0++) { const z = y0 * w + x0; if (m[z] || d[z] >= PRAH) continue; m[z] = 1; const zas = [z], b = []; let a = w, c = 0, e = h, f = 0;
    while (zas.length) { const p = zas.pop(), x = p % w, y = (p - x) / w; if (b.length < s * s * 7) b.push([x, y]); a = Math.min(a, x); c = Math.max(c, x); e = Math.min(e, y); f = Math.max(f, y); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= (bezRytmu ? dno : h)) continue; const q = Y * w + X; if (!m[q] && d[q] < PRAH) { m[q] = 1; zas.push(q); } } }
    if (f >= dno + s * 0.3 || e <= 1 || b.length > s * s * 6) continue; const W = (c - a + 1) / s, H = (f - e + 1) / s, x = (a + c) / 2; const sir = (y) => b.filter((q) => q[1] === y).length, hore = sir(Math.round(e + (f - e) * 0.2)), dole = sir(Math.round(e + (f - e) * 0.85));
    if (!bezRytmu && W >= 0.6 && W <= 1.7 && H <= 0.42) von.push({ x, z: "tenuto" }); else if (W >= 0.3 && W <= 1.15 && H >= 0.45 && H <= 1.6 && hore > dole * 1.35 && b.length > W * H * s * s * 0.38 && f > dno - s * 2.6) von.push({ x, z: "klincek" }); }
  return von;
}

/** z = výsledok zlučovania jedného riadka (stĺpce s hlavičkami q.h), v = jeho výrez. Doplní notám hlas, tram, art, mala, ciarka, zlava a opraví oblúčiky. */
export function doplnZalm(v, z, i) {
  const s = v.s, st = z.stlpce.filter((c) => c.noty), tma = citac(v), horna = (c) => c.noty.filter((q) => q.os === 0 && !q.pomlcka).sort((a, b) => b.vyska - a.vyska)[0];
  const xs = (c) => c.x ?? horna(c)?.h?.x;
  if (!z.bezNoziciek) {
    // dva hlasy na tom istom tóne: kto ide trámcom hore, patrí vrchnému hlasu
    st.forEach((c, k) => { const n = c.noty.filter((q) => q.os === 0 && !q.pomlcka).sort((a, b) => b.vyska - a.vyska); if (n.length !== 2 || n[0].vyska !== n[1].vyska || n[0].dlzka === n[1].dlzka || !(n[0].h ?? n[1].h)) return; const a = nozicka(v, n[0].h ?? n[1].h, -1); if (!a) return;
      const spoj = [st[k - 1], st[k + 1]].some((d) => { const q = d && horna(d), b = q?.h && nozicka(v, q.h, -1); return b && tramec(v, ...(b.x < a.x ? [b, a] : [a, b]), -1); }); const kr = trvanie(n[0].dlzka) < trvanie(n[1].dlzka) ? 0 : 1; n[spoj ? kr : 1 - kr].patri = 0; n[spoj ? 1 - kr : kr].patri = 1; });
    for (const t of takty({ stlpce: z.stlpce, bezNoziciek: false })) { for (const os of [0, 1]) rozdelHlasy(v, t, os); for (const os of [0, 1]) dorovnaj(t, os); }
    let sk = 0; const zlom = new Set(); z.stlpce.forEach((c, k) => { if (c.ciara) zlom.add(k); });
    for (const os of [0, 1]) for (const h of [0, 1]) { const smer = h ? 1 : -1, n = z.stlpce.flatMap((c, k) => (c.noty ?? []).filter((q) => q.os === os && q.hlas === h && !q.pomlcka).slice(0, 1).map((q) => ({ q, k, n: q.h && nozicka(v, q.h, smer) })));
      for (let k = 0; k < n.length; k++) { const a = n[k], b = n[k + 1]; if (trvanie(a.q.dlzka) < Q) a.q.tram ??= ++sk; if (!b || !a.n || !b.n || [...zlom].some((x) => x > a.k && x < b.k) || trvanie(a.q.dlzka) >= Q || trvanie(b.q.dlzka) >= Q) continue; if (tramec(v, a.n, b.n, smer)) b.q.tram = a.q.tram; }
      // oblúčik nad trámcom vedie od nožičky k nožičke
      if (h === 0 && os === 0) for (let k = 0; k + 1 < n.length; k++) { const a = n[k], b = n[k + 1]; if (!a.n || !b.n || a.q.ozac?.length || b.q.okon?.length || a.q.vyska === b.q.vyska) continue; const r = nadTramcom(v, a.n, b.n); if (r >= 0.8) { (a.q.ozac ??= []).push(`${i}.t${k}`); (b.q.okon ??= []).push(`${i}.t${k}`); if (r < 0.88) a.q.neiste = true; } } }
  } else {
    // v nápeve viaže oblúčik susedné čierne noty melódie: rozhoduje obraz, nie model
    const mel = st.filter((c) => { const q = horna(c); return q?.h && !/^[01]/.test(q.dlzka); }), dv = []; for (let k = 0; k + 1 < mel.length; k++) { const a = horna(mel[k]), b = horna(mel[k + 1]); if (b.h.x - a.h.x > s * 7 || a.vyska === b.vyska || a.dlzka === "x" || b.dlzka === "x") continue; const r = oblukMedzi(v, a.h, b.h, -1); if (r >= 0.72) dv.push({ a, b, r }); }
    const vsetky = st.flatMap((c) => c.noty), par = new Map(); for (const q of vsetky) for (const c of q.ozac ?? []) par.set(c, { a: q }); for (const q of vsetky) for (const c of q.okon ?? []) if (par.has(c)) par.get(c).b = q;
    const zrus = (c) => { for (const q of vsetky) { if (q.ozac) q.ozac = q.ozac.filter((x) => x !== c); if (q.okon) q.okon = q.okon.filter((x) => x !== c); } };
    for (const [c, p] of par) if (p.b && p.a.os === 0 && !/^[01]/.test(p.a.dlzka) && !dv.some((d) => d.a === p.a && d.b === p.b) && (dv.some((d) => d.b === p.a || d.a === p.b || d.a === p.a || d.b === p.b) || (p.a.vyska === p.b.vyska))) zrus(c);
    dv.forEach((d, k) => { if ((d.a.ozac ?? []).some((c) => (d.b.okon ?? []).includes(c))) return; (d.a.ozac ??= []).push(`${i}.m${k}`); (d.b.okon ??= []).push(`${i}.m${k}`); if (d.r < 0.8) d.a.neiste = true; });
    // dlhé ploché väzby medzi dvoma rovnakými tónmi tej istej osnovy
    const spodna = v.ciary.length - 1; for (const os of v.ciary.keys()) { const cela = (q) => q.os === os && (os === spodna || /^1/.test(q.dlzka)), rad = st.filter((c) => c.noty.some(cela)); for (let k = 0; k + 1 < rad.length; k++) for (const a of rad[k].noty) { const b = cela(a) && rad[k + 1].noty.find((q) => q.os === os && q.vyska === a.vyska && q.lift === a.lift); if (!b || !a.h || !b.h || a.ozac?.length || b.okon?.length) continue; const [r, kr] = [-1, 1].map((sm) => dlhaVazba(v, a.h, b.h, sm)).sort((x, y) => y[0] - x[0])[0]; if (r >= 0.9) { (a.ozac ??= []).push(`${i}.v${os}${k}`); (b.okon ??= []).push(`${i}.v${os}${k}`); if (kr < 8) a.neiste = true; } } }
    // celá nota, ktorej hlavička sedí na susednej výške rovnako dobre, je neistá
    for (const c of st) for (const q of c.noty) if (q.h && /^1/.test(q.dlzka)) { const m = sedi(v, q.h.x, q.h.y); if (Math.max(sedi(v, q.h.x, q.h.y - v.s / 2), sedi(v, q.h.x, q.h.y + v.s / 2)) >= m) q.neiste = true; }
    // malá záverečná nota a čiarka za recitačnou notou
    const sirka = (q) => { let l = 0, p = 0; while (l < s && [-1, 0, 1].some((e) => tma(q.h.x - l, q.h.y + e))) l++; while (p < s && [-1, 0, 1].some((e) => tma(q.h.x + p, q.h.y + e))) p++; let hh = 0; for (let e = -Math.round(s * 0.7); e <= s * 0.7; e++) hh += tma(q.h.x, q.h.y + e); return [(l + p) / s, hh / s]; };
    st.forEach((c, k) => { const q = horna(c); if (!q?.h) return; if (q.dlzka === "4" && c.noty.length > 1) { const [a, b] = sirka(q); if (q.h.mala || (a < 0.95 && b < 0.8)) q.mala = true; }
      const d = st[k + 1] && horna(st[k + 1]); if (q.dlzka === "x" && d?.h && d.vyska === q.vyska) { let n = 0, sp = 0; for (let x = q.h.x + s * 1.3; x < d.h.x - s * 0.9; x++) { sp++; n += [-2, -1, 0, 1, 2].some((e) => tma(x, q.h.y + e)); } const naCiare = [0, 1, 2, 3, 4].some((l) => Math.abs(v.ciary[0] + l * s - q.h.y) < s * 0.2); if (sp > s && !naCiare && n / sp > 0.45) q.ciarka = true; } });
  }
  for (const k of znakyNad(v, z.bezNoziciek)) { const c = st.filter((q) => xs(q) != null && horna(q)).sort((a, b) => Math.abs(xs(a) - k.x) - Math.abs(xs(b) - k.x))[0]; if (!c) continue; const q = horna(c), dx = Math.min(...[xs(c), xs(c) + s * 0.5].map((x) => Math.abs(x - k.x))); if (dx < s * 0.95) q.art = k.z; }
  // hviezdička a krížik stoja nad deliacou čiarou, kde čiara chýba, doplní sa
  const pol = Math.max(2, Math.round(v.ciary[0] - s * 0.3)), kop = { w: v.obraz.w, h: pol, d: v.obraz.d.slice(0, v.obraz.w * pol) };
  if (z.bezNoziciek) for (const q of vyberHviezdy(kop.d, kop.w, kop.h, s * 1.15)) { const X = (c) => c.noty ? xs(c) ?? null : null, po = z.stlpce.findIndex((c) => X(c) !== null && X(c) > q.x); if (po <= 0) continue; let pred = po - 1; while (pred >= 0 && !z.stlpce[pred].noty) pred--; if (pred < 0) continue; let c = z.stlpce.slice(pred + 1, po).find((r) => r.ciara);
    if (!c) { const bl = z.stlpce.map((r, k) => ({ r, k })).filter(({ r, k }) => r.ciara && !r.znak && k < z.stlpce.length - 1 && Math.abs(k - po) <= 3).sort((a, b) => Math.abs(a.k - po) - Math.abs(b.k - po))[0]; if (bl) { z.stlpce.splice(bl.k, 1); c = bl.r; z.stlpce.splice(bl.k < po ? po - 1 : po, 0, c); } else { c = { ciara: "barline" }; z.stlpce.splice(po, 0, c); } } c.znak = q.z; }
  // hrubá čiara na konci riadka
  const posl = z.stlpce.at(-1); if (posl?.ciara) { let naj = 0; const y0 = v.ciary[0] + s * 0.5, y1 = v.ciary[0] + s * 3.5; for (let x = v.pravo - s * 2.5; x < Math.min(v.obraz.w, v.pravo + s * 1.5); x++) { let k = 0, n = 0; for (let e = 0; e < s * 1.2; e++) { let ok = true; for (let y = y0; y <= y1; y += 2) if (!tma(x + e, y + (Math.round((y - v.ciary[0]) / s) * s + v.ciary[0] - y > -2 && Math.abs(y - Math.round((y - v.ciary[0]) / s) * s - v.ciary[0]) < 2 ? 2 : 0))) { ok = false; break; } if (!ok) break; k++; } naj = Math.max(naj, k); } posl.hruba = naj > s * 0.28; }
  // väzba, ktorá prichádza spoza začiatku ukážky
  const prvy = st[0]; if (prvy && z.bezNoziciek && v.pravo - v.lavo < 1280 * 0.6) for (const q of prvy.noty) if (q.h && /^1/.test(q.dlzka)) for (const sm of [-1, 1]) if (oblukMedzi(v, { x: q.h.x - s * 6, y: q.h.y }, q.h, sm) > 0.8 || oblukMedzi(v, { x: q.h.x - s * 5, y: q.h.y }, { x: q.h.x, y: q.h.y }, sm) > 0.75) { q.zlava = sm; break; }
}
