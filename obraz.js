// Úprava fotky pred čítaním textu: odtiene sivej, vyrovnanie tieňov, narovnanie, rozdelenie na stĺpce.
const novePlatno = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

export async function nacitajObrazok(blob) {
  const url = URL.createObjectURL(blob);
  try { const o = new Image(); o.src = url; await o.decode(); return o; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

/** Zmenší obrázok na uloženie a zobrazenie pri kontrole. */
export async function zmensi(blob, max = 1600, kvalita = 0.8) {
  const o = await nacitajObrazok(blob), k = Math.min(1, max / Math.max(o.naturalWidth, o.naturalHeight));
  const p = novePlatno(Math.round(o.naturalWidth * k), Math.round(o.naturalHeight * k)), c = p.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, p.width, p.height); c.drawImage(o, 0, 0, p.width, p.height);
  const von = await new Promise((r) => p.toBlob(r, "image/jpeg", kvalita)); p.width = p.height = 0; return von;
}

function siva(platno) {
  const c = platno.getContext("2d", { willReadFrequently: true }), d = c.getImageData(0, 0, platno.width, platno.height), g = new Uint8Array(d.width * d.height);
  for (let i = 0; i < g.length; i++) g[i] = (d.data[i * 4] * 77 + d.data[i * 4 + 1] * 150 + d.data[i * 4 + 2] * 29) >> 8;
  return g;
}

// Papier má byť všade rovnako biely: každá farba sa delí farbou okolia, čím zmizne tieň ruky či ohyb strany.
// Vráti aj odchýlky farby (modrosť a červenosť), podľa ktorých sa dá oddeliť pero od tlače.
function vyrovnajTiene(platno) {
  const w = platno.width, h = platno.height, S = 24, bw = Math.ceil(w / S), bh = Math.ceil(h / S), c = platno.getContext("2d"), d = c.getImageData(0, 0, w, h), o = d.data;
  const okolie = (zdroj, f) => { const von = new Float32Array(bw * bh); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const v = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (y + j >= 0 && y + j < bh && x + i >= 0 && x + i < bw) v.push(zdroj[(y + j) * bw + x + i]); von[y * bw + x] = f(v); } return von; };
  const papier = [0, 1, 2].map((k) => { const p = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const v = []; for (let j = y * S; j < Math.min(h, (y + 1) * S); j += 2) for (let i = x * S; i < Math.min(w, (x + 1) * S); i += 2) v.push(o[(j * w + i) * 4 + k]); v.sort((a, b) => a - b); p[y * bw + x] = v[Math.floor(v.length * 0.85)]; }
    return okolie(okolie(p, (v) => Math.max(...v)), (v) => v.reduce((a, b) => a + b) / v.length); }); // najsvetlejšie okolie, aby hrubé písmo nevyzeralo ako tieň
  const modra = new Int8Array(w * h), cervena = new Int8Array(w * h), orez = (v) => Math.max(-127, Math.min(127, v * 250));
  for (let y = 0; y < h; y++) {
    const fy = Math.max(0, Math.min(bh - 1, y / S - 0.5)), y0 = Math.floor(fy), y1 = Math.min(bh - 1, y0 + 1), ay = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.max(0, Math.min(bw - 1, x / S - 0.5)), x0 = Math.floor(fx), x1 = Math.min(bw - 1, x0 + 1), ax = fx - x0, n = y * w + x, i = n * 4;
      const f = (k) => { const p = papier[k]; return o[i + k] / Math.max(30, (p[y0 * bw + x0] * (1 - ax) + p[y0 * bw + x1] * ax) * (1 - ay) + (p[y1 * bw + x0] * (1 - ax) + p[y1 * bw + x1] * ax) * ay); };
      const r = f(0), g = f(1), b = f(2), v = Math.max(0, Math.min(255, (r * 0.3 + g * 0.59 + b * 0.11 - 0.25) / 0.65 * 255));
      modra[n] = orez(b - (r + g) / 2); cervena[n] = orez(r - g); o[i] = o[i + 1] = o[i + 2] = v; o[i + 3] = 255;
    }
  }
  c.putImageData(d, 0, 0); return { modra, cervena };
}

/** Súvislé tmavé tvary na plátne. „navstiv“ dostane každý bod tvaru. */
export function tvary(platno, prah = 145) {
  const w = platno.width, h = platno.height, d = platno.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data, cislo = new Int32Array(w * h), von = [], z = [];
  for (let s = 0; s < cislo.length; s++) {
    if (cislo[s] || d[s * 4] > prah) continue; const id = von.length + 1, k = { id, x0: w, y0: h, x1: 0, y1: 0, n: 0 }; z.push(s); cislo[s] = id;
    while (z.length) { const q = z.pop(), x = q % w, y = (q - x) / w; k.n++; if (x < k.x0) k.x0 = x; if (x > k.x1) k.x1 = x; if (y < k.y0) k.y0 = y; if (y > k.y1) k.y1 = y;
      for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) { const n = j * w + i; if (!cislo[n] && d[n * 4] <= prah) { cislo[n] = id; z.push(n); } } }
    von.push(k);
  }
  return { cislo, zoznam: von };
}

const stred = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0;

// Akordy dopísané farebným perom: tvary, ktorých farba sa líši od tlače a nestoja vnútri slova.
// Z plátna sa vymažú a vrátia sa na samostatnom plátne, alebo null, ak na strane žiadne nie sú.
function oddelPero(platno, { modra, cervena }) {
  const w = platno.width, h = platno.height, vh = Math.max(h, w * 1.35), { cislo, zoznam } = tvary(platno), m = new Float64Array(zoznam.length + 1), c = new Float64Array(zoznam.length + 1);
  for (let i = 0; i < cislo.length; i++) if (cislo[i]) { m[cislo[i]] += modra[i]; c[cislo[i]] += cervena[i]; }
  for (const k of zoznam) { k.m = m[k.id] / k.n / 250; k.c = c[k.id] / k.n / 250; k.v = k.y1 - k.y0 + 1; k.s = k.x1 - k.x0 + 1; }
  const pismena = zoznam.filter((k) => k.v > vh * 0.004 && k.v < vh * 0.04 && k.s < w * 0.08 && k.n > 20), v = stred(pismena.map((k) => k.v)); if (pismena.length < 40) return null;
  const sm = stred(pismena.map((k) => k.m)), sc = stred(pismena.map((k) => k.c));
  // Znak vnútri slova má vedľa seba iné písmeno v tej istej výške. Akord dopísaný nad text stojí sám.
  const vnutri = (k, q) => k.x0 >= q.x0 && k.x1 <= q.x1 && k.y0 >= q.y0 && k.y1 <= q.y1;
  const vedla = (k, q) => q !== k && !vnutri(k, q) && !vnutri(q, k) && q.v > v * 0.5 && Math.min(q.y1, k.y1) - Math.max(q.y0, k.y0) > 0.6 * Math.min(q.v, k.v) && Math.max(q.x0 - k.x1, k.x0 - q.x1) < v * 0.45;
  const vRade = [...pismena].sort((x, y) => x.y0 - y.y0), maxV = Math.max(...pismena.map((k) => k.v));
  for (const [i, k] of vRade.entries()) { k.dm = k.m - sm; k.dc = k.c - sc; k.susedia = []; for (let j = i - 1; j >= 0 && vRade[j].y0 > k.y0 - maxV; j--) if (vedla(k, vRade[j])) k.susedia.push(vRade[j]); for (let j = i + 1; j < vRade.length && vRade[j].y0 < k.y1; j++) if (vedla(k, vRade[j])) k.susedia.push(vRade[j]); }
  // Farba pera: priemerná odchýlka osamotených znakov od farby tlače
  const vyrazne = pismena.filter((k) => !k.susedia.length && k.v > v * 0.6 && k.v < v * 4 && Math.hypot(k.dm, k.dc) > 0.025); if (vyrazne.length < 3) return null;
  let um = stred(vyrazne.map((k) => k.dm)), uc = stred(vyrazne.map((k) => k.dc)); const dl = Math.hypot(um, uc); if (dl < 0.02) return null; um /= dl; uc /= dl;
  const smer = (k) => (k.m - sm) * um + (k.c - sc) * uc;
  for (const k of pismena) k.pero = k.v > v * 0.6 && k.v < v * 4 && smer(k) > (k.susedia.length ? 0.026 : 0.012);
  for (const k of pismena) if (k.pero && k.susedia.some((q) => !q.pero && smer(q) < 0.012)) k.nie = true; for (const k of pismena) if (k.nie) k.pero = false;
  const nad = nadTextom(pismena.filter((k) => !k.pero && k.susedia.length), v); for (const k of pismena) if (k.pero && !nad(k)) k.pero = false;
  const pero = pismena.filter((k) => k.pero); if (pero.length < 3) return null;
  // časti toho istého znaku, ktoré sa ho nedotýkajú (zvislá čiara v D, bodka)
  for (const k of zoznam) if (!k.pero && k.n > 4 && pero.some((q) => { const o = v * 0.2; return k.x0 >= q.x0 - o && k.x1 <= q.x1 + o && k.y0 >= q.y0 - (k.s < v * 0.35 ? v * 0.6 : o) && k.y1 <= q.y1 + o * 0.5; })) k.pero = true;
  return { cislo, zoznam, v, sila: 1, pocet: pero.length, sm, sc, um, uc };
}

// Je znak tesne nad riadkom textu? Vylúči látku, stôl a iné okolie papiera.
const nadTextom = (text, v) => (k) => { const y = (k.y0 + k.y1) / 2; return text.some((q) => { const m = (q.y0 + q.y1) / 2 - y; return m > v * 0.3 && m < v * 3.5; }); };

// Ceruzka má podobnú farbu ako tlač, ale je výrazne bledšia. Hľadá sa len pri riadkoch textu, nie v okolí papiera.
function oddelCeruzku(platno, pri = null, smer = null) {
  const w = platno.width, h = platno.height, vh = Math.max(h, w * 1.35), d = platno.getContext("2d").getImageData(0, 0, w, h).data, { cislo, zoznam } = tvary(platno, 190), hist = zoznam.map(() => null);
  for (const k of zoznam) { k.v = k.y1 - k.y0 + 1; k.s = k.x1 - k.x0 + 1; if (k.n > 4 && k.v < vh * 0.04 && k.s < w * 0.1) hist[k.id - 1] = new Uint32Array(256); }
  for (let i = 0; i < cislo.length; i++) if (cislo[i]) { const q = hist[cislo[i] - 1]; if (q) q[d[i * 4]]++; }
  const vsetky = zoznam.filter((k) => hist[k.id - 1]); for (const k of vsetky) { let s = 0, i = 0; const q = hist[k.id - 1]; while ((s += q[i]) < k.n * 0.15) i++; k.t = i; } // tmavosť jadra čiary
  const p = vsetky.filter((k) => k.n > 40 && k.v > vh * 0.004);
  if (p.length < 40) return null; const tlac = p.filter((k) => k.t < 45); if (tlac.length < 30) return null;
  // riadky textu: tlačené písmeno má vedľa seba ďalšie
  const v = stred(tlac.map((k) => k.v)), rad = [...tlac].sort((a, b) => a.x0 - b.x0), text = rad.filter((k, i) => { for (let j = i + 1; j < rad.length && rad[j].x0 < k.x1 + v; j++) if (Math.min(k.y1, rad[j].y1) - Math.max(k.y0, rad[j].y0) > 0.4 * Math.min(k.v, rad[j].v)) return true; return false; }); if (text.length < 20) return null;
  const nad = nadTextom(text, v);
  if (smer) { const s = new Float64Array(zoznam.length + 1); for (let i = 0; i < cislo.length; i++) if (cislo[i] && hist[cislo[i] - 1]) s[cislo[i]] += smer(i); for (const k of vsetky) k.modre = s[k.id] / k.n > 0.012; } // slabší ťah pera
  const TON = pri ? 46 : 60, blede = p.filter((k) => (k.t >= TON || k.modre && k.t >= 10 && !text.includes(k)) && k.v > v * 0.5 && k.v < v * (pri ? 2.2 : 4) && nad(k)); if (blede.length < 3) return null;
  if (!pri && blede.length > 120 && blede.length > tlac.length * 0.2) return { pasiky: true, pocet: 0 }; // fotka obrazovky: pásiky vyzerajú ako bledé ťahy
  if (!pri && p.filter((k) => k.t >= 40 && k.t < 60).length > blede.length * 0.3) return null; // bez jasnej hranice ide len o nerovnomernú tlač
  for (const k of blede) k.pero = true;
  // drobné čiarky toho istého znaku (vodorovné ťahy v # a F), postupne od už nájdených častí
  const okraj = v * (pri ? 0.45 : 0.3); for (let kolo = 0; kolo < 3; kolo++) { const mam = [...vsetky.filter((k) => k.pero), ...(pri ?? [])]; let pribudlo = false; for (const k of vsetky) if (!k.pero && k.t >= (pri ? 24 : TON) && k.v < v * 2 && mam.some((q) => (k.t >= TON || k.y1 < q.y1 + okraj * 0.6 && k.x0 > q.x0) && Math.max(q.x0 - k.x1, k.x0 - q.x1) < okraj && (k.y0 + k.y1) / 2 > q.y0 - okraj && (k.y0 + k.y1) / 2 < q.y1 + okraj * 0.4)) k.pero = pribudlo = true; if (!pribudlo) break; }
  return { cislo, zoznam, v, sila: Math.min(2.2, 235 / (255 - stred(blede.map((k) => k.t)))), pocet: blede.length };
}

// Akordy vytlačené v riadku ako horný index (Je ᴬžiš): rovnaká farba, ale stoja vyššie než spodok okolitých písmen.
function oddelHorne(platno) {
  const w = platno.width, vh = Math.max(platno.height, w * 1.35), { cislo, zoznam } = tvary(platno); for (const k of zoznam) { k.v = k.y1 - k.y0 + 1; k.s = k.x1 - k.x0 + 1; }
  const p = zoznam.filter((k) => k.v > vh * 0.004 && k.v < vh * 0.04 && k.s < w * 0.08 && k.n > 20).sort((a, b) => a.x0 - b.x0); if (p.length < 40) return null;
  const v = stred(p.map((k) => k.v));
  const spodok = (k) => { const s = []; for (const q of p) if (q !== k && q.x0 > k.x0 - v * 9 && q.x0 < k.x1 + v * 9 && q.v > v * 0.6 && q.y1 > k.y0 && q.y0 < k.y1 + v * 1.2) s.push(q.y1); return s.length >= 4 ? stred(s) : null; };
  const horne = p.filter((k) => { if (k.v < v * 0.5 || k.v > v * 1.5) return false; const s = spodok(k), d = s === null ? 0 : s - k.y1; return d > v * 0.45 && d < v * 1.7; }), hlavne = horne.filter((k) => k.v > v * 0.7); if (hlavne.length < 3) return null;
  for (const k of horne) if (hlavne.some((q) => q === k || Math.abs(q.y1 - k.y1) < v * 0.3 && Math.max(q.x0 - k.x1, k.x0 - q.x1) < v * 2)) k.pero = true;
  const mam = horne.filter((k) => k.pero); for (const k of zoznam) if (!k.pero && k.n > 4 && k.v < v * 0.5 && k.s < v && mam.some((q) => k.x0 >= q.x0 - v * 0.15 && k.x1 <= q.x1 + v * 0.15 && k.y0 >= q.y0 - v * 0.6 && k.y1 <= q.y1 + 1)) k.pero = true; // bodka nad i, čiarky v #
  return { cislo, zoznam, v, sila: 1 };
}

// Vľavo od textu býva okraj papiera alebo zakladač. Zmaže sa, aby z neho nevznikli vymyslené písmená.
function orezOkraj(p) {
  const w = p.width, h = p.height, vh = Math.max(h, w * 1.35), q = tvary(p).zoznam.map((k) => ({ ...k, v: k.y1 - k.y0 + 1 })).filter((k) => k.v > vh * 0.004 && k.v < vh * 0.04 && k.x1 - k.x0 < w * 0.08 && k.n > 20).sort((a, b) => a.x0 - b.x0); if (q.length < 40) return;
  const v = stred(q.map((k) => k.v)), bol = new Set(), zac = []; for (let i = 0; i < q.length; i++) { if (bol.has(i)) continue; let k = q[i], n = 1; bol.add(i); for (let j = i + 1; j < q.length && q[j].x0 - k.x1 < v * 1.8; j++) if (!bol.has(j) && q[j].x0 > k.x0 && Math.abs(q[j].y1 - k.y1) < v * 0.5 && q[j].v > v * 0.6) { bol.add(j); k = q[j]; n++; } if (n >= 8) zac.push(q[i].x0); }
  if (zac.length < 3) return; const x = Math.floor(Math.min(...zac) - v * 3); if (x < w * 0.03) return; const c = p.getContext("2d"); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = "#fff"; c.fillRect(0, 0, x, h); c.restore();
}

// Podčiarknuté akordy v hornom indexe: vodorovná čiara nad spodkom riadku, nad ňou znak, pod ňou prázdno.
function podciarknute(d, w, h, zoznam, v) {
  const p = zoznam.map((k) => ({ ...k, v: k.y1 - k.y0 + 1 })).filter((k) => k.v > v * 0.6 && k.v < v * 2.2 && k.x1 - k.x0 < v * 2.5 && k.n > 20), tmavy = (x, y) => x >= 0 && x < w && y >= 0 && y < h && d[(y * w + x) * 4] < 150, von = [];
  const spodok = (x0, x1, y) => { const s = p.filter((q) => q.x1 > x0 - v * 7 && q.x0 < x1 + v * 7 && q.y1 > y - v * 0.3 && q.y0 < y + v * 0.4 && q.y1 < y + v * 1.3).sort((a, b) => Math.max(a.x0 - x1, x0 - a.x1, 0) - Math.max(b.x0 - x1, x0 - b.x1, 0)).slice(0, 5).map((q) => q.y1); return s.length >= 3 ? stred(s) : null; };
  for (let y = Math.ceil(v); y < h - v; y++) for (let x = 0; x < w; x++) {
    if (!tmavy(x, y)) continue; const x0 = x; while (x < w && tmavy(x, y)) x++; const x1 = x - 1, s = x1 - x0 + 1; if (s < v * 0.55 || s > v * 3.4) continue;
    let pod = 0, nad = 0; const od = Math.max(3, Math.round(v * 0.14)), po = Math.round(v * 0.3); for (let j = od; j <= po; j++) for (let i = x0; i <= x1; i++) if (tmavy(i, y + j)) pod++;
    if (pod > s * (po - od + 1) * 0.16) continue; for (let j = Math.round(v * 0.25); j < v * 0.85; j++) for (let i = x0; i <= x1; i++) if (tmavy(i, y - j)) nad++; if (nad < s * v * 0.6 * 0.15) continue;
    const b = spodok(x0, x1, y); if (b === null || b - y < v * 0.28 || b - y > v * 0.85) continue;
    let plna = false; for (let yy = y + od; yy <= b + 2 && !plna; yy++) { let n = 0; for (let i = x0; i <= x1; i++) if (tmavy(i, yy)) n++; plna = n > s * 0.6; } if (plna) continue; // „č“ alebo „z“, nie podčiarknutie
    const k = { x0, x1, y0: Math.round(y - v * 1.02), y1: y + 2 }, q = von.find((e) => k.x0 <= e.x1 && k.x1 >= e.x0 && Math.abs(k.y1 - e.y1) < v * 0.5); if (q) { q.x0 = Math.min(q.x0, k.x0); q.x1 = Math.max(q.x1, k.x1); q.y1 = Math.max(q.y1, k.y1); q.y0 = Math.min(q.y0, k.y0); } else von.push(k);
  }
  return von;
}

// Strana s tlačenými akordmi v hornom indexe, ktoré sú perom prečiarknuté a nahradené novými. Pero sa často dotýka tlače,
// preto sa oddeľuje po bodoch podľa vyhladenej farby. Prečiarknuté akordy, zátvorky a „2x“ sa vynechajú.
function oddelPrepisane(p, { modra, cervena }, { v, sm, sc, um, uc }) {
  const w = p.width, h = p.height, pc = p.getContext("2d"), z = pc.getImageData(0, 0, w, h), d = z.data, RR = Math.max(3, Math.round(v / 6)), mokre = new Uint8Array(w * h), farba = new Float32Array(w * h);
  // súčtové tabuľky: priemerná farba okolia vážená tmavosťou
  const W = w + 1, sv = new Float64Array(W * (h + 1)), sf = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) { let a = 0, b = 0; for (let x = 0; x < w; x++) { const n = y * w + x, g = d[n * 4], q = g < 170 ? 255 - g : 0; a += q; b += q * ((modra[n] / 250 - sm) * um + (cervena[n] / 250 - sc) * uc); sv[(y + 1) * W + x + 1] = sv[y * W + x + 1] + a; sf[(y + 1) * W + x + 1] = sf[y * W + x + 1] + b; } }
  const okno = (s, x, y) => { const x0 = Math.max(0, x - RR), x1 = Math.min(w, x + RR + 1), y0 = Math.max(0, y - RR), y1 = Math.min(h, y + RR + 1); return s[y1 * W + x1] - s[y0 * W + x1] - s[y1 * W + x0] + s[y0 * W + x0]; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const n = y * w + x; if (d[n * 4] < 215) { const q = okno(sv, x, y); const f = q ? okno(sf, x, y) / q : 0; farba[n] = f; if (f > (d[n * 4] < 40 ? 0.03 : 0.009)) mokre[n] = f > 0.02 ? 2 : 1; } }
  { // súvislá plocha je pero, len ak má dosť výrazne zafarbených bodov
    const bol = new Uint8Array(w * h), zas = []; for (let s = 0; s < mokre.length; s++) if (mokre[s] && !bol[s]) { const cele = [s]; let silne = 0; zas.push(s); bol[s] = 1; while (zas.length) { const n = zas.pop(), x = n % w; if (mokre[n] === 2) silne++; for (const m of [n - w, n + w, x ? n - 1 : -1, x < w - 1 ? n + 1 : -1]) if (m >= 0 && m < mokre.length && mokre[m] && !bol[m]) { bol[m] = 1; zas.push(m); cele.push(m); } } if (silne < cele.length * 0.25 || cele.length < 12) { const dotyk = cele.some((n) => [n - w, n + w, n - 1, n + 1].some((m) => m >= 0 && m < mokre.length && !mokre[m] && d[m * 4] < 120)); if (dotyk || !silne && cele.length < 20) for (const n of cele) mokre[n] = 0; } }
  }
  // tmavé jadro ťahu: ak pokračuje do čistej tlače, je to písmeno (aj s obrysom), inak patrí k peru
  { const bol = new Uint8Array(w * h), zas = []; for (let s = 0; s < mokre.length; s++) { if (bol[s] || mokre[s] || d[s * 4] >= 40 || farba[s] <= 0.009) continue; const cele = [s]; let tlac = false; zas.push(s); bol[s] = 1;
      while (zas.length) { const n = zas.pop(), x = n % w; for (const m of [n - w, n + w, x ? n - 1 : -1, x < w - 1 ? n + 1 : -1]) { if (m < 0 || m >= mokre.length || mokre[m] || bol[m] || d[m * 4] >= 100) continue; if (farba[m] <= 0.009) { tlac = true; continue; } if (d[m * 4] < 40) { bol[m] = 1; zas.push(m); cele.push(m); } } }
      for (const n of cele) if (!tlac) mokre[n] = 1; else for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const m = n + j * w + i; if (m >= 0 && m < mokre.length && farba[m] < 0.03) mokre[m] = 0; } }
  }
  // samostatný bledý ťah, ktorý je ako celok zafarbený
  for (const k of tvary(p, 190).zoznam) if (k.n > 40 && k.y1 - k.y0 < v * 2.2 && k.x1 - k.x0 < v * 3.5) { let s = 0, m = 0, cierne = 0; const b = []; for (let y = k.y0; y <= k.y1; y++) for (let x = k.x0; x <= k.x1; x++) { const n = y * w + x; if (d[n * 4] < 190) { s += farba[n]; m++; b.push(n); if (d[n * 4] < 40) cierne++; } } if (m && cierne < m * 0.12 && s / m > 0.006) for (const n of b) mokre[n] = 2; }
  const kopia = novePlatno(w, h), kc = kopia.getContext("2d", { willReadFrequently: true }), ki = kc.createImageData(w, h); ki.data.set(d); for (let n = 0; n < mokre.length; n++) if (mokre[n]) ki.data[n * 4] = ki.data[n * 4 + 1] = ki.data[n * 4 + 2] = 255; kc.putImageData(ki, 0, 0);
  // bledý kúsok ťahu, ktorý nadväzuje na pero, patrí k nemu (nie je to dĺžeň nad písmenom)
  { const vs = tvary(kopia).zoznam, kd = kc.getImageData(0, 0, w, h), kk = kd.data; let zmena = false;
    for (const k of vs) { if (k.n < 12 || k.y1 - k.y0 < v * 0.3 || k.y1 - k.y0 > v * 1.5 || k.x1 - k.x0 > v * 1.5 || vs.some((q) => q !== k && q.n > 60 && q.x0 <= k.x1 && q.x1 >= k.x0 && q.y0 >= k.y1 - 2 && q.y0 - k.y1 < v * 0.35)) continue;
      let cierne = 0, m = 0, dotyk = 0, f = 0; const b = []; for (let y = Math.max(2, k.y0 - 1); y <= Math.min(h - 3, k.y1 + 1); y++) for (let x = Math.max(2, k.x0 - 1); x <= Math.min(w - 3, k.x1 + 1); x++) { const n = y * w + x; if (mokre[n] || kk[n * 4] >= 215) continue; b.push(n); m++; f += farba[n]; if (d[n * 4] < 40) cierne++; if (mokre[n - 2] || mokre[n + 2] || mokre[n - 2 * w] || mokre[n + 2 * w]) dotyk++; }
      if (m && dotyk >= 3 && cierne < m * 0.12 && f / m > -0.004) { zmena = true; for (const n of b) { mokre[n] = 1; kk[n * 4] = kk[n * 4 + 1] = kk[n * 4 + 2] = 255; } } }
    if (zmena) kc.putImageData(kd, 0, 0);
  }
  const ram = podciarknute(d, w, h, tvary(kopia).zoznam, v), skrtnute = ram.filter((k) => { let n = 0; for (let y = k.y0; y <= k.y1; y++) for (let x = k.x0; x <= k.x1; x++) if (y >= 0 && farba[y * w + x] > 0.006 && d[(y * w + x) * 4] < 215) n++; return n > v * 0.8; }).length;
  if (skrtnute < 6 || skrtnute < ram.length * 0.6) { kopia.width = 0; return null; }
  const bw = novePlatno(w, h), bc = bw.getContext("2d", { willReadFrequently: true }), maska = novePlatno(w, h), mc = maska.getContext("2d", { willReadFrequently: true }); mc.fillStyle = "#fff"; mc.fillRect(0, 0, w, h); mc.fillStyle = "#000";
  const pi = bc.createImageData(w, h); pi.data.fill(255); for (let n = 0; n < mokre.length; n++) if (mokre[n]) pi.data[n * 4] = pi.data[n * 4 + 1] = pi.data[n * 4 + 2] = d[n * 4]; bc.putImageData(pi, 0, 0); bc.fillStyle = "#fff"; kc.fillStyle = "#fff";
  const o = Math.round(v * 0.12); for (const k of ram) { const a = [k.x0 - o, k.y0 - o, k.x1 - k.x0 + 1 + 2 * o, k.y1 - k.y0 + 1 + 2 * o]; bc.fillRect(...a); kc.fillRect(...a); mc.fillRect(k.x0, k.y0, k.x1 - k.x0 + 1, k.y1 - k.y0 + 1); }
  const pis = tvary(kopia).zoznam.filter((k) => k.n > 20 && k.y1 - k.y0 > v * 0.5 && k.y1 - k.y0 < v * 2.2 && k.x1 - k.x0 < v * 3), jeZatvorka = (k) => { const q = pis.filter((e) => e.y1 > k.y0 && e.y0 < k.y1); return q.filter((e) => e.x1 < k.x0 && e.x1 > k.x0 - v * 25).length > 8 && q.filter((e) => e.x0 > k.x1).length < 4; };
  // konce čiar, ktorými bol akord prečiarknutý, zostali pri diere ako bodky
  for (const k of tvary(kopia).zoznam) if (k.y1 - k.y0 < v * 0.5 && k.x1 - k.x0 < v * 0.8 && ram.some((e) => k.x1 > e.x0 - v * 0.6 && k.x0 < e.x1 + v * 0.4 && k.y1 > e.y0 - v * 0.3 && k.y0 < e.y1 + v * 0.7)) { let s = 0, m = 0; for (let y = k.y0; y <= k.y1; y++) for (let x = k.x0; x <= k.x1; x++) { const n = y * w + x; if (d[n * 4] < 200) { s += farba[n]; m++; } } const diakritika = pis.some((q) => q !== k && q.x0 < (k.x0 + k.x1) / 2 && q.x1 > (k.x0 + k.x1) / 2 && q.y0 >= k.y1 - 2 && q.y0 - k.y1 < v * 0.4); if (m && !diakritika && s / m > 0.003) kc.fillRect(k.x0 - 1, k.y0 - 1, k.x1 - k.x0 + 3, k.y1 - k.y0 + 3); }
  const vTexte = pis.filter((e) => pis.filter((q) => q.x1 > e.x0 - v * 4 && q.x0 < e.x1 + v * 4 && Math.abs(q.y1 - e.y1) < v * 0.5).length >= 4);
  // zátvorky a všetko napravo od nich, zvyšky prečiarknutia
  const c = tvary(bw, 190).zoznam, zatv = [...tvary(p, 200).zoznam, ...c].filter((k) => k.y1 - k.y0 > v * 5 && k.x1 - k.x0 < v * 4 && jeZatvorka(k)), zle = c.filter((k) => { const kv = k.y1 - k.y0 + 1, x = (k.x0 + k.x1) / 2, y = (k.y0 + k.y1) / 2; return kv < v * 0.5 && !c.some((q) => q !== k && (q.y1 - q.y0 > v * 0.6 || q.n > 25 && k.n > 25 && Math.max(q.y1, k.y1) - Math.min(q.y0, k.y0) > v * 0.7) && Math.max(q.x0 - k.x1, k.x0 - q.x1) < v * 0.5 && Math.max(q.y0 - k.y1, k.y0 - q.y1) < v * 0.4) || k.n < v * v * 0.06 && kv < v * 0.45 && k.x1 - k.x0 < v * 0.45 && !c.some((q) => q !== k && k.n > 25 && q.n > 25 && q.y1 - q.y0 < v * 0.6 && Math.max(q.x0, k.x0) < Math.min(q.x1, k.x1) && Math.max(q.y1, k.y1) - Math.min(q.y0, k.y0) > v * 0.7 && Math.max(q.y1, k.y1) - Math.min(q.y0, k.y0) < v * 1.8) || kv > v * 3 || !vTexte.some((e) => e.x1 > k.x0 - v * 2.5 && e.x0 < k.x1 + v * 2.5 && e.y1 > y + v * 0.3 && e.y0 < y + v * 2.8) || zatv.some((q) => x > q.x0 && y > q.y0 - v && y < q.y1 + v); });
  for (const k of zle) bc.clearRect(k.x0 - 1, k.y0 - 1, k.x1 - k.x0 + 3, k.y1 - k.y0 + 3), bc.fillRect(k.x0 - 1, k.y0 - 1, k.x1 - k.x0 + 3, k.y1 - k.y0 + 3);
  for (const k of tvary(kopia, 215).zoznam) if (zatv.some((q) => (k.x0 + k.x1) / 2 > (vTexte.some((e) => e.x0 <= k.x1 && e.x1 >= k.x0 && e.y0 <= k.y1 + v * 0.5 && e.y1 >= k.y0) ? q.x1 : q.x0) && (k.y0 + k.y1) / 2 > q.y0 - v && (k.y0 + k.y1) / 2 < q.y1 + v)) kc.fillRect(k.x0 - 2, k.y0 - 2, k.x1 - k.x0 + 5, k.y1 - k.y0 + 5);
  pc.putImageData(kc.getImageData(0, 0, w, h), 0, 0); kopia.width = 0; return { pero: bw, maska };
}

// Každý bod sa presúva len raz. Presunie označené tvary (k.pero) z plátna na samostatné biele plátno. Bledé čiary pritom stmaví.
// Akord, ktorý sa dotýka písmena pod sebou, tvorí s ním jeden tvar. Odreže sa tam, kam už susedné písmená nesiahajú.
function odrezPresah(p, v) {
  const w = p.width, h = p.height, c = p.getContext("2d"), z = c.getImageData(0, 0, w, h), d = z.data, { cislo, zoznam } = tvary(p, 190), pis = zoznam.filter((k) => k.n > 40 && k.y1 - k.y0 > v * 0.6 && k.y1 - k.y0 < v * 2.1 && k.x1 - k.x0 < v * 5); let zmena = false;
  for (const k of zoznam) { const kv = k.y1 - k.y0; if (kv < v * 2.1 || kv > v * 5 || k.x1 - k.x0 > v * 5) continue;
    const vedla = pis.filter((q) => q.x1 > k.x0 - v * 6 && q.x0 < k.x1 + v * 6 && q.y1 > k.y0 + v * 0.8 && q.y0 < k.y1 - v * 0.5); if (vedla.length < 4) continue;
    const y1s = vedla.map((q) => q.y1), dole = stred(y1s), rad = vedla.filter((q) => Math.abs(q.y1 - dole) < v * 0.6); if (rad.length < 4) continue;
    const hore = Math.min(...rad.map((q) => q.y0)) - 1; if (hore - k.y0 < v * 0.5) continue;
    let n = 0; for (let y = k.y0; y < hore; y++) for (let x = k.x0; x <= k.x1; x++) if (cislo[y * w + x] === k.id) n++;
    const cele = n < v * v * 0.25; // tenký zvyšok značky sa zmaže celý, akord sa len oddelí
    for (let y = cele ? k.y0 - 1 : hore - 1; y <= hore; y++) for (let x = k.x0 - 1; x <= k.x1 + 1; x++) { const i = y * w + x; if (y < 0 || x < 0 || x >= w) continue; if (cele && cislo[i] && cislo[i] !== k.id) continue; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; zmena = true; } }
  if (zmena) c.putImageData(z, 0, 0);
}
// Vsuvkové značky „V“ ceruzkou: vysoké bledé ťahy, ktoré môžu prechádzať aj cez text. Nie sú to akordy, preto sa zmažú.
function zmazVsuvky(p, v) {
  const w = p.width, h = p.height, c = p.getContext("2d"), z = c.getImageData(0, 0, w, h), d = z.data, q = novePlatno(w, h), qc = q.getContext("2d", { willReadFrequently: true }), n = qc.createImageData(w, h); n.data.fill(255);
  for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) { const i = y * w + x, g = d[i * 4]; if (g >= 215) continue; let min = 255; for (let j = -3; j <= 3; j++) for (let l = -3; l <= 3; l++) { const e = d[(i + j * w + l) * 4]; if (e < min) min = e; } if (min >= 55) n.data[i * 4] = n.data[i * 4 + 1] = n.data[i * 4 + 2] = 0; }
  qc.putImageData(n, 0, 0); const { cislo, zoznam } = tvary(q); q.width = 0; const zle = new Set(zoznam.filter((k) => k.y1 - k.y0 > v * 1.9 && k.y1 - k.y0 < v * 5 && k.x1 - k.x0 < v * 3 && k.n < (k.y1 - k.y0) * v * 0.8).map((k) => k.id));
  // druhé rameno: šikmá čiara tesne pri zmazanej, ktorá nie je súčasťou slova (nemá vedľa seba iné bledé znaky)
  const von = zoznam.filter((k) => zle.has(k.id)); for (const k of zoznam) { const kv = k.y1 - k.y0; if (zle.has(k.id) || k.n < 8 || !von.some((q) => k.x0 < q.x1 + v * 0.8 && k.x1 > q.x0 - v * 0.8 && k.y0 < q.y1 + v * 0.5 && k.y1 > q.y0 - v * 0.2)) continue;
    if (!zoznam.some((q) => q !== k && !von.includes(q) && q.y1 - q.y0 > v * 0.35 && Math.min(q.y1, k.y1) - Math.max(q.y0, k.y0) > 0.5 * Math.min(kv, q.y1 - q.y0) && Math.max(q.x0 - k.x1, k.x0 - q.x1) < v * 0.6) && k.n < Math.max(kv, k.x1 - k.x0) * v * 0.3) zle.add(k.id); }
  if (!zle.size) return; for (let i = 0; i < cislo.length; i++) if (zle.has(cislo[i])) for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) { const e = (i + j * w + l) * 4; if (d[e] >= 55) d[e] = d[e + 1] = d[e + 2] = 255; } c.putImageData(z, 0, 0);
}
function vyberZnaky(platno, { cislo, zoznam, v, sila }) {
  const w = platno.width, h = platno.height, je = new Uint8Array(zoznam.length + 1), hotove = new Uint8Array(w * h); for (const k of zoznam) if (k.pero) je[k.id] = 1;
  const q = novePlatno(w, h), qc = q.getContext("2d", { willReadFrequently: true }), pc = platno.getContext("2d"), z = pc.getImageData(0, 0, w, h), n = qc.createImageData(w, h), R = Math.max(2, Math.round(v / 9)); n.data.fill(255);
  for (const k of zoznam) if (k.pero) for (let y = Math.max(0, k.y0 - R); y <= Math.min(h - 1, k.y1 + R); y++) for (let x = Math.max(0, k.x0 - R); x <= Math.min(w - 1, k.x1 + R); x++) {
    const i = y * w + x; if (hotove[i] || cislo[i] && !je[cislo[i]]) continue; let blizko = je[cislo[i]] || x >= k.x0 && x <= k.x1 && y >= k.y0 && y <= k.y1; // aj bledé ťahy vnútri znaku
    for (let j = -R; j <= R && !blizko; j++) for (let l = -R; l <= R && !blizko; l++) if (y + j >= 0 && y + j < h && x + l >= 0 && x + l < w && je[cislo[(y + j) * w + x + l]]) blizko = 1;
    if (blizko) for (let l = (hotove[i] = 1, 0); l < 3; l++) { n.data[i * 4 + l] = 255 - (255 - z.data[i * 4 + l]) * sila; z.data[i * 4 + l] = 255; } }
  pc.putImageData(z, 0, 0); qc.putImageData(n, 0, 0); return q;
}

// Uhol, pri ktorom sú riadky najostrejšie oddelené
function najdiUhol(platno) {
  const k = 500 / platno.width, m = novePlatno(500, Math.round(platno.height * k)); m.getContext("2d").drawImage(platno, 0, 0, m.width, m.height);
  const g = siva(m), body = []; for (let i = 0; i < g.length; i++) if (g[i] < 150) body.push(i % m.width, Math.floor(i / m.width));
  if (body.length < 200) return 0;
  const skore = (st) => { const t = Math.tan(st * Math.PI / 180), r = new Float32Array(m.height * 2 + 400); for (let i = 0; i < body.length; i += 2) { const y = body[i + 1] - body[i] * t + 200, a = Math.floor(y); if (a >= 0 && a + 1 < r.length) { r[a] += 1 - (y - a); r[a + 1] += y - a; } } let s = 0; for (let i = 1; i < r.length; i++) s += (r[i] - r[i - 1]) ** 2; return s; };
  let naj = 0, b = skore(0) * 1.01; for (let u = -8; u <= 8; u += 0.5) { const s = skore(u); if (s > b) { b = s; naj = u; } }
  const stred = naj; for (let u = stred - 0.4; u <= stred + 0.41; u += 0.1) { const s = skore(u); if (s > b) { b = s; naj = u; } }
  return naj;
}

// Sklon riadkov v rôznej výške strany. Fotka zloženého alebo vyhnutého listu ho má hore iný ako dole.
function sklony(platno) {
  const { zoznam } = tvary(platno), w = platno.width, h = Math.max(platno.height, platno.width * 1.35), p = zoznam.map((k) => ({ ...k, v: k.y1 - k.y0 + 1 })).filter((k) => k.v > h * 0.004 && k.v < h * 0.04 && k.x1 - k.x0 < w * 0.08 && k.n > 20); if (p.length < 40) return null;
  const v = stred(p.map((k) => k.v)), q = p.filter((k) => k.v > v * 0.6 && k.v < v * 1.6).sort((x, y) => x.x0 - y.x0), pouzite = new Set(), riadky = [];
  for (const z of q) { if (pouzite.has(z)) continue; const r = [z]; pouzite.add(z); let i = q.indexOf(z) + 1;
    for (; i < q.length; i++) { const n = q[i], k = r.at(-1); if (n.x0 - k.x1 > v * 1.6) break; if (!pouzite.has(n) && n.x0 > k.x0 && Math.abs(n.y1 - k.y1) < v * 0.45 && n.x0 - k.x1 > -v * 0.3) { r.push(n); pouzite.add(n); } }
    if (r.length >= 8) riadky.push(r); }
  const body = riadky.map((r) => { const s = []; const o = Math.ceil(r.length / 2); for (let i = 0; i + o < r.length; i++) s.push((r[i + o].y1 - r[i].y1) / (r[i + o].x0 - r[i].x0)); return { y: stred(r.map((k) => k.y1)), s: stred(s), n: r.length }; }).filter((r) => Math.abs(r.s) < 0.12).sort((x, y) => x.y - y.y);
  if (body.length < 3) return null;
  return (y) => { let sv = 0, ss = 0; const O = h * 0.05; for (const b of body) { const g = b.n * Math.exp(-(((b.y - y) / O) ** 2) / 2) + 1e-6 / (1 + Math.abs(b.y - y)); sv += g; ss += g * b.s; } return ss / sv; };
}
function vyrovnajRiadky(platno, sklon) {
  const w = platno.width, h = platno.height, c = platno.getContext("2d"), z = c.getImageData(0, 0, w, h), n = c.createImageData(w, h), a = z.data, b = n.data, cx = w / 2, t = Float32Array.from({ length: h }, (_, y) => sklon(y));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const sy = y + (x - cx) * t[y], y0 = Math.floor(sy), f = sy - y0, i = (y * w + x) * 4; let q = 255; if (y0 >= 0 && y0 + 1 < h) q = a[(y0 * w + x) * 4] * (1 - f) + a[((y0 + 1) * w + x) * 4] * f; b[i] = b[i + 1] = b[i + 2] = q; b[i + 3] = 255; }
  c.putImageData(n, 0, 0);
}

// Biely pás v strede strany od hora až dole znamená dva stĺpce
function stlpce(platno) {
  const w = platno.width, h = platno.height, g = siva(platno), atr = new Float32Array(w); let spolu = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x++) if (g[y * w + x] < 140) { atr[x]++; spolu++; }
  let naj = null, od = -1;
  for (let x = Math.floor(w * 0.3); x <= w * 0.7; x++) { const volny = atr[x] <= h * 0.004; if (volny && od < 0) od = x; if ((!volny || x + 1 > w * 0.7) && od >= 0) { if (!naj || x - od > naj[1] - naj[0]) naj = [od, x]; od = -1; } }
  if (!naj || naj[1] - naj[0] < w * 0.025) return [[0, w]];
  const s = Math.round((naj[0] + naj[1]) / 2); let vlavo = 0; for (let x = 0; x < s; x++) vlavo += atr[x];
  return Math.min(vlavo, spolu - vlavo) < spolu * 0.25 ? [[0, w]] : [[0, s], [s, w]];
}

/** Vráti pole { text, pero } pre každý stĺpec strany. „pero“ je plátno s farebnými poznámkami alebo null. */
// Fotka obrazovky má cez celú plochu jemné pásiky. Rozmazaním a ostrejším prechodom do bielej zmiznú, tmavá tlač ostane.
function zmazPasiky(p) {
  const w = p.width, h = p.height, c = p.getContext("2d"), q = novePlatno(w, h), x = q.getContext("2d"); x.filter = "blur(1.2px)"; x.drawImage(p, 0, 0); x.filter = "none";
  const o = x.getImageData(0, 0, w, h), d = o.data; if (d[3] === undefined) return; for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, (d[i] - 40) * 255 / 130)); c.putImageData(o, 0, 0); q.width = 0;
}

export async function pripravStranu(blob) {
  const o = await nacitajObrazok(blob), W = o.naturalWidth, H = o.naturalHeight;
  const k = Math.min(W < 1700 ? 1700 / W : W > 2400 ? 2400 / W : 1, 3400 / H, 3);
  let p = novePlatno(Math.round(W * k), Math.round(H * k)), c = p.getContext("2d", { willReadFrequently: true });
  c.fillStyle = "#fff"; c.fillRect(0, 0, p.width, p.height); c.imageSmoothingQuality = "high"; c.drawImage(o, 0, 0, p.width, p.height);
  const farby = vyrovnajTiene(p); let f = oddelPero(p, farby), t = oddelCeruzku(p); if (t?.pasiky) { if (f && f.pocet < 60) f = null; t = null; zmazPasiky(p); } const z = (!f || t && t.pocet >= f.pocet * 0.6 ? t : f); const skrt = f && z === f && oddelPrepisane(p, farby, f); let maska = skrt?.maska, pero = skrt ? skrt.pero : z && vyberZnaky(p, z);
  if (f && z === f && !skrt) { // na strane môže byť pero aj ceruzka naraz
    const pri = f.zoznam.filter((k) => k.pero), smer = (i) => (farby.modra[i] / 250 - f.sm) * f.um + (farby.cervena[i] / 250 - f.sc) * f.uc, c2 = oddelCeruzku(p, pri, smer); if (c2) { zmazVsuvky(p, c2.v); odrezPresah(p, c2.v); const c3 = oddelCeruzku(p, pri, smer); if (c3) { const q = vyberZnaky(p, c3), pc = pero.getContext("2d"); pc.globalCompositeOperation = "multiply"; pc.drawImage(q, 0, 0); pc.globalCompositeOperation = "source-over"; q.width = 0; } }
  }
  const u = najdiUhol(p);
  const otoc = (z) => { const r = novePlatno(z.width, z.height), rc = r.getContext("2d", { willReadFrequently: true }); rc.fillStyle = "#fff"; rc.fillRect(0, 0, r.width, r.height); rc.translate(r.width / 2, r.height / 2); rc.rotate(-u * Math.PI / 180); rc.drawImage(z, -z.width / 2, -z.height / 2); rc.setTransform(1, 0, 0, 1, 0, 0); z.width = 0; return r; };
  if (Math.abs(u) >= 0.2) { p = otoc(p); pero &&= otoc(pero); maska &&= otoc(maska); }
  const sk = sklony(p); if (sk && Math.max(...[0.1, 0.3, 0.5, 0.7, 0.9].map((q) => Math.abs(sk(q * p.height)))) > 0.004) { vyrovnajRiadky(p, sk); if (pero) vyrovnajRiadky(pero, sk); if (maska) vyrovnajRiadky(maska, sk); }
  orezOkraj(p); const diery = maska ? tvary(maska).zoznam.filter((k) => k.n > 60) : [];
  let horne = false; if (!pero) { const q = oddelHorne(p); if (q) { pero = vyberZnaky(p, q); horne = true; } }
  const s = stlpce(p); if (s.length === 1) return [{ text: p, pero, horne, diery }];
  const cast = (z, a, b) => { const q = novePlatno(b - a, z.height); q.getContext("2d", { willReadFrequently: true }).drawImage(z, -a, 0); return q; };
  const von = s.map(([a, b]) => ({ text: cast(p, a, b), pero: pero && cast(pero, a, b), horne, diery: diery.filter((k) => k.x0 >= a && k.x1 <= b).map((k) => ({ ...k, x0: k.x0 - a, x1: k.x1 - a })) })); p.width = 0; if (pero) pero.width = 0; return von;
}

export function vyrez(platno, x, y, w, h, k = 1, okraj = 20) {
  const q = novePlatno(Math.round(w * k) + 2 * okraj, Math.round(h * k) + 2 * okraj), c = q.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, q.width, q.height); c.imageSmoothingQuality = "high"; c.drawImage(platno, x, y, w, h, okraj, okraj, w * k, h * k); return q;
}
