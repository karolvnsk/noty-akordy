// Práca s obrázkom (OpenCV) a zloženie výsledku. Každý krok beží vo vlastnom workeri,
// takže OpenCV nie je v pamäti v čase, keď číta niektorý model.
import "./strop.js";
import { wasmMB } from "./pamat.js";

/** Malý obrázok zväčší (homr inak vynecháva osnovy), obrovskú fotku zmenší. */
async function vhodnaVelkost(obrazok) {
  const b = await createImageBitmap(obrazok);
  const s = b.width < 1400 ? 1950 / b.width : Math.min(1, 3000 / Math.max(b.width, b.height));
  const c = new OffscreenCanvas(b.width * s, b.height * s), x = c.getContext("2d", { willReadFrequently: true });
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = "high"; x.drawImage(b, 0, 0, c.width, c.height); b.close();
  const d = x.getImageData(0, 0, c.width, c.height); c.width = c.height = 1;
  return d;
}

const PRACA = {
  /** Obrázok -> strana pripravená na čítanie. */
  async priprav({ obrazok }) {
    const [{ loadOpenCv }, { decodePage }, { preprocessPage }] = await Promise.all([import("./lib/homr/cv/opencv.js"), import("./lib/homr/image/decode.js"), import("./lib/homr/segmentation/preprocess.js")]);
    const cv = await loadOpenCv(), { preprocessed, resized } = await preprocessPage(await decodePage(await vhodnaVelkost(obrazok)), cv);
    return { preprocessed, resized };
  },
  /** Nájde osnovy a vystrihne každý riadok. */
  async osnovy({ preprocessed, resized, masky }) {
    const [{ loadOpenCv }, { createInputPredictions }, { detectStaffsInImage }, s] = await Promise.all([import("./lib/homr/cv/opencv.js"), import("./lib/homr/model/pipeline.js"), import("./lib/homr/pipeline/detect.js"), import("./lib/homr/pipeline/staff-image.js")]);
    const cv = await loadOpenCv();
    const nalez = detectStaffsInImage(cv, createInputPredictions(resized, preprocessed, masky)), strana = nalez.preprocessed;
    const systemy = s.ensureSameNumberOfStaffs(nalez.multiStaffs, strana.height), oblasti = s.staffRegions(systemy), riadky = [];
    for (let h = 0; h < (systemy[0]?.staffs.length ?? 0); h += 1) for (const sys of systemy) {
      const osnova = sys.staffs[h];
      if (osnova) { const { canvas } = s.prepareStaffImageAndPageX(cv, osnova, strana, oblasti); riadky.push({ h, dvojita: canvas.staff.isGrandstaff, platno: canvas.image }); }
    }
    return riadky;
  },
  /** Prečítané znaky -> MusicXML. */
  async zapis({ riadky, symboly }) {
    const [{ filterPositions, joinVoice }, { generateMusicXmlWithColumns }] = await Promise.all([import("./lib/homr/pipeline/parse-staffs.js"), import("./lib/homr/musicxml/generate.js")]);
    const hlasy = [];
    riadky.forEach((r, i) => (hlasy[r.h] ??= []).push(filterPositions(symboly[i], r.dvojita)));
    return generateMusicXmlWithColumns(hlasy.map(joinVoice), "", () => {}).musicXml;
  },
};
self.onmessage = async ({ data }) => {
  try { self.postMessage({ druh: "hotovo", vysledok: await PRACA[data.rola](data.vstup), wasmMB: wasmMB() }); }
  catch (e) { self.postMessage({ druh: "chyba", kod: e?.code, sprava: `${e?.name ?? ""}: ${e?.message ?? e}`, wasmMB: wasmMB() }); }
};
