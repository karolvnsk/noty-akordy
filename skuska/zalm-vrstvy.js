// Žalm nakreslený presne ako v knihe: hotová strana v dvoch vrstvách (spoločná a noty v zvolenej tónine), ktoré sa kladú na seba.
// Vrstvy sú SVG stlačené cez gzip a zapísané v base64. Nič sa neprekresľuje, tlačidlá − a + vymenia len vrstvu s notami.
export const POSUN_MIN = -5, POCET = 12;
const jeB64 = (t) => typeof t === "string" && t.length > 40 && t.length < 4e6 && t.startsWith("H4sI") && /^[A-Za-z0-9+/]+={0,2}$/.test(t);
/** vrstvy: { spolocne, noty: [12 vrstiev od posunu −5 po +6] } */
export const platneVrstvy = (v) => !!v && jeB64(v.spolocne) && Array.isArray(v.noty) && v.noty.length === POCET && v.noty.every(jeB64);

const cezPrud = async (data, prud) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(prud)).arrayBuffer());
/** Rozbalí vrstvu na text SVG. */
export async function rozbal(b64) {
  if (typeof DecompressionStream === "undefined") throw new Error("tento telefón má starý systém, na zobrazenie treba iOS 16.4 alebo novší");
  const t = new TextDecoder().decode(await cezPrud(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), new DecompressionStream("gzip"))); if (!/<svg[\s>]/.test(t)) throw new Error("strana žalmu je poškodená"); return t;
}
const rozmer = (svg) => /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg)?.slice(1).map(Number);
const obrazok = async (svg) => { const u = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })), i = new Image(); i.alt = ""; i.draggable = false; i.src = u; try { await i.decode(); } catch { URL.revokeObjectURL(u); throw new Error("strana žalmu sa nedá zobraziť"); } return i; };

/** Zobrazenie strany v prvku „okno“: dve vrstvy na sebe, približovanie prstami, dvojitým ťuknutím alebo kolieskom s Ctrl. */
export function listZalmu(okno) {
  const list = okno.firstElementChild; let vrstvy = null, spodok = null, noty = null, mierka = 1, pomer = 59496 / 84192; // výška k šírke
  const pustit = (i) => { if (i) { URL.revokeObjectURL(i.src); i.remove(); } };
  // Bod strany pod prstami sa zapamätá na začiatku a potom sa drží pod nimi. Okno rastie len tak, aby sa strana pod prstami neposunula.
  const bod = (x, y) => { const r = okno.getBoundingClientRect(); return { x: (okno.scrollLeft + x - r.left) / mierka, y: (okno.scrollTop + y - r.top) / mierka }; };
  const zvacsi = (m, b, x, y) => {
    m = Math.min(6, Math.max(1, m)); const r = okno.getBoundingClientRect(), sx = b.x * m - (x - r.left), sy = Math.max(0, b.y * m - (y - r.top)), cela = okno.clientWidth * pomer;
    mierka = m; list.style.width = `${m * 100}%`; okno.style.height = m > 1 ? `${Math.max(cela, cela * m - sy)}px` : ""; okno.scrollLeft = sx; okno.scrollTop = sy;
  }, celu = () => { mierka = 1; list.style.width = "100%"; okno.style.height = ""; };
  let stisk = null, tuk = 0, tx = 0, ty = 0; const dva = (e) => { const [a, b] = e.touches; return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; };
  okno.addEventListener("touchstart", (e) => { if (e.touches.length === 2) { const n = dva(e); stisk = { d: n.d, m: mierka, b: bod(n.x, n.y) }; tuk = 0; } else if (e.touches.length === 1) { tx = e.touches[0].clientX; ty = e.touches[0].clientY; } }, { passive: true });
  okno.addEventListener("touchmove", (e) => { if (!stisk || e.touches.length !== 2) return; e.preventDefault(); const n = dva(e); zvacsi(stisk.m * n.d / stisk.d, stisk.b, n.x, n.y); }, { passive: false });
  okno.addEventListener("touchend", (e) => {
    if (stisk) { if (e.touches.length < 2) stisk = null; tuk = 0; return; } const t = e.changedTouches[0]; if (Math.hypot(t.clientX - tx, t.clientY - ty) > 12) { tuk = 0; return; }
    if (e.timeStamp - tuk < 320) { tuk = 0; e.preventDefault(); zvacsi(mierka > 1.05 ? 1 : 2.5, bod(t.clientX, t.clientY), t.clientX, t.clientY); } else tuk = e.timeStamp;
  });
  okno.addEventListener("touchcancel", () => { stisk = null; tuk = 0; }); okno.addEventListener("gesturestart", (e) => e.preventDefault());
  okno.addEventListener("wheel", (e) => { if (e.ctrlKey) { e.preventDefault(); zvacsi(mierka * Math.exp(-e.deltaY / 300), bod(e.clientX, e.clientY), e.clientX, e.clientY); } }, { passive: false });
  return {
    /** Ukáže stranu v tónine. plati() povie, či medzitým používateľ nezvolil inú. */
    async ukaz(v, posun, plati = () => true) {
      const nova = v !== vrstvy, t = nova ? await rozbal(v.spolocne) : "", s = nova ? await obrazok(t) : null; let n; try { n = await obrazok(await rozbal(v.noty[posun - POSUN_MIN])); } catch (x) { pustit(s); if (plati()) { pustit(noty); noty = null; } throw x; } if (!plati()) { pustit(s); pustit(n); return; }
      if (nova) { pustit(spodok); spodok = s; vrstvy = v; const r = rozmer(t); pomer = r ? r[1] / r[0] : 59496 / 84192; list.style.aspectRatio = `1 / ${pomer}`; list.prepend(s); celu(); okno.scrollTop = okno.scrollLeft = 0; } const stare = noty; noty = n; n.dataset.posun = posun; list.append(n); pustit(stare);
    },
    zavri() { pustit(spodok); pustit(noty); spodok = noty = vrstvy = null; celu(); },
  };
}

// ---------- PDF ----------
const cislo = (t) => { const x = Number(t); if (!Number.isFinite(x)) throw new Error("strana žalmu má neznámy tvar"); return +x.toFixed(4); };
/** Cesta zo SVG v zápise pre PDF. Podporuje len to, čo vrstvy obsahujú: M, L, C, Z s absolútnymi súradnicami. */
export function cestaPdf(d) {
  const o = [], POCTY = { M: 2, L: 2, C: 6, Z: 0 }, OP = { M: "m", L: "l", C: "c", Z: "h" };
  for (const m of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const c = (m[2].match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(cislo), p = POCTY[m[1]]; if (p === undefined || (p ? !c.length || c.length % p : c.length)) throw new Error("strana žalmu má neznámy tvar");
    if (!p) o.push("h"); else for (let i = 0; i < c.length; i += p) o.push(c.slice(i, i + p).join(" ") + " " + (m[1] === "M" && i ? "l" : OP[m[1]]));
  } return o.join("\n");
}
const farba = (t) => { const m = /^rgb\(([\d.]+)%, ?([\d.]+)%, ?([\d.]+)%\)$/.exec(t); if (!m) throw new Error("strana žalmu má neznámu farbu"); return m.slice(1).map((x) => cislo(x / 100)).join(" "); };
/** Kresliace príkazy PDF pre jednu vrstvu SVG. */
function vrstvaPdf(svg) {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml"), o = []; if (doc.querySelector("parsererror")) throw new Error("strana žalmu je poškodená");
  const naj = (id) => { const e = id?.startsWith("#") && doc.getElementById(id.slice(1)); if (!e) throw new Error("strana žalmu je neúplná"); return e; };
  const kresli = (e, fill) => {
    if (["defs", "metadata", "clipPath"].includes(e.localName)) return; if (!["svg", "g", "path", "use"].includes(e.localName)) throw new Error("strana žalmu má neznámy tvar");
    fill = e.getAttribute("fill") ?? fill; o.push("q"); const orez = e.getAttribute("clip-path"), tr = e.getAttribute("transform");
    const orezat = () => orez && o.push(cestaPdf(naj(/^url\((#[^)]+)\)$/.exec(orez)?.[1]).querySelector("path").getAttribute("d")), "W n");
    if (tr) { const m = /^matrix\(([^)]+)\)$/.exec(tr)?.[1].split(/[\s,]+/).map(Number); if (m?.length !== 6 || m.some((x) => !Number.isFinite(x))) throw new Error("strana žalmu má neznámy tvar"); o.push(m.map((x) => +x.toFixed(6)).join(" ") + " cm"); } orezat();
    if (e.localName === "use") { o.push(`1 0 0 1 ${cislo(e.getAttribute("x") ?? 0)} ${cislo(e.getAttribute("y") ?? 0)} cm`); kresli(naj(e.getAttribute("xlink:href") ?? e.getAttribute("href")), fill); }
    else if (e.localName === "path") {
      const d = cestaPdf(e.getAttribute("d") ?? ""), ciara = e.getAttribute("stroke"), v = fill !== "none", parne = e.getAttribute("fill-rule") === "evenodd";
      if (d) { if (v) o.push(farba(fill ?? "rgb(0%, 0%, 0%)") + " rg"); if (ciara && ciara !== "none") o.push(farba(ciara) + " RG", `${cislo(e.getAttribute("stroke-width") ?? 1)} w ${{ round: 1, square: 2 }[e.getAttribute("stroke-linecap")] ?? 0} J ${{ round: 1, bevel: 2 }[e.getAttribute("stroke-linejoin")] ?? 0} j ${cislo(e.getAttribute("stroke-miterlimit") ?? 4)} M`); const s = ciara && ciara !== "none"; o.push(d, v ? (s ? "B" : "f") + (parne ? "*" : "") : s ? "S" : "n"); }
    } else for (const x of e.children) kresli(x, fill);
    o.push("Q");
  }; kresli(doc.documentElement); return o.join("\n");
}
/** PDF z oboch vrstiev, nakreslené čiarami, takže je ostré pri každej veľkosti. Žalm je jedna strana A4 na šírku, pieseň jedna alebo viac strán A4 na výšku pod sebou. */
export async function vrstvyPdf(nazov, v, posun) {
  const svg = await Promise.all([v.spolocne, v.noty[posun - POSUN_MIN]].map(rozbal)), vb = svg.map(rozmer); if (!vb[0] || !vb[1] || String(vb[0]) !== String(vb[1])) throw new Error("strana žalmu má neznámu veľkosť");
  const [w, h] = vb[0], vyska = h > w, S = vyska ? 595.28 : 841.89, V = vyska ? 841.89 : 595.28, stran = vyska ? Math.max(1, Math.round(h / w * S / V)) : 1, hs = h / stran, m = Math.min(S / w, V / hs), kresba = svg.map(vrstvaPdf).join("\n"), enc = new TextEncoder();
  const obsahy = await Promise.all(Array.from({ length: stran }, (_, i) => cezPrud(enc.encode(`${m.toFixed(6)} 0 0 ${(-m).toFixed(6)} ${((S - w * m) / 2).toFixed(4)} ${((V + hs * m) / 2 + i * hs * m).toFixed(4)} cm\n${kresba}`), new CompressionStream("deflate"))));
  const casti = [], xref = []; let n = 0; const pis = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; casti.push(b); n += b.length; }, obj = (i, ...t) => { xref[i] = n; pis(`${i} 0 obj\n`); t.forEach(pis); pis("\nendobj\n"); };
  pis("%PDF-1.4\n"); pis(new Uint8Array([37, 226, 227, 207, 211, 10])); obj(1, "<< /Type /Catalog /Pages 2 0 R >>"); obj(2, `<< /Type /Pages /Count ${stran} /Kids [${obsahy.map((_, i) => `${4 + 2 * i} 0 R`).join(" ")}] >>`); obj(3, `<< /Title <FEFF${[...Array(nazov.length)].map((_, i) => nazov.charCodeAt(i).toString(16).padStart(4, "0")).join("").toUpperCase()}> >>`);
  obsahy.forEach((obsah, i) => { obj(4 + 2 * i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${S} ${V}] /Resources << >> /Contents ${5 + 2 * i} 0 R >>`); obj(5 + 2 * i, `<< /Filter /FlateDecode /Length ${obsah.length} >>\nstream\n`, obsah, "\nendstream"); });
  const zac = n; pis(`xref\n0 ${xref.length}\n0000000000 65535 f \n${xref.slice(1).map((x) => String(x).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${xref.length} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${zac}\n%%EOF\n`);
  const p = Object.assign(document.createElement("canvas"), { width: vyska ? 992 : 1403, height: vyska ? 1403 : 992 }), c = p.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, p.width, p.height); for (const t of svg) { const i = await obrazok(t); c.drawImage(i, 0, 0, p.width, p.height * stran); URL.revokeObjectURL(i.src); }
  const nahlad = await new Promise((ok) => p.toBlob(ok, "image/jpeg", 0.9)); p.width = p.height = 0; return { blob: new Blob(casti, { type: "application/pdf" }), stran, nahlad };
}
