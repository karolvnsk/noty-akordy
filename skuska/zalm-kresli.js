// Kreslenie žalmu: značky pod slabikami, verše, úprava nôt od Veroviu a strana PDF.
import { tonina } from "./zalm.js";
import { posunKvint } from "./partitura.js";
const NS = "http://www.w3.org/2000/svg", PISMO = '"Times New Roman", Times, serif';
const prvok = (m, a) => { const e = document.createElementNS(NS, m); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
/** Značka pod písmenami od x0 do x1, y = účiarie, f = veľkosť písma. Vráti [{ d, w }] – ťahy s hrúbkou. spolu = je tam aj schodík. */
export function tahyZnacky(d, x0, x1, y, f, spolu = false) {
  const t = f * 0.055, h = f * 0.12, c = (v) => +v.toFixed(2), L = (a, b, e, g) => `M${c(a)} ${c(b)}L${c(e)} ${c(g)}`;
  if (d === "ciara") return [{ d: L(x0, y + f * 0.31, x1, y + f * 0.31), w: t }]; if (d === "schodik") return [{ d: `M${c(x0)} ${c(y + f * 0.31 + t / 2)}V${c(y + f * 0.2)}H${c(x1)}`, w: t }];
  if (d === "obluk") { const o = y + f * (spolu ? 0.27 : 0.21), m = (x1 - x0) * 0.04; return [{ d: `M${c(x0 + m)} ${c(o)}Q${c((x0 + x1) / 2)} ${c(o + f * 0.3)} ${c(x1 - m)} ${c(o)}`, w: t }]; }
  if (d === "hruba") return [{ d: L(x0, y + f * 0.28, x1, y + f * 0.28), w: h }]; const w = d.startsWith("hruba") ? h : t, a = y + f * 0.2, b = y + f * 0.36; return [{ d: d.endsWith("D") ? L(x0, a, x1, b) : L(x0, b, x1, a), w }];
}

/** Doplní do obrazu od Veroviu to, čo MusicXML nevie: krátke deliace čiary, čiarku za recitačnou notou, väzbu spoza začiatku a značky pod slabikami. */
export function ozdobSvg(el, s, neiste = true) {
  const g1 = el.querySelector(".staff"); if (!g1) return; const linky = (st) => [...st.children].filter((p) => p.tagName === "path").slice(0, 5).map((p) => { const m = p.getAttribute("d").match(/-?[\d.]+/g).map(Number); return { x: m[0], y: m[1], x1: m[2] }; });
  const l0 = linky(g1), u = (l0[4].y - l0[0].y) / 4, takty = [...el.querySelectorAll(".measure")];
  takty.forEach((m, i) => { const b = [...m.children].filter((c) => c.classList.contains("barLine")).at(-1) ?? m.querySelector(".barLine"); if (!b || i === takty.length - 1 || !b.querySelector("path")) return; const box = b.getBBox(), x = box.x + box.width / 2; b.replaceChildren(); for (const st of m.querySelectorAll(".staff")) { const y = linky(st)[0]?.y; if (y !== undefined) b.append(prvok("path", { d: `M${x} ${y - u * 0.55}V${y + u * 0.55}`, stroke: "currentColor", "stroke-width": u * 0.22 })); } });
  const hl = (n) => el.querySelector(`#${CSS.escape(n.id)} .notehead`)?.getBBox(), st = s.stlpce.filter((c) => c.noty);
  st.forEach((c, i) => { for (const n of c.noty) { const b = (n.ciarka || n.zlava) && hl(n); if (!b) continue; const y = b.y + b.height / 2, g = el.querySelector(`#${CSS.escape(n.id)}`);
      if (n.ciarka) { const d = st[i + 1]?.noty.filter((q) => q.os === n.os).map(hl).filter(Boolean)[0], a = b.x + b.width + u * 0.7, z = d ? Math.min(d.x - u * 0.6, a + u * 6) : a + u * 2; if (z > a + u * 0.4) g.append(prvok("path", { d: `M${a} ${y}H${z}`, stroke: "currentColor", "stroke-width": u * 0.16 })); }
      if (n.zlava) { const z = b.x - u * 0.15, a = z - u * 1.9, o = y + n.zlava * u * 0.25; g.append(prvok("path", { d: s.spevnik ? `M${a} ${o}Q${(a + z) / 2} ${o + n.zlava * u * 1.3} ${z} ${o}` : `M${a} ${o + n.zlava * u * 0.75}Q${(a + z) / 2} ${o + n.zlava * u * 0.85} ${z} ${o}`, stroke: "currentColor", "stroke-width": u * 0.16, fill: "none" })); } } });
  s.stlpce.forEach((c, i) => { if (!c.znak || !/^[*+]$/.test(c.znak)) return; const vedla = c.znak === "*" ? s.stlpce.slice(i + 1).find((q) => q.text) : s.stlpce.slice(0, i).reverse().find((q) => q.text), n = vedla?.noty?.filter((q) => q.os === vedla.text.os && !q.pomlcka), sl = n?.map((q) => { const g = el.querySelector(`#${CSS.escape(q.id)}`); return (g?.closest(".chord") ?? g)?.querySelector(".syl"); }).find(Boolean), txt = sl?.querySelector("text"), tx = [...(txt?.querySelectorAll("tspan") ?? [])].find((q) => !q.children.length && q.textContent.trim()); if (!tx) return;
    const f = parseFloat(tx.getAttribute("font-size")) || 400, b = tx.getBBox(), e = prvok("text", { x: c.znak === "*" ? b.x - f * 0.25 : b.x + b.width + f * 0.25, y: txt.getAttribute("y"), "font-size": `${f}px`, "text-anchor": c.znak === "*" ? "end" : "start" }); e.textContent = c.znak; sl.parentNode.append(e); });
  for (const c of st) { const t = c.text; if (!t?.zn?.length) continue; const n = c.noty.filter((q) => q.os === t.os && !q.pomlcka).sort((a, b) => b.vyska - a.vyska || (a.hlas ?? 0) - (b.hlas ?? 0))[0], g = n && el.querySelector(`#${CSS.escape(n.id)}`), sl = (g?.closest(".chord") ?? g)?.querySelector(".syl"), txt = sl?.querySelector("text"), tx = [...(txt?.querySelectorAll("tspan") ?? [])].find((q) => !q.children.length && q.textContent.trim()) ?? txt; if (!tx?.getStartPositionOfChar) continue;
    try { const f = parseFloat(tx.getAttribute("font-size")) || tx.getBBox().height * 0.85, po = tx.getNumberOfChars(); const vyn = Math.max(0, (t.r[0] ?? "").replace(/-$/, "").length - tx.textContent.trim().length); for (const z of t.zn) { const a = Math.max(0, z.od - vyn), b = Math.min(po - 1, z.po - vyn - 1); if (a >= po || b < a) continue; const p = tx.getStartPositionOfChar(a), q = tx.getEndPositionOfChar(b); for (const d of tahyZnacky(z.d, p.x, q.x, p.y, f, t.zn.some((y) => y.d === "schodik"))) sl.parentNode.append(prvok("path", { d: d.d, "stroke-width": d.w, stroke: neiste && z.neiste ? "#d97706" : "currentColor", fill: "none" })); } } catch { /* text sa nedá zmerať */ } }
}

let meradlo; const meraj = (t, f, styl = "") => { meradlo ??= document.createElement("canvas").getContext("2d"); meradlo.font = `${styl} ${f}px ${PISMO}`; return meradlo.measureText(t).width; };
/** Jeden verš pri písme f a šírke W: riadky, slová s polohou písmen, linky a značky. */
export function rozlozVers(v, f, W) {
  const cis = /^\d+\.\s*/.exec(v.text), odsad = f * 1.75, von = { kusy: [], tahy: [], pismena: [], h: 0 }, RV = f * 1.62; let y = f * 1.05, x = 0;
  if (cis) { const t = cis[0].trim(); von.kusy.push({ t, x: odsad - f * 0.45 - meraj(t, f), y }); }
  const zac = cis?.[0].length ?? 0; x = odsad; let prvy = true; for (const m of v.text.slice(zac).matchAll(/\n|[^\s]+/g)) { const i = zac + m.index, t = m[0]; if (t === "\n") { y += RV; x = odsad + f * 1.9; prvy = true; continue; }
    const linka = /^_+$/.test(t), zv = t === "|", tR = t === "R." && /— ?$/.test(v.text.slice(0, i)), w = linka ? t.length * f * 0.5 : zv ? f * 0.16 : meraj(t, f, tR ? "italic 700" : ""), med = prvy ? 0 : f * 0.27; if (!prvy && x + med + w > W) { y += RV; x = odsad + f * 1.9; } else x += med; prvy = false;
    if (linka) { von.tahy.push({ d: `M${x} ${y + f * 0.12}H${x + w}`, w: f * 0.055 }); von.pismena.push({ od: i, po: i + t.length, x0: x, x1: x + w, y, zvlastne: true }); } else if (zv) { von.tahy.push({ d: `M${x + w / 2} ${y - f * 0.68}V${y + f * 0.04}`, w: f * 0.15 }); von.pismena.push({ od: i, po: i + 1, x0: x - f * 0.2, x1: x + w + f * 0.2, y, zvlastne: true }); }
    else { von.kusy.push({ t, x, y, styl: tR ? "italic 700" : "" }); if (/^[*+]$/.test(t)) von.pismena.push({ od: i, po: i + 1, x0: x - f * 0.1, x1: x + w + f * 0.1, y, zvlastne: true }); else for (let k = 0; k < t.length; k++) von.pismena.push({ od: i + k, po: i + k + 1, x0: x + meraj(t.slice(0, k), f), x1: x + meraj(t.slice(0, k + 1), f), y }); } x += w; }
  for (const z of v.zn) { const p = von.pismena.filter((q) => !q.zvlastne && q.od >= z.od && q.od < z.po); for (const yy of new Set(p.map((q) => q.y))) { const r = p.filter((q) => q.y === yy); von.tahy.push(...tahyZnacky(z.d, r[0].x0, r.at(-1).x1, yy, f, v.zn.some((q) => q.d === "schodik" && q.od < z.po && q.po > z.od)).map((t) => ({ ...t, neiste: z.neiste }))); } }
  von.h = y + f * 0.55; return von;
}
/** Verš ako SVG na obrazovku. klik(od) dostane polohu písmena. */
export function versSvg(v, f, W, slab, vybrane) {
  const r = rozlozVers(v, f, W), s = prvok("svg", { viewBox: `0 0 ${W} ${r.h}`, width: W, height: r.h, class: "vers" });
  const obd = (a, b, trieda) => { const p = r.pismena.filter((q) => q.od >= a && q.od < b); for (const y of new Set(p.map((q) => q.y))) { const m = p.filter((q) => q.y === y); s.append(prvok("rect", { x: m[0].x0 - 1, y: y - f * 0.95, width: m.at(-1).x1 - m[0].x0 + 2, height: f * 1.5, rx: 3, class: trieda, ...(trieda === "slab" && { "data-od": a, "data-po": b }) })); } };
  for (const [a, b] of v.neiste) obd(a, b, "neisty"); if (vybrane) obd(vybrane.od, vybrane.po, "vybrany");
  for (const k of r.kusy) { const t = prvok("text", { x: k.x, y: k.y, "font-size": f, "font-family": PISMO, ...(k.styl && { "font-style": "italic", "font-weight": 700 }) }); t.textContent = k.t; s.append(t); } for (const t of r.tahy) s.append(prvok("path", { d: t.d, "stroke-width": t.w, class: t.neiste ? "zn neista" : "zn" }));
  for (const q of slab) obd(q.od, q.po, "slab"); for (const q of r.pismena) if (q.zvlastne) obd(q.od, q.po, "slab"); return s;
}

/** Strana A4 na šírku (alebo na výšku) podľa vzoru. kresliNoty(sekcia, šírka, mierka) vráti pripojený element so SVG. Vráti [canvas] po stranách. */
export async function stranyZalmu(s, { W, H }, kresliNoty) {
  const pl = [], nadp = (c, t, x, y, f, st, vpravo) => { c.font = `${st} ${f}px ${PISMO}`; c.textAlign = vpravo ? "right" : "left"; c.fillText(t, x, y); }, od = posunKvint(s.sekcie[0]?.tonina ?? 0, s.posun), smer = s.posun % 12 && s.spodok === undefined ? `transponované z ${tonina(s)} do ${tonina(s, od)}` : "";
  const lam = (c, t, f, st, w) => { c.font = `${st} ${f}px ${PISMO}`; const r = []; let a = ""; for (const q of t.split(/\s+/).filter(Boolean)) { if (a && c.measureText(`${a} ${q}`).width > w) { r.push(a); a = q; } else a = a ? `${a} ${q}` : q; } if (a) r.push(a); return r; };
  const zloz = async (k) => { // k = zmenšenie 1 → 0.6
    const f = 31 * k, O = Math.round(W * (0.045 + 0.02 * (k - 0.6))), sir = W - 2 * O, c0 = document.createElement("canvas").getContext("2d"), bl = []; const h = s.hlava, pravy = Math.max(0, c0.measureText("").width, sir * 0.27);
    const hr = []; for (const [t, vel, st] of [[h.nad, 0.92, "italic"], [h.titul, 1.22, "italic 700"], [h.pod, 0.76, "italic"]]) if (t.trim()) for (const q of lam(c0, t.trim(), f * vel, st, sir - pravy)) hr.push({ t: q, f: f * vel, st }); const vh = Math.max(hr.reduce((a, q) => a + q.f * 1.28, 0), f * 2.4);
    bl.push({ h: vh + f * 0.35, k: (c, y) => { let Y = y; for (const q of hr) { Y += q.f * 1.28; nadp(c, q.t, O, Y - q.f * 0.28, q.f, q.st); } nadp(c, s.cislo, W - O, y + f * 1.35, f * 1.4, "700", true); if (smer) nadp(c, smer, W - O, y + f * 2.25, f * 0.78, "italic", true); } });
    const noty = async (q, w) => { const o = await kresliNoty(q, Math.round(w), 62 * k); return { h: o.h, w: o.w, k: (c, y, x = O) => c.drawImage(o.img, x, y, o.w, o.h) }; };
    const hlavne = s.sekcie.filter((q) => q.typ !== "dodatok" && q.stlpce.some((z) => z.noty)), dod = s.sekcie.filter((q) => q.typ === "dodatok" && q.stlpce.some((z) => z.noty)); let man = s.man;
    for (const q of hlavne) { const n = await noty(q, sir); bl.push(n); if (man && q.typ === "napev") { man = false; bl.push({ h: f * 0.95, k: (c, y) => nadp(c, "man.", O + f * 1.9, y + f * 0.62, f * 0.8, "italic") }); } }
    const sv = sir - f * 3, vv = s.verse.map((v) => rozlozVers(v, f, sv)); bl.push({ h: f * 0.2, k: () => {} }); for (const r of vv) bl.push({ h: r.h - f * 0.05, k: (c, y) => { for (const q of r.kusy) nadp(c, q.t, O + f * 3 + q.x, y + q.y, f, q.styl ?? ""); c.save(); c.translate(O + f * 3, y); for (const t of r.tahy) { c.lineWidth = t.w; c.strokeStyle = "#111"; c.stroke(new Path2D(t.d)); } c.restore(); } });
    for (const q of dod) { const n = await noty(q, Math.min(sir, sir * (0.1 + q.stlpce.filter((z) => z.noty).length * 0.075))); bl.push({ h: f * 0.25, k: () => {} }, n); }
    const pata = lam(c0, s.zdroj, f * 0.68, "italic", sir * 0.74), pozn = lam(c0, s.poznamka ?? "", f * 0.68, "italic", sir * 0.62), al = s.aleluja.split("\n").filter(Boolean), hp = Math.max(al.length * f * 1.2, (pata.length + pozn.length) * f * 0.95) + f * 0.5; if (al.length || pata.length || pozn.length) bl.push({ h: hp, k: (c, y) => { al.forEach((t, i) => nadp(c, t, O, y + f * (1.2 + i * 1.2), f * 0.98, "italic 700")); [...pozn, ...pata].forEach((t, i) => nadp(c, t, W - O, y + f * (1 + i * 0.95), f * 0.68, "italic", true)); } });
    return { bl, O, h: bl.reduce((a, q) => a + q.h, 0) }; };
  const vojde = (z) => z.h <= H - z.O * 1.7; let z = await zloz(1); const jedna = z; if (!vojde(z)) { let naj = null; for (const k of [0.92, 0.85, 0.79, 0.73, 0.67, 0.62]) { const q = await zloz(k); if (vojde(q)) { naj = q; break; } } z = naj ?? jedna; }
  const str = [[]]; let y = z.O * 0.85; for (const b of z.bl) { if (y + b.h > H - z.O * 0.8 && str.at(-1).length) { str.push([]); y = z.O * 0.85; } str.at(-1).push({ b, y }); y += b.h; }
  for (const st of str) { const p = Object.assign(document.createElement("canvas"), { width: W, height: H }), c = p.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, W, H); c.fillStyle = "#111"; for (const { b, y: Y } of st) b.k(c, Y); pl.push(p); } return pl;
}
