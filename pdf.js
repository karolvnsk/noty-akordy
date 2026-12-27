// Vytvorí PDF vo formáte A4. Strany sa nakreslia ako obrázky (200 bodov na palec), takže diakritika je vždy správna.
import { slova } from "./rozlozenie.js";
export const OKRAJ = 130, rozmer = (nasirku) => (nasirku ? { W: 2339, H: 1654 } : { W: 1654, H: 2339 });

function rozloz(c, nazov, riadky, v, W, OKRAJ) {
  const FA = `700 ${v}px Arial, sans-serif`, FT = `400 ${v}px Arial, sans-serif`, prvky = [], sirka = W - OKRAJ; let y = OKRAJ;
  c.font = `700 ${Math.round(v * 1.5)}px Arial, sans-serif`;
  let nadpis = "", ny = []; for (const s of nazov.split(/\s+/)) { if (nadpis && c.measureText(nadpis + " " + s).width > W - 2 * OKRAJ) { ny.push(nadpis); nadpis = s; } else nadpis += (nadpis ? " " : "") + s; } if (nadpis) ny.push(nadpis);
  for (const n of ny) { y += v * 1.5; prvky.push({ y, casti: [{ x: OKRAJ, t: n, f: c.font }] }); y += v * 0.3; } y += v;
  for (const r of riadky) {
    if (!r.text.trim() && !r.akordy.length) { y += v * 0.9; continue; }
    const sAkordmi = r.akordy.length > 0; let x = OKRAJ, koniec = 0, akordy = [], texty = [];
    const riadokVon = () => { if (!akordy.length && !texty.length) return; const vyska = (sAkordmi && akordy.length ? v * 1.15 : 0) + (r.text.trim() ? v * 1.3 : 0) + v * 0.15; prvky.push({ y: y + vyska - v * 0.3, vyska, casti: [...akordy.map((a) => ({ x: a.x, t: a.t, f: FA, dy: r.text.trim() ? -v * 1.15 : 0, akord: true })), ...texty.map((t) => ({ x: t.x, t: t.t, f: FT }))] }); y += vyska; x = OKRAJ; koniec = 0; akordy = []; texty = []; };
    const poloz = (slovo) => { let px = x, pk = koniec; const a = [], t = []; for (const u of slovo) { if (u.akord) { if (pk && px < pk) px = pk; c.font = FA; a.push({ x: px, t: u.akord.nazov }); pk = px + c.measureText(u.akord.nazov).width + v * 0.4; } c.font = FT; if (u.text.trim()) t.push({ x: px, t: u.text }); px += c.measureText(u.text).width; } const kraj = Math.max(...t.map((q) => { c.font = FT; return q.x + c.measureText(q.t.trimEnd()).width; }), ...a.map((q) => { c.font = FA; return q.x + c.measureText(q.t).width; }), 0); return { px, pk, a, t, kraj }; };
    for (const s of slova(r)) { let p = poloz(s); if (p.kraj > sirka && (akordy.length || texty.length)) { riadokVon(); p = poloz(s); } akordy.push(...p.a); texty.push(...p.t); x = p.px; koniec = p.pk; }
    riadokVon();
  }
  return { prvky, vyska: y };
}

/** Pokusy, ako dostať skladbu na daný počet strán: k = 0 je bežná veľkosť, potom sa zmenšujú okraje aj písmo. */
export const okrajPre = (k) => Math.max(60, OKRAJ - k * 18);

/** riadky: [{ text, akordy: [{ poz, nazov }] }], ciel = koľko strán má mať (toľko, koľko mala predloha). Vráti { blob, stran, nahlad }. */
export async function vytvorPdf(nazov, riadky, nasirku, ciel = 1) {
  const { W, H } = rozmer(nasirku);
  const p = Object.assign(document.createElement("canvas"), { width: W, height: H }), c = p.getContext("2d");
  const pokus = (v, okraj, stlpcov) => {
    const S = (W - okraj * 2 + (stlpcov - 1) * 70) / stlpcov, r = rozloz(c, nazov, riadky, v, S - (stlpcov - 1) * 70 + 2 * okraj, okraj), strany = [[]]; let posun = 0, st = 0;
    for (const q of r.prvky) { if (q.y - posun > H - okraj && strany.at(-1).length) { if (++st === stlpcov) { st = 0; strany.push([]); } posun = q.y - (q.vyska ?? v) - okraj + v * 0.3; } strany.at(-1).push({ ...q, y: q.y - posun, x: st * S }); }
    return { strany, okraj };
  };
  let naj = null; for (let k = 0; k <= 16 && !naj; k++) for (const s of nasirku || k > 5 ? [1, 2] : [1]) { const x = pokus(36 - k, okrajPre(k), s); if (x.strany.length <= ciel) { naj = x; break; } }
  const { strany, okraj } = naj ?? pokus(30, 90, nasirku ? 2 : 1), obrazky = [];
  for (const [i, s] of strany.entries()) {
    c.fillStyle = "#fff"; c.fillRect(0, 0, W, H); c.textBaseline = "alphabetic";
    for (const q of s) for (const k of q.casti) { c.font = k.f; c.fillStyle = k.akord ? "#0b4fa8" : "#111"; c.fillText(k.t, k.x + q.x, q.y + (k.dy ?? 0)); }
    if (strany.length > 1) { c.font = "400 26px Arial, sans-serif"; c.fillStyle = "#666"; c.fillText(`${i + 1} / ${strany.length}`, W - okraj - 50, H - 28); }
    obrazky.push(await new Promise((ok) => p.toBlob(ok, "image/jpeg", 0.92)));
  }
  p.width = p.height = 0;
  return { blob: await zlozPdf(nazov, obrazky, nasirku), stran: strany.length, nahlad: obrazky[0] };
}

export async function zlozPdf(nazov, obrazky, nasirku) {
  const { W, H } = rozmer(nasirku), [sb, vb] = nasirku ? [841.89, 595.28] : [595.28, 841.89];
  const casti = [], xref = []; let n = 0; const enc = new TextEncoder(), pis = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; casti.push(b); n += b.length; };
  const obj = (i, f) => { xref[i] = n; pis(`${i} 0 obj\n`); f(); pis("\nendobj\n"); };
  const titul = "<FEFF" + [...Array(nazov.length)].map((_, i) => nazov.charCodeAt(i).toString(16).padStart(4, "0")).join("").toUpperCase() + ">";
  pis("%PDF-1.4\n"); pis(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, () => pis("<< /Type /Catalog /Pages 2 0 R >>")); obj(2, () => pis(`<< /Type /Pages /Count ${obrazky.length} /Kids [${obrazky.map((_, i) => `${4 + i * 3} 0 R`).join(" ")}] >>`)); obj(3, () => pis(`<< /Title ${titul} >>`));
  for (const [i, o] of obrazky.entries()) {
    const d = new Uint8Array(await o.arrayBuffer()), k = 4 + i * 3, s = `q ${sb} 0 0 ${vb} 0 0 cm /O Do Q`;
    obj(k, () => pis(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${sb} ${vb}] /Resources << /XObject << /O ${k + 2} 0 R >> >> /Contents ${k + 1} 0 R >>`));
    obj(k + 1, () => pis(`<< /Length ${s.length} >>\nstream\n${s}\nendstream`));
    obj(k + 2, () => { pis(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${d.length} >>\nstream\n`); pis(d); pis("\nendstream"); });
  }
  const zac = n; pis(`xref\n0 ${xref.length}\n0000000000 65535 f \n` + xref.slice(1).map((x) => String(x).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${xref.length} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${zac}\n%%EOF\n`);
  return new Blob(casti, { type: "application/pdf" });
}
