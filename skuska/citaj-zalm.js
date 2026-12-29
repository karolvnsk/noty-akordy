// Text žalmu: nadpis, číslo žalmu, verše so značkami, aleluja a zdroj. Neistý text a značky sa označia, nič sa nedomýšľa.
import { skvrny } from "./riadky.js";
import { bodkociarka, jeText, riadkyPriNotach, zlozSlohy } from "./text-not.js";
import { najdiZnacky, prenesZnacky, zarovnaj } from "./znacky-textu.js";
const OKRAJ = 16;
function platno(p) {
  const c = Object.assign(document.createElement("canvas"), { width: p.w + 2 * OKRAJ, height: p.h + 2 * OKRAJ }), x = c.getContext("2d"), q = x.createImageData(p.w, p.h); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  for (let a = 0; a < p.d.length; a++) { q.data[a * 4] = q.data[a * 4 + 1] = q.data[a * 4 + 2] = p.d[a]; q.data[a * 4 + 3] = 255; } x.putImageData(q, OKRAJ, OKRAJ); return c;
}
/** Z výrezu „Ž 51“ nechá len číslice: prvé písmeno (aj s mäkčeňom) sa zmaže. */
export function cislice(p) {
  const K = skvrny(p.d, p.w, p.h, 150, 1).filter((k) => k.b.length > p.s * p.s * 0.05), vel = K.filter((k) => k.y1 - k.y0 > p.s * 1.1).sort((a, b) => a.x0 - b.x0); if (vel.length < 2) return null; const prve = vel[0], cis = vel.slice(1), x0 = cis[0].x0, d = new Uint8Array(p.d.length).fill(255);
  for (const k of cis) for (const z of k.b) for (let e = -2; e <= 2; e++) for (let f = -2; f <= 2; f++) { const q = z + e * p.w + f; if (q >= 0 && q < d.length) d[q] = p.d[q]; } return cis[0].x0 > prve.x0 + p.s * 0.6 && x0 < p.w ? { ...p, d } : null;
}
/** Šikmé písmo postaví rovno. */
const postav = (p, k = 0.22) => { const w = p.w + Math.ceil(p.h * k), d = new Uint8Array(w * p.h).fill(255); for (let y = 0; y < p.h; y++) { const o = Math.round(y * k); for (let x = 0; x < p.w; x++) d[y * w + x + o] = p.d[y * p.w + x]; } return { ...p, w, d }; };
/** Otočí obraz o 90° v smere hodinových ručičiek: text tlačený zdola nahor bude vodorovne. */
const otoc = (p) => { const d = new Uint8Array(p.w * p.h); for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) d[x * p.h + (p.h - 1 - y)] = p.d[y * p.w + x]; return { ...p, w: p.h, h: p.w, d }; };
const riadkyZ = (data) => (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((z) => z.lines));
const pismenaSlov = (slova) => slova.flatMap((w) => w.symbols.flatMap((g) => [...g.text].map((t) => ({ t, x0: g.bbox.x0 - OKRAJ, x1: g.bbox.x1 - OKRAJ, y0: g.bbox.y0 - OKRAJ, y1: g.bbox.y1 - OKRAJ, istota: w.confidence }))));

/** Jeden pás s veršami -> verše [{ text, zn: [{ od, po, d, neiste }], neiste: [[od, po]] }]. Zalomenie veršu ostane ako nový riadok. */
/** Čísla veršov stoja pod sebou: čo je naľavo od nich, patrí k textu na okraji, a zle prečítané číslo sa doplní podľa poradia. */
export function cislaVersov(riadky, s) {
  const jeCislo = (t) => /^\P{L}?\d{1,2}[.,]$/u.exec(t), hole = (t) => /^\d{1,2}$/.test(t), kand = riadky.flatMap((l) => l.slice(0, 3).filter((w) => jeCislo(w.text)).slice(0, 1).map((w) => w.x0)).sort((a, b) => a - b); if (kand.length < 2) return riadky; const st = kand[kand.length >> 1], blizko = (w) => Math.abs(w.x0 - st) < s * 2.2;
  const von = riadky.map((l) => { const v = l.filter((w) => w.x1 > st - s * 0.5), i = v.slice(0, 3).findIndex((w) => (jeCislo(w.text) || hole(w.text)) && blizko(w)); return i > 0 ? v.slice(i) : v; }).filter((l) => l.length);
  const cis = von.map((l) => (jeCislo(l[0].text) || hole(l[0].text)) && blizko(l[0]) ? +l[0].text.replace(/\D/g, "") : null), _ = cis.forEach((n, i) => { const p = cis.slice(0, i).findLast((q) => q != null); if (p != null && n > p + 3 && [1, 2].includes((n % 10) - (p % 10))) cis[i] = p + (n % 10) - (p % 10); }), zn = cis.filter((n) => n != null), roz = zn.slice(1).map((n, i) => n - zn[i]).filter((n) => n > 0), krok = roz.length && roz.filter((n) => n === 2).length > roz.length / 2 ? 2 : 1;
  return von.map((l, i) => { const w = l[0]; if (cis[i] != null) return [{ ...w, text: `${cis[i]}.` }, ...l.slice(1)]; if (!blizko(w) || w.x0 > st + s * 1.2 || l.length < 3 || w.text.length > 4 || /^\p{Ll}{2}/u.test(w.text) || w.x1 > st + s * 4) return l;
    const pred = cis.slice(0, i).findLast((n) => n != null), po = cis.slice(i + 1).find((n) => n != null), n = pred != null && po - pred === 4 ? pred + 2 : pred != null ? pred + krok : po != null ? po - krok : 0; if (l.slice(1).reduce((a, z) => a + (z.istota ?? 90), 0) / (l.length - 1) < 72 || n < 1 || (po != null && n >= po)) return l; cis[i] = n; return [{ ...w, text: `${n}.`, doplnene: true }, ...l.slice(1)]; });
}
function verse(p, data) {
  const riad0 = riadkyZ(data).map((l) => ({ l, w: l.words.filter((w) => w.text.trim() && !(/^\p{Lu}{6,}$/u.test(w.text) && w.confidence < 70)) })).filter((q) => q.w.length && (/^\d/.test(q.w[0].text) || q.w.reduce((a, w) => a + w.confidence, 0) / q.w.length > 40)), upr = cislaVersov(riad0.map((q) => q.w.map((w) => ({ text: w.text, x0: w.bbox.x0, x1: w.bbox.x1, istota: w.confidence, w }))), p.s);
  const r = upr.map((q) => { const slova = q.map((z) => z.text === z.w.text ? z.w : { ...z.w, text: z.text, confidence: Math.max(70, z.w.confidence), symbols: [...z.text].map((t, k, v) => ({ text: t, bbox: { ...z.w.bbox, x0: z.w.bbox.x0 + (z.w.bbox.x1 - z.w.bbox.x0) * k / v.length, x1: z.w.bbox.x0 + (z.w.bbox.x1 - z.w.bbox.x0) * (k + 1) / v.length } })) }); return { slova, bbox: { y0: Math.min(...slova.map((w) => w.bbox.y0)), y1: Math.max(...slova.map((w) => w.bbox.y1)) } }; }).map((l) => ({ slova: l.slova, y: (l.bbox.y0 + l.bbox.y1) / 2 - OKRAJ })).filter((l) => l.slova.length && l.slova.some((w) => /\p{L}{2}/u.test(w.text))).sort((a, b) => a.y - b.y), surove = { w: p.w, h: p.h, d: p.surove };
  const pism = r.map((l) => pismenaSlov(l.slova)), von = [];
  r.forEach((l, i) => {
    const dobre = l.slova.map((w) => ({ text: bodkociarka(p, OKRAJ, w), istota: w.confidence, x: w.bbox.x0 - OKRAJ })), vys = p.s * 0.7, hv = p.hviezdy.filter((q) => { const naj = r.map((z, j) => ({ j, d: Math.abs(z.y - (q.y + vys)) })).sort((a, b) => a.d - b.d)[0]; return naj.j === i && naj.d < p.s * 2; });
    // samotné čiarky a zvyšky liniek nie sú slová
    const smeti = (w) => /^[_|lI!¦—–.:;,„“"'‚‘’~=-]+$/.test(w.text) && !/^[—–-]$/.test(w.text), slova = l.slova.filter((w, j) => !smeti(dobre[j]));
    const zoz = slova.length ? najdiZnacky(surove, pismenaSlov(slova), pism[i + 1], p.h) : { znacky: [], linky: [], zvisle: [] };
    // poskladaný riadok: slová, hviezdičky, linky a zvislé značky zľava doprava
    const prvky = slova.map((w) => ({ x: w.bbox.x0 - OKRAJ, t: bodkociarka(p, OKRAJ, w), w })); for (const q of hv) prvky.push({ x: q.x, t: q.z }); for (const q of zoz.linky) prvky.push({ x: q.x0, t: "_".repeat(Math.max(2, Math.min(14, Math.round(q.sirka / 1.25)))) }); for (const x of zoz.zvisle) if (!l.slova.some((w) => x > w.bbox.x0 - OKRAJ && x < w.bbox.x1 - OKRAJ - p.s * 0.3)) prvky.push({ x, t: "|" }); prvky.sort((a, b) => a.x - b.x);
    let hruby = "", poz = []; const slabo = []; for (const q of prvky) { if (hruby) hruby += " "; const od = hruby.length; if (q.w) { const n = q.w.symbols.reduce((a, g) => a + g.text.length, 0); for (let k = 0; k < n; k++) poz.push(Math.min(od + k, od + q.t.length - 1)); if (q.w.confidence < 62 && /\p{L}{2}/u.test(q.t)) slabo.push({ od, po: od + q.t.length }); } hruby += q.t; }
    const zn = zoz.znacky.map((z) => ({ od: poz[z.od], po: poz[z.po] + 1, d: z.d, ...(z.neiste && { neiste: true }) }));
    // vyčistenie čísla, „— R.“ a bežných zámen; značky idú s písmenami
    const holy = zlozSlohy([prvky.filter((q) => q.w || /^[*+]$/.test(q.t)).map((q) => ({ text: q.t, istota: q.w?.confidence ?? 95 }))])[0] ?? prvky.filter((q) => q.w).map((q) => q.t).join(" ");
    const znova = vloz(hruby, holy), z2 = prenesZnacky(hruby, znova, zn), n2 = prenesZnacky(hruby, znova, slabo).map((q) => [q.od, q.po]);
    const nova = /^\d{1,2}\s?[.,]/.test(znova), text = znova.replace(/^(\d{1,2})\s?[.,]\s*/, "$1. ").replace(/^(\d{1,2}\. (?:_+ )?)1 (?=\p{Ll})/u, "$1I ").replace(/apl(?=ň(?:a|u|aš|ajú|ať|al|ala|alo|ali)(?!\p{L}))/gu, "apĺ").replace(/\((\d{1,2})\)$/, "($1.)");
    const posun = text.length - znova.length, riad = { text, zn: z2.map((q) => ({ ...q, od: q.od + posun, po: q.po + posun })), neiste: n2.map(([a, b]) => [a + posun, b + posun]) }; if (!jeText([{ text, istota: 90 }]) && !nova) return;
    if (nova || !von.length) von.push({ ...riad, y: l.y }); else { const v = von.at(-1), o = v.text.length + 1; v.text += "\n" + riad.text; v.zn.push(...riad.zn.map((q) => ({ ...q, od: q.od + o, po: q.po + o }))); v.neiste.push(...riad.neiste.map(([a, b]) => [a + o, b + o])); }
  });
  if (von.length > 1 && !/^\d/.test(von[0].text)) von.shift();
  return von.map(({ y, ...v }) => v);
}
/** Do vyčisteného textu vráti linky na vyplnenie a zvislé značky z pôvodného riadka. */
function vloz(hruby, holy) {
  const bez = hruby.replace(/(_+|\|)( |$)/g, (m) => " ".repeat(m.length)), z = zarovnaj(bez, holy), von = [...holy]; const vkl = []; for (const m of hruby.matchAll(/_+|(?<= |^)\|(?= |$)/g)) { let k = z.findIndex((s) => s > m.index); if (k < 0) k = holy.length; vkl.push([k, m[0]]); }
  for (const [k, t] of vkl.reverse()) von.splice(k, 0, ...(k >= holy.length ? " " + t : t + " ")); return von.join("").replace(/([^\s_])(_+)/g, "$1 $2").replace(/ {2,}/g, " ").trim();
}
/** „Aleluja IT, č. I“ -> „Aleluja II, č. 1“: rímske a arabské čísla sa v šikmom písme pletú. */
export const upravOdkaz = (t) => t.replace(/(Aleluja\s+|evanjeliom\s+)([IVXTl1]+)(?=,)/gi, (_, a, b) => a + b.replace(/[Tl1]/g, "I")).replace(/č\.\s*([\dIlS$]{1,2})(?![\p{L}\d])/gu, (_, a) => "č. " + a.replace(/[Il]/g, "1").replace(/[S$]/g, "5"));
const cisty = (t) => t.replace(/\s+/g, " ").replace(/^[^\p{L}\p{N}„(]+|[^\p{L}\p{N}.,;:!?)“”$]+$/gu, "").trim();

/** Šikmý nadpis sa občas rozpadne na dva kusy v jednom riadku: poradie je najprv zhora nadol, potom zľava doprava. */
function poradie(r) {
  const st = (l) => (l.bbox.y0 + l.bbox.y1) / 2, von = []; for (const l of [...r].sort((a, b) => st(a) - st(b))) { const g = von.at(-1); if (g && Math.abs(st(g[0]) - st(l)) < (l.bbox.y1 - l.bbox.y0) * 0.75) g.push(l); else von.push([l]); } return von.flatMap((g) => g.sort((a, b) => a.bbox.x0 - b.bbox.x0));
}
function zmensi(p, k) { const w = Math.round(p.w * k), h = Math.round(p.h * k), d = new Uint8Array(w * h), n = 1 / k; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, c = 0; for (let Y = Math.floor(y * n); Y < Math.min(p.h, (y + 1) * n); Y++) for (let X = Math.floor(x * n); X < Math.min(p.w, (x + 1) * n); X++) { s += p.d[Y * p.w + X]; c++; } d[y * w + x] = s / c; } return { ...p, w, h, d }; }

export async function precitajTextZalmu(pasy, kusy, hlas = () => {}) {
  const LIB = new URL("./lib/tesseract/", import.meta.url).href, { default: T } = await import("./lib/tesseract/tesseract.esm.min.js");
  const w = await T.createWorker("slk", 1, { workerPath: LIB + "worker.min.js", corePath: LIB, langPath: LIB, workerBlobURL: false, cacheMethod: "none", gzip: true });
  const von = { texty: [], podNotami: [], verse: [], hlava: [], cislo: "", aleluja: "", zdroj: "", poznamka: "", man: false, neiste: [] };
  const citaj = async (p) => { const c = platno(p), { data } = await w.recognize(c, {}, { blocks: true, text: false }); c.width = c.height = 0; return data; };
  try {
    await w.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" }); let n = 0; const spolu = pasy.length + kusy.length;
    for (const p of pasy) { hlas(`Čítam text ${++n} / ${spolu}`); let c = 0; for (const v of p.d) c += v < 150; if (c < p.s * p.s) continue; const data = await citaj(p);
      if (p.kde === "slohy") { von.verse.push(...verse(p, data)); continue; }
      const riadky = riadkyPriNotach(data, p, OKRAJ); von.texty.push({ sustava: p.sustava, os: p.os, kde: p.kde, riadky });
      const rr = riadkyZ(data).map((l) => l.words.filter((z) => /[\p{L}\p{N}]/u.test(z.text))).filter((l) => l.length && l.map((z) => z.text).join("").length > 2), pi = rr.map(pismenaSlov);
      // hviezdička alebo krížik nad deliacou čiarou
      if (riadky.length) von.podNotami.push({ sustava: p.sustava, os: p.os, kde: p.kde, riadky: rr.map((l, i) => { const z = najdiZnacky({ w: p.w, h: p.h, d: p.surove }, pi[i], pi[i + 1], p.kde === "nad" ? p.h : p.h); return { t: pi[i].map((q) => q.t).join(""), zn: z.znacky.map(({ od, po, d, neiste }) => ({ od, po: po + 1, d, ...(neiste && { neiste }) })) }; }) }); }
    // číslo žalmu je krátke a šikmé: písmeno Ž sa odreže, číslice sa prečítajú viackrát a rozhodne väčšina
    const cislo = async (p, prve) => { const cc = cislice(p), hlasy = new Map(), daj = (t, v) => { if (/^[1-9]\d{0,2}$/.test(t) && +t <= 150) hlasy.set(t, (hlasy.get(t) ?? 0) + v); }; daj(prve, 1.5);
      await w.setParameters({ tessedit_pageseg_mode: "7", tessedit_char_whitelist: cc ? "0123456789" : "Ž0123456789" }); const c = cc ?? p; for (const q of [c, postav(c), zmensi(c, 0.68), postav(zmensi(c, 0.68)), postav(zmensi(c, 0.8), 0.12)]) for (const l of riadkyZ(await citaj(q))) daj(l.words.map((z) => z.text).join("").replace(/[\sŽ]/g, ""), 0.4 + l.confidence / 100);
      await w.setParameters({ tessedit_pageseg_mode: "6", tessedit_char_whitelist: "" }); const r = [...hlasy].sort((a, b) => b[1] - a[1]); if (!r.length) return ""; if (r[1] && r[1][1] > r[0][1] * 0.5) von.neiste.push("cislo"); return r[0][0]; };
    for (const p of kusy) { hlas(`Čítam text ${++n} / ${spolu}`);
      const skus = async (q) => { const R = riadkyZ(await citaj(q)), r = poradie(R).map((l) => ({ t: cisty(l.words.filter((z) => z.confidence > 25 || z.text.length > 3).map((z) => z.text).join(" ")), i: l.confidence, v: l.bbox.y1 - l.bbox.y0 })).filter((l) => /[\p{L}\p{N}]/u.test(l.t) && (l.i > 72 || (l.i > 45 && l.t.length > 7) || (l.i > 40 && /^Rok\s\S$/.test(l.t)))); return { r, vsetko: R.map((l) => l.words.map((z) => z.text).join(" ")).join(" ").trim(), body: r.reduce((a, l) => a + Math.max(0, l.i - 40) * l.t.length, 0) }; };
      let v = await skus(p); if (p.druh !== "man" && v.r.some((l) => l.i < 88)) { const b = await skus(zmensi(p, 0.68)); if (b.body > v.body) v = b; } if (p.druh === "man") { if (v.r.some((l) => /\bma[nmu]\b/i.test(l.t))) von.man = true; continue; }
      let zvisle = false; if (p.H > p.W * (p.hore ? 1.6 : 0.7)) { const b = await skus(otoc(p)); if (b.body > v.body) { v = b; zvisle = true; } } const jeCisloZalmu = !von.cislo && !zvisle && p.druh === "blok" && !p.hore && p.W < p.H * 3 && p.W > p.H * 1.1 && p.h < p.s * 8.5 && /^[ŽZ2]/.test(v.vsetko); if (jeCisloZalmu) { const c = await cislo(p, v.vsetko.replace(/\s/g, "").slice(1).replace(/S/g, "5").replace(/[Il|]/g, "1").replace(/O/g, "0").replace(/B/g, "8")); if (c) { von.cislo = "Ž " + c; continue; } }
      if (!v.r.length) continue; const t = v.r.map((l) => l.t).join("\n"), slabe = v.r.some((l) => l.i < 78);
      const daj = (k, x) => { von[k] = von[k] ? von[k] + "\n" + x : x; if (slabe) von.neiste.push(k); }; let m;
      if (!zvisle && (m = /^[ŽZ2]\s?([\dSIlOB]{1,3}[a-z]?)$/.exec(t) ?? /^((?:Iz|Ez|Ex|Dn|Jer|Lk|Jdt|Flp|Kol|Tob|Zjv)\s\d{1,3})$/.exec(t))) { von.cislo = /^\p{L}{2}/u.test(m[1]) ? m[1] : "Ž " + m[1].replace(/S/g, "5").replace(/[Il]/g, "1").replace(/O/g, "0").replace(/B/g, "8"); if (slabe) von.neiste.push("cislo"); }
      else if (!zvisle && /al+el[uv]|verš pred/i.test(t)) daj("aleluja", upravOdkaz(t)); else if (zvisle || /text\s?:|n[aá]pev\s?[:r]|spracoval/i.test(t)) daj("zdroj", t.replace(/ ,/g, ",").replace(/(?<=LEKCIONÁR )[1l](?=,)/g, "I")); else if (p.hore) { von.hlava.push(...v.r); if (slabe) von.neiste.push("hlava"); } else if (!/^\d{1,3}$/.test(t) && /\p{L}{3}/u.test(t)) daj("poznamka", t); }
  } finally { await w.terminate(); }
  return von;
}
