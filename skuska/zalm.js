// Žalm: zloženie strany z prečítaných častí, delenie na slabiky a prenos značiek z veršov pod noty. Bez obrazovky, dá sa testovať samostatne.
import { zarovnaj } from "./znacky-textu.js";
const NUK = /^(?:ia|ie|iu|ou|[aáäeéiíoóôuúyý])/i, SPOL = /\p{L}/u;
/** Rozdelí slovo na slabiky, vráti začiatky slabík. */
export function slabiky(slovo) {
  const jadra = []; for (let i = 0; i < slovo.length;) { const m = NUK.exec(slovo.slice(i)); if (m) { jadra.push([i, i + m[0].length]); i += m[0].length; continue; } if (/[rlŕĺ]/i.test(slovo[i]) && i > 0 && !NUK.test(slovo.slice(i - 1)) && !(NUK.test(slovo.slice(i + 1))) && SPOL.test(slovo[i - 1]) && !/[ou]/i.test(slovo[i - 1])) jadra.push([i, i + 1]); i++; }
  const von = [0]; for (let k = 1; k < jadra.length; k++) { const a = jadra[k - 1][1], b = jadra[k][0], sp = slovo.slice(a, b), i = sp.replace(/ch/gi, "××").length; let z; if (i <= 1) z = a; else if (/^ch$/i.test(sp)) z = a; else { const kon = /(?:[pbtdkgfvh][rl]|ch|dz|dž|[td]v)$/i.exec(sp); z = kon && kon.index > 0 ? a + kon.index : kon && sp.length <= 2 ? a : b - (/ch$/i.test(sp) ? 2 : 1); } von.push(z); }
  return von;
}
/** Slabiky celého textu: [{ od, po }] len z písmen, čísla veršov a „R.“ sa vynechajú. */
export function slabikyTextu(t) {
  const von = []; for (const m of t.matchAll(/\p{L}+/gu)) { if (m[0] === "R" && t[m.index + 1] === ".") continue; const z = slabiky(m[0]); z.forEach((a, i) => von.push({ od: m.index + a, po: m.index + (z[i + 1] ?? m[0].length) })); }
  // predložka bez samohlásky patrí k ďalšej slabike (z prá-ce, v Pá-novi)
  return von.filter((q, i) => { if (q.po - q.od > 1 || !/[kszvKSZV]/.test(t[q.od]) || t[q.po] !== " " || !von[i + 1]) return true; von[i + 1].od = q.od; return false; });
}

/** Slová, ktoré OCR nerozdelilo na slabiky, rozloží na voľné noty vedľa. */
function rozlozSlabiky(s) {
  const st = s.stlpce, noty = st.map((c, i) => ({ c, i })).filter(({ c }) => c.noty), hore = (c) => c.noty.filter((q) => q.os === 0 && !q.pomlcka).sort((a, b) => b.vyska - a.vyska)[0];
  const volny = (k) => { const c = noty[k]?.c; return c && !c.text && hore(c) && !hore(c).okon?.length && !(st.slice(Math.min(noty[k].i, noty[k - 1]?.i ?? 0), noty[k].i).some((q) => q.ciara) && false); };
  const a = noty.findIndex(({ c }) => c.text); if (a >= 0 && /^R\.?:?$/.test(noty[a].c.text.r[0])) { const b = noty.findIndex(({ c }, i) => i > a && c.text); if (b > 0 && b - a <= 2) { noty[a].c.text.r[0] = `R.: ${noty[b].c.text.r[0]}`; delete noty[b].c.text; } }
  for (let k = 0; k < noty.length; k++) { const t = noty[k].c.text; if (!t?.r?.[0]) continue; const m = /^((?:R\.:|\d+\.)\s*)?(.*)$/.exec(t.r[0]), jed = []; let telo = m[2].replace(/\b(čo|že)(sa|si|ma|ťa|je|mi|ti)\b/giu, "$1 $2").replace(/(^|[^\p{L}])(čo|že)(sa|si|ma|ťa|mi|ti)(?!\p{L})/giu, "$1$2 $3");
    for (const w of telo.split(" ")) { const zac = w.search(/\p{L}/u); if (zac < 0) { if (jed.length) jed[jed.length - 1] += " " + w; else jed.push(w); continue; } const p = w.slice(zac), holy = /^[\p{L}]+/u.exec(p)[0], sl = slabiky(holy); sl.forEach((o, i) => jed.push((i ? "" : w.slice(0, zac)) + (i + 1 < sl.length ? holy.slice(o, sl[i + 1]) + "-" : holy.slice(o) + p.slice(holy.length)))); }
    if (jed.length < 2) { t.r[0] = (m[1] ?? "") + telo; continue; } let L = k, P = k; while (volny(L - 1)) L--; while (volny(P + 1)) P++; const je = Math.min(jed.length, P - L + 1); if (je < 2) { t.r[0] = (m[1] ?? "") + telo; continue; }
    // pri nadbytku nôt sa radšej nehádže doľava, slovo začína tam, kde je vytlačené
    let zac = P - L + 1 > jed.length ? Math.max(L, k - Math.floor(jed.length / 2)) : L; if (m[1]) zac = k; delete noty[k].c.text; for (let i = 0; i < je; i++) { const ks = i === je - 1 ? spoj(jed.slice(i)) : jed[i], c = noty[zac + i]?.c; if (!c) break; c.text = { os: t.os, r: [(i ? "" : m[1] ?? "") + ks] }; } k = Math.max(k, zac + je - 1); }
}
const spoj = (j) => j.reduce((a, b) => a.endsWith("-") ? a.slice(0, -1) + b : a ? `${a} ${b}` : b, "");

const pism = (t) => [...t].map((z, i) => ({ z, i })).filter((q) => SPOL.test(q.z));
/** Texty stĺpcov ako súvislý rad písmen: [{ z, c, i }]. */
const pismenaNot = (s) => s.stlpce.flatMap((c) => c.text?.r?.[0] ? pism(c.text.r[0].replace(/^R\.:/, "  :").replace(/— ?R\.$/, (m) => " ".repeat(m.length))).map((q) => ({ ...q, c })) : []);
/** Ktorý verš je napísaný pod touto časťou nôt? Vráti { v, m } – m[i] je poloha písmena vo verši – alebo null. */
export function versPodNotami(s, verse) {
  const n = pismenaNot(s); if (n.length < 3) return null; let naj = null; const bez = (q) => q.map((z) => z.z.normalize("NFD")[0].toLowerCase()).join(""), hl = bez(n);
  for (const v of verse) { const p = pism(v.text), i = bez(p).indexOf(hl); if (i >= 0) return { b: 1, v, n, m: n.map((_, k) => p[i + k].i) }; }
  for (const v of verse) { const p = pism(v.text), z = zarovnaj(p.map((q) => q.z).join(""), n.map((q) => q.z).join("")), rovn = z.filter((a, i) => a >= 0 && p[a].z.toLowerCase() === n[i].z.toLowerCase()).length, r = rovn / n.length, poz = z.filter((a) => a >= 0), roz = poz.length ? poz.at(-1) - poz[0] + 1 : 1e9; const b = r - Math.max(0, roz - n.length) / n.length * 0.5; if (!naj || b > naj.b) naj = { b, v, n, m: z.map((a) => a < 0 ? -1 : p[a].i) }; }
  return naj && naj.b > 0.72 ? naj : null;
}
/** Značky z veršov prenesie k slabikám pod notami (c.text.zn). */
export function znackyPodNoty(s) {
  for (const q of s.sekcie) { for (const c of q.stlpce) if (c.text) delete c.text.zn; if (q.typ === "refren") continue; const v = versPodNotami(q, s.verse); if (!v) continue;
    for (const z of v.v.zn) { const poc = new Map(); v.m.forEach((p, i) => { if (p >= z.od && p < z.po) { const { c, i: k } = v.n[i]; poc.set(c, [...(poc.get(c) ?? []), k]); } }); for (const [c, i] of poc) (c.text.zn ??= []).push({ od: Math.min(...i), po: Math.max(...i) + 1, d: z.d, ...(z.neiste && { neiste: true }) }); } }
}
/** Text pod nápevom opraví podľa verša, ktorý je na strane vytlačený ešte raz. */
function opravPodlaVersa(q, verse) {
  // slová recitované na dlhej note patria k nej, nie k ďalšej slabike
  const st = q.stlpce.filter((c) => c.noty); st.forEach((c, i) => { const p = st[i - 1]; if (!p || p.text || !p.noty.some((n) => n.dlzka === "0") || c.noty.some((n) => n.dlzka === "0") || !c.text?.r?.[0]) return; const m = /^((?:\d+\.\s)?.*\p{L}\S*)\s+(\S*\p{L}\S*)$/u.exec(c.text.r[0]); if (m) { p.text = { os: c.text.os, r: [m[1]] }; c.text.r[0] = m[2]; } });
  const zac = q.stlpce.find((c) => c.text?.r?.[0]); if (zac) zac.text.r[0] = zac.text.r[0].replace(/^(?:R\.:|\p{L}|[^\p{L}\d„“"]{1,2})\s+(?=\d{1,2}\.\s?\S)/u, "").replace(/^(?:R\.:|\p{Ll})\s+(?=\p{L}{2})/u, (m) => m === "R.: " || /^\p{Lu}/u.test(zac.text.r[0].slice(m.length)) ? "" : m);
  const v = versPodNotami(q, verse); if (!v) return; const T = v.v.text, novy = new Map();
  v.m.forEach((p, i) => { const { c, i: k } = v.n[i]; let a = p; if (a < 0) { const l = v.m[i - 1], r = v.m[i + 1]; if (l >= 0 && r === l + 2) a = l + 1; } if (!novy.has(c)) novy.set(c, []); novy.get(c).push({ k, a }); });
  const pis = (z) => SPOL.test(z ?? ""), dalsie = v.m.map((_, i) => v.m.slice(i + 1).find((a) => a >= 0) ?? -1); let pred = -1, por = 0;
  for (const [c, zz] of novy) { const t = [...c.text.r[0]], von0 = t.map((z) => z); for (const { k, a } of zz) { const dal = dalsie[por++]; if (a < 0) { if (pred >= 0 && !pis(T[pred + 1]) || (dal >= 0 && dal === pred + 1)) von0[k] = ""; continue; } // písmeno navyše
      const med = pred >= 0 ? T.slice(pred + 1, a) : ""; if (med && k > 0 && pis(t[k - 1])) { if (/\s/.test(med) && !SPOL.test(med)) von0[k - 1] += med.replace(/[_*+]/g, "").replace(/\s+/g, " "); else if (/^\p{L}{1,2}$/u.test(med)) von0[k - 1] += med; } else if (k === 0 && pred >= 0) { const m = /(?:^|[^\p{L}])(\p{L}{1,2})$/u.exec(med); if (m) von0[k] = m[1] + von0[k]; }
      if (pis(T[a])) von0[k] = von0[k].slice(0, -1) + T[a]; pred = a; } const t2 = von0;
    // číslica uprostred slova je zle prečítaná spojovník alebo písmeno
    let von = t2.join(""); if (!/[-\p{L}]$/u.test(von)) { const po = /^[,;:.!?“”"’‘]+/.exec(T.slice(pred + 1)); von = von.replace(/[^\p{L}\s]+$/u, "") + (po ? po[0] : /^\p{L}/u.test(T.slice(pred + 1)) ? "-" : ""); } else if (/\p{L}$/u.test(von)) { const po = /^[,;:.!?“”"’‘]+/.exec(T.slice(pred + 1)); if (po) von += po[0]; else if (/^\p{L}/u.test(T.slice(pred + 1))) von += "-"; }
    c.text.r[0] = von.replace(/(\p{L})\d(\p{L})/gu, "$1$2").replace(/^(?:R\.:|[A-Z]?\d+\.)\s*/, ""); }
  const prvy = novy.keys().next().value, c0 = /^(\d+\.)\s?_*\s*/.exec(T); if (c0 && prvy && v.m.find((a) => a >= 0) <= c0[0].length + 1) prvy.text.r[0] = `${c0[1]} ${prvy.text.r[0]}`;
  // pomlčka „— R.“ na konci verša
}

/** Značka patrí celej slabike: kúsok, ktorý presahuje do susednej, sa odreže, a chýbajúca samohláska sa doplní. */
export function naSlabiky(v) {
  const sl = slabikyTextu(v.text), von = []; for (const z of v.zn) { const cast = sl.map((s) => ({ s, n: Math.min(s.po, z.po) - Math.max(s.od, z.od) })).filter((q) => q.n > 0); if (!cast.length) continue; const dl = Math.max(...cast.map((q) => q.n)); let dobre = cast.filter((q) => q.n > (q.s.po - q.s.od) / 2 || (q.n === dl && q.n > (z.po - z.od) / 2)); if (!dobre.length) dobre = cast.filter((q) => q.n === dl).slice(0, 1);
    const a = dobre[0].s, b = dobre.at(-1).s; let od = Math.max(z.od, a.od), po = Math.min(z.po, b.po); const jadro = v.text.slice(b.od, b.po).search(/[aáäeéiíoóôuúyý]/i); if (jadro >= 0) po = Math.max(po, b.od + jadro + 1); if (a.od < od && od - a.od <= 1) od = a.od; if (z.d === "obluk" && po < b.po && b.po - po <= 1) po = b.po; const q = { ...z, od, po }; if (!von.some((y) => y.d === q.d && y.od === od && y.po === po)) von.push(q); }
  return von;
}

/** Zloží skladbu typu žalm z výsledkov čítania jednej strany alebo viacerých strán. */
/** Nápev bez nožičiek: má celé alebo recitačné noty a nijaké osminové ani polové. */
const jeNapev = (q) => { const d = q.stlpce.flatMap((c) => c.noty ?? []).filter((n) => !n.pomlcka).map((n) => n.dlzka); return d.some((z) => /^(x|0|1)/.test(z)) && !d.some((z) => /^(8|16|2)|\.$/.test(z)); };
/** Časté chyby pri čítaní veľkej kurzívy v nadpise. */
const opravNadpis = (t) => t.replace(/(?<!\p{L})S ?V ?[AÄ] ?T ?(?=(?:EJ|ÉHO|EHO|Ý|Á|Í|ÝCH)(?!\p{L}))/gu, "SVÄT").replace(/(^|\s)(rok|roku|v roku) Á(?!\p{L})/giu, "$1$2 A").replace(/(^|\s)(rok|roku|v roku) Č(?!\p{L})/giu, "$1$2 C").replace(/(\d\. )(Jan|Feb|Mar|Apr|Máj|Jún|Júl|Aug|Sep|Okt|Nov|Dec)(?=\p{Ll})/gu, (_, a, b) => a + b.toLowerCase()).replace(/(?<=\p{Lu}{2})VEHO(?!\p{L})/gu, "VÉHO");
export function zlozZalm(vysledky) {
  const von = { sekcie: [], verse: [], hlava: { nad: "", titul: "", pod: "" }, cislo: "", man: false, aleluja: "", zdroj: "", poznamka: "", neiste: [] }; let cislo = 0;
  vysledky.forEach((r, st) => {
    const o = r.ozdoba ?? { verse: [], hlava: [], podNotami: [], neiste: [] }, moje = r.sekcie.map((q, i) => ({ ...q, zalm: true, bezNoziciek: q.bezNoziciek || (i > 0 && jeNapev(q)), strana: st, typ: r.bok?.[i] ? "dodatok" : i === 0 && (!q.bezNoziciek || !/^\d/.test(q.stlpce.find((c) => c.text?.r?.[0])?.text.r[0] ?? "1")) ? "refren" : "napev" })); const verse = o.verse.filter((q) => /^\d/.test(q.text) || (q.text.length > 14 && !o.verse.some((z) => /^\d/.test(z.text)))).map((v) => ({ ...v, zn: v.zn ?? [], neiste: v.neiste ?? [] }));
    // za „— R.“ verš končí, zvyšok riadka je cudzí text
    for (const v of verse) { const m = /— ?[_\s]*R\.(?!\p{L})/u.exec(v.text); if (!m || m.index < 10) continue; const t = v.text.slice(0, m.index) + "— R."; v.zn = v.zn.filter((q) => q.po <= m.index); v.neiste = v.neiste.filter(([, b]) => b <= m.index); v.text = t; }
    for (const v of verse) v.zn = naSlabiky(v); for (const q of moje) { for (const c of q.stlpce) if (c.text?.r?.[0]) c.text.r[0] = c.text.r[0].replace(/0(?=\p{L})|(?<=\p{L})0/gu, "o").replace(/([^.])\.\.$/, "$1."); if (q.typ === "refren") rozlozSlabiky(q); else opravPodlaVersa(q, verse); }
    // tá istá značka je vytlačená aj pod notami: ak sa líši, treba ju skontrolovať
    moje.forEach((q, i) => { if (q.typ === "refren") return; const v = versPodNotami(q, verse); if (!v) return; for (const p of o.podNotami.filter((z) => z.sustava === i)) for (const ri of p.riadky) { if (!ri.zn.length || ri.t.length < v.n.length * 0.6) continue; const cisty = pism(ri.t), z = zarovnaj(v.v.text, cisty.map((a) => a.z).join("")); const kde = (g) => cisty.map((a, j) => a.i >= g.od && a.i < g.po ? z[j] : -1).filter((a) => a >= 0); for (const g of ri.zn) { const w = kde(g); if (!w.length || w.length < g.po - g.od) continue; const mi = v.v.zn.filter((y) => w.some((a) => a >= y.od && a < y.po)); if (mi.length && !mi.some((y) => y.d === g.d)) mi[0].neiste = true; } } });
    for (const q of moje) for (const c of q.stlpce) for (const n of c.noty ?? []) { n.id = `n${++cislo}`; for (const k of ["ozac", "okon"]) if (n[k]) n[k] = n[k].map((z) => `${st}:${z}`); }
    von.sekcie.push(...moje); von.verse.push(...verse); for (const k of ["cislo", "aleluja", "zdroj", "poznamka"]) if (!von[k] && o[k]) von[k] = o[k]; von.man ||= !!o.man; von.neiste.push(...(o.neiste ?? []));
    if (!von.hlava.titul && o.hlava?.length) { const velke = (t) => { const p = t.replace(/\P{L}/gu, ""); return p.length > 2 && p === p.toUpperCase(); }, a = o.hlava.findIndex((l) => velke(l.t)); let b = a; while (b >= 0 && b < o.hlava.length && velke(o.hlava[b].t)) b++; const sp = (l) => opravNadpis(l.map((q) => q.t).join(" ")); von.hlava = a < 0 ? { nad: "", titul: sp(o.hlava), pod: "" } : { nad: sp(o.hlava.slice(0, a)), titul: sp(o.hlava.slice(a, b)).replace(/^[Il]\. (?=\p{Lu})/u, "1. "), pod: sp(o.hlava.slice(b)) }; }
  });
  // verše vytlačené len pod notami majú čísla pred prvým veršom v texte
  { const prvy = Math.min(...von.verse.map((v) => +(/^(\d+)\./.exec(v.text)?.[1] ?? 99))), nap = von.sekcie.filter((q) => q.typ === "napev"), zac = (q) => q.stlpce.find((c) => c.text?.r?.[0])?.text; if (prvy === nap.length + 1) nap.forEach((q, i) => { const t = zac(q); if (t && !/^\d/.test(t.r[0])) t.r[0] = `${i + 1}. ${t.r[0]}`; }); }
  von.zdroj = von.zdroj.replace(/\n+/g, "; "); von.poznamka = von.poznamka.replace(/\n/g, " "); von.neiste = [...new Set(von.neiste)]; const nav = von.verse.map((v) => +(/^(\d+)\./.exec(v.text)?.[1] ?? 0)); von.verse = von.verse.filter((v, i) => !nav[i] || nav.indexOf(nav[i]) === i);
  // čo nesedí s bežnou stavbou žalmu, sa označí na kontrolu: verš bez hviezdičky alebo s dvomi, useknutý či rozhádzaný nadpis
  for (const v of von.verse) { const n = v.text.split("*").length - 1; if (n !== 1 && v.text.length > 20 && !v.neiste.some(([a, b]) => a === 0 && b === v.text.length)) v.neiste.push([0, v.text.length]); }
  const h = von.hlava, kusy = (x) => (x.match(/(?<![\p{L}.])\p{L}(?![\p{L}.])/gu) ?? []).filter((z) => !/[aioksvzABCIV]/.test(z)).length; if (!von.neiste.includes("hlava") && (!h.titul || /,$|^\d+\.\s\p{L}+$|(^|\s)\p{Lu}\.$|^SVÄT\p{Lu}+,/u.test(h.titul) || kusy(`${h.nad} ${h.titul} ${h.pod}`))) von.neiste.push("hlava");
  znackyPodNoty(von); return von;
}
export const nazovZalmu = (z) => [z.cislo, z.hlava.titul].filter(Boolean).join(" – ") || "Žalm";
const TON = ["Ces", "Ges", "Des", "As", "Es", "B", "F", "C", "G", "D", "A", "E", "H", "Fis", "Cis"], MOL = ["As", "Es", "B", "F", "C", "G", "D", "A", "E", "H", "Fis", "Cis", "Gis", "Dis", "Ais"];
/** Dur alebo mol podľa posledného basového tónu refrénu. */
export function tonina(s, posunKvint = 0) {
  const q = s.sekcie[0]; if (!q) return ""; const f = q.tonina, bas = [...q.stlpce].reverse().find((c) => c.noty?.some((n) => !n.pomlcka))?.noty.filter((n) => !n.pomlcka).sort((a, b) => a.vyska - b.vyska)[0], TR = [0, 2, 4, 5, 7, 9, 11], tr = bas ? ((TR[((bas.vyska % 7) + 7) % 7] + bas.alter) % 12 + 12) % 12 : -1, dur = ((f * 7) % 12 + 12) % 12; const i = f + posunKvint + 7;
  return tr === (dur + 9) % 12 ? `${(MOL[i] ?? "").toLowerCase()} mol` : `${TON[i] ?? ""} dur`;
}
