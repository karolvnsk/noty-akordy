// Oblúčiky a krátke predely z obrazu. Model často vie, že oblúčik niekde je, ale pripíše ho inému hlasu.
import { takty, trvanie } from "./partitura.js";
const PRAH = 140;
/** Body notových čiar: dlhé vodorovné úseky. */
function maskaCiar(v) {
  if (v.maska) return v.maska; const { w, h, d } = v.obraz, m = new Uint8Array(w * h), min = v.s * 3; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (d[y * w + x] >= PRAH) continue; let k = x; while (k < w && d[y * w + k] < PRAH) k++; if (k - x >= min) for (let z = x; z < k; z++) for (let e = -1; e <= 1; e++) if (y + e >= 0 && y + e < h) m[(y + e) * w + z] = 1; x = k; }
  Object.defineProperty(v, "maska", { value: m, enumerable: false }); return m;
}
/** Ako dobre leží medzi hlavičkami a, b tenký oblúk. smer: -1 nad notami, 1 pod notami. Vráti 0 až 1. */
export function oblukMedzi(v, a, b, smer) {
  const { w, h, d } = v.obraz, s = v.s, tma = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[y * w + x] < PRAH, mc = maskaCiar(v), naC = (y, x) => x < 0 || y < 0 || x >= w || y >= h || mc[y * w + x] || v.ciary.some((c) => { const k = (y - c) / s; return k > -0.3 && k < 4.3 && Math.abs(k - Math.round(k)) * s <= Math.max(1.6, s * 0.2); });
  const pero = (x, y) => tma(x, y) || (tma(x, y - 1) && !naC(y - 1, x)) || (tma(x, y + 1) && !naC(y + 1, x)), L = b.x - a.x; if (L < s * 2) return 0; let naj = 0; const m = Math.max(2, Math.round(s * 0.36)), krok = Math.max(1, Math.floor(L / 90));
  for (const od of [0, 0.5, 0.9]) for (const po of [0, 0.5, 0.9]) for (let dy = 0.3; dy <= 1.3; dy += 0.12) for (let dz = dy - 0.36; dz <= dy + 0.37; dz += 0.12) for (let hl = 0.25; hl <= Math.min(2.4, L / s * 0.3); hl += 0.13) {
    const x0 = a.x + od * s, x1 = b.x - po * s, y0 = a.y + smer * dy * s, y1 = b.y + smer * dz * s; let n = 0, c = 0, vs = 0, prazdne = 0, diera = 0;
    for (let x = x0; x <= x1; x += krok) { vs++; const t = (x - x0) / (x1 - x0), y = Math.round(y0 + (y1 - y0) * t + smer * hl * s * (1 - (2 * t - 1) ** 2)), X = Math.round(x); if (naC(y, X)) continue; c++;
      const cierne = pero(X, y), tenke = !(tma(X, y - m) && !naC(y - m, X)) && !(tma(X, y + m) && !naC(y + m, X)); if (cierne && tenke) { n++; diera = 0; } else if (!cierne) { diera += krok; prazdne = Math.max(prazdne, diera); } }
    if (c < vs * 0.4 || c * krok < s * 1.2 || prazdne > s * 1.1) continue; const sk = n / c; if (sk <= naj) continue;
    let r = 0, rc = 0; for (let x = x0; x <= x1; x += krok) { const y = Math.round(y0 + (y1 - y0) * (x - x0) / (x1 - x0) + smer * hl * s * 0.67), X = Math.round(x); if (naC(y, X)) continue; rc++; r += pero(X, y); } // kúsok notovej čiary alebo trám je rovný, oblúčik nie
    if (r / Math.max(1, rc) >= sk - 0.1) continue; naj = sk; }
  return naj;
}
const MIN = 0.8;
/** Doplní notám ozac / okon = čísla oblúčikov, ktoré na nich začínajú a končia. stlpce = výsledok čítania s hlavičkami (q.h). */
export function najdiObluky(v, stlpce, bezRytmu, predpona = "") {
  const st = stlpce.filter((c) => c.noty), piesen = stlpce.filter((c) => c.ciara).length > 3, par = []; let cislo = 0; // v piesňach s taktami sa neoverený oblúčik z modelu nechá
  const noty = (c, os) => c.noty.filter((q) => q.os === os && !q.pomlcka && q.h).sort((a, b) => b.vyska - a.vyska);
  const skus = (a, b, kraj) => Math.max(...kraj.map((z) => oblukMedzi(v, a.h, b.h, z)));
  const smery = (c, q) => { const n = noty(c, q.os), i = n.indexOf(q); return n.length < 2 ? [-1, 1] : i === 0 ? [-1] : i === n.length - 1 ? [1] : []; };
  const slur = (c, re) => c.noty.some((q) => re.test(`${q.clanok ?? ""} ${q.obluk ?? ""}`)), vidiModel = (i, j) => slur(st[i], /slurStart/) || slur(st[j], /slurStop/);
  // hlas pokračuje tam, kde sa nota skončí: podľa času, v žalme pri ďalšej celej note
  const cas = new Map(); let zakl = 0; if (!bezRytmu) for (const t of takty({ stlpce, bezNoziciek: false })) { for (const c of t.stlpce) cas.set(c.noty, zakl + c.t); zakl += t.dlzka; }
  const nadvazuje = (i, j, a) => bezRytmu ? !st.slice(i + 1, j).some((c) => c.noty.some((q) => q.os === a.os && q.dlzka[0] === "1")) && (j === i + 1 || a.dlzka[0] === "1") : Math.abs(cas.get(st[i].noty) + trvanie(a.dlzka) - cas.get(st[j].noty)) < 2;
  // rovnaká výška v ďalšom stĺpci, kde ten hlas pokračuje
  st.forEach((c, i) => { for (const os of new Set(c.noty.map((q) => q.os))) for (const a of noty(c, os)) for (let j = i + 1; j < st.length && j <= i + 9; j++) { const b = noty(st[j], os).find((q) => q.vyska === a.vyska && q.lift === a.lift); if (!b) continue; if (!nadvazuje(i, j, a)) break; const sm = smery(c, a).filter((z) => smery(st[j], b).includes(z)); if (sm.length) { const sk = skus(a, b, sm); if (vidiModel(i, j) ? sk >= MIN - 0.2 : sk >= 0.9 && b.h.x - a.h.x > v.s * 5) par.push({ a, b, i, j, os, sk }); } break; } });
  // oblúčiky z modelu medzi rôznymi výškami: platia, keď ich obraz nevyvráti
  const otv = {}; st.forEach((c, i) => { for (const os of [0, 1]) { const n = c.noty.filter((q) => q.os === os && !q.pomlcka), o = n.map((q) => `${q.clanok ?? ""} ${q.obluk ?? ""}`).join(" "), nos = n.find((q) => /slur/.test(`${q.clanok}${q.obluk}`)) ?? n[0];
    if (/slurStop/.test(o) && otv[os]?.length) { const z = otv[os].pop(); if (z.i < i && i - z.i <= 9 && !par.some((p) => p.os === os && p.i < i && p.j > z.i && (p.i === z.i || p.j === i))) { const ha = z.nos, hb = nos; let naj = { a: ha, b: hb, sk: 0 }; for (const a of noty(st[z.i], os)) for (const b of noty(c, os)) { const sm = smery(st[z.i], a).filter((q) => smery(c, b).includes(q)); if (sm.length) { const sk = skus(a, b, sm); if (sk > naj.sk) naj = { a, b, sk }; } } if (naj.sk >= 0.6 || !ha.h || !hb.h || piesen) par.push({ ...(naj.sk >= 0.6 ? naj : { a: ha, b: hb, sk: naj.sk }), i: z.i, j: i, os, model: true }); } }
    if (/slurStart/.test(o)) (otv[os] ??= []).push({ i, nos }); } });
  for (const p of par) { cislo++; if (p.a && p.b) { (p.a.ozac ??= []).push(predpona + cislo); (p.b.okon ??= []).push(predpona + cislo); } }
  return par;
}
/** Krátke zvislé predely cez hornú čiaru vrchnej osnovy: ich vodorovné polohy. */
export function predely(v, odX) {
  const { w, h, d } = v.obraz, s = v.s, top = v.ciary[0], tma = (x, y) => y >= 0 && y < h && x >= 0 && x < w && d[y * w + x] < PRAH, von = [];
  for (let x = Math.round(odX); x < v.pravo - s * 1.5; x++) { const stl = (x, a, b) => { let n = 0, c = 0; for (let y = Math.round(top + a * s); y <= top + b * s; y++) { c++; n += tma(x, y) || tma(x + 1, y); } return n / c; }, st = (a, b) => stl(x, a, b);
    if (st(-0.3, 0.8) < 0.95 || [-2, 0, 2].some((e) => stl(x + e, 1.25, 1.8) > 0.15) || st(-1.7, -0.95) > 0.1) continue;
    let vedla = 0, c = 0; for (const z of [-1, 1]) for (let e = 0.4; e <= 1; e += 0.1) for (let y = -0.85; y <= 0.8; y += 0.1) { if (Math.abs(y) < 0.25) continue; c++; vedla += tma(Math.round(x + z * e * s), Math.round(top + y * s)); } if (vedla / c > 0.06) continue;
    if (!von.length || x - von.at(-1) > s) von.push(x); }
  return von;
}
