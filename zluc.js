// Spojí čítanie modelu (rytmus, poradie) s tým, čo je vidno v obraze (výšky, posuvky, recitačné noty).
import { najdiHlavicky, maleNoty, posuvka, zvislyKrizik } from "./hlavicky.js";
const P = "CDEFGAB", KRIZIKY = "FCGDAEB", ZAKLAD = { G2: 38, G1: 40, F4: 26, F3: 28, F5: 24, C1: 36, C2: 34, C3: 32, C4: 30, C5: 28 }; // stupeň hornej čiary
const stupen = (p) => +p[1] * 7 + P.indexOf(p[0]), nazov = (t) => P[t % 7] + Math.floor(t / 7);
const jeNota = (s) => /^note/.test(s.rhythm) && /^[A-G]\d$/.test(s.pitch);
export const zPredznamenania = (k, p) => k > 0 && KRIZIKY.slice(0, k).includes(p) ? "#" : k < 0 && KRIZIKY.slice(7 + k).includes(p) ? "b" : "";

/** Znaky modelu do stĺpcov. */
function doStlpcov(symboly, osnov) {
  const st = []; let spoj = false, tonina = 0, mamKluc = false; const kluc = [osnov === 2 ? "G2" : null, osnov === 2 ? "F4" : null];
  for (const q of symboly) {
    if (q.rhythm === "chord") { spoj = true; continue; }
    const os = osnov === 2 && q.position === "lower" ? 1 : 0;
    if (/^clef/.test(q.rhythm)) { if (!st.some((c) => c.noty) && !mamKluc) { const k = q.rhythm.slice(5); if (ZAKLAD[k]) kluc[os] = k; } }
    else if (/^keySig/.test(q.rhythm)) { if (!mamKluc) { tonina = +q.rhythm.split("_")[1]; mamKluc = true; } }
    else if (/^(note|rest)/.test(q.rhythm)) { const n = { os, dlzka: q.rhythm.replace(/^(note|rest)_/, ""), pomlcka: !jeNota(q), vyska: jeNota(q) ? stupen(q.pitch) : null, lift: /[#b]/.test(q.lift) ? q.lift : "", ...(/N/.test(q.lift) && { odrazka: true }), clanok: q.articulation, obluk: q.slur }; const p = st.at(-1); if (spoj && p?.noty) p.noty.push(n); else st.push({ noty: [n] }); }
    else if (/^timeSig/.test(q.rhythm)) st.push({ takt: +q.rhythm.split("/")[1] });
    else if (/barline|repeat|volta/.test(q.rhythm)) st.push({ ciara: q.rhythm });
    spoj = false;
  }
  kluc[0] ??= "G2"; return { st, kluc, tonina };
}
/** Zvislá čiarka tesne vedľa hlavičky (z = strana), za ňou je prázdno. Stačí aj bledá. */
function ciarka(v, k, z) {
  const { w, d } = v.obraz, s = v.s, naC = (y) => v.ciary.some((c) => { const e = (y - c) / s; return e > -0.3 && e < 4.3 && Math.abs(e - Math.round(e)) * s <= Math.max(1, s * 0.14); });
  const tma = (x, y) => Math.min(d[y * w + x], d[y * w + x - z]) < 180;
  const podiel = (x, a, b, f) => { let n = 0, c = 0; for (let y = Math.round(k.y + a * s); y <= k.y + b * s; y++) { if (naC(y)) continue; c++; n += f ? d[y * w + x] < 175 : tma(x, y); } return c ? n / c : 1; };
  // čiarka siaha až po rohy, kde je šikmá hlavička už prázdna
  for (let X = Math.round(k.x + z * s * 0.7), i = 0; i < s * 0.7; i++, X += z) { if (podiel(X, -0.45, 0.45) < 0.88 || podiel(X, -0.58, -0.36) < 0.6 || podiel(X, 0.36, 0.58) < 0.6) continue; for (let f = 2; f <= s * 0.45; f++) if (podiel(X + z * f, -0.5, 0.5, true) < 0.2) return true; }
  return false;
}
/** Je nad (alebo pod) prostrednou notou trioly číslica? */
function cislica(v, c) {
  const h0 = c.noty.find((q) => q.h)?.h; if (!h0) return true; const { w, h, d } = v.obraz, s = v.s, top = v.ciary[h0.os], tma = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[y * w + x] < 140;
  for (const [y0, y1] of [[top - 5 * s, top - s * 0.3], [top + 4.3 * s, top + 8 * s]]) for (let Y = Math.round(Math.max(1, y0)); Y < Math.min(h - 1, y1); Y++) for (let X = Math.round(h0.x - s); X <= h0.x + s * 1.2; X++) { if (!tma(X, Y) || tma(X, Y - 1)) continue;
    const uz = new Set([Y * w + X]), zas = [Y * w + X]; let a = X, b = X, e = Y, f = Y; while (zas.length && uz.size < s * s * 3) { const p = zas.pop(), x = p % w, y = (p - x) / w; a = Math.min(a, x); b = Math.max(b, x); e = Math.min(e, y); f = Math.max(f, y); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = (y + j) * w + x + i; if (tma(x + i, y + j) && !uz.has(q)) { uz.add(q); zas.push(q); } } }
    const si = b - a + 1, vy = f - e + 1; if (vy >= s * 0.8 && vy <= s * 1.9 && si >= s * 0.4 && si <= s * 1.3 && uz.size < si * vy * 0.75) return true; }
  return false;
}
/** Jedna osnova, na ktorej takmer žiadna hlavička nemá nožičku. */
function beznoziciek1(v) {
  const { w, h, d } = v.obraz, s = v.s, hl = najdiHlavicky(v, v.lavo + s * 6).hl.filter((k) => k.typ === "plna" && k.sk > 0.9 && k.x < v.pravo - s); if (hl.length < 4) return false;
  let s0 = 0; for (const k of hl) { let naj = 0; for (const z of [-1, 1]) for (let e = 0.35; e <= 0.85; e += 0.08) { const x = Math.round(k.x + z * e * s); let n = 0; for (const sm of [-1, 1]) { let y = Math.round(k.y), m = 0; while (y > 0 && y < h && (d[y * w + x] < 150 || d[(y + sm) * w + x] < 150)) { y += sm; m++; } n = Math.max(n, m); } naj = Math.max(naj, n); } if (naj > s * 1.9) s0++; }
  return s0 <= hl.length * 0.3;
}
/** v = výrez z vystrihni(), zn = výsledok upravZnacky(), symboly z modelu. Vráti { stlpce, kluc, tonina, bezNoziciek } */
export function zluc(v, zn, symboly, ine = []) {
  // samostatný spev žalmu nemá nožičky, aj keď si ich model domyslí
  const holy = v.ciary.length === 1 && beznoziciek1(v);
  if (!holy && symboly.filter((q) => /^note_(8|16|32)/.test(q.rhythm)).length >= 3) zn = { ...zn, recitacne: [] }; // v rytmickej skladbe recitačné noty nie sú
  const s = v.s, osnov = v.ciary.length, { st, kluc, tonina } = doStlpcov(symboly, osnov);
  const horna = kluc.map((k) => ZAKLAD[k] ?? 38), qZ = (n) => horna[n.os] - n.vyska;
  // --- hlavičky v obraze do stĺpcov
  const zac = v.lavo + s * (6.3 + Math.abs(tonina) * 1.05), kon = v.pravo - s * 0.9, { hl: vsetky, slabe } = najdiHlavicky(v, zac), hl = vsetky.filter((k) => k.x < kon);
  // žalm s doprovodom: rozhodujú len zreteľné hlavičky
  const istoty = (h) => h.recit || h.znak ? 1 : h.mala ? 0.9 : h.typ === "plna" ? (h.sk > 0.95 ? h.sk : h.sk * 0.6) : h.sk;
  const ev = st.filter((c) => c.noty), bezRytmu = ev.flatMap((c) => c.noty).filter((n) => !n.pomlcka), dlhe = bezRytmu.filter((n) => /^[01]\.?$/.test(n.dlzka)).length, bezNoziciek = holy || zn.recitacne.length > 0 || (dlhe >= bezRytmu.length * 0.45 && dlhe > 3 && !bezRytmu.some((n) => /^(8|16)/.test(n.dlzka)));
  const zalm = bezNoziciek && osnov === 2;
  for (const r of zn.recitacne) { if (zalm) { hl.push({ x: r.x, y: r.y, os: 0, q: Math.round((r.y - v.ciary[0]) / s * 2), typ: r.plna ? "plna" : "cela", znak: r.plna ? "x" : "0", sk: 0.9 }); continue; } let naj = null; for (const k of hl) if (Math.abs(k.x - r.x) < s * 0.9 && k.y > r.y0 - s * 0.3 && k.y < r.y1 + s * 0.3) { const e = Math.abs(k.y - r.y); if (!naj || e < naj.e) naj = { k, e }; }
    if (naj) { naj.k.recit = r.plna ? "x" : "0"; naj.k.sk = 1; naj.k.typ = r.plna ? "plna" : "cela"; } else { const os = osnov === 2 && Math.abs(r.y - v.ciary[1] - 2 * s) < Math.abs(r.y - v.ciary[0] - 2 * s) ? 1 : 0; hl.push({ x: r.x, y: r.y, os, q: Math.round((r.y - v.ciary[os]) / s * 2), typ: r.plna ? "plna" : "cela", recit: r.plna ? "x" : "0", sk: 0.9 }); } }
  // |●| s tenkými čiarkami: zvislý ťah hneď vedľa plnej hlavičky z oboch strán
  const { w, d } = v.obraz, naC = (y) => v.ciary.some((c) => { const k = (y - c) / s; return k > -0.3 && k < 4.3 && Math.abs(k - Math.round(k)) * s <= Math.max(1, s * 0.13); });
  const bok = (h, z, od, po) => { let naj = 0; for (let e = od; e <= po; e += 0.05) { const x = Math.round(h.x + z * e * s); let n = 0, c = 0; for (let y = Math.round(h.y - s * 0.5); y <= h.y + s * 0.5; y++) { if (naC(y)) continue; c++; n += d[y * w + x] < 140; } if (c) naj = Math.max(naj, n / c); } return naj; };
  if (zn.recitacne.length || holy) {
    for (const h of hl) { if (h.recit || h.znak || h.os !== 0 || hl.some((r) => r !== h && (r.recit || r.znak) && Math.abs(r.x - h.x) < s * 2.4)) continue;
      if (bok(h, -1, 1.2, 1.9) >= 0.85 && bok(h, 1, 1.2, 1.9) >= 0.85 && (h.typ !== "plna" || h.sk < 0.95)) h.recit = "0"; else if (h.typ === "plna" && (!zalm || h.sk > 0.95) && posuvka(v, h) !== "#" && bok(h, -1, 0.7, 1.25) >= 0.85 && bok(h, 1, 0.7, 1.25) >= 0.85) h.recit = "x"; } }
  // celá nota na pomocnej čiare vyzerá ako zaliata
  if (zalm) for (const h of hl) if (h.typ === "plna" && !h.recit && !h.znak && h.sk < 0.95 && h.sk > (h.q === -3 ? 0.84 : 0.8) && (h.os ? [-2, -3, -4] : [12]).includes(h.q)) { h.typ = "cela"; h.pomocna = true; h.sk = 0.8; }
  if (zalm) for (const m of maleNoty(v, zac, kon, hl.filter((h) => h.os === 0 && h.typ === "plna" && h.sk > 0.95 && !h.recit && !h.znak))) {
    if (m.nad) for (let i = hl.length - 1; i >= 0; i--) { const h = hl[i]; if (h.os === 0 && h.typ === "cela" && h.sk < 0.82 && !h.recit && !h.znak && Math.abs(h.x - m.x) < s && Math.abs(h.q - m.q) < 2) hl.splice(i, 1); } // bodka obkolesená čiarami osnovy sa podobá na prázdnu hlavičku
    if (!hl.some((h) => h.os === 0 && Math.abs(h.x - m.x) < s * 1.9 && (h.znak || h.recit || (Math.abs(h.q - m.q) < 2 && istoty(h) >= 0.66)))) hl.push(m); }
  if (zalm) { const sl = hl.filter((h) => h.os === 0 && h.typ === "plna" && !h.recit && !h.znak && h.sk < 0.95); for (const a of sl) for (const b of sl) if (b.x - a.x > s * 1.25 && b.x - a.x < s * 2.1 && Math.abs(a.q - b.q) <= 1 && !hl.some((h) => (h.znak || h.recit) && Math.abs(h.x - (a.x + b.x) / 2) < s * 2.5)) hl.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, os: 0, q: Math.round((a.q + b.q) / 2), typ: "cela", znak: "0", sk: 0.9 }); }
  if (zalm) for (let i = hl.length - 1; i >= 0; i--) if (istoty(hl[i]) < 0.66) slabe.push({ ...hl.splice(i, 1)[0], slaba: true });
  hl.sort((a, b) => a.x - b.x); const gs = []; for (const k of hl) { const g = gs.at(-1); if (g && (k.x - g[0].x < s * 1.75 || (bezNoziciek && zalm && k.typ === "cela" && k.x - g[0].x < s * 2.7))) g.push(k); else gs.push([k]); }
  // zvislý ťah cez celú osnovu je taktová čiara, nie nota
  // --- zarovnanie stĺpcov
  const zhoda = (c, g) => { let k = 0; const z = [...g]; for (const n of c.noty) { if (n.pomlcka) continue; const i = z.findIndex((h) => h.os === n.os && h.q === qZ(n)); if (i >= 0) { k += 1; z.splice(i, 1); } else { const j = z.findIndex((h) => h.os === n.os && Math.abs(h.q - qZ(n)) <= 2); if (j >= 0) { k += 0.35; z.splice(j, 1); } } } return k - 0.12 * z.length; };
  const zarovnaj = (ev) => { const n = ev.length, m = gs.length, T = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), Z = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { if (!i && !j) continue; let b = -1e9, k = 0; if (i && j) { b = T[i - 1][j - 1] + zhoda(ev[i - 1], gs[j - 1]); k = 1; } if (i && T[i - 1][j] - 0.2 > b) { b = T[i - 1][j] - 0.2; k = 2; } if (j && T[i][j - 1] - 0.05 * gs[j - 1].length > b) { b = T[i][j - 1] - 0.05 * gs[j - 1].length; k = 3; } T[i][j] = b; Z[i][j] = k; }
  const par = new Map(), volne = []; for (let i = n, j = m; i || j;) { const k = Z[i][j]; if (k === 1) { par.set(ev[i - 1], gs[j - 1]); i--; j--; } else if (k === 2) i--; else { volne.push([i, gs[j - 1]]); j--; } } return { par, volne }; };
  const { par, volne } = zarovnaj(ev), n = ev.length;
  const zHlavicky = (h) => ({ os: h.os, vyska: horna[h.os] - h.q, lift: "", dlzka: h.recit ?? (h.typ === "plna" ? "4" : "1"), h, neiste: !h.recit });
  const jedna = osnov === 1 && bezNoziciek; // samotný spev žalmu: obraz je spoľahlivejší než model
  if (jedna) {
    for (const m of maleNoty(v, zac, kon)) if (!hl.some((h) => Math.abs(h.x - m.x) < s * 1.9)) hl.push(m); hl.sort((a, b) => a.x - b.x);
    const cisté = hl.filter((h) => h.recit || (h.sk > 0.88 && !hl.some((r) => r.recit && Math.abs(r.x - h.x) < s * 2.1)));
    const zvysok = st.filter((c) => c.ciara || c.takt); const rad = []; for (const h of cisté) { const p = rad.at(-1); if (p && h.x - p.h.x < s * 0.9 && !h.recit && !p.h.recit && h.typ === "plna" && p.h.typ === "plna" && Math.abs(h.q - p.h.q) >= 2 && Math.abs(h.q - p.h.q) <= 7) (p.dalsie ??= []).push(zHlavicky(h)); else if (p && h.x - p.h.x < s * 0.9) { if (h.recit || h.sk > p.h.sk) rad[rad.length - 1] = zHlavicky(h); } else rad.push(zHlavicky(h)); }
    // taktové čiary ostanú tam, kde ich model dal (podľa poradia nôt)
    if (rad.length >= n * 0.6) { const xCiary = []; let i = 0; for (const c of st) { if (c.noty) i++; else if (c.ciara) { const g = ev[i - 1] && par.get(ev[i - 1]); xCiary.push([c, i >= n ? 1e9 : g ? g.at(-1).x + 1 : 0]); } }
      const novy = rad.map((q) => ({ noty: [q, ...(q.dalsie ?? [])].map(({ dalsie, ...z }) => ({ ...z, neiste: !z.h.recit && z.h.sk < 0.93 })), x: q.h.x })); for (const [c, x] of xCiary) { const k = novy.findIndex((z) => z.x > x); if (x) novy.splice(k < 0 ? novy.length : k, 0, c); } st.length = 0; st.push(...zvysok.filter((c) => c.takt), ...novy); }
  } else if (zalm) {
    // žalm s doprovodom: noty určuje obraz, čítania modelu ich potvrdzujú
    const citania = [par, ...ine.map((q) => zarovnaj(doStlpcov(q, osnov).st.filter((c) => c.noty)).par)], N = citania.length, novy = [];
    for (const cely of gs) { const g = cely.filter((h) => !h.znak), znak = cely.find((h) => h.znak);
      const hlasy = new Map(); for (const p of citania) for (const [c, z] of p) if (z === cely) { const poc = {}; for (const q0 of c.noty) if (!q0.pomlcka) { let q = q0; // rovnaká výška sa dá zapísať v hornej aj dolnej osnove, rozhodne obraz
        const ine1 = { ...q, os: 1 - q.os }; if (!g.some((h) => h.os === q.os && h.q === qZ(q)) && g.some((h) => h.os === ine1.os && h.q === qZ(ine1) && istoty(h) > 0.68)) { if (c.noty.some((z) => z !== q0 && !z.pomlcka && z.os === ine1.os && z.vyska === q.vyska)) continue; q = ine1; } const k0 = `${q.os}|${qZ(q)}`, k = `${k0}|${poc[k0] = (poc[k0] ?? 0) + 1}`; if (!hlasy.has(k)) hlasy.set(k, []); hlasy.get(k).push(q); } }
      const noty = [], x0 = cely[0].x - s * 1.7, x1 = cely.at(-1).x + s * 1.7;
      if (znak) { // ktorej note patria čiarky: najbližšia, ktorú vidí obraz alebo model
        let naj = null; for (let q = znak.q - 2; q <= znak.q + 2; q++) { const h = g.filter((z) => z.os === 0 && z.q === q).sort((a, b) => istoty(b) - istoty(a))[0], b = (hlasy.get(`0|${q}|1`)?.length ?? 0) / N + (h ? istoty(h) * 0.3 : 0) - Math.abs((znak.y - v.ciary[0]) / s * 2 - q) * 0.35 - (q - znak.q) * 0.02; if (!naj || b > naj.b) naj = { q, h, b }; }
        const h = naj.h ?? { ...znak, q: naj.q, sk: 0.9 }; h.recit = znak.znak; h.znak = null; if (!naj.h) g.push(h); }
      if (!g.some((h) => h.recit)) { // čiarky okolo najvyššej noty, ktoré sa nenašli skôr
        const vr = []; for (let q = -3; q <= 10; q++) { const h = g.filter((z) => z.os === 0 && z.q === q).sort((a, b) => istoty(b) - istoty(a))[0]; if ((h && istoty(h) >= 0.74) || (hlasy.get(`0|${q}|1`)?.length ?? 0) > N / 2) { vr.push({ q, h }); break; } }
        for (const { q, h } of vr) { const cele = g.filter((z) => z.typ === "cela" && Math.abs(z.x - cely[0].x) < s * 1.8), x = h?.x ?? (cele.length ? cele.map((z) => z.x).sort((a, b) => a - b)[cele.length >> 1] : cely[0].x), n = { x, y: v.ciary[0] + q * s / 2 };
          if ((h?.typ ?? "cela") === "cela" && bok(n, -1, 1.1, 1.95) >= 0.85 && bok(n, 1, 1.1, 1.95) >= 0.85) { if (h) h.recit = "0"; else g.push({ ...n, os: 0, q, typ: "cela", sk: 0.9, recit: "0" }); } } }
      const rec = g.find((h) => h.recit); if (rec && rec.recit === "x" && !znak && hlasy.get(`0|${rec.q}|1`)?.some((q) => q.lift === "#") && zPredznamenania(tonina, P[(horna[0] - rec.q) % 7]) !== "#") rec.recit = undefined;
      const miesta = new Set([...g.map((h) => `${h.os}|${h.q}`), ...[...hlasy.keys()].map((k) => k.split("|").slice(0, 2).join("|"))]);
      // dve hlavičky vedľa seba o jeden stupeň nemôžu byť presne nad sebou: platí tá, ktorú číta aj model
      for (let i = g.length - 1; i >= 0; i--) { const h = g[i], ma = (q) => (hlasy.get(`${h.os}|${q}|1`)?.length ?? 0) / N; if (!h.recit && !ma(h.q) && [h.q - 1, h.q + 1].some((q) => ma(q) >= 0.8 && !g.some((z) => z !== h && z.os === h.os && z.q === q && Math.abs(z.x - h.x) > s))) { if (h.pomocna || h.sk > 0.985) { const q = ma(h.q - 1) > ma(h.q + 1) ? h.q - 1 : h.q + 1; miesta.delete(`${h.os}|${q}`); } else { miesta.delete(`${h.os}|${h.q}`); g.splice(i, 1); } } }
      const vrch0 = Math.min(99, ...g.filter((h) => h.os === 0 && istoty(h) >= 0.78).map((h) => h.q)), vrch = vrch0 === 99 ? -99 : vrch0;
      for (const m of miesta) { const [os, q] = m.split("|").map(Number), h1 = hlasy.get(`${m}|1`) ?? [], h2 = hlasy.get(`${m}|2`) ?? [], tu = g.filter((h) => h.os === os && h.q === q).sort((a, b) => istoty(b) - istoty(a)), h = tu[0], sila = h ? istoty(h) : 0, podiel = h1.length / N;
        const vRec = rec && os === rec.os && Math.abs(q - rec.q) <= 3 && q !== rec.q, slabo = h ?? slabe.filter((z) => z.os === os && z.q === q && z.x > x0 && z.x < x1).sort((a, b) => b.sk - a.sk)[0];
        if (!podiel && !h?.recit && [q - 2, q + 2].every((z) => (hlasy.get(`${os}|${z}|1`) ?? []).length > N / 2)) continue; // medzera medzi dvoma celými notami nad sebou vyzerá ako tretia, model ju však nevidí
        if (!h?.recit && os === 0 && q < (rec?.q ?? vrch) && (rec || (sila < 0.78 && !(podiel > 0.6 && slabo)))) continue; const dvojica = h?.typ === "plna" && h1.filter((z) => z.dlzka[0] === "1").length > N / 2 && tu.some((z) => z !== h && z.typ === "cela"); if (dvojica) h.typ = "cela"; const ok = h?.recit || (sila >= 0.78 && (podiel > 0 || ((q >= 0 || (os === 1 && q >= -4)) && !(vRec && h.typ === "plna")))) || (sila >= 0.68 && podiel > 0.3) || (podiel > 0.5 && slabo && (!slabo.slaba || slabo.sk > 0.3 || istoty(slabo) > 0.5)) || (podiel >= 0.8 && (slabo || vRec)); if (!ok) continue;
        const lift = (v) => { const p = {}; for (const z of v) p[z.lift] = (p[z.lift] ?? 0) + 1; return Object.entries(p).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ""; };
        const tvor = (h, v) => ({ os, vyska: horna[os] - q, lift: lift(v), dlzka: h?.recit ?? (h?.mala || (h?.typ === "plna" && istoty(h) > 0.95) ? "4" : "1"), ...(h?.recit && { recit: h.recit }), ...(h && { h }), clanok: v[0]?.clanok, obluk: v[0]?.obluk, ...(v.length >= 3 && !v.some((z) => z.lift === "#") && { bezK: true }), ...(v.filter((z) => z.odrazka).length > v.length / 2 && { odrazka: true }), neiste: !h?.recit && (sila < 0.78 || !podiel) });
        noty.push(tvor(slabo, h1)); const dalsia = tu.find((z) => z !== h && Math.abs(z.x - h.x) > s * 1.6 && istoty(z) > 0.68); if (dalsia || (h2.length > N / 2 && !vRec && (h?.typ !== "cela" || [...g, ...slabe].some((z) => z !== h && z.os === os && z.q === q && z.sk > 0.6 && Math.abs(z.x - h.x) > s * 0.9 && Math.abs(z.x - h.x) < s * 3)))) noty.push(tvor(dalsia ?? (h?.recit ? { ...h, recit: undefined, typ: "cela" } : slabo), h2)); }
      if (noty.length) novy.push({ noty, x: cely[0].x });
    }
    const poradie = st.filter((c) => c.takt); let i = 0; const ciary = []; for (const c of st) { if (c.noty) i++; else if (c.ciara) { let g = null; for (let k = i - 1; k >= 0 && !g; k--) g = par.get(ev[k]); ciary.push([c, i >= n ? 1e9 : g ? g.at(-1).x + 1 : 0]); } }
    for (const [c, x] of ciary) { const k = novy.findIndex((z) => z.x > x); if (x) novy.splice(k < 0 ? novy.length : k, 0, c); } st.length = 0; st.push(...poradie, ...novy);
  } else {
    for (const [c, g] of par) { const z = [...g];
      for (const q of c.noty) { if (q.pomlcka) continue; const i = z.findIndex((h) => h.os === q.os && h.q === qZ(q)); if (i >= 0) q.h = z.splice(i, 1)[0]; }
      for (const q of c.noty) { if (q.pomlcka || q.h) continue; const spol = g.find((h) => h.os === q.os && h.q === qZ(q)); if (spol) { q.h = spol; q.spolocna = true; continue; }
        const x0 = g[0].x - s * 1.6, x1 = g.at(-1).x + s * 1.6; let b = null; for (const h of slabe) if (h.os === q.os && h.q === qZ(q) && h.x > x0 && h.x < x1 && (!b || h.sk > b.sk)) b = h; if (b) { q.h = { ...b }; continue; }
        let i = z.findIndex((h) => h.os === q.os && Math.abs(h.q - qZ(q)) === 1 && h.sk > 0.9); if (i < 0) { const m = z.filter((h) => h.os === q.os && h.sk > 0.97 && h.typ === "plna" && Math.abs(h.q - qZ(q)) <= 4); if (m.length === 1 && c.noty.filter((r) => !r.h && !r.pomlcka && r.os === q.os).length === 1) i = z.indexOf(m[0]); } if (i >= 0) { const h = z.splice(i, 1)[0]; q.h = h; q.vyska = horna[h.os] - h.q; q.opravena = true; } q.neiste = true; } }
    // recitačné noty: dĺžka podľa vytlačených čiarok
    for (const h of hl) { if (!h.recit) continue; let naj = null; for (const [c, g] of par) { if (h.x < g[0].x - s * 1.8 || h.x > g.at(-1).x + s * 1.8) continue; for (const q of c.noty) if (!q.pomlcka && q.os === h.os) { const e = Math.abs(qZ(q) - h.q); if (e <= 2 && (!naj || q.vyska > naj.q.vyska)) naj = { q, e }; } }
      if (naj) { naj.q.recit = h.recit; naj.q.dlzka = h.recit; if (naj.e) naj.q.neiste = true; } }
    if (bezNoziciek) {
      for (const c of ev) { if (par.has(c)) for (const os of [0, 1]) if (c.noty.some((q) => q.pomlcka && q.os === os)) for (const h of par.get(c)) if (h.os === os && (h.sk > 0.88 || h.recit) && !c.noty.some((q) => q.h === h || (q.os === os && q.vyska === horna[os] - h.q))) c.noty.push({ ...zHlavicky(h), neiste: true });
        c.noty = c.noty.filter((q) => !q.pomlcka); for (const q of c.noty) if (!q.recit) q.dlzka = q.h && !q.h.slaba && q.h.typ === "plna" && q.h.sk > 0.93 && !q.spolocna ? "4" : /^[248]/.test(q.dlzka) ? "4" : "1"; }
      for (const [i, g] of volne) { const d = g.filter((h) => h.recit || (h.typ === "plna" && h.sk > 0.93)); if (!d.length || g[0].x < zac + s * 0.5) continue; const pred = ev[i], k = pred ? st.indexOf(pred) : st.length - (st.at(-1)?.ciara ? 1 : 0); st.splice(k, 0, { noty: d.map(zHlavicky) }); }
    }
  }
  if (bezNoziciek) for (const c of st) { if (!c.noty) continue;
    // dve hlavičky o stupeň vedľa seba sa nezmestia nad seba: obrys plnej noty sa podobá na celú notu
    c.noty = c.noty.filter((q) => !q.h || q.dlzka !== "1" || q.h.sk > 0.8 || !c.noty.some((z) => z !== q && z.h && z.dlzka !== "1" && z.os === q.os && (Math.abs(z.vyska - q.vyska) === 1 || (z.vyska === q.vyska && z.h.typ === "plna")) && Math.abs(z.h.x - q.h.x) < s * 0.7));
    // |●| s bledými čiarkami
    if (!c.noty.some((q) => q.recit || q.h?.recit)) { const q = c.noty.filter((z) => z.os === 0 && !z.pomlcka).sort((a, b) => b.vyska - a.vyska)[0]; if (q?.h && q.dlzka === "4" && !q.h.mala && ciarka(v, q.h, 1) && (ciarka(v, q.h, -1) || posuvka(v, q.h) === "#")) { q.dlzka = "x"; q.recit = "x"; q.neiste = true; } } }
  // triola má tri noty a nad sebou číslicu; inak sú to obyčajné osminy
  { const rad = st.filter((c) => c.noty), je = (c) => c?.noty.some((q) => /^(12|24|6)$/.test(q.dlzka)); for (let i = 0; i < rad.length; i++) { if (!je(rad[i])) continue; let k = i; while (je(rad[k + 1])) k++; const n = k - i + 1; let ok = n % 3 === 0; if (ok) for (let j = i + 1; j <= k && ok; j += 3) ok = cislica(v, rad[j]); if (!ok) for (let j = i; j <= k; j++) for (const q of rad[j].noty) q.dlzka = q.dlzka === "12" ? "8" : q.dlzka === "24" ? "16" : q.dlzka === "6" ? "4" : q.dlzka; i = k; } }
  const krizne = new Set([symboly, ...ine].flatMap((v) => doStlpcov(v, osnov).st).flatMap((c) => c.noty ?? []).filter((q) => q.lift === "#").map((q) => `${q.os}|${q.vyska}`)); // výšky, pri ktorých aspoň jedno čítanie vidí krížik
  // čo o posuvke hovoria jednotlivé čítania: podiel tých, ktoré pri tejto note vidia danú posuvku
  const zarovnane = bezNoziciek ? [] : [par, ...ine.map((q) => zarovnaj(doStlpcov(q, osnov).st.filter((c) => c.noty)).par)];
  const hlasPosuvky = (c, q) => { const g = par.get(c), v = { "": 0, "#": 0, b: 0 }; let n = 0; if (g) for (const p of zarovnane) for (const [k, z] of p) if (z === g) { const m = k.noty.find((x) => !x.pomlcka && x.os === q.os && x.vyska === q.vyska); if (m) { v[m.lift] = (v[m.lift] ?? 0) + 1; n++; } } return { n, podiel: (l) => n ? (v[l] ?? 0) / n : 0 }; };
  // --- posuvky: čo je vytlačené pred notou, platí do konca taktu
  let stav = {};
  for (const c of st) { if (c.ciara) { stav = {}; continue; } if (!c.noty) continue; const noty = c.noty.filter((q) => !q.pomlcka);
    for (const q of noty) { const k = q.os * 100 + q.vyska, zaklad = zPredznamenania(tonina, P[q.vyska % 7]), doteraz = stav[k] ?? zaklad;
      const vlavo = q.h ? Math.min(q.h.x, ...noty.filter((z) => z.h && Math.abs(z.h.x - q.h.x) < s * 1.75 && z.os === q.os).map((z) => z.h.x)) : 0;
      const pri = q.h && hl.some((r) => r.recit && r.os === q.h.os && Math.abs(r.x - q.h.x) < s * (zalm ? 3 : 2.2)), vidno = q.h && !pri ? posuvka(v, { ...q.h, x: vlavo }) ?? posuvka(v, q.h) : null, zatv = q.h && zn.zatvorkyXY?.some((z) => Math.abs(z.y - q.h.y) < s * 0.8 && vlavo - z.x > s * 0.6 && vlavo - z.x < s * 3);
      let von = q.lift;
      if (q.recit || q.h?.recit) von = q.h && (zvislyKrizik(v, q.h) || [-0.35, 0, 0.5, 0.9].some((e) => posuvka(v, { ...q.h, x: q.h.x - s * e }, 2.2) === "#")) ? "#" : doteraz; // čiarky recitačnej noty sa podobajú na krížik
      else if (zatv) von = vidno === "#" ? "#" : vidno === "b" && q.lift === "b" ? "b" : ""; // v zátvorke býva len pripomenutie
      else if ((vidno === "N" && !(bezNoziciek && q.lift === "#")) || (q.odrazka && vidno)) von = "";
      else if (vidno === "#" && (q.bezK || !krizne.has(`${q.os}|${q.vyska}`))) von = zaklad === "b" ? "" : zaklad; // ani jedno čítanie krížik nevidí
      else if (vidno === "#") von = "#"; // béčko z obrazu samo nestačí, model ho musí vidieť tiež
      else if (q.lift === "b" && q.lift !== doteraz && vidno !== "b" && q.h) von = zaklad;
      else if (q.lift === "#" && bezNoziciek && !vidno && q.h && !zvislyKrizik(v, q.h)) von = doteraz;
      else if (!q.lift) von = vidno === "?" ? "" : doteraz; // odrážku musí byť vidno
      if (!bezNoziciek && !zatv && !q.recit) { const u = hlasPosuvky(c, q); // skladba s rytmom: čo zhodne vidia čítania, platí, aj keď značku v obraze nevieme určiť
        if (q.lift === "b" && von !== "b" && !(tonina >= 0 && "GDCF".includes(P[q.vyska % 7])) && vidno !== "N" && vidno !== "#" && u.n >= 2 && u.podiel("b") > 0.6) von = "b";
        else if (!q.lift && von && vidno !== "#" && !(q.h && vidno === null && [k - 7, k + 7].some((o) => stav[o] === "")) && u.n >= 2 && u.podiel("") > 0.6) von = ""; }
      // Eis, His, Ces a Fes sa v jednoduchých tóninách nevyskytujú
      if ((von === "#" && tonina < 2 && "EB".includes(P[q.vyska % 7])) || (von === "b" && tonina > -3 && "CF".includes(P[q.vyska % 7]))) von = "";
      if (von !== q.lift) q.neiste = vidno === "?" || !q.h || q.neiste; q.dbg = `${q.lift}/${vidno}/${doteraz}/${zatv ? "z" : ""}`;
      q.lift = von; stav[k] = von; } }
  for (const c of st) if (c.noty) { const uz = new Set(); c.noty = c.noty.filter((q) => { const k = `${q.os}|${q.vyska}|${q.dlzka}|${q.lift}|${q.h?.x ?? ""}`; if (jedna && uz.has(k)) return false; uz.add(k); return true; }); c.x = c.noty.find((q) => q.h)?.h.x ?? null; }
  return { stlpce: st.filter((c) => !c.noty || c.noty.length), kluc: kluc.slice(0, osnov), tonina, bezNoziciek, rytmus: bezRytmu.some((n) => /^(8|16|2)/.test(n.dlzka)) && !zn.recitacne.length };
}
export { nazov, stupen };
