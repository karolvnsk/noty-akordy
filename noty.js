// Obrazovka NOTY: čítanie, zobrazenie, transpozícia, opravy, PDF a MusicXML.
import { nazovZalmu, znackyPodNoty, zlozZalm } from "./zalm.js"; import { ozdobSvg, stranyZalmu } from "./zalm-kresli.js";
import { precitaj, precitajRukou } from "./citacka.js";
import { doXml, menoNoty, podozrive, posunKvint, posunNotu, presunNotu, presunText, spojSustavy, takty, trvanie, zToniny } from "./partitura.js";
import { okrajPre, rozmer, zlozPdf } from "./pdf.js";
import { bezOpakovania, opravInterpunkciu } from "./text-not.js";
import { zmensi } from "./obraz.js";
const $ = (id) => document.getElementById(id), NS = "http://www.w3.org/2000/svg";

// ---------- kreslenie ----------
let kreslic = null, cislo = 0; const cakaju = new Map();
export function ukonciKreslenie() { kreslic?.terminate(); kreslic = null; for (const z of cakaju.values()) z.zle(new Error("zrušené")); cakaju.clear(); }
function nakresli(xml, sirka, mierka, jeden = false, natiahni = false) {
  if (!kreslic) { kreslic = new Worker(new URL("./kresli.worker.js", import.meta.url), { type: "module" }); const spadlo = (e) => { e.preventDefault?.(); for (const z of cakaju.values()) z.zle(new Error("Kreslenie nôt sa nepodarilo spustiť.")); cakaju.clear(); kreslic = null; }; kreslic.onerror = spadlo;
    kreslic.onmessage = ({ data }) => { const z = cakaju.get(data.c); cakaju.delete(data.c); if (data.chyba) z?.zle(new Error(data.chyba)); else z?.ok(data.svg); }; }
  return new Promise((ok, zle) => { cakaju.set(++cislo, { ok, zle }); kreslic.postMessage({ c: cislo, xml, sirka, mierka, jeden, natiahni }); });
}
const vsetky = (s) => s.stlpce.flatMap((c) => c.noty ?? []);
/** Vloží SVG a doplní čiarky pri čiernych recitačných notách |●|. */
function vlozSvg(el, svg, s, tlac = false) {
  el.innerHTML = svg; if (s.bezNoziciek) for (const m of el.querySelectorAll(".mNum")) m.remove();
  for (const n of vsetky(s)) if ((n.dlzka === "x" || (s.zalm && n.dlzka === "0")) && !n.pomlcka) { const g = el.querySelector(`#${n.id} .notehead`); if (!g) continue; const b = g.getBBox(), o = b.height * 0.12; for (const x of n.dlzka === "0" ? [b.x - o * 1.4, b.x - o * 4, b.x + b.width + o * 1.4, b.x + b.width + o * 4] : [b.x - o * 1.6, b.x + b.width + o * 1.6]) { const l = document.createElementNS(NS, "path"); l.setAttribute("d", `M${x} ${b.y - o}V${b.y + b.height + o}`); l.setAttribute("stroke", "currentColor"); l.setAttribute("stroke-width", o * 1.2); g.append(l); } }
  posunVObraze(el, s); if (s.zalm) ozdobSvg(el, s, !tlac);
}

/** Noty, ktoré používateľ posunul doľava alebo doprava (dx v šírkach hlavičky) alebo zarovnal pod seba (pod). Čas noty sa nemení. */
function posunVObraze(el, s) {
  const hl = (id) => el.querySelector(`#${id} .notehead`) ?? el.querySelector(`#${id}.rest`), cislo = (v) => v.toFixed(1);
  const posunute = []; for (const c of s.stlpce) for (const n of c.noty ?? []) { if (!n.dx && !n.pod) continue; const g = el.querySelector(`#${n.id}`), h = hl(n.id); if (!g || !h) continue; const b = h.getBBox(); let x = (n.dx ?? 0) * b.width;
    if (n.pod) { const v = vedla(c, n), r = v && hl(v.id)?.getBBox(); if (r) x += r.x + r.width / 2 - b.x - b.width / 2; } if (x) posunute.push({ g, b, x }); }
  if (!posunute.length) return; const kde = new Map(posunute.map((p) => [p.g, p.x]));
  // pomocné čiarky idú s notou: každá sa nakreslí znova podľa hlavičiek, ktorým patrí
  for (const st of new Set(posunute.map((p) => p.g.closest(".staff")))) { const hlavy = [...(st?.querySelectorAll(".note") ?? [])].map((g) => ({ g, b: g.querySelector(".notehead")?.getBBox() })).filter((h) => h.b);
    for (const sk of st?.querySelectorAll(".ledgerLines") ?? []) for (const p of [...sk.querySelectorAll("path")]) { const b = p.getBBox(), y = b.y + b.height / 2, dole = sk.classList.contains("below"), jej = hlavy.filter((h) => { const cx = h.b.x + h.b.width / 2, cy = h.b.y + h.b.height / 2, o = h.b.height * 0.3; return cx > b.x && cx < b.x + b.width && (dole ? cy > y - o : cy < y + o); }); if (!jej.some((h) => kde.has(h.g))) continue;
      const pres = Math.max(0, Math.min(...jej.map((h) => h.b.x)) - b.x), useky = jej.map((h) => [h.b.x + (kde.get(h.g) ?? 0) - pres, h.b.x + h.b.width + (kde.get(h.g) ?? 0) + pres]).sort((a, c) => a[0] - c[0]);
      p.setAttribute("d", useky.map(([a, z]) => `M${cislo(a)} ${cislo(y)}L${cislo(z)} ${cislo(y)}`).join("")); } }
  for (const { g, x } of posunute) g.setAttribute("transform", `translate(${cislo(x)} 0)`);
}
/** Nota, pod ktorú sa dá n zarovnať: najvyššia iná v tom istom stĺpci, najradšej v tej istej osnove. */
const vedla = (c, n) => c.noty.filter((q) => q !== n && !q.pomlcka && !q.pod).sort((a, b) => (b.os === n.os) - (a.os === n.os) || b.vyska - a.vyska)[0];

// ---------- čítanie ----------
async function otocFoto(blob, uhol) {
  if (!uhol) return blob; const b = await createImageBitmap(blob), lezi = uhol % 180 !== 0, c = Object.assign(document.createElement("canvas"), { width: lezi ? b.height : b.width, height: lezi ? b.width : b.height }), x = c.getContext("2d");
  x.translate(c.width / 2, c.height / 2); x.rotate(-uhol * Math.PI / 180); x.drawImage(b, -b.width / 2, -b.height / 2); b.close(); const v = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85)); c.width = c.height = 0; return v;
}
/** strany = [Blob]. Vráti novú skladbu. */
/** Jeden alebo viac listov so žalmom. K skladbe sa uloží aj pôvodné čítanie, aby sa dalo porovnať s opravami. */
export async function citajZalm(strany, hlas) {
  ukonciKreslenie(); const v = [], fotky = []; for (const [i, f] of strany.entries()) { const kde = strany.length > 1 ? `Strana ${i + 1} z ${strany.length}: ` : ""; let r; try { r = await precitaj(f, (t) => hlas(kde + t), true); } catch (x) { if (x.kod === "no-staffs") throw new Error("na fotke som nenašiel notové osnovy. Odfoť celú stranu rovno a pri dobrom svetle"); throw x; } v.push(r); fotky.push(await otocFoto(await zmensi(f), r.uhol)); }
  const z = zlozZalm(v), s = { id: crypto.randomUUID(), druh: "zalm", nazov: nazovZalmu(z), posun: 0, nasirku: true, ...z, fotky, denik: v.flatMap((r) => r.denik), zmenene: Date.now() }; s.povodne = JSON.stringify(z); return s;
}
/** Noty žalmu len na pozeranie (spevník): nedajú sa ťuknutím zmeniť. plati() = ešte je táto kresba potrebná. */
export async function ukazNotyZalmu(box, s, plati) {
  znackyPodNoty(s); const d = posunKvint(s.sekcie[0]?.tonina ?? 0, s.posun), sirka = Math.max(300, box.clientWidth), kusy = [];
  for (const q of s.sekcie) { if (!q.stlpce.some((c) => c.noty)) continue; const svg = await nakresli(doXml([q], { posun: s.posun, d, lam: true }), sirka, 42); if (!plati()) return; kusy.push([q, svg]); }
  const el = kusy.map(() => Object.assign(document.createElement("div"), { className: "osnova" })); box.replaceChildren(...el); kusy.forEach(([q, svg], i) => { vlozSvg(el[i], svg, q); for (const m of el[i].querySelectorAll(".mNum")) m.remove(); });
}
/** Strana žalmu podľa vzoru, spravidla jedna A4. */
export async function zalmPdf(s) {
  znackyPodNoty(s); const box = Object.assign(document.createElement("div"), { className: "meranie" }), d = posunKvint(s.sekcie[0]?.tonina ?? 0, s.posun), nazov = s.nazov.trim() || "Žalm"; document.body.append(box);
  const kresliNoty = async (q, w, mierka) => { let m = mierka, svg; box.style.width = w + "px"; for (let i = 0; i < 9; i++, m *= 0.92) { vlozSvg(box, await nakresli(doXml([q], { posun: s.posun, d }), w, m, false, true), q, true); svg = box.querySelector("svg"); if (svg.querySelectorAll("g.system").length <= 1) break; }
    svg.style.color = "#000"; svg.style.width = w + "px"; svg.style.height = "auto"; const O = svg.getBoundingClientRect(); let a = 1e9, z = 0; for (const e of svg.querySelectorAll("g.system, g.system path, g.system use, g.system text")) { const b = e.getBoundingClientRect(); if (b.height) { a = Math.min(a, b.top - O.top); z = Math.max(z, b.bottom - O.top); } } a = Math.max(0, a - 3); z = Math.min(O.height, z + 5); const vb = svg.querySelector("svg.definition-scale") ? null : svg.viewBox.baseVal; void vb;
    svg.setAttribute("width", w); svg.setAttribute("height", O.height); const u = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" })), im = new Image(); try { await new Promise((ok, zle) => { im.onload = ok; im.onerror = () => zle(new Error("noty sa nedajú vložiť do PDF")); im.src = u; }); const c = document.createElement("canvas"); c.width = w; c.height = Math.ceil(z - a); c.getContext("2d").drawImage(im, 0, -a, w, O.height); return { img: c, w, h: c.height }; } finally { URL.revokeObjectURL(u); } };
  try { const st = await stranyZalmu(s, rozmer(s.nasirku), kresliNoty), obrazky = []; for (const p of st) { if (s.spodok) { const c = p.getContext("2d"); c.fillStyle = "#111"; c.font = `italic 28px "Times New Roman", Times, serif`; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillText(s.spodok, p.width / 2, p.height - 58); } obrazky.push(await new Promise((ok) => p.toBlob(ok, "image/jpeg", 0.92))); p.width = p.height = 0; } return { blob: await zlozPdf(nazov, obrazky, s.nasirku), stran: obrazky.length, nahlad: obrazky[0] }; } finally { box.remove(); }
}
export async function citajNoty(strany, hlas, rukou = false) {
  ukonciKreslenie(); const sekcie = [], fotky = [], slohy = []; let denik = [];
  for (const [i, f] of strany.entries()) {
    const kde = strany.length > 1 ? `Strana ${i + 1} z ${strany.length}: ` : ""; let v;
    try { v = await (rukou ? precitajRukou : precitaj)(f, (t) => hlas(kde + t)); } catch (x) { if (x.kod === "no-staffs") throw new Error(strany.length > 1 ? `na strane ${i + 1} som nenašiel notové osnovy` : "na fotke som nenašiel notové osnovy. Odfoť ich rovno, zblízka a pri dobrom svetle"); throw x; }
    opravInterpunkciu(v.slohy, v.sekcie); sekcie.push(...v.sekcie); slohy.push(...bezOpakovania(v.slohy, v.sekcie)); denik.push(...v.denik); fotky.push(await otocFoto(await zmensi(f), v.uhol)); }
  const s = spojSustavy(sekcie); let id = 0; for (const q of s) for (const n of vsetky(q)) n.id = `n${++id}`;
  return { id: crypto.randomUUID(), druh: "noty", nazov: "Nová skladba", posun: 0, sekcie: s, slohy: slohy.join("\n"), fotky, denik, zmenene: Date.now() };
}

// ---------- zobrazenie ----------
let skl = null, zmena = () => {}, vybrana = null, historia = [], kolo = 0, pozri = () => {};
const posunD = () => posunKvint(skl.sekcie[0]?.tonina ?? 0, skl.posun), sekciaNoty = (id) => skl.sekcie.findIndex((s) => vsetky(s).some((n) => n.id === id));
export const prekresliNoty = () => skl && vykresli();
export function ukazNoty(s, naZmenu, naHlasku) { skl = s; if (s.druh === "zalm") znackyPodNoty(s); zmena = naZmenu; pozri = naHlasku; vybrana = null; historia = []; $("n-uprava").hidden = true; $("n-slohy").value = s.slohy ?? ""; vyskaSloh(); return vykresli(); }
function vyskaSloh() { const e = $("n-slohy"); e.style.height = "auto"; e.style.height = Math.max(60, e.scrollHeight + 4) + "px"; }
$("n-slohy").oninput = () => { if (!skl) return; skl.slohy = $("n-slohy").value; vyskaSloh(); zmena(); };
export function zatvorNoty() { skl = null; vybrana = null; $("n-uprava").hidden = true; $("n-noty").replaceChildren(); ukonciKreslenie(); }

async function vykresli(len) {
  const s0 = skl, k = ++kolo, box = $("n-noty"); $("n-posun").textContent = (skl.posun > 0 ? "+" : skl.posun < 0 ? "−" : "") + Math.abs(skl.posun);
  while (box.children.length > skl.sekcie.length) box.lastChild.remove(); while (box.children.length < skl.sekcie.length) box.append(Object.assign(document.createElement("div"), { className: "osnova" }));
  const sirka = Math.max(300, box.clientWidth); let zle = 0;
  for (const [i, s] of skl.sekcie.entries()) {
    const el = box.children[i]; el.dataset.s = i; zle += podozrive(s).size; if (len !== undefined && i !== len) continue;
    if (!s.stlpce.some((c) => c.noty)) { el.replaceChildren(); continue; }
    let svg; try { svg = await nakresli(doXml([s], { posun: skl.posun, d: posunD(), lam: true }), sirka, 42); } catch (x) { if (skl === s0 && k === kolo) pozri(`Noty sa nepodarilo nakresliť: ${x.message}`); return; }
    if (skl !== s0 || k !== kolo) return; vlozSvg(el, svg, s);
    // ak sa slabiky ešte prekrývajú a menšie noty tomu naozaj pomôžu, nakreslia sa menšie
    const p0 = prekryte(el); if (p0 > 2) { let ok = false; for (const m of [1.25, 1.55]) { let men; try { men = await nakresli(doXml([s], { posun: skl.posun, d: posunD(), lam: true }), Math.round(sirka * m), 42); } catch { break; } if (skl !== s0 || k !== kolo) return; vlozSvg(el, men, s); if ((ok = prekryte(el) <= p0 * 0.25)) break; } if (!ok) vlozSvg(el, svg, s); }
    oznac(el, s);
  }
  $("n-rada").textContent = zle ? `Ťukni na notu a oprav ju. V zvýraznených taktoch nesedí počet dôb, skontroluj ich podľa fotky (${zle}).` : "Ťukni na notu a oprav ju. Červené noty skontroluj podľa fotky."; ukazVybranu();
}
/** Koľko dvojíc slabík sa v riadku textu pod notami prekrýva. */
function prekryte(el) {
  let p = 0;
  for (const sys of el.querySelectorAll("g.system")) { const r = [...sys.querySelectorAll(".syl")].map((e) => e.getBoundingClientRect()).filter((b) => b.width).sort((a, b) => a.y - b.y || a.x - b.x);
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (Math.abs(r[i].y - r[j].y) < 3 && Math.min(r[i].right, r[j].right) - Math.max(r[i].x, r[j].x) > 2.5) p++; }
  return p;
}
function oznac(el, s) {
  for (const n of vsetky(s)) if (n.neiste) el.querySelector(`#${n.id}`)?.classList.add("neista");
  const z = podozrive(s), tt = takty(s); for (const i of z) { const prva = tt[i].stlpce.flatMap((c) => c.noty)[0], m = el.querySelector(`#${prva?.id}`)?.closest(".measure"); if (!m) continue; let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (const o of m.querySelectorAll(":scope > .staff")) { const c = o.querySelector("path"), b = (c ?? o).getBBox(), q = o.getBBox(); x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x + b.width); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y + q.height); }
    const r = document.createElementNS(NS, "rect"); for (const [a, h] of Object.entries({ x: x0, y: y0, width: x1 - x0, height: y1 - y0, class: "zlyTakt" })) r.setAttribute(a, h); m.prepend(r); }
}

// ---------- opravy ----------
const DLZKY = [["0", "Dvojcelá"], ["1", "Celá"], ["2", "Polová"], ["4", "Štvrť"], ["8", "Osmina"], ["16", "16-tina"], ["x", "|●|"]];
function najdi(id) { for (const [si, s] of skl.sekcie.entries()) for (const [ci, c] of s.stlpce.entries()) { const ni = c.noty?.findIndex((n) => n.id === id) ?? -1; if (ni >= 0) return { si, s, ci, c, ni, n: c.noty[ni] }; } return null; }
const novyId = () => `n${Math.max(0, ...skl.sekcie.flatMap(vsetky).map((n) => +n.id.slice(1))) + 1}`;
function ukazVybranu() {
  for (const e of $("n-noty").querySelectorAll(".vybrana")) e.classList.remove("vybrana"); const q = vybrana && najdi(vybrana); $("n-uprava").hidden = !q; document.body.classList.toggle("panel", !!q); if (!q) { vybrana = null; return; }
  $("n-noty").querySelector(`#${q.n.id}`)?.classList.add("vybrana"); const p = posunNotu(q.n, skl.posun, posunD());
  $("u-meno").textContent = q.n.pomlcka ? "Pomlčka" : `Nota ${menoNoty(p)}`; for (const b of $("u-vyska").children) if (b.id !== "u-vlavo" && b.id !== "u-vpravo") b.disabled = !!q.n.pomlcka; for (const b of $("u-posuvka").children) { b.disabled = !!q.n.pomlcka; b.setAttribute("aria-pressed", !q.n.pomlcka && +b.dataset.a === p.alter); }
  const z = q.n.dlzka.replace(/\.+$/, ""); for (const b of $("u-dlzka").children) if (b.dataset.d) { b.setAttribute("aria-pressed", b.dataset.d === z); b.hidden = b.dataset.d === "x" && !q.s.bezNoziciek; } else b.setAttribute("aria-pressed", q.n.dlzka.endsWith("."));
  const tx = q.c.text?.r ?? []; $("u-textL").hidden = !!q.n.pomlcka; if (document.activeElement !== $("u-text")) $("u-text").value = tx.join("\n"); $("u-text").rows = Math.max(1, tx.length);
  $("u-pod").disabled = !!q.n.pomlcka || !q.n.pod && !vedla(q.c, q.n); $("u-pod").setAttribute("aria-pressed", !!q.n.pod); const sam = q.c.noty.length < 2, ma = (z) => z.some((c) => c.noty); $("u-skor").disabled = sam && !ma(q.s.stlpce.slice(0, q.ci)); $("u-neskor").disabled = sam && !ma(q.s.stlpce.slice(q.ci + 1));
  const hlas = q.n.hlas ?? (/down/.test(nozicka(q.n.id)) ? 1 : 0); $("u-hlasy").hidden = q.s.bezNoziciek; for (const b of $("u-hlasy").querySelectorAll("button")) b.setAttribute("aria-pressed", +b.dataset.h === hlas);
  $("u-osnova").hidden = q.s.casti.flat().length < 2; $("u-pomlcka").textContent = q.n.pomlcka ? "Zmeniť na notu" : "Zmeniť na pomlčku"; $("u-ciara").textContent = q.s.stlpce[q.ci + 1]?.ciara ? "Zmazať čiaru za" : "Čiara taktu za"; $("u-spat").disabled = !historia.length;
  const t = q.s.tonina + posunD(); $("u-tonina").textContent = t ? `${Math.abs(t)} ${t > 0 ? "♯" : "♭"}` : "žiadne";
}
/** Smer nožičky nakreslenej noty podľa toho, či ide od hlavičky hore alebo dole. */
function nozicka(id) { const g = $("n-noty").querySelector(`#${id}`), h = g?.querySelector(".notehead"), n = g?.querySelector(".stem") ?? g?.closest(".chord")?.querySelector(".stem"); if (!h || !n) return ""; const a = h.getBoundingClientRect(), b = n.getBoundingClientRect(); return (b.top + b.bottom) / 2 > (a.top + a.bottom) / 2 ? "down" : "up"; }
/** Zmena na vybranej note. f dostane { s, ci, c, ni, n } a vráti nové id výberu, ak sa mení. */
function uprav(f, id = vybrana) {
  const q = najdi(id); if (!q) return; historia.push(JSON.stringify(skl.sekcie)); if (historia.length > 60) historia.shift(); const v = f(q); q.n.neiste = false; delete q.n.neiste; if (v !== undefined) vybrana = v; zmena(); vykresli(q.si).then(naOci);
}
/** Vybraná nota nesmie ostať schovaná za panelom ani za hornou lištou. */
function naOci() {
  const r = vybrana && $("n-noty").querySelector(`#${vybrana}`)?.getBoundingClientRect(); if (!r) return; const dno = innerHeight - $("n-uprava").offsetHeight - 30, vrch = 150;
  if (r.bottom > dno) scrollBy({ top: r.bottom - dno + 40, behavior: "smooth" }); else if (r.top < vrch) scrollBy({ top: r.top - vrch - 40, behavior: "smooth" });
}
// pracuje sa s tým, čo je vidno (po transpozícii), uloží sa pôvodná výška
const zmenVysku = (f) => uprav(({ n }) => { const d = posunD(), p = posunNotu(n, skl.posun, d); f(p, najdi(n.id).s.tonina + d); Object.assign(n, posunNotu(p, -skl.posun, -d)); });
const krok = (k) => zmenVysku((p, t) => { p.vyska = Math.max(7, Math.min(55, p.vyska + k)); p.alter = zToniny(t, p.vyska); });
const kresliDlzku = (d) => uprav(({ n, s, c }) => { n.dlzka = d; });
$("u-hore").onclick = () => krok(1); $("u-dole").onclick = () => krok(-1); $("u-oktH").onclick = () => krok(7); $("u-oktD").onclick = () => krok(-7);
// šípky do strán posunú notu len v obraze, „Skôr“ a „Neskôr“ ju presunú v čase
const bokom = (k) => uprav(({ n }) => { n.dx = Math.max(-6, Math.min(6, (n.dx ?? 0) + k)); if (!n.dx) delete n.dx; });
$("u-vlavo").onclick = () => bokom(-0.25); $("u-vpravo").onclick = () => bokom(0.25);
$("u-pod").onclick = () => uprav(({ n }) => { delete n.dx; if (n.pod) delete n.pod; else n.pod = true; });
$("u-skor").onclick = () => uprav(({ s, n }) => { presunNotu(s, n.id, -1); }); $("u-neskor").onclick = () => uprav(({ s, n }) => { presunNotu(s, n.id, 1); });
for (const b of $("u-hlasy").querySelectorAll("button")) b.onclick = () => uprav(({ n }) => { n.hlas = +b.dataset.h; });
for (const b of $("u-posuvka").children) b.onclick = () => zmenVysku((p) => { p.alter = +b.dataset.a; });
$("u-dlzka").replaceChildren(...DLZKY.map(([d, t]) => { const b = document.createElement("button"); b.className = "vedl"; b.dataset.d = d; b.textContent = t; b.onclick = () => kresliDlzku(d); return b; }), Object.assign(document.createElement("button"), { className: "vedl", textContent: "Bodka", onclick: () => { const d = najdi(vybrana).n.dlzka; if (d !== "x") kresliDlzku(d.endsWith(".") ? d.replace(/\.+$/, "") : d + "."); } }));
const novaNota = (n, zm) => ({ id: novyId(), os: n.os, vyska: n.vyska, alter: n.alter, dlzka: n.dlzka, ...(n.hlas === undefined ? {} : { hlas: n.hlas }), ...zm });
for (const [b, o] of [["u-akord", 2], ["u-podnu", -2]]) $(b).onclick = () => uprav(({ s, c, n }) => { const v = (n.pomlcka ? 34 : n.vyska) + o, x = novaNota(n, { vyska: v, alter: zToniny(s.tonina, v) }); c.noty.push(x); return x.id; });
$("u-za").onclick = () => uprav(({ s, ci, n }) => { const x = novaNota(n, {}); if (n.pomlcka) Object.assign(x, { vyska: 34, alter: zToniny(s.tonina, 34) }); s.stlpce.splice(ci + 1, 0, { noty: [x] }); return x.id; });
$("u-osnova").onclick = () => uprav(({ s, c, n }) => { const os = (n.os + 1) % s.casti.flat().length, v = s.kluc[os][0] === "F" ? 22 : 34, x = novaNota(n, { os, hlas: undefined, vyska: v, alter: zToniny(s.tonina, v) }); c.noty.push(x); return x.id; });
$("u-pomlcka").onclick = () => uprav(({ s, n }) => { if (n.pomlcka) { delete n.pomlcka; n.vyska = s.kluc[n.os][0] === "F" ? 22 : 34; n.alter = zToniny(s.tonina, n.vyska); } else n.pomlcka = true; });
$("u-ciara").onclick = () => uprav(({ s, ci }) => { if (s.stlpce[ci + 1]?.ciara) s.stlpce.splice(ci + 1, 1); else s.stlpce.splice(ci + 1, 0, { ciara: "barline" }); });
$("u-zmaz").onclick = () => uprav(({ s, ci, c, ni }) => { c.noty.splice(ni, 1); const d = c.noty[Math.min(ni, c.noty.length - 1)] ?? s.stlpce.slice(0, ci).reverse().find((q) => q.noty)?.noty[0] ?? s.stlpce.slice(ci + 1).find((q) => q.noty)?.noty[0]; if (!c.noty.length) { const p = s.stlpce.slice(0, ci).reverse().find((q) => q.noty); presunText(c, p); s.stlpce.splice(ci, 1); } return d?.id ?? null; });
// spojovník na konci znamená, že slovo pokračuje pod ďalšou notou
$("u-text").onchange = () => { const r = $("u-text").value.split("\n").map((t) => t.replace(/\s+/g, " ").trim()); while (r.length && !r.at(-1)) r.pop(); uprav(({ c, n }) => { if (r.length) c.text = { os: c.text?.os ?? n.os, r }; else delete c.text; }); };
$("u-spat").onclick = () => { if (!historia.length) return; skl.sekcie = JSON.parse(historia.pop()); zmena(); vykresli(); };
$("u-hotovo").onclick = () => { const q = vybrana && najdi(vybrana); if (q?.n.neiste) { delete q.n.neiste; zmena(); $("n-noty").querySelector(`#${vybrana}`)?.classList.remove("neista"); } vybrana = null; ukazVybranu(); };
function zmenToninu(k) { uprav(({ s }) => { const nova = Math.max(-7, Math.min(7, s.tonina + k)); for (const n of vsetky(s)) if (!n.pomlcka && n.alter === zToniny(s.tonina, n.vyska)) n.alter = zToniny(nova, n.vyska); s.tonina = nova; }); if (najdi(vybrana)?.si === 0 && skl.posun) vykresli(); }
$("u-tonM").onclick = () => zmenToninu(-1); $("u-tonP").onclick = () => zmenToninu(1);

$("n-noty").onclick = (e) => {
  let naj = null; const s = e.target.closest(".osnova"); if (!s) return;
  for (const g of s.querySelectorAll(".note .notehead, .rest")) { const r = g.getBoundingClientRect(), v = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom)) + Math.hypot((r.left + r.right) / 2 - e.clientX, (r.top + r.bottom) / 2 - e.clientY) * 0.1; if (v < 26 && (!naj || v < naj.v)) { const id = g.closest(".note, .rest").id; if (/^n\d+$/.test(id)) naj = { v, id }; } }
  vybrana = naj?.id ?? null; ukazVybranu(); if (naj) naOci();
};
const posun = (n) => { skl.posun = Math.max(-11, Math.min(11, skl.posun + n)); zmena(); vykresli(); }; $("n-nizsie").onclick = () => posun(-1); $("n-vyssie").onclick = () => posun(1);
let sirkaTeraz = 0; new ResizeObserver(() => { const w = $("n-noty").clientWidth; if (skl && w && Math.abs(w - sirkaTeraz) > 20) { const prve = !sirkaTeraz; sirkaTeraz = w; if (!prve) vykresli(); } }).observe($("n-noty"));

// ---------- súbory ----------
export const musicXml = (s) => new Blob([doXml(s.sekcie, { posun: s.posun, nazov: s.nazov.trim() || "Skladba" })], { type: "application/vnd.recordare.musicxml+xml" });
/** Noty na strany A4. Strana sa láme len medzi riadkami nôt. */
/** Rozloží skladbu na strany pri stupni zmenšenia k (0 = bežná veľkosť). Bloky idú pod seba, slohy môžu byť v dvoch stĺpcoch vedľa seba. */
async function rozlozNoty(s, k, box, c, { PW, PH }) {
  const okraj = okrajPre(k), sirka = PW - 2 * okraj, mierka = 80 - 3 * k, V = 34 - 0.9 * k, R = V * 1.35, medzera = Math.max(6, 30 - 5 * k), bloky = []; box.style.width = sirka + "px";
  const N = 54 - 1.6 * k, nadpis = []; c.font = `700 ${N}px Arial, sans-serif`; let r = ""; for (const w of (s.nazov.trim() || "Skladba").split(/\s+/)) { if (r && c.measureText(r + " " + w).width > sirka) { nadpis.push(r); r = w; } else r += (r ? " " : "") + w; } nadpis.push(r);
  bloky.push({ v: nadpis.length * N * 1.18 + medzera * 0.7, kresli: (y) => { c.font = `700 ${N}px Arial, sans-serif`; nadpis.forEach((t, i) => c.fillText(t, okraj, y + i * N * 1.18)); } });
  for (const q of s.sekcie) {
    if (!q.stlpce.some((z) => z.noty)) continue; vlozSvg(box, await nakresli(doXml([q], { posun: s.posun, d: posunKvint(s.sekcie[0].tonina, s.posun) }), sirka, mierka), q); const svg = box.querySelector("svg"); svg.style.color = "#000"; svg.style.width = sirka + "px"; svg.style.height = "auto";
    const O = svg.getBoundingClientRect(), pasy = [...svg.querySelectorAll("g.system")].map((g) => { const b = g.getBoundingClientRect(); return { a: b.top - O.top, z: b.bottom - O.top }; }), rez = pasy.map((b, i) => [i ? (pasy[i - 1].z + b.a) / 2 : Math.max(0, b.a - 12), i + 1 < pasy.length ? (b.z + pasy[i + 1].a) / 2 : Math.min(O.height, b.z + 12)]);
    svg.setAttribute("width", sirka); svg.setAttribute("height", O.height); const obr = { xml: new XMLSerializer().serializeToString(svg), v: O.height };
    rez.forEach(([a, z], i) => bloky.push({ v: z - a, za: i === rez.length - 1 ? medzera : 0, obr, kresli: (y) => { c.save(); c.beginPath(); c.rect(0, y, PW, z - a); c.clip(); c.drawImage(obr.img, okraj, y - a, sirka, obr.v); c.restore(); } }));
  }
  // slohy bez nôt: číslo pred slohou ostane vysunuté vľavo
  const F = `400 ${V}px Arial, sans-serif`, od0 = V * 1.8, slohy = (w0, x0) => { c.font = F; return (s.slohy ?? "").trimEnd().split("\n").map((t) => {
    if (!t.trim()) return { v: R * 0.5, kresli() {} }; const m = /^\s*(\d{1,2}\.)\s+/.exec(t), od = m ? od0 : 0, riadky = []; let r = ""; for (const w of t.slice(m?.[0].length ?? 0).trim().split(/\s+/)) { if (r && c.measureText(r + " " + w).width > w0 - od) { riadky.push(r); r = w; } else r += (r ? " " : "") + w; } riadky.push(r);
    return { v: riadky.length * R, za: R * 0.35, kresli: (y, dx = 0) => { c.font = F; if (m) c.fillText(m[1], x0 + dx, y); riadky.forEach((q, i) => c.fillText(q, x0 + dx + od, y + i * R)); } }; }); };
  const poloz = (b) => { const strany = [[]]; let y = okraj; for (const q of b) { if (y + q.v > PH - okraj && strany.at(-1).length) { strany.push([]); y = okraj; } strany.at(-1).push({ q, y }); y += q.v + (q.za ?? 0); } return strany; };
  if (!s.slohy?.trim()) return poloz(bloky); if (bloky.length > 1) bloky.at(-1).za += 14;
  const jeden = poloz([...bloky, ...slohy(sirka, okraj)]); if (PW < PH) return jeden;
  const w2 = (sirka - 60) / 2, sl = slohy(w2, okraj), vys = (x) => x.reduce((a, q, i) => a + q.v + (i < x.length - 1 ? q.za ?? 0 : 0), 0); if (sl.length < 2) return jeden;
  let pol = 1; while (pol < sl.length - 1 && vys(sl.slice(0, pol)) < vys(sl.slice(pol))) pol++; if (pol > 1 && Math.max(vys(sl.slice(0, pol - 1)), vys(sl.slice(pol - 1))) < Math.max(vys(sl.slice(0, pol)), vys(sl.slice(pol)))) pol--;
  const casti = [sl.slice(0, pol), sl.slice(pol)], dva = poloz([...bloky, { v: Math.max(...casti.map(vys)), kresli: (y) => casti.forEach((x, i) => { let z = y; for (const q of x) { q.kresli(z, i * (w2 + 60)); z += q.v + (q.za ?? 0); } }) }]);
  return dva.length < jeden.length ? dva : jeden;
}
/** PDF má najviac toľko strán, koľko strán sa odfotilo: podľa potreby sa zmenšia okraje, noty aj písmo. */
export async function notyPdf(s) {
  const { W: PW, H: PH } = rozmer(s.nasirku), p = Object.assign(document.createElement("canvas"), { width: PW, height: PH }), c = p.getContext("2d"), obrazky = [], nazov = s.nazov.trim() || "Skladba", box = Object.assign(document.createElement("div"), { className: "meranie" }), ciel = Math.max(1, s.fotky?.length ?? 1), adresy = []; document.body.append(box);
  const skus = (k) => rozlozNoty(s, k, box, c, { PW, PH });
  try {
    let strany = await skus(0); if (strany.length > ciel) { let zle = 0, dobre = 15, naj = null; while (dobre - zle > 1) { const k = (zle + dobre) >> 1, x = await skus(k); if (x.length <= ciel) { dobre = k; naj = x; } else zle = k; } strany = naj ?? strany; }
    for (const o of new Set(strany.flat().map((x) => x.q.obr).filter(Boolean))) { const u = URL.createObjectURL(new Blob([o.xml], { type: "image/svg+xml" })); adresy.push(u); o.img = new Image(); await new Promise((ok, zle) => { o.img.onload = ok; o.img.onerror = () => zle(new Error("noty sa nedajú vložiť do PDF")); o.img.src = u; }); }
    for (const st of strany) { c.fillStyle = "#fff"; c.fillRect(0, 0, PW, PH); c.fillStyle = "#111"; c.textBaseline = "top"; for (const { q, y } of st) q.kresli(y); obrazky.push(await new Promise((ok) => p.toBlob(ok, "image/jpeg", 0.92))); }
    return { blob: await zlozPdf(nazov, obrazky, s.nasirku), stran: obrazky.length, nahlad: obrazky[0] };
  } finally { box.remove(); adresy.forEach((u) => URL.revokeObjectURL(u)); p.width = p.height = 0; }
}
