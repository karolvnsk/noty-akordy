// Zloženie prečítaných slov do skladby: riadok = { text, akordy: [{ poz, a, text, neiste }] }.
// „poz“ je poradie písmena v texte, nad ktorým akord stojí.
import { citajAkord, odhadniZapis } from "./akordy.js";
const MEDZERA = 0.24; // v násobkoch výšky riadku

/** Časté zámeny pri čítaní akordov. */
export function opravAkord(s) {
  let t = s.replace(/\?7?$/, "7").replace(/[|„“”"'‚‘’`.,;:!]+$/g, "").replace(/^[|„“”"'‚‘’`.,;:!]+/g, "").replace(/[♯]/g, "#").replace(/^[[({]([eoc]?[jJ)\]]?)$/, "C").replace(/^[€©¢]/, "C").replace(/^6(?=mi|\/|$)/, "G");
  t = t.replace(/^([A-H](?:is|es|s|#|b)?)n[il1](?!m)/, "$1mi").replace(/rni/g, "mi").replace(/m[l1I|í!]/g, "mi").replace(/nii|rn(?=\d|$)/g, "mi").replace(/ma[jJ]/g, "maj").replace(/su[s5]/g, "sus").replace(/^([A-H])([mM])I/, "$1mi").replace(/\$/g, "s");
  t = t.replace(/^([A-H](?:is|es|s|#|b)?(?:mi|m)?\d?)[Il1|]([A-H](?:is|es|s|#|b)?)$/, "$1/$2");
  return t;
}

export const jeAkord = (t) => { const o = opravAkord(t); return !!(citajAkord(o, "sk") ?? citajAkord(o, "en")); };
const jeSmeti = (t) => !/[\p{L}\p{N}]/u.test(t);

/** Podiel slov v riadku, ktoré sú akordy. */
export function podielAkordov(slova) {
  const s = slova.filter((x) => !jeSmeti(x.text)); if (!s.length) return 0;
  return s.filter((x) => jeAkord(x.text)).length / s.length;
}
/** Riadok je akordový, ak sú v ňom prevažne akordy a nie je to bežná veta. */
export const jeAkordovy = (slova) => podielAkordov(slova) >= 0.6;

const median = (v) => v.length ? [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] : 0;

function poloha(x, znaky, sirka) {
  if (!znaky.length) return Math.max(0, Math.round(x / sirka));
  const prvy = znaky[0], posl = znaky.at(-1);
  if (x <= prvy.x0) return 0;
  if (x >= posl.x1) return posl.i + 1 + Math.round((x - posl.x1) / sirka);
  // akord nad medzerou patrí k začiatku ďalšieho slova
  const po = znaky.findIndex((z) => z.x0 > x); if (po > 0 && x >= znaky[po - 1].x1 - sirka * 0.15 && znaky[po].i > znaky[po - 1].i + 1) return znaky[po].i;
  // písmeno, ktorého ľavý okraj je k akordu najbližšie
  let naj = prvy; for (const z of znaky) if (Math.abs(z.x0 - x) < Math.abs(naj.x0 - x)) naj = z;
  return naj.i;
}

/** Riadky z čítania ({ slova: [{ text, x0, x1, y0, y1, istota, znaky }] }) zloží do skladby. */
export function zlozSkladbu(riadky) {
  const vsetky = riadky.filter((r) => r.rukou?.length || r.slova.some((s) => !jeSmeti(s.text)));
  const sirka = median(vsetky.flatMap((r) => r.slova.filter((s) => s.text.length > 1).map((s) => (s.x1 - s.x0) / s.text.length))) || 12;
  const vyska = median(vsetky.map((r) => median(r.slova.map((s) => s.y1 - s.y0)))) || 20;
  const akordove = new Set(vsetky.filter((r) => jeAkordovy(r.slova)));
  const texty = [...[...akordove].flatMap((r) => r.slova.map((s) => opravAkord(s.text))), ...vsetky.flatMap((r) => (r.rukou ?? []).filter((k) => k.tlac).map((k) => k.tlac))], zapis = odhadniZapis(texty.filter((t) => citajAkord(t, "sk") || citajAkord(t, "en")));
  const lavy = Math.min(...vsetky.flatMap((r) => [...r.slova, ...(r.rukou ?? [])].map((s) => s.x0))), von = [];
  const okraje = (r) => r.slova.length ? r.slova : r.rukou, spod = (r) => Math.max(...okraje(r).map((s) => s.y1)), vrch = (r) => Math.min(...okraje(r).map((s) => s.y0), ...(r.rukou ?? []).filter((k) => k.tlac).map((k) => k.y0));
  // akordy písané rukou: aký je to akord, sa určí neskôr podľa tvaru
  const naPismeno = (poz, znaky, text) => { while (poz > 0 && poz < text.length && /[,.;:!?]/.test(text[poz])) poz--; return poz; };
  // akord sa začína nad prvým písmenom slova: patrí tam, aj keď ho šírka znaku posunula na druhé
  const naZaciatok = (poz, k, znaky, text) => { if (poz < 1 || !/\p{L}/u.test(text[poz - 1] ?? "") || /\p{L}/u.test(text[poz - 2] ?? "")) return poz; const druhe = znaky.find((z) => z.i === poz); return druhe && k.x0 < druhe.x0 && !(k.vedla ?? []).some((q) => q !== k && q.x0 < druhe.x0 && q.x1 > druhe.x0 - (druhe.x1 - druhe.x0) * 3) ? poz - 1 : poz; }; // dva akordy nad jedným slovom ostanú za sebou
  const perom = (r, znaky, text = "") => (r.rukou ?? []).map((k0) => { const k = { ...k0, vedla: (r.rukou ?? []).filter((q) => q !== k0) }; return  k.tlac ? { poz: znaky.length ? znaky.find((z) => z.x0 >= k.x1 - (k.x1 - k.x0) * 0.25)?.i ?? text.length + 1 : poloha(k.x0 - lavy, znaky, sirka), text: k.tlac, a: citajAkord(k.tlac, zapis), neiste: k.neiste || !citajAkord(k.tlac, zapis) } : ({ poz: k.za !== undefined && znaky.length ? znaky.find((z) => (z.x0 + z.x1) / 2 >= k.za)?.i ?? text.length + 1 : naZaciatok(naPismeno(poloha(k.x0 + (znaky.length ? (k.x1 - k.x0) * 0.3 : -lavy), znaky, sirka), znaky, text), k, znaky, text), text: "?", a: null, neiste: true, tvar: k.tvar, tip: k.tip, nahlad: k.nahlad }); });
  // Slovo rozdelené akordom (pocest-Hmi-ným) sa spojí, ak pri akorde z oboch strán nie je medzera.
  const vSlove = (r, a, b) => (r.diery ?? []).some((d) => { const m = (d.x0 + d.x1) / 2; return m > a.x1 && m < b.x0 && d.x0 - a.x1 < vyska * 0.15 && b.x0 - d.x1 < vyska * 0.3 && /\p{L}$/u.test(a.text) && /^\p{Ll}/u.test(b.text); }) || (r.rukou ?? []).some((k) => { const m = (k.x0 + k.x1) / 2; return k.tlac && m > a.x1 && m < b.x0 && k.x0 - a.x1 < vyska * MEDZERA && /\p{L}$/u.test(a.text) && /^\p{L}/u.test(b.text); });
  const pismena = (r) => { let text = ""; const znaky = []; for (const [si, s] of r.slova.entries()) { if (text && !text.endsWith(" ") && s.text.trim() && !vSlove(r, r.slova[si - 1], s)) text += " "; const vnutri = s.znaky.slice(1).map((z, i) => z.x0 - s.znaky[i].x1), bezna = Math.max(0, [...vnutri].sort((a, b) => a - b)[Math.floor((vnutri.length - 1) / 2)] ?? 0);
    for (const [zi, z] of s.znaky.entries()) { if (zi && s.znaky.length > 2 && vnutri[zi - 1] > Math.max(vyska * 0.32, bezna * 2.5) && /\p{L}$/u.test(text) && /\p{L}/u.test(z.text)) text += " "; // zlepené slová
      if (/,$/.test(text) && /\p{L}/u.test(z.text)) text += " "; znaky.push({ x0: z.x0, x1: z.x1, i: text.length }); text += z.text; } } return { text, znaky }; };
  const naAkordy = (r, znaky) => r.slova.filter((s) => !jeSmeti(s.text)).map((s) => { const t = opravAkord(s.text), a = citajAkord(t, zapis); return { poz: poloha(s.x0 - (znaky.length ? 0 : lavy), znaky, sirka), text: a ? t : s.text, a, neiste: !a || s.istota < 60 }; });
  // Pri akordoch písaných rukou býva medzi riadkami viac miesta. Prázdny riadok patrí len tam, kde je medzera výrazne väčšia než zvyčajne.
  const medzery = vsetky.slice(1).map((r, i) => vrch(r) - spod(vsetky[i])).filter((m) => m > 0).sort((a, b) => a - b), hranica = Math.max(vyska * 1.3, vsetky.some((r) => r.rukou?.length) ? (medzery[Math.floor(medzery.length / 4)] ?? 0) * 1.6 : 0);
  for (let i = 0; i < vsetky.length; i++) {
    const r = vsetky[i], pred = vsetky[i - 1];
    if (pred && pred.stlpec === r.stlpec && vrch(r) - spod(pred) > (r.rukou?.some((k) => k.tlac) ? Math.max(hranica, vyska * 1.7) : hranica) || pred && pred.stlpec !== r.stlpec) von.push({ text: "", akordy: [] });
    if (!akordove.has(r)) { const p = pismena(r); von.push({ text: p.text || r.slova.map((s) => s.text).join(" "), akordy: perom(r, p.znaky, p.text) }); continue; }
    const dalsi = vsetky[i + 1];
    if (dalsi && !akordove.has(dalsi) && dalsi.stlpec === r.stlpec && vrch(dalsi) - spod(r) < vyska * 1.6) {
      const { text, znaky } = pismena(dalsi); von.push({ text, akordy: [...naAkordy(r, znaky), ...perom(dalsi, znaky, text)].sort((x, y) => x.poz - y.poz) }); i++;
    } else von.push({ text: "", akordy: [...naAkordy(r, []), ...perom(r, [])].sort((x, y) => x.poz - y.poz) });
  }
  // dva akordy nesmú stáť na tom istom mieste
  for (const r of von) r.akordy.sort((x, y) => x.poz - y.poz);
  // dva akordy písané tesne za sebou na začiatku slova: prvý patrí do medzery pred slovom, druhý na jeho začiatok
  for (const r of von) for (let j = 1; j < r.akordy.length; j++) { const [x, y] = [r.akordy[j - 1], r.akordy[j]]; if (!x.tvar || !y.tvar || y.poz - x.poz > 1 || !(j < 2 || r.akordy[j - 2].poz < x.poz - 1)) continue; if (r.text[x.poz - 1] === " " && /\p{L}/u.test(r.text[x.poz] ?? "")) { y.poz = x.poz; x.poz -= 1; } }
  for (const r of von) for (let j = 1; j < r.akordy.length; j++) if (r.akordy[j].poz <= r.akordy[j - 1].poz) r.akordy[j].poz = r.akordy[j - 1].poz + 1;
  return { zapis, riadky: von };
}
