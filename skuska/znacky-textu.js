// Značky pod slabikami žalmu: čiara, schodík, oblúčik, hrubé podčiarknutie, šikmé čiarky, linka na vyplnenie.
// Hľadajú sa v pôvodnom obraze textu podľa polohy písmen, ktoré prečítal Tesseract.
const PRAH = 150, BEZ_DOLU = /[a-ik-oq-xzA-IK-PR-ZáäčďéíĺľňóôŕšťúýžÁČĎÉÍĽŇÓŠŤÚŽ0-9]/, BEZ = /[gjpqyýQJ,;_()„]/, NIZKE = /^[aceimnorsuvxz]$/;
/** Druhy značiek a ich slovenské mená. */
export const DRUHY = { ciara: "Tenká čiara", schodik: "Schodík", obluk: "Oblúčik", hruba: "Hrubá čiara", sikmaD: "Šikmá čiarka ↘", sikmaH: "Šikmá čiarka ↗", hrubaD: "Hrubá šikmá ↘", hrubaH: "Hrubá šikmá ↗" };
const median = (v) => v.length ? [...v].sort((a, b) => a - b)[v.length >> 1] : 0;

/** Účiarie riadka: y = a + k·x, a výška malých písmen. */
export function uciarie(pismena) {
  const p = pismena.filter((z) => BEZ_DOLU.test(z.t) && !BEZ.test(z.t)); if (p.length < 2) return null; const xh = median(p.filter((z) => NIZKE.test(z.t)).map((z) => z.y1 - z.y0)) || median(p.map((z) => z.y1 - z.y0)) * 0.72; let b = p.map((z) => [(z.x0 + z.x1) / 2, z.y1]);
  const k0 = []; for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) if (b[j][0] - b[i][0] > xh * 6) k0.push((b[j][1] - b[i][1]) / (b[j][0] - b[i][0])); const k = Math.abs(median(k0)) < 0.12 ? median(k0) : 0, a = median(b.map(([x, y]) => y - k * x));
  // papier býva ohnutý: k priamke sa pridá miestna odchýlka z okolitých písmen
  const zv = b.map(([x, y]) => [x, y - a - k * x]).filter(([, r]) => Math.abs(r) < xh * 0.9);
  return { xh, k, y: (x) => { const bl = zv.filter(([q]) => Math.abs(q - x) < xh * 9); return a + k * x + (bl.length > 3 ? median(bl.map((q) => q[1])) : 0); } };
}

/** Súvislé ťahy v páse pod účiarím, sledované zľava doprava. */
function tahy(o, u, x0, x1, dole) {
  const { w, h, d } = o, xh = u.xh, akt = [], von = []; const koniec = (t) => { if (t.b.length > xh * 0.42) von.push(t); };
  for (let x = Math.max(0, Math.round(x0)); x <= Math.min(w - 1, x1); x++) {
    const uy = u.y(x), ya = Math.round(uy + xh * 0.22), yb = Math.min(h - 1, Math.round(uy + dole)), useky = []; let z = null;
    for (let y = ya; y <= yb + 1; y++) { const c = y <= yb && y >= 0 && d[y * w + x] < PRAH; if (c && z === null) z = y; else if (!c && z !== null) { let at = 0; for (let q = z - 1; q <= y; q++) if (q >= 0 && q < h) at += 1 - Math.min(255, d[q * w + x]) / 255; useky.push({ a: z, z: y - 1, at, pismo: z === ya && d[Math.max(0, ya - 1) * w + x] < PRAH }); z = null; } }
    const volne = new Set(useky); const par = []; for (const t of akt) { const p = t.b.at(-1); for (const q of useky) { const pr = Math.min(p.z, q.z) - Math.max(p.a, q.a); if (pr < -1) continue; par.push({ t, q, r: Math.abs((q.a + q.z) / 2 - (p.a + p.z) / 2) + Math.abs(q.z - q.a - p.z + p.a) * 0.6 }); } }
    par.sort((a, b) => a.r - b.r); const ma = new Set(); for (const { t, q, r } of par) { if (ma.has(t) || !volne.has(q) || r > xh * 0.3) continue; ma.add(t); volne.delete(q); t.b.push({ x, y: (q.a + q.z) / 2 - uy, a: q.a, z: q.z, at: q.at, pismo: q.pismo }); }
    for (let i = akt.length - 1; i >= 0; i--) if (!ma.has(akt[i])) { koniec(akt[i]); akt.splice(i, 1); }
    for (const q of volne) akt.push({ b: [{ x, y: (q.a + q.z) / 2 - uy, a: q.a, z: q.z, at: q.at, pismo: q.pismo }] });
  }
  akt.forEach(koniec); return von;
}
/** Čo je to za ťah? Vráti { d, neiste } alebo null. */
function urci(b, xh) {
  const W = b.length, n = W, hr = median(b.map((q) => q.at)) / xh; if (b.filter((q) => q.pismo).length > n * 0.4) return null; if (hr > 0.43 && W < xh * 0.85) return null; // klinček nad notou
  const X = b.map((q) => q.x - b[0].x), Y = b.map((q) => q.y), sx = X.reduce((a, v) => a + v, 0), sy = Y.reduce((a, v) => a + v, 0), xx = X.reduce((a, v) => a + v * v, 0), xy = X.reduce((a, v, i) => a + v * Y[i], 0), k = (n * xy - sx * sy) / (n * xx - sx * sx || 1), q = (sy - k * sx) / n;
  const c = (f) => { const i = Math.round(f * (n - 1)), v = Y.slice(Math.max(0, i - 2), i + 3); return v.reduce((a, z) => a + z, 0) / v.length; }, prehnutie = (c(0.4) + c(0.6)) / 2 - (c(0.03) + c(0.97)) / 2, zvysok = Math.sqrt(Y.reduce((a, v, i) => a + (v - k * X[i] - q) ** 2, 0) / n) / xh;
  if (prehnutie > xh * 0.17 && hr < 0.5) return { d: "obluk", neiste: prehnutie < xh * 0.21 }; if (prehnutie < -xh * 0.2 || zvysok > 0.13) return null;
  const hrube = hr > 0.3, na = Math.abs(hr - 0.3) < 0.025; if (Math.abs(k) > 0.085 && Math.abs(k) * W > xh * 0.14) return { d: (hrube ? "hruba" : "sikma") + (k > 0 ? "D" : "H"), neiste: na || Math.abs(k) < 0.1 };
  return { d: hrube ? "hruba" : "ciara", neiste: na };
}
/** Schodík: tenká čiara, ktorá naraz vyskočí vyššie. Vráti miesto skoku alebo -1. */
function skok(b, xh) {
  const n = b.length, Y = b.map((q) => q.y); if (n < xh * 1.1 || median(b.map((q) => q.at)) > xh * 0.3) return -1; const S = [0], K = [0]; Y.forEach((v, i) => { S.push(S[i] + v); K.push(K[i] + v * v); }); const sse = (a, c) => K[c] - K[a] - (S[c] - S[a]) ** 2 / (c - a), od = Math.round(xh * 0.35); let naj = null;
  for (let i = od; i <= n - od; i++) { const e = sse(0, i) + sse(i, n); if (!naj || e < naj.e) naj = { e, i }; } if (!naj) return -1; const i = naj.i, hore = S[i] / i - (S[n] - S[i]) / (n - i), mx = (n - 1) / 2; let xx = 0, xy = 0; Y.forEach((v, x) => { xx += (x - mx) ** 2; xy += (x - mx) * v; }); const lin = sse(0, n) - xy * xy / xx; return hore > xh * 0.12 && naj.e < lin * 0.6 ? i : -1;
}
/** Dva oblúčiky vedľa seba sa môžu dotýkať, rozdelia sa v hrote medzi nimi. */
function rozdel(b, xh) {
  if (b.length < xh * 1.6) return [b]; const vyh = b.map((_, i) => { const v = b.slice(Math.max(0, i - 2), i + 3); return v.reduce((a, q) => a + q.y, 0) / v.length; }), od = Math.round(xh * 0.5); let naj = null;
  for (let i = od; i < b.length - od; i++) { const l = Math.max(...vyh.slice(Math.max(0, i - Math.round(xh * 2.2)), i)), p = Math.max(...vyh.slice(i, i + Math.round(xh * 2.2))), v = Math.min(l, p) - vyh[i]; if (v > xh * 0.17 && (!naj || v > naj.v)) naj = { v, i }; }
  return naj ? [...rozdel(b.slice(0, naj.i), xh), ...rozdel(b.slice(naj.i + 1), xh)] : [b];
}

/**
 * o = { w, h, d } pôvodný obraz pásu; pismena = [{ t, x0, x1, y0, y1 }] jedného riadka v poradí; dalsi = písmená riadka pod ním.
 * Vráti { znacky: [{ od, po, d, neiste }] (poradové čísla písmen vrátane), linky: [{ x0, x1, sirka }], zvisle: [x] }.
 */
export function najdiZnacky(o, pismena, dalsi = null, dno = 1e9) {
  const u = uciarie(pismena), von = { znacky: [], linky: [], zvisle: [] }; if (!u) return von; const { xh } = u, { w, h, d } = o, L = pismena[0].x0, P = pismena.at(-1).x1; let dole = Math.min(xh * 2.15, dno - u.y((L + P) / 2));
  // riadok tesne pod textom nie je text, ale zle prečítané značky
  const du = dalsi && uciarie(dalsi), roz = du && Math.min(...[L, (L + P) / 2, P].map((x) => du.y(x) - u.y(x))); if (roz > xh * 2.4) dole = Math.min(dole, roz - xh * 1.75); const tesny = roz > xh * 1.5 && roz <= xh * 3.4 && dalsi.length > 9 ? dalsi : [];
  if (tesny.length) { const c = new Uint8Array(o.d), my = uciarie(dalsi); for (const z of tesny) for (let x = Math.max(0, Math.floor(z.x0) - 1); x <= Math.min(o.w - 1, z.x1 + 1); x++) { const y0 = Math.max(z.y0 - 1, my.y(x) - xh * 2.1, u.y(x) + xh * 0.3); for (let y = Math.max(0, Math.round(y0)); y <= Math.min(o.h - 1, my.y(x) + xh * 0.6); y++) c[y * o.w + x] = 255; } o = { ...o, d: c }; dole = Math.min(dole, roz - xh * 0.75); } // písmená tesného ďalšieho riadka nie sú značky

  const pism = pismena.map((z, i) => ({ ...z, i, s: (z.x0 + z.x1) / 2 })).filter((z) => /[\p{L}\p{N}]/u.test(z.t)), kusy = [];
  for (const t of tahy(o, u, L - xh, P + xh, dole)) for (const b of rozdel(t.b, xh).flatMap((q) => { const i = urci(q, xh)?.d === "obluk" ? -1 : skok(q, xh); return i < 0 ? [q] : [q.slice(0, i), q.slice(i)]; })) { if (b.length < xh * 0.42) continue; const r = urci(b, xh); if (r) kusy.push({ ...r, hr: median(b.map((q) => q.at)) / xh, x0: b[0].x, x1: b.at(-1).x, y: b.reduce((a, q) => a + q.y, 0) / b.length, ya: b[0].y, yb: b.at(-1).y }); }
  // ten istý rovný ťah prerušený písmenom
  kusy.sort((a, b) => a.x0 - b.x0); for (let i = 0; i < kusy.length; i++) for (let j = i + 1; j < kusy.length; j++) { const a = kusy[i], b = kusy[j]; if (a.d === b.d && a.d !== "obluk" && b.x0 - a.x1 < xh * 0.45 && b.x0 >= a.x1 - 2 && (/^(sikma|hrub[aá][DH])/.test(a.d) ? Math.abs(b.ya - a.yb) < xh * 0.16 && (b.yb - a.ya) * (a.yb - a.ya) > 0 : Math.abs(a.y - b.y) < xh * 0.22)) { a.x1 = b.x1; a.yb = b.yb; a.neiste ||= b.neiste; kusy.splice(j--, 1); } }
  for (const k of kusy) { const pod = pism.filter((z) => z.s > k.x0 - xh * 0.1 && z.s < k.x1 + xh * 0.1); if (!pod.length) { if (k.x1 - k.x0 < xh * 0.6) continue; const n = pism.map((z) => ({ z, r: Math.max(k.x0 - z.x1, z.x0 - k.x1) })).sort((a, b) => a.r - b.r)[0]; if (n.r > xh * 0.25) continue; pod.push(n.z); }
    if (k.d === "ciara" && k.y < xh * 0.42) continue; // zvyšok linky na vyplnenie
    von.znacky.push({ od: pod[0].i, po: pod.at(-1).i, d: k.d, y: k.y / xh, hr: k.hr, x0: k.x0, x1: k.x1, ...(k.neiste && { neiste: true }) }); }
  // tenká čiara, na ktorú vyššie nadväzuje ďalšia, je schodík
  for (const a of von.znacky) if (a.d === "ciara") for (const b of von.znacky) if ((b.d === "ciara" || b.d === "sikmaH") && b !== a && b.x0 > a.x0 && b.x0 - a.x1 < xh * 0.6 && a.y - b.y > 0.12) { b.d = "schodik"; delete b.neiste; }
  // medzery medzi slovami: linka na vyplnenie a hrubá zvislá značka
  const kraje = [...pism.map((z) => [z.x0, z.x1])].sort((a, b) => a[0] - b[0]), diery = []; for (let i = 1; i < kraje.length; i++) if (kraje[i][0] - kraje[i - 1][1] > xh * 0.5) diery.push([kraje[i - 1][1] + 1, kraje[i][0] - 1]); diery.push([P + 1, Math.min(w - 1, P + xh * 22)]);
  for (const [a, b] of diery) { let z = null, medz = 0, naj = null; const tma = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[y * w + x] < PRAH;
    for (let x = Math.round(a); x <= b + 1; x++) { let je = false; if (x <= b) { const uy = u.y(x), r = []; let q = null; for (let y = Math.round(uy - xh * 0.35); y <= uy + xh * 0.85; y++) { if (tma(x, y)) { q ??= y; } else if (q !== null) { r.push([q, y - 1]); q = null; } } je = r.some(([m, n]) => n - m < xh * 0.3); } if (je) { z ??= x; medz = 0; } else if (z !== null && (++medz > xh * 0.3 || x > b)) { if (!naj || x - medz - z > naj[1] - naj[0]) naj = [z, x - medz]; z = null; medz = 0; } }
    if (naj && naj[1] - naj[0] > xh * 1.75) von.linky.push({ x0: naj[0], x1: naj[1], sirka: (naj[1] - naj[0]) / xh });
    for (let x = Math.round(a); x < b; x++) { const vys = (X) => { let n = 0; const uy = u.y(X); for (let y = Math.round(uy - xh * 1.35); y <= uy + xh * 0.05; y++) n += tma(X, y); return n / (xh * 1.4); }; if (vys(x) < 0.85) continue; let k = x; while (k < b && vys(k) > 0.7) k++; if (k - x > xh * 0.16 && k - x < xh * 0.5) von.zvisle.push((x + k) / 2); x = k; } }
  return von;
}

/** Prenesie údaje o písmenách zo starého textu na nový, keď sa text pri kontrole mierne zmenil. Vráti pole: index v starom texte alebo -1. */
export function zarovnaj(stary, novy) {
  const a = [...stary].map((z) => z.toLowerCase()), b = [...novy].map((z) => z.toLowerCase()), n = a.length, m = b.length, T = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)), bez = (z) => z.normalize("NFD")[0], sk = (x, y) => x === y ? 4 : bez(x) === bez(y) ? 3 : /\p{L}/u.test(x) && /\p{L}/u.test(y) ? 1 : 0;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) T[i][j] = Math.max(T[i - 1][j], T[i][j - 1], T[i - 1][j - 1] + sk(a[i - 1], b[j - 1]));
  const von = Array(m).fill(-1); let i = n, j = m; while (i && j) { const s = sk(a[i - 1], b[j - 1]); if (s && T[i][j] === T[i - 1][j - 1] + s) { von[--j] = --i; } else if (T[i][j] === T[i - 1][j]) i--; else j--; } return von;
}
/** Značky zo starého textu na nový. Značka, ktorej písmená zmizli, zanikne. */
export function prenesZnacky(stary, novy, znacky) {
  const z = zarovnaj(stary, novy); return (znacky ?? []).flatMap((q) => { const i = []; z.forEach((s, n) => { if (s >= q.od && s < q.po) i.push(n); }); return i.length ? [{ ...q, od: i[0], po: i.at(-1) + 1 }] : []; });
}
