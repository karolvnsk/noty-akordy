// Otvorenie PDF v telefóne: náhľady strán, strana ako obrázok a text strany aj s polohou.
const LIB = new URL("./lib/pdfjs/", import.meta.url).href;
let kniznica; const nacitajKniznicu = () => kniznica ??= import("./lib/pdfjs/pdf.min.js").then((p) => { p.GlobalWorkerOptions.workerSrc = LIB + "pdf.worker.min.js"; return p; }).catch((e) => { kniznica = null; throw e; });
export const jePdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name ?? "");

export async function otvorPdf(subor) {
  const p = await nacitajKniznicu();
  try { return await p.getDocument({ data: new Uint8Array(await subor.arrayBuffer()), cMapUrl: LIB + "cmaps/", standardFontDataUrl: LIB + "standard_fonts/", wasmUrl: LIB + "wasm/", enableXfa: false }).promise; }
  catch (e) { throw new Error(e?.name === "PasswordException" ? "PDF je chránené heslom. Ulož si ho bez hesla a skús znova." : "Tento súbor sa nedá otvoriť ako PDF."); }
}

/** Nakreslí stranu PDF na obrázok so zadanou šírkou. */
export async function stranaNaObrazok(pdf, cislo, sirka = 2000) {
  const s = await pdf.getPage(cislo), z = s.getViewport({ scale: 1 }), v = s.getViewport({ scale: Math.min(sirka / z.width, 3400 / z.height) });
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(v.width), height: Math.round(v.height) });
  await s.render({ canvas: c, viewport: v, background: "#fff" }).promise;
  const b = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92)); c.width = c.height = 0; s.cleanup(); if (!b) throw new Error("Strana sa nedá nakresliť."); return b;
}

/** Riadky textu so slovami a polohou písmen, alebo null, ak je strana len obrázok a treba ju prečítať z obrázka. */
export async function textStrany(pdf, cislo) {
  const p = await nacitajKniznicu(), s = await pdf.getPage(cislo), v = s.getViewport({ scale: 2 }), { items, styles } = await s.getTextContent(), c = document.createElement("canvas").getContext("2d"), znaky = [];
  for (const i of items) {
    if (!i.str?.trim()) continue; const t = p.Util.transform(v.transform, i.transform), vel = Math.hypot(t[2], t[3]); if (Math.abs(t[1]) > Math.abs(t[0]) * 0.1 || t[0] <= 0) continue; // otočený text
    c.font = `40px ${styles[i.fontName]?.fontFamily ?? "sans-serif"}`; const text = i.str.normalize("NFC"), k = i.width * v.scale / (c.measureText(text).width || 1); let x = 0;
    for (const [j, z] of [...text].entries()) { const po = c.measureText([...text].slice(0, j + 1).join("")).width; if (z.trim()) znaky.push({ text: z, x0: t[4] + x * k, x1: t[4] + po * k, y: t[5], vel }); x = po; }
  }
  const pismen = znaky.filter((z) => /[\p{L}\p{N}]/u.test(z.text)).length;
  if (pismen < 20 || znaky.filter((z) => /[\uE000-\uF8FF\uFFFD\u0000-\u001F]/.test(z.text)).length > znaky.length * 0.05) return null;
  // Naskenovaná strana s neviditeľným textom pod obrázkom: ten býva nepresný, prečíta sa radšej obrázok
  const op = await s.getOperatorList(); if (op.fnArray.some((f, i) => f === p.OPS.setTextRenderingMode && op.argsArray[i][0] === 3)) return null;
  s.cleanup();
  const zlom = medzeraStlpcov(znaky, v.width);
  return [znaky.filter((z) => z.x0 < zlom), znaky.filter((z) => z.x0 >= zlom)].flatMap((z, st) => doRiadkov(z).map((slova) => ({ stlpec: st, slova })));
}

function doRiadkov(znaky) {
  const riadky = [];
  for (const z of [...znaky].sort((a, b) => a.y - b.y)) { const r = riadky.at(-1); if (r && z.y - r.y < Math.min(z.vel, r.vel) * 0.4) r.z.push(z); else riadky.push({ y: z.y, vel: z.vel, z: [z] }); }
  return riadky.map((r) => { const slova = []; let posl = null;
    for (const z of r.z.sort((a, b) => a.x0 - b.x0)) { if (posl && z.text === posl.text && z.x0 - posl.x0 < z.vel * 0.12) continue; // tučné písmo spravené dvojitou tlačou
      if (!posl || z.x0 - posl.x1 > z.vel * 0.16) slova.push([]); slova.at(-1).push(z); posl = z; }
    return slova.map((q) => ({ text: q.map((z) => z.text).join(""), x0: q[0].x0, x1: q.at(-1).x1, y0: r.y - r.vel * 0.75, y1: r.y + r.vel * 0.2, istota: 100, znaky: q.map(({ text, x0, x1 }) => ({ text, x0, x1 })) })); });
}

// Prázdny pás v strede strany znamená dva stĺpce
function medzeraStlpcov(znaky, sirka) {
  const N = 200, r = Array.from({ length: N }, () => new Set()); for (const z of znaky) for (let i = Math.floor(z.x0 / sirka * N); i <= z.x1 / sirka * N; i++) r[i]?.add(Math.round(z.y / z.vel));
  let naj = null, od = -1; for (let i = N * 0.3; i <= N * 0.7; i++) { const volne = r[i].size <= 1 && i < N * 0.7; if (volne && od < 0) od = i; if (!volne && od >= 0) { if (!naj || i - od > naj[1] - naj[0]) naj = [od, i]; od = -1; } }
  if (!naj || naj[1] - naj[0] < N * 0.025) return Infinity;
  const x = (naj[0] + naj[1]) / 2 / N * sirka, vlavo = znaky.filter((z) => z.x0 < x).length; return Math.min(vlavo, znaky.length - vlavo) < znaky.length * 0.25 ? Infinity : x;
}
