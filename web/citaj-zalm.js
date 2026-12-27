// Text žalmu: nadpis, číslo žalmu, verše so značkami, aleluja a zdroj. Neistý text a značky sa označia, nič sa nedomýšľa.
import { bodkociarka, jeText, riadkyPriNotach, zlozSlohy } from "./text-not.js";
import { najdiZnacky, prenesZnacky, zarovnaj } from "./znacky-textu.js";
const OKRAJ = 16;
function platno(p) {
  const c = Object.assign(document.createElement("canvas"), { width: p.w + 2 * OKRAJ, height: p.h + 2 * OKRAJ }), x = c.getContext("2d"), q = x.createImageData(p.w, p.h); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  for (let a = 0; a < p.d.length; a++) { q.data[a * 4] = q.data[a * 4 + 1] = q.data[a * 4 + 2] = p.d[a]; q.data[a * 4 + 3] = 255; } x.putImageData(q, OKRAJ, OKRAJ); return c;
}
/** Otočí obraz o 90° v smere hodinových ručičiek: text tlačený zdola nahor bude vodorovne. */
const otoc = (p) => { const d = new Uint8Array(p.w * p.h); for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) d[x * p.h + (p.h - 1 - y)] = p.d[y * p.w + x]; return { ...p, w: p.h, h: p.w, d }; };
const riadkyZ = (data) => (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((z) => z.lines));
const pismenaSlov = (slova) => slova.flatMap((w) => w.symbols.flatMap((g) => [...g.text].map((t) => ({ t, x0: g.bbox.x0 - OKRAJ, x1: g.bbox.x1 - OKRAJ, y0: g.bbox.y0 - OKRAJ, y1: g.bbox.y1 - OKRAJ, istota: w.confidence }))));

/** Jeden pás s veršami -> verše [{ text, zn: [{ od, po, d, neiste }], neiste: [[od, po]] }]. Zalomenie veršu ostane ako nový riadok. */
function verse(p, data) {
  const r = riadkyZ(data).map((l) => ({ slova: l.words.filter((w) => w.text.trim()), y: (l.bbox.y0 + l.bbox.y1) / 2 - OKRAJ })).filter((l) => l.slova.length && l.slova.some((w) => /\p{L}{2}/u.test(w.text))).sort((a, b) => a.y - b.y), surove = { w: p.w, h: p.h, d: p.surove };
  const pism = r.map((l) => pismenaSlov(l.slova)), von = [];
  r.forEach((l, i) => {
    const dobre = l.slova.map((w) => ({ text: bodkociarka(p, OKRAJ, w), istota: w.confidence, x: w.bbox.x0 - OKRAJ })), vys = p.s * 0.7, hv = p.hviezdy.filter((q) => { const naj = r.map((z, j) => ({ j, d: Math.abs(z.y - (q.y + vys)) })).sort((a, b) => a.d - b.d)[0]; return naj.j === i && naj.d < p.s * 2; });
    // samotné čiarky a zvyšky liniek nie sú slová
    const smeti = (w) => /^[_|lI!¦—–.:;,„“"'‚‘’~=-]+$/.test(w.text) && !/^[—–-]$/.test(w.text), slova = l.slova.filter((w, j) => !smeti(dobre[j]));
    const zoz = slova.length ? najdiZnacky(surove, pismenaSlov(slova), pism[i + 1], p.h) : { znacky: [], linky: [], zvisle: [] };
    // poskladaný riadok: slová, hviezdičky, linky a zvislé značky zľava doprava
    const prvky = slova.map((w) => ({ x: w.bbox.x0 - OKRAJ, t: bodkociarka(p, OKRAJ, w), w })); for (const q of hv) prvky.push({ x: q.x, t: q.z }); for (const q of zoz.linky) prvky.push({ x: q.x0, t: "_".repeat(Math.max(2, Math.min(14, Math.round(q.sirka / 1.25)))) }); for (const x of zoz.zvisle) prvky.push({ x, t: "|" }); prvky.sort((a, b) => a.x - b.x);
    let hruby = "", poz = []; const slabo = []; for (const q of prvky) { if (hruby) hruby += " "; const od = hruby.length; if (q.w) { const n = q.w.symbols.reduce((a, g) => a + g.text.length, 0); for (let k = 0; k < n; k++) poz.push(Math.min(od + k, od + q.t.length - 1)); if (q.w.confidence < 62 && /\p{L}{2}/u.test(q.t)) slabo.push({ od, po: od + q.t.length }); } hruby += q.t; }
    const zn = zoz.znacky.map((z) => ({ od: poz[z.od], po: poz[z.po] + 1, d: z.d, ...(z.neiste && { neiste: true }) }));
    // vyčistenie čísla, „— R.“ a bežných zámen; značky idú s písmenami
    const holy = zlozSlohy([prvky.filter((q) => q.w || /^[*+]$/.test(q.t)).map((q) => ({ text: q.t, istota: q.w?.confidence ?? 95 }))])[0] ?? prvky.filter((q) => q.w).map((q) => q.t).join(" ");
    const znova = vloz(hruby, holy), z2 = prenesZnacky(hruby, znova, zn), n2 = prenesZnacky(hruby, znova, slabo).map((q) => [q.od, q.po]);
    const nova = /^\d{1,2}\s?[.,]/.test(znova), text = znova.replace(/^(\d{1,2})\s?[.,]\s*/, "$1. ");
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
const cisty = (t) => t.replace(/\s+/g, " ").replace(/^[^\p{L}\p{N}„(]+|[^\p{L}\p{N}.,;:!?)“”]+$/gu, "").trim();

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
    for (const p of kusy) { hlas(`Čítam text ${++n} / ${spolu}`);
      const skus = async (q) => { const r = poradie(riadkyZ(await citaj(q))).map((l) => ({ t: cisty(l.words.filter((z) => z.confidence > 25 || z.text.length > 3).map((z) => z.text).join(" ")), i: l.confidence, v: l.bbox.y1 - l.bbox.y0 })).filter((l) => /[\p{L}\p{N}]/u.test(l.t) && (l.i > 72 || (l.i > 45 && l.t.length > 7))); return { r, body: r.reduce((a, l) => a + Math.max(0, l.i - 40) * l.t.length, 0) }; };
      let v = await skus(p); if (p.druh !== "man" && v.r.some((l) => l.i < 88)) { const b = await skus(zmensi(p, 0.68)); if (b.body > v.body) v = b; } if (p.druh === "man") { if (v.r.some((l) => /\bma[nmu]\b/i.test(l.t))) von.man = true; continue; }
      let zvisle = false; if (!p.hore && p.H > p.W * 0.7) { const b = await skus(otoc(p)); if (b.body > v.body) { v = b; zvisle = true; } } if (!v.r.length) continue; const t = v.r.map((l) => l.t).join("\n"), slabe = v.r.some((l) => l.i < 78);
      const daj = (k, x) => { von[k] = von[k] ? von[k] + "\n" + x : x; if (slabe) von.neiste.push(k); }; let m;
      if (!zvisle && (m = /^[ŽZ2]\s?(\d{1,3}[a-z]?)$/.exec(t))) { von.cislo = "Ž " + m[1]; if (slabe) von.neiste.push("cislo"); }
      else if (!zvisle && /al+el[uv]|verš pred/i.test(t)) daj("aleluja", t); else if (zvisle || /text\s?:|n[aá]pev\s?[:r]|spracoval/i.test(t)) daj("zdroj", t); else if (p.hore) { von.hlava.push(...v.r); if (slabe) von.neiste.push("hlava"); } else if (!/^\d{1,3}$/.test(t) && /\p{L}{3}/u.test(t)) daj("poznamka", t); }
  } finally { await w.terminate(); }
  return von;
}
