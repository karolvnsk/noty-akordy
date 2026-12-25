// Obrazovka NOTY: zatiaľ skúška čítania. Zobrazenie nôt, opravy a PDF pribudnú v ďalšom kroku.
import { precitaj } from "./citacka.js";
const $ = (id) => document.getElementById(id); let text = "";
export async function citajNoty(f, sleduj) {
  $("n-vysledok").hidden = $("n-kopiruj").hidden = true; let hlava, xml = "", denik = [];
  await sleduj("noty", async (hlas) => {
    try { const v = await precitaj(f, hlas); xml = v.musicXml; denik = v.denik; hlava = `HOTOVO: ${(xml.match(/<pitch>/g) ?? []).length} nôt, riadkov ${v.riadkov}`; }
    catch (x) { denik = x.denik ?? []; hlava = x.kod === "no-staffs" || x.kod === "no-noteheads" ? "Na fotke som nenašiel noty." : `CHYBA v kroku ${x.rola}: ${x.message}`; }
  });
  const sprava = [hlava, ...denik.map((d) => `${d.rola}: ${d.sekund} s${d.wasmMB ? `, ${d.wasmMB} MB` : ""}`), navigator.userAgent].join("\n");
  text = sprava + "\n\n" + xml; $("n-sprava").textContent = sprava; $("n-vysledok").hidden = $("n-kopiruj").hidden = false; $("n-kopiruj").textContent = "Skopírovať výsledok";
}
$("n-kopiruj").onclick = async () => { try { await navigator.clipboard.writeText(text); $("n-kopiruj").textContent = "Skopírované"; } catch { $("n-kopiruj").textContent = "Kopírovanie sa nepodarilo, sprav snímku"; } };
