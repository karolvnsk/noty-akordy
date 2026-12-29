// Akordy: čítanie zápisu, transpozícia a výpis v slovenskom (H, B) alebo anglickom (B, Bb) zápise.
// Tón je uložený ako poloha v kvintovom kruhu: F=-1, C=0, G=1 … H=5, Fis=6, B=-2, Es=-3.
// Vďaka tomu transpozícia sama zachová správne krížiky a béčka.
const PISMENO = { F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, H: 5 };
const MENA = ["F", "C", "G", "D", "A", "E", "H"];
const mod = (a, n) => ((a % n) + n) % n;
export const poltony = (f) => mod(f * 7, 12);

const PRIPONA = /^(mi|min|moll|mol|m|-)?((?:maj|dim|aug|sus|add|[+°ø#b(),-]|1[13]|[245679])*)$/;

function citajTon(s, zapis) {
  // „Asus4“ a „Esus4“ sú A a E so sus4, nie As a Es
  const m = /^([A-Ha-h])(is|es|s(?!us)|#|♯|b|♭)?/.exec(s);
  if (!m) return null;
  const p = m[1].toUpperCase(); let z = m[2] ?? "", dlzka = m[0].length;
  if (z === "s" && p !== "A" && p !== "E") { z = ""; dlzka = 1; }
  if (z === "es" && (p === "A" || p === "E" || p === "B")) { z = ""; dlzka = 1; }
  const posun = z === "is" || z === "#" || z === "♯" ? 7 : z ? -7 : 0;
  let f;
  if (p === "B") f = zapis === "en" ? 5 + posun : posun === -7 ? -2 : -2 + posun; // slovenské B je znížené H, „Bb“ je vždy to isté
  else f = PISMENO[p] + posun;
  return { f, dlzka, male: m[1] !== p };
}

/** Prečíta akord. Vráti { f, mol, pripona, bas } alebo null, ak to akord nie je. */
export function citajAkord(text, zapis = "sk") {
  const s = text.trim(); if (!s) return null;
  const t = citajTon(s, zapis); if (!t) return null;
  let zvysok = s.slice(t.dlzka), bas = null;
  const l = zvysok.lastIndexOf("/");
  if (l >= 0) {
    const b = zvysok.slice(l + 1), tb = citajTon(b, zapis);
    if (tb && tb.dlzka === b.length) { bas = tb.f; zvysok = zvysok.slice(0, l); }
    else if (!/^\d+$/.test(b)) return null;
    else zvysok = zvysok.replace("/", ",");
  }
  const m = PRIPONA.exec(zvysok); if (!m) return null;
  return { f: t.f, mol: !!m[1] || t.male, pripona: m[2], bas };
}

export function nazovTonu(f, zapis = "sk") {
  const p = MENA[mod(f + 1, 7)], zmena = Math.floor((f + 1) / 7);
  if (zapis === "en") return (p === "H" ? "B" : p) + (zmena > 0 ? "#".repeat(zmena) : "b".repeat(-zmena));
  if (zmena >= 0) return p + "is".repeat(zmena);
  if (p === "H") return zmena === -1 ? "B" : "Heses";
  return p + (p === "A" || p === "E" ? "s" : "es") + "es".repeat(-zmena - 1);
}

export function vypisAkord(a, zapis = "sk") {
  return nazovTonu(a.f, zapis) + (a.mol ? (zapis === "en" ? "m" : "mi") : "") + a.pripona + (a.bas == null ? "" : "/" + nazovTonu(a.bas, zapis));
}

/** Odhadne tóninu z akordov: ktorá stupnica im sedí najlepšie, s dôrazom na prvý a posledný akord. */
export function odhadniToninu(akordy) {
  if (!akordy.length) return null;
  let naj = null;
  for (let t = 0; t < 12; t++) for (const mol of [false, true]) {
    // stupne: [poltóny od základného tónu, mol?]
    const sedi = mol ? [[0, 1], [5, 1], [7, 1], [7, 0], [3, 0], [8, 0], [10, 0]] : [[0, 0], [5, 0], [7, 0], [2, 1], [4, 1], [9, 1]];
    let b = 0;
    akordy.forEach((a, i) => {
      const r = mod(poltony(a.f) - t, 12), m = a.mol ? 1 : 0;
      if (sedi.some(([x, y]) => x === r && y === m)) b += 1;
      if (r === 0 && m === (mol ? 1 : 0)) b += (i === akordy.length - 1 ? 1.5 : 0) + (i === 0 ? 1 : 0) + 0.1;
    });
    if (!naj || b > naj.b + 1e-9) naj = { t, mol, b };
  }
  // Základný tón zapísaný tak, ako je v skladbe, inak zvyčajným spôsobom
  const vSkladbe = akordy.find((a) => poltony(a.f) === naj.t && a.mol === naj.mol);
  return { f: vSkladbe ? vSkladbe.f : beznyTon(naj.t, naj.mol), mol: naj.mol };
}

// Najbežnejší zápis tóniny: dur Des až Fis, mol Es až Gis
function beznyTon(pc, mol) {
  const od = mol ? -3 : -5;
  for (let f = od; f < od + 12; f++) if (poltony(f) === pc) return f;
}

const upratTon = (f) => { while (f > 10) f -= 12; while (f < -6) f += 12; return f; };

/** O koľko krokov v kvintovom kruhu sa skladba posunie pri transpozícii o n poltónov. */
export function posunKvint(akordy, n) {
  const t = mod(n, 12) === 0 ? null : odhadniToninu(akordy);
  return t ? beznyTon(mod(poltony(t.f) + n, 12), t.mol) - t.f : 0;
}
export const posunAkord = (a, d) => d === 0 ? { ...a } : { ...a, f: upratTon(a.f + d), bas: a.bas == null ? null : upratTon(a.bas + d) };

/** Posunie všetky akordy o n poltónov. Vždy sa počíta z originálu, takže posun späť je presný. */
export function transponuj(akordy, n) { const d = posunKvint(akordy, n); return akordy.map((a) => posunAkord(a, d)); }

/** Zistí, či je originál písaný po slovensky (H, B) alebo anglicky (B, Bb). */
export function odhadniZapis(texty) {
  if (texty.some((t) => /^H/.test(t) || /\/H/.test(t))) return "sk";
  if (texty.some((t) => /^B(b|♭|#)/.test(t) || /\/Bb/.test(t))) return "en";
  // B spolu s krížikovými akordmi je takmer vždy anglické B (= H), napríklad E, A, B alebo G, D, Bm
  if (texty.some((t) => /^B/.test(t))) {
    const skore = (z) => { const a = texty.map((t) => citajAkord(t, z)).filter(Boolean); const t = odhadniToninu(a); if (!t) return 0;
      const st = t.mol ? [0, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9]; return a.filter((x) => st.includes(mod(poltony(x.f) - poltony(t.f), 12))).length; };
    if (skore("en") > skore("sk")) return "en";
  }
  return "sk";
}
