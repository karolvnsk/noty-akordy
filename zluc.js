// Spojí čítanie modelu (rytmus, poradie) s tým, čo je vidno v obraze (výšky, posuvky, recitačné noty).
import { najdiHlavicky, posuvka } from "./hlavicky.js";
const P = "CDEFGAB", KRIZIKY = "FCGDAEB", ZAKLAD = { G2: 38, G1: 40, F4: 26, F3: 28, F5: 24, C1: 36, C2: 34, C3: 32, C4: 30, C5: 28 }; // stupeň hornej čiary
const stupen = (p) => +p[1] * 7 + P.indexOf(p[0]), nazov = (t) => P[t % 7] + Math.floor(t / 7);
const jeNota = (s) => /^note/.test(s.rhythm) && /^[A-G]\d$/.test(s.pitch);
export const zPredznamenania = (k, p) => k > 0 && KRIZIKY.slice(0, k).includes(p) ? "#" : k < 0 && KRIZIKY.slice(7 + k).includes(p) ? "b" : "";

/** v = výrez z vystrihni(), zn = výsledok upravZnacky(), symboly z modelu. Vráti { stlpce, kluc, tonina, bezNoziciek } */
export function zluc(v, zn, symboly) {
  if (symboly.filter((q) => /^note_(8|16|32)/.test(q.rhythm)).length >= 3) zn = { ...zn, recitacne: [] }; // v rytmickej skladbe recitačné noty nie sú
  const s = v.s, osnov = v.ciary.length, st = []; let spoj = false, tonina = 0, mamKluc = false; const kluc = [osnov === 2 ? "G2" : null, osnov === 2 ? "F4" : null];
  // --- znaky modelu do stĺpcov
  for (const q of symboly) {
    if (q.rhythm === "chord") { spoj = true; continue; }
    const os = osnov === 2 && q.position === "lower" ? 1 : 0;
    if (/^clef/.test(q.rhythm)) { if (!st.some((c) => c.noty) && !mamKluc) { const k = q.rhythm.slice(5); if (ZAKLAD[k]) kluc[os] = k; } }
    else if (/^keySig/.test(q.rhythm)) { if (!mamKluc) { tonina = +q.rhythm.split("_")[1]; mamKluc = true; } }
    else if (/^(note|rest)/.test(q.rhythm)) { const n = { os, dlzka: q.rhythm.replace(/^(note|rest)_/, ""), pomlcka: !jeNota(q), vyska: jeNota(q) ? stupen(q.pitch) : null, lift: /[#b]/.test(q.lift) ? q.lift : "", clanok: q.articulation, obluk: q.slur }; const p = st.at(-1); if (spoj && p?.noty) p.noty.push(n); else st.push({ noty: [n] }); }
    else if (/^timeSig/.test(q.rhythm)) st.push({ takt: +q.rhythm.split("/")[1] });
    else if (/barline|repeat|volta/.test(q.rhythm)) st.push({ ciara: q.rhythm });
    spoj = false;
  }
  kluc[0] ??= "G2"; const horna = kluc.map((k) => ZAKLAD[k] ?? 38), qZ = (n) => horna[n.os] - n.vyska;
  // --- hlavičky v obraze do stĺpcov
  const zac = v.lavo + s * (6.3 + Math.abs(tonina) * 1.05), kon = v.pravo - s * 0.9, { hl: vsetky, slabe } = najdiHlavicky(v, zac), hl = vsetky.filter((k) => k.x < kon);
  for (const r of zn.recitacne) { let naj = null; for (const k of hl) if (Math.abs(k.x - r.x) < s * 0.9 && k.y > r.y0 - s * 0.3 && k.y < r.y1 + s * 0.3) { const e = Math.abs(k.y - r.y); if (!naj || e < naj.e) naj = { k, e }; }
    if (naj) { naj.k.recit = r.plna ? "x" : "0"; naj.k.sk = 1; naj.k.typ = r.plna ? "plna" : "cela"; } else { const os = osnov === 2 && Math.abs(r.y - v.ciary[1] - 2 * s) < Math.abs(r.y - v.ciary[0] - 2 * s) ? 1 : 0; hl.push({ x: r.x, y: r.y, os, q: Math.round((r.y - v.ciary[os]) / s * 2), typ: r.plna ? "plna" : "cela", recit: r.plna ? "x" : "0", sk: 0.9 }); } }
  // |●| s tenkými čiarkami: zvislý ťah hneď vedľa plnej hlavičky z oboch strán
  if (zn.recitacne.length) { const { w, d } = v.obraz, naC = (y) => v.ciary.some((c) => { const k = (y - c) / s; return k > -0.3 && k < 4.3 && Math.abs(k - Math.round(k)) * s <= Math.max(1, s * 0.13); });
    const bok = (h, z, od, po) => { let naj = 0; for (let e = od; e <= po; e += 0.05) { const x = Math.round(h.x + z * e * s); let n = 0, c = 0; for (let y = Math.round(h.y - s * 0.5); y <= h.y + s * 0.5; y++) { if (naC(y)) continue; c++; n += d[y * w + x] < 140; } if (c) naj = Math.max(naj, n / c); } return naj; };
    for (const h of hl) { if (h.recit || h.os !== 0 || hl.some((r) => r !== h && r.recit && Math.abs(r.x - h.x) < s * 2.4)) continue;
      if (bok(h, -1, 1.2, 1.9) >= 0.85 && bok(h, 1, 1.2, 1.9) >= 0.85 && (h.typ !== "plna" || h.sk < 0.95)) h.recit = "0"; else if (h.typ === "plna" && posuvka(v, h) !== "#" && bok(h, -1, 0.7, 1.25) >= 0.85 && bok(h, 1, 0.7, 1.25) >= 0.85) h.recit = "x"; } }
  hl.sort((a, b) => a.x - b.x); const gs = []; for (const k of hl) { const g = gs.at(-1); if (g && k.x - g[0].x < s * 1.75) g.push(k); else gs.push([k]); }
  // zvislý ťah cez celú osnovu je taktová čiara, nie nota
  const ev = st.filter((c) => c.noty), bezRytmu = ev.flatMap((c) => c.noty).filter((n) => !n.pomlcka), dlhe = bezRytmu.filter((n) => /^[01]\.?$/.test(n.dlzka)).length, bezNoziciek = zn.recitacne.length > 0 || (dlhe >= bezRytmu.length * 0.45 && dlhe > 3 && !bezRytmu.some((n) => /^(8|16)/.test(n.dlzka)));
  // --- zarovnanie stĺpcov
  const zhoda = (c, g) => { let k = 0; const z = [...g]; for (const n of c.noty) { if (n.pomlcka) continue; const i = z.findIndex((h) => h.os === n.os && h.q === qZ(n)); if (i >= 0) { k += 1; z.splice(i, 1); } else { const j = z.findIndex((h) => h.os === n.os && Math.abs(h.q - qZ(n)) <= 2); if (j >= 0) { k += 0.35; z.splice(j, 1); } } } return k - 0.12 * z.length; };
  const n = ev.length, m = gs.length, T = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), Z = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { if (!i && !j) continue; let b = -1e9, k = 0; if (i && j) { b = T[i - 1][j - 1] + zhoda(ev[i - 1], gs[j - 1]); k = 1; } if (i && T[i - 1][j] - 0.2 > b) { b = T[i - 1][j] - 0.2; k = 2; } if (j && T[i][j - 1] - 0.05 * gs[j - 1].length > b) { b = T[i][j - 1] - 0.05 * gs[j - 1].length; k = 3; } T[i][j] = b; Z[i][j] = k; }
  const par = new Map(), volne = []; for (let i = n, j = m; i || j;) { const k = Z[i][j]; if (k === 1) { par.set(ev[i - 1], gs[j - 1]); i--; j--; } else if (k === 2) i--; else { volne.push([i, gs[j - 1]]); j--; } }
  const zHlavicky = (h) => ({ os: h.os, vyska: horna[h.os] - h.q, lift: "", dlzka: h.recit ?? (h.typ === "plna" ? "4" : "1"), h, neiste: !h.recit });
  const jedna = osnov === 1 && bezNoziciek; // samotný spev žalmu: obraz je spoľahlivejší než model
  if (jedna) {
    const cisté = hl.filter((h) => h.recit || (h.sk > 0.88 && !hl.some((r) => r.recit && Math.abs(r.x - h.x) < s * 2.1)));
    const zvysok = st.filter((c) => c.ciara || c.takt); const rad = []; for (const h of cisté) { const p = rad.at(-1); if (p && h.x - p.h.x < s * 0.9 && !h.recit && !p.h.recit && h.typ === "plna" && p.h.typ === "plna" && Math.abs(h.q - p.h.q) >= 2 && Math.abs(h.q - p.h.q) <= 7) (p.dalsie ??= []).push(zHlavicky(h)); else if (p && h.x - p.h.x < s * 0.9) { if (h.recit || h.sk > p.h.sk) rad[rad.length - 1] = zHlavicky(h); } else rad.push(zHlavicky(h)); }
    // taktové čiary ostanú tam, kde ich model dal (podľa poradia nôt)
    if (rad.length >= n * 0.6) { const xCiary = []; let i = 0; for (const c of st) { if (c.noty) i++; else if (c.ciara) { const g = ev[i - 1] && par.get(ev[i - 1]); xCiary.push([c, i >= n ? 1e9 : g ? g.at(-1).x + 1 : 0]); } }
      const novy = rad.map((q) => ({ noty: [q, ...(q.dalsie ?? [])].map(({ dalsie, ...z }) => ({ ...z, neiste: !z.h.recit && z.h.sk < 0.93 })), x: q.h.x })); for (const [c, x] of xCiary) { const k = novy.findIndex((z) => z.x > x); if (x) novy.splice(k < 0 ? novy.length : k, 0, c); } st.length = 0; st.push(...zvysok.filter((c) => c.takt), ...novy); }
  } else {
    for (const [c, g] of par) { const z = [...g];
      for (const q of c.noty) { if (q.pomlcka) continue; const i = z.findIndex((h) => h.os === q.os && h.q === qZ(q)); if (i >= 0) q.h = z.splice(i, 1)[0]; }
      for (const q of c.noty) { if (q.pomlcka || q.h) continue; const spol = g.find((h) => h.os === q.os && h.q === qZ(q)); if (spol) { q.h = spol; q.spolocna = true; continue; }
        const x0 = g[0].x - s * 1.6, x1 = g.at(-1).x + s * 1.6; let b = null; for (const h of slabe) if (h.os === q.os && h.q === qZ(q) && h.x > x0 && h.x < x1 && (!b || h.sk > b.sk)) b = h; if (b) { q.h = { ...b }; continue; }
        const i = z.findIndex((h) => h.os === q.os && Math.abs(h.q - qZ(q)) === 1 && h.sk > 0.9); if (i >= 0) { const h = z.splice(i, 1)[0]; q.h = h; q.vyska = horna[h.os] - h.q; q.opravena = true; } q.neiste = true; } }
    // recitačné noty: dĺžka podľa vytlačených čiarok
    for (const h of hl) { if (!h.recit) continue; let naj = null; for (const [c, g] of par) { if (h.x < g[0].x - s * 1.8 || h.x > g.at(-1).x + s * 1.8) continue; for (const q of c.noty) if (!q.pomlcka && q.os === h.os) { const e = Math.abs(qZ(q) - h.q); if (e <= 2 && (!naj || q.vyska > naj.q.vyska)) naj = { q, e }; } }
      if (naj) { naj.q.recit = h.recit; naj.q.dlzka = h.recit; if (naj.e) naj.q.neiste = true; } }
    if (bezNoziciek) {
      for (const c of ev) { if (par.has(c)) for (const os of [0, 1]) if (c.noty.some((q) => q.pomlcka && q.os === os)) for (const h of par.get(c)) if (h.os === os && (h.sk > 0.88 || h.recit) && !c.noty.some((q) => q.h === h || (q.os === os && q.vyska === horna[os] - h.q))) c.noty.push({ ...zHlavicky(h), neiste: true });
        c.noty = c.noty.filter((q) => !q.pomlcka); for (const q of c.noty) if (!q.recit) q.dlzka = q.h && !q.h.slaba && q.h.typ === "plna" && q.h.sk > 0.93 && !q.spolocna ? "4" : /^[248]/.test(q.dlzka) ? "4" : "1"; }
      for (const [i, g] of volne) { const d = g.filter((h) => h.recit || (h.typ === "plna" && h.sk > 0.93)); if (!d.length || g[0].x < zac + s * 0.5) continue; const pred = ev[i], k = pred ? st.indexOf(pred) : st.length - (st.at(-1)?.ciara ? 1 : 0); st.splice(k, 0, { noty: d.map(zHlavicky) }); }
    }
  }
  // --- posuvky: čo je vytlačené pred notou, platí do konca taktu
  let stav = {};
  for (const c of st) { if (c.ciara) { stav = {}; continue; } if (!c.noty) continue; const noty = c.noty.filter((q) => !q.pomlcka);
    for (const q of noty) { const k = q.os * 100 + q.vyska, zaklad = zPredznamenania(tonina, P[q.vyska % 7]), doteraz = stav[k] ?? zaklad;
      const vlavo = q.h ? Math.min(q.h.x, ...noty.filter((z) => z.h && Math.abs(z.h.x - q.h.x) < s * 1.75 && z.os === q.os).map((z) => z.h.x)) : 0;
      const pri = q.h && hl.some((r) => r.recit && r.os === q.h.os && Math.abs(r.x - q.h.x) < s * 2.2), vidno = q.h && !pri ? posuvka(v, { ...q.h, x: vlavo }) ?? posuvka(v, q.h) : null, zatv = q.h && zn.zatvorkyXY?.some((z) => Math.abs(z.y - q.h.y) < s * 0.8 && vlavo - z.x > s * 0.6 && vlavo - z.x < s * 3);
      let von = q.lift;
      if (q.recit || q.h?.recit) von = doteraz; // čiarky recitačnej noty sa podobajú na krížik
      else if (zatv) von = vidno === "#" ? "#" : vidno === "b" && q.lift === "b" ? "b" : ""; // v zátvorke býva len pripomenutie
      else if (vidno === "N") von = "";
      else if (vidno === "#") von = "#"; // béčko z obrazu samo nestačí, model ho musí vidieť tiež
      else if (q.lift === "b" && q.lift !== doteraz && vidno !== "b" && q.h) von = zaklad;
      else if (q.lift === "#" && tonina < 0 && bezNoziciek && !vidno && q.h) von = doteraz;
      else if (!q.lift) von = vidno === "?" ? "" : doteraz; // odrážku musí byť vidno
      if (von !== q.lift) q.neiste = vidno === "?" || !q.h || q.neiste; q.dbg = `${q.lift}/${vidno}/${doteraz}/${zatv ? "z" : ""}`;
      q.lift = von; stav[k] = von; } }
  for (const c of st) if (c.noty) { const uz = new Set(); c.noty = c.noty.filter((q) => { const k = `${q.os}|${q.vyska}|${q.dlzka}|${q.lift}|${q.h?.x ?? ""}`; if (jedna && uz.has(k)) return false; uz.add(k); return true; }); c.x = c.noty.find((q) => q.h)?.h.x ?? null; }
  return { stlpce: st.filter((c) => !c.noty || c.noty.length), kluc: kluc.slice(0, osnov), tonina, bezNoziciek, rytmus: bezRytmu.some((n) => /^(8|16|2)/.test(n.dlzka)) && !zn.recitacne.length };
}
export { nazov, stupen };
