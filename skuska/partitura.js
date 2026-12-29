// Prečítané noty ako dáta: takty, hlasy, transpozícia a zápis MusicXML. Bez obrazovky, dá sa testovať v Node.
// sekcia = { casti: [[0], [1, 2]], kluc: [..], tonina, bezNoziciek, stlpce: [{ noty: [{ id, os, vyska, alter, dlzka, pomlcka }] } | { ciara } | { takt }] }
// vyska = stupeň (C4 = 28), alter = -1 béčko, 1 krížik; dlzka "4.", "0" = breve, "x" = čierna recitačná nota žalmu
const P = "CDEFGAB", KV = [0, 2, 4, -1, 1, 3, 5], POL = [0, 2, 4, 5, 7, 9, 11], mod = (a, n) => ((a % n) + n) % n, Q = 192;
export const poltony = (n) => Math.floor(n.vyska / 7) * 12 + POL[mod(n.vyska, 7)] + n.alter;

/** O koľko kvínt sa posunie tónina, keď sa skladba posunie o n poltónov. Vyberie zápis s najmenej posuvkami. */
export function posunKvint(tonina, n) {
  let naj = null; for (let k = -18; k <= 18; k++) { if (mod(k * 7 - n, 12)) continue; const t = Math.abs(tonina + k) * 10 + (tonina && Math.sign(tonina + k) !== Math.sign(tonina) ? 1 : 0); if (!naj || t < naj.t) naj = { t, k }; }
  return n ? naj.k : 0;
}
/** Posunie notu o n poltónov, pričom d je posun na kvintovom kruhu. */
export function posunNotu(q, n, d) {
  if (!n && !d) return { vyska: q.vyska, alter: q.alter };
  const ton = poltony(q) + n; let f = KV[mod(q.vyska, 7)] + 7 * q.alter + d; while (f > 19) f -= 12; while (f < -8) f += 12; // najviac dvojitá posuvka
  const alter = Math.floor((f + 1) / 7), st = KV.indexOf(f - alter * 7);
  return { vyska: Math.round((ton - alter - POL[st]) / 12) * 7 + st, alter };
}
export const zToniny = (t, vyska) => { const f = KV[mod(vyska, 7)]; return t > 0 && f < t - 1 ? 1 : t < 0 && f > 5 + t ? -1 : 0; };
export const menoNoty = (q, sk = true) => { const p = P[mod(q.vyska, 7)], o = Math.floor(q.vyska / 7); const m = sk ? (p === "B" ? (q.alter === -1 ? "B" : q.alter === -2 ? "Heses" : "H" + "is".repeat(Math.max(0, q.alter))) : p + (q.alter > 0 ? "is".repeat(q.alter) : q.alter < 0 ? (p === "E" || p === "A" ? "s" : "es") + (p === "E" || p === "A" ? "es" : "es").repeat(-q.alter - 1) : "")) : p + (q.alter > 0 ? "#".repeat(q.alter) : "b".repeat(-q.alter)); return m + o; };

/** Dĺžka v štvrtinách (× 192). */
export function trvanie(d) {
  if (d === "x") return Q; const m = String(d).match(/^(\d+)(G?)(\.*)$/); if (!m || m[2]) return 0; const z = m[1] === "0" ? 8 * Q : 4 * Q / +m[1]; return Math.round(z * (2 - 0.5 ** m[3].length));
}
const TYP = { 0: "breve", 1: "whole", 2: "half", 4: "quarter", 8: "eighth", 16: "16th", 32: "32nd", 64: "64th" };

/** Rozdelí stĺpce na takty a každému dá čas. Žalm bez rytmu má každý stĺpec zvlášť, aby hlasy ostali pod sebou. */
export function takty(s) {
  const von = []; let t = 0, konce = [], akt = { stlpce: [], ciara: null, takt: null };
  const zavri = (ciara, i) => { const dl = Math.max(0, t, ...konce); if (akt.stlpce.length) von.push({ ...akt, ciara, ciaraI: i, dlzka: dl }); else if (von.length && ciara) { von.at(-1).ciara = ciara; von.at(-1).ciaraI = i; } t = 0; konce = []; akt = { stlpce: [], ciara: null, takt: akt.stlpce.length ? null : akt.takt }; };
  s.stlpce.forEach((c, i) => {
    if (c.takt) { if (c.takt > 8) return; // koniec opakovania sa občas prečíta ako 16/16
      if (akt.stlpce.length) zavri(null, null); akt.takt = c.takt; return; }
    if (c.ciara) { if (/repeatStart$/i.test(c.ciara) && !/End/i.test(c.ciara)) { if (akt.stlpce.length) zavri(null, null); akt.opakuj = true; return; } return zavri(c.ciara, i); }
    akt.stlpce.push({ i, t, noty: c.noty }); for (const n of c.noty) konce.push(t + trvanie(n.dlzka));
    if (s.bezNoziciek) { zavri(null, null); return; }
    const dalej = konce.filter((k) => k > t); t = dalej.length ? Math.min(...dalej) : t;
  });
  if (akt.stlpce.length) zavri(null, null); return von;
}

/** Dlhý takt rozdelí na kúsky tam, kde sa všetky hlasy stretnú, aby sa na úzkej obrazovke zmestil do viacerých riadkov. */
export function rozdelTakty(tt, najmenej = 4) {
  return tt.flatMap((tk) => {
    const kusy = []; let kon = 0, od = 0; const st = tk.stlpce;
    st.forEach((c, i) => { if (i - od >= najmenej && st.length - i >= najmenej - 1 && c.t >= kon && c.t > st[i - 1].t) { kusy.push([od, i]); od = i; } for (const n of c.noty) kon = Math.max(kon, c.t + trvanie(n.dlzka)); });
    if (!kusy.length) return [tk]; kusy.push([od, st.length]);
    return kusy.map(([a, b], k) => { const t0 = st[a].t, posl = k === kusy.length - 1; return { ...tk, stlpce: st.slice(a, b).map((c) => ({ ...c, t: c.t - t0 })), dlzka: (posl ? tk.dlzka : st[b].t) - t0, takt: k ? null : tk.takt, opakuj: !k && tk.opakuj, ciara: posl ? tk.ciara : null, pokracuje: k > 0, delene: !posl }; });
  });
}

/** Hlasy v jednej osnove taktu: [[{ t, noty }]] */
function hlasy(tk, os, dva) {
  const v = [[], []], volny = [0, 0], prid = (h, t, noty) => { (v[h] ??= []).push({ t, noty }); volny[h] = Math.max(volny[h] ?? 0, t + Math.max(...noty.map((n) => trvanie(n.dlzka)))); };
  for (const c of tk.stlpce) { const vsetky = c.noty.filter((q) => q.os === os).sort((a, b) => (b.pomlcka ? -1 : b.vyska) - (a.pomlcka ? -1 : a.vyska)), n = vsetky.filter((q) => q.hlas === undefined), obsadene = new Set(); if (!vsetky.length) continue;
    // noty, ktorým hlas určil používateľ: horný 0 (alebo 2), dolný 1 (alebo 3)
    const dane = []; for (const q of vsetky) if (q.hlas !== undefined) { const g = dane.find((z) => z[0].hlas === q.hlas && z[0].dlzka === q.dlzka && !z[0].pomlcka && !q.pomlcka); if (g) g.push(q); else dane.push([q]); }
    for (const g of dane) { const p = g[0].hlas, h = [p, p + 2, 1 - p, 3 - p].find((z) => (volny[z] ?? 0) <= c.t && !obsadene.has(z)) ?? 4; obsadene.add(h); prid(h, c.t, g); }
    if (!n.length) continue;
    const sk = []; for (const q of n) { const g = sk.find((z) => z[0].dlzka === q.dlzka && !z[0].pomlcka && !q.pomlcka); if (g && !(dva && n.length === 2)) g.push(q); else sk.push([q]); }
    if (dva && sk.length === 1 && n.length > 2) { const p = sk[0]; sk.length = 0; sk.push([p[0]], p.slice(1)); }
    sk.forEach((g, k) => { let h = sk.length > 1 ? k : volny[0] <= c.t ? 0 : 1; while ((volny[h] ?? 0) > c.t || obsadene.has(h)) h++; prid(h, c.t, g); }); }
  return v;
}
const maDva = (tt, os) => tt.some((tk) => { let kon = 0; return tk.stlpce.some((c) => { const n = c.noty.filter((q) => q.os === os); if (!n.length) return false; const r = new Set(n.map((q) => q.dlzka)).size > 1 || c.t < kon; kon = Math.max(kon, ...n.map((q) => c.t + trvanie(q.dlzka))); return r; }); });

/** Text stĺpca, ktorý zanikne, sa pripojí k susednému stĺpcu. */
export function presunText(z, na, pred = false) {
  if (!z.text || !na) return; na.text ??= { os: z.text.os, r: [] }; const a = pred ? z.text.r : na.text.r, b = pred ? na.text.r : z.text.r;
  na.text.r = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => { const x = a[i] ?? "", y = b[i] ?? ""; return x.endsWith("-") && y ? x.slice(0, -1) + y : `${x} ${y}`.trim(); });
}
/** Presunie notu v čase o krok (smer -1 skôr, 1 neskôr): z akordu najprv vystúpi sama vedľa neho, samostatná nota sa pridá k susednému akordu. */
export function presunNotu(s, id, smer) {
  const ci = s.stlpce.findIndex((c) => c.noty?.some((n) => n.id === id)); if (ci < 0) return false; const c = s.stlpce[ci], n = c.noty.find((q) => q.id === id);
  if (c.noty.length > 1) { c.noty.splice(c.noty.indexOf(n), 1); s.stlpce.splice(smer > 0 ? ci + 1 : ci, 0, { noty: [n] }); }
  else { let k = ci + smer; while (s.stlpce[k] && !s.stlpce[k].noty) k += smer; const d = s.stlpce[k]; if (!d) return false; presunText(c, d, smer > 0); d.noty.push(n); s.stlpce.splice(ci, 1); }
  delete n.dx; delete n.pod; return true;
}

/** Indexy taktov, v ktorých nesedí počet dôb. */
export function podozrive(s) {
  if (s.bezNoziciek) return new Set(); const tt = takty(s), z = new Set(), pocty = new Map(); let menovatel = null; for (const t of tt) { if (t.takt) menovatel = t.takt; pocty.set(t.dlzka, (pocty.get(t.dlzka) ?? 0) + 1); }
  const [bezna, kolko] = [...pocty].sort((a, b) => b[1] - a[1])[0] ?? [];
  const osnov = s.casti.flat().length;
  tt.forEach((t, i) => { if (menovatel && kolko > 1 && t.dlzka !== bezna && i > 0 && i < tt.length - 1) z.add(i); if (t.dlzka % 48) z.add(i);
    for (let o = 0; o < osnov; o++) { let k = 0; for (const c of t.stlpce) for (const n of c.noty) if (n.os === o) k = Math.max(k, c.t + trvanie(n.dlzka)); if (osnov > 1 && k !== t.dlzka) z.add(i); } });
  return z;
}

const zn = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const el = (m, v) => `<${m}>${v}</${m}>`;
const POSUVKA = { "-2": "flat-flat", "-1": "flat", 0: "natural", 1: "sharp", 2: "double-sharp" };

/** Oblúčiky: nové čítanie ich má očíslované (ozac, okon), v starších skladbách sa začiatok a koniec spárujú v poradí v tej istej osnove. */
function obluky(s) {
  const zac = new Map(), kon = new Map(), otv = {}; let c = 0;
  const zacate = new Map(); for (const st of s.stlpce) for (const n of st.noty ?? []) { if (n.pomlcka) continue;
    for (const k of n.okon ?? []) { const a = zacate.get(k); if (!a) continue; const ta = a.vyska === n.vyska && a.alter === n.alter; c++; (zac.get(a.id) ?? zac.set(a.id, []).get(a.id)).push({ c, ta, dole: a.dole?.includes(k) }); (kon.get(n.id) ?? kon.set(n.id, []).get(n.id)).push({ c, ta }); }
    for (const k of n.ozac ?? []) zacate.set(k, n); }
  s.stlpce.forEach((st, i) => { if (!st.noty) return; const noty = st.noty.filter((n) => !n.pomlcka && n.obluk);
    for (const n of noty) if (/slurStop/.test(n.obluk)) { const f = (otv[n.os] ?? []).filter((z) => i - z.i <= 9 && z.i < i); if (!f.length) continue;
      const naj = f.reduce((a, z) => Math.abs(z.n.vyska - n.vyska) + (i - z.i) * 0.5 <= Math.abs(a.n.vyska - n.vyska) + (i - a.i) * 0.5 ? z : a), a = naj.n, ta = a.vyska === n.vyska && a.alter === n.alter; otv[n.os] = f.filter((z) => z !== naj); c++;
      (zac.get(a.id) ?? zac.set(a.id, []).get(a.id)).push({ c, ta }); (kon.get(n.id) ?? kon.set(n.id, []).get(n.id)).push({ c, ta }); }
    for (const n of noty) if (/slurStart/.test(n.obluk)) (otv[n.os] ??= []).push({ n, i }); });
  return { zac, kon };
}

/** Jedna časť (1 alebo 2 osnovy) ako obsah <part>. prazdne = časť v tejto sekcii nehrá. */
function castXml(s, cast, tt, { n, d, zaciatok, prvyTakt, koniec, obl, cele }) {
  const prveSlovo = {}; const dva = cast.map((os) => maDva(cele, os)), ton = s.tonina + d, celySpev = s.bezNoziciek; let menovatel = null, von = "";
  const bezna = (() => { const p = new Map(); for (const t of cele) p.set(t.dlzka, (p.get(t.dlzka) ?? 0) + 1); return [...p].sort((a, b) => b[1] - a[1])[0]?.[0]; })(); let stav = {};
  tt.forEach((tk, ti) => {
    let m = ""; if (ti === 0 || tk.takt) { menovatel = tk.takt ?? menovatel; const poc = menovatel ? Math.round(bezna / (4 * Q / menovatel)) : 0;
      m += el("attributes", (zaciatok && ti === 0 ? el("divisions", Q) : "") + (ti === 0 ? el("key", el("fifths", ton)) : "") + (tk.takt && poc ? el("time", el("beats", poc) + el("beat-type", menovatel)) : ti === 0 && !tk.takt ? `<time print-object="no">${el("senza-misura", "")}</time>` : "") + (zaciatok && ti === 0 && cast.length > 1 ? el("staves", cast.length) : "") + (ti === 0 ? cast.map((os, k) => `<clef number="${k + 1}">${el("sign", s.kluc[os][0])}${el("line", s.kluc[os][1])}</clef>`).join("") : "")); }
    if (ti === 0 && !zaciatok) m = `<print new-system="yes"/>` + m; if (tk.opakuj) m += `<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>`;
    if (ti === 0 || (!celySpev && !tk.pokracuje) || tt[ti - 1].ciara) stav = {}; let cas = 0;
    const naCas = (t) => { if (t < cas) m += `<backup>${el("duration", cas - t)}</backup>`; else if (t > cas) m += `<forward>${el("duration", t - cas)}</forward>`; cas = t; };
    // text patrí najvyššej note stĺpca v osnove, pod ktorou je napísaný
    const spevHlas = (i) => { const q = s.stlpce[i], z = q.text; return q.noty?.filter((n) => n.os === z.os && !n.pomlcka).sort((a, b) => b.vyska - a.vyska || (a.hlas ?? 0) - (b.hlas ?? 0))[0]?.hlas; }, dalsiSpev = (i) => { for (let k = i + 1; k < s.stlpce.length; k++) if (s.stlpce[k].text) return k; return i; };
    const slova = new Map(); for (const c of tk.stlpce) { const t = s.stlpce[c.i]?.text; if (!t || !cast.includes(t.os)) continue; const n1 = c.noty.filter((q) => q.os === t.os && !q.pomlcka).sort((a, b) => b.vyska - a.vyska || (a.hlas ?? 0) - (b.hlas ?? 0))[0]; if (n1) slova.set(n1, t.r.map((r, v) => { if (!r) return ""; const pred = prveSlovo[v], spo = r.endsWith("-"), iny = s.zalm && spo && spevHlas(c.i) !== spevHlas(dalsiSpev(c.i)), po = spo && !iny; prveSlovo[v] = po; if (iny) return `<lyric number="${v + 1}">${el("syllabic", pred ? "end" : "single")}${el("text", zn(r))}</lyric>`; return `<lyric number="${v + 1}">${el("syllabic", pred ? (po ? "middle" : "end") : po ? "begin" : "single")}${el("text", zn(po ? r.slice(0, -1) : r))}</lyric>`; }).join("")); }
    // posuvky v poradí, ako idú za sebou v čase
    const znak = new Map(); for (const c of tk.stlpce) for (const q of c.noty) if (!q.pomlcka && cast.includes(q.os)) { const p = posunNotu(q, n, d), k = q.os * 100 + p.vyska, ma = stav[k] ?? zToniny(ton, p.vyska); if (p.alter !== ma) znak.set(q, POSUVKA[p.alter]); stav[k] = p.alter; }
    cast.forEach((os, k) => hlasy(tk, os, dva[k]).forEach((h, hi) => { if (!h.length) return; naCas(0); const dvaTu = dva[k] || tk.stlpce.some((c) => c.noty.some((q) => q.os === os && q.hlas !== undefined));
      // trámy: noty kratšie než štvrťová v tej istej dobe
      const dobaQ = menovatel === 8 ? 1.5 * Q : Q, tram = h.map((g) => { const z = trvanie(g.noty[0].dlzka); return !celySpev && z && z < Q && !g.noty[0].pomlcka ? (s.zalm && g.noty[0].hlas !== undefined ? g.noty[0].tram ?? null : Math.floor(g.t / dobaQ)) : null; });
      h.forEach((g, gi) => { naCas(g.t); const dl = trvanie(g.noty[0].dlzka);
        g.noty.forEach((q, qi) => { const md = q.dlzka === "x" ? ["", "4", "", ""] : q.dlzka.match(/^(\d+)(G?)(\.*)$/), trio = +md[1] && +md[1] % 3 === 0, typ = s.zalm && q.dlzka === "0" ? "whole" : TYP[trio ? +md[1] * 2 / 3 : +md[1]] ?? "quarter", p = q.pomlcka ? null : posunNotu(q, n, d);
          let x = md[2] ? "<grace/>" : q.mala ? "<cue/>" : ""; if (qi) x += "<chord/>"; x += p ? el("pitch", el("step", P[mod(p.vyska, 7)]) + (p.alter ? el("alter", p.alter) : "") + el("octave", Math.floor(p.vyska / 7))) : "<rest/>"; if (!md[2]) x += el("duration", dl);
          const a = obl.zac.get(q.id) ?? [], b = obl.kon.get(q.id) ?? []; for (const z of b) if (z.ta) x += `<tie type="stop"/>`; for (const z of a) if (z.ta) x += `<tie type="start"/>`;
          x += el("voice", k * 4 + hi + 1) + el("type", typ) + "<dot/>".repeat(md[3].length); if (znak.has(q)) x += el("accidental", znak.get(q)); if (trio) x += "<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>";
          if (p) { if (celySpev) x += el("stem", "none"); else if (dvaTu && typ !== "whole" && typ !== "breve") x += el("stem", (q.hlas ?? hi % 2) ? "down" : "up"); } if (q.dlzka === "x") x += el("notehead", "normal"); if (cast.length > 1) x += el("staff", k + 1);
          if (!qi && tram[gi] !== null) { const l = tram[gi - 1] === tram[gi], r = tram[gi + 1] === tram[gi]; if (l || r) x += `<beam number="1">${l && r ? "continue" : l ? "end" : "begin"}</beam>`; }
          const ob = [...b.map((z) => z.ta ? `<tied type="stop"/>` : `<slur type="stop" number="${z.c % 6 + 1}"/>`), ...a.map((z) => z.ta ? `<tied type="start"${z.dole ? ` orientation="under"` : ""}/>` : `<slur type="start" number="${z.c % 6 + 1}"${s.zalm && celySpev && !/^[01]/.test(q.dlzka) && os === cast[0] ? ` placement="above"` : ""}/>`)].join(""); const art = (q.predel ? "<breath-mark>tick</breath-mark>" : "") + (q.art === "tenuto" ? `<tenuto placement="above"/>` : q.art === "klincek" ? `<staccatissimo placement="above"/>` : ""); if (ob || art) x += el("notations", ob + (art && el("articulations", art)));
          const slovo = g.noty.map((z) => slova.get(z)).find(Boolean); if (slovo && !qi) x += slovo; m += `<note id="${q.id}">${x}</note>`; }); cas = g.t + dl; }); }));
    naCas(tk.dlzka); const posl = ti === tt.length - 1, st = s.zalm ? (!posl ? (tk.ciara ? "regular" : celySpev || tk.delene ? "none" : "regular") : s.typ === "dodatok" ? "none" : s.stlpce.at(-1)?.hruba || tk.ciara === "bolddoublebarline" ? "light-heavy" : "light-light") : tk.ciara === "bolddoublebarline" || (posl && koniec) ? "light-heavy" : /repeatEnd/i.test(tk.ciara ?? "") ? "light-heavy" : tk.ciara === "doublebarline" || (posl && !tk.ciara) ? "light-light" : tk.ciara ? "regular" : celySpev || tk.delene ? "none" : "regular";
    m += `<barline location="right">${el("bar-style", st)}${/repeatEnd/i.test(tk.ciara ?? "") ? `<repeat direction="backward"/>` : ""}</barline>`; von += `<measure number="${prvyTakt + ti}">${m}</measure>`;
  });
  return von;
}

/** Celá skladba alebo len jedna jej sekcia ako MusicXML. n = posun v poltónoch. */
export function doXml(sekcie, { posun = 0, nazov = "", d = posunKvint(sekcie[0]?.tonina ?? 0, posun), lam = false } = {}) {
  // časti s rovnakou úlohou v rôznych sekciách patria k sebe: jednotlivé osnovy odhora, klavír alebo organ spolu
  const kluce = (s) => { let j = 0, g = 0; return s.casti.map((c) => c.length > 1 ? `B${g++}` : `A${j++}`); }, vsetky = [...new Set(sekcie.flatMap(kluce))].sort();
  const telo = Object.fromEntries(vsetky.map((k) => [k, ""])); let cislo = 1; const pripravene = sekcie.map((s) => { const cele = takty(s); return { s, cele, tt: lam && !s.bezNoziciek ? rozdelTakty(cele) : cele, k: kluce(s), obl: obluky(s) }; }).filter((x) => x.tt.length);
  pripravene.forEach(({ s, cele, tt, k, obl }, si) => { for (const kk of vsetky) { const ci = k.indexOf(kk), cast = ci >= 0 ? s.casti[ci] : null, spol = { n: posun, d, zaciatok: si === 0, prvyTakt: cislo, koniec: si === pripravene.length - 1, obl, cele };
    if (cast) telo[kk] += castXml(s, cast, tt, spol); else { const dve = kk[0] === "B", prazdny = { ...s, kluc: dve ? ["G2", "F4"] : ["G2"], stlpce: [] }; telo[kk] += castXml(prazdny, dve ? [0, 1] : [0], tt.map((t) => ({ ...t, stlpce: [] })), spol); } } cislo += tt.length; });
  const meno = (k) => k[0] === "B" ? "Organ" : "Spev";
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="4.0">${nazov ? el("work", el("work-title", zn(nazov))) : ""}<identification><encoding><software>Noty a akordy</software></encoding></identification><part-list>${vsetky.map((k, i) => `<score-part id="P${i + 1}">${vsetky.length > 1 ? `<part-name print-object="no">${meno(k)}</part-name>` : "<part-name/>"}</score-part>`).join("")}</part-list>${vsetky.map((k, i) => `<part id="P${i + 1}">${telo[k]}</part>`).join("")}</score-partwise>`;
}

/** Výsledky častí jednej sústavy (zo zluc.js) zlúči podľa vodorovnej polohy na strane. */
export function zlozSustavu(casti) {
  let os = 0; const poradie = casti.map((c) => { const z = os; os += c.osnov; return z; }), hl = casti.reduce((a, c, i) => c.osnov > casti[a].osnov ? i : a, 0);
  const st = casti.map((c, i) => { const r = c.stlpce.map((q) => q.noty ? { x: q.x == null ? null : c.x0 + q.x / c.k, noty: q.noty.map((n) => ({ ...n, os: n.os + poradie[i] })) } : { ...q, x: null }); r.forEach((q, j) => { if (q.x !== null) return; let a = j, b = j; while (a >= 0 && r[a].x === null) a--; while (b < r.length && r[b].x === null) b++; const xa = r[a]?.x ?? c.x0, xb = r[b]?.x ?? c.x0 + 1280 / c.k; q.x = xa + (xb - xa) * (j - a) / (b - a); }); return r; });
  const zaklad = st[hl], sk = casti[hl].s / casti[hl].k; st.forEach((r, i) => { if (i === hl) return; for (const q of r) { if (!q.noty) continue; let naj = null; for (const z of zaklad) if (z.noty && !z.noty.some((n) => q.noty.some((m) => m.os === n.os)) && Math.abs(z.x - q.x) < sk * 1.4 && (!naj || Math.abs(z.x - q.x) < Math.abs(naj.x - q.x))) naj = z; if (naj) naj.noty.push(...q.noty); else { const k = zaklad.findIndex((z) => z.x > q.x); zaklad.splice(k < 0 ? zaklad.length : k, 0, q); } } });
  return { casti: casti.map((c, i) => Array.from({ length: c.osnov }, (_, k) => poradie[i] + k)), kluc: casti.flatMap((c) => c.kluc), tonina: casti[hl].tonina, bezNoziciek: casti.some((c) => c.bezNoziciek) && !casti.some((c) => c.rytmus), okraj: casti[hl].okraj, stlpce: zaklad };
}
/** Sústavy s rovnakou stavbou za sebou sú jedna súvislá časť skladby. */
export function spojSustavy(s) {
  const von = []; for (const q of s) { const p = von.at(-1), kon = p?.stlpce.at(-1)?.ciara; const rytmus = p && !p.bezNoziciek && !q.stlpce.some((c, i) => c.takt && i < 2), okraj = p?.okraj; delete p?.okraj; if (p && (kon !== "bolddoublebarline" || rytmus) && JSON.stringify([p.casti, p.tonina, p.bezNoziciek]) === JSON.stringify([q.casti, q.tonina, q.bezNoziciek])) { if (kon === "bolddoublebarline") p.stlpce.at(-1).ciara = okraj ? "barline" : "doublebarline"; p.stlpce.push(...q.stlpce); p.okraj = q.okraj; } else von.push(q); }
  delete von.at(-1)?.okraj; return von;
}
