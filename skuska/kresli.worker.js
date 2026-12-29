// Verovio kreslí noty vo vlastnom workeri. Keď ho netreba, ukončí sa a pamäť sa vráti telefónu.
import { VerovioToolkit } from "./lib/verovio/verovio.js"; import modul from "./lib/verovio/verovio-module.js";
const tk = modul().then((m) => new VerovioToolkit(m));
self.onmessage = async ({ data: { c, xml, sirka, mierka, jeden, natiahni } }) => {
  try { const t = await tk; t.setOptions({ pageWidth: Math.max(100, Math.round(sirka * 100 / mierka)), pageHeight: 60000, scale: mierka, adjustPageHeight: true, breaks: jeden ? "none" : "auto", minLastJustification: natiahni ? 0 : 0.8, header: "none", footer: "none", svgViewBox: true, pageMarginLeft: 25, pageMarginRight: 0, pageMarginTop: 30, pageMarginBottom: 30 });
    if (!t.loadData(xml)) throw new Error("noty sa nedajú nakresliť"); self.postMessage({ c, svg: t.renderToSVG(1) }); }
  catch (e) { self.postMessage({ c, chyba: String(e?.message ?? e) }); }
};
