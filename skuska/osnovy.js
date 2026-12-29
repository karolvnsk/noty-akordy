// Vlastné hľadanie notových osnov: päť rovnobežných čiar, ich priebeh cez stranu a zátvorka vľavo.
// Nepotrebuje model. Pracuje so sivým obrázkom { w, h, d } (d = Uint8Array).

const median = (v) => v.length ? [...v].sort((a, b) => a - b)[v.length >> 1] : 0;

/** Vyrovná osvetlenie: papier bude biely, tlač tmavá, presvitajúca druhá strana takmer zmizne. */
export function vyrovnaj({ w, h, d }) {
  // jas papiera = svetlý percentil v štvorčekoch, medzi nimi sa dopočíta
  const k = Math.max(16, Math.round(Math.max(w, h) / 64)), nx = Math.ceil(w / k), ny = Math.ceil(h / k), m = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const p = new Uint32Array(256); let n = 0;
    for (let y = j * k; y < Math.min(h, (j + 1) * k); y += 2) for (let x = i * k; x < Math.min(w, (i + 1) * k); x += 2) { p[d[y * w + x]]++; n++; }
    let c = 0, v = 255; for (; v > 0 && c < n * 0.3; v--) c += p[v]; m[j * nx + i] = Math.max(40, v);
  }
  const von = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(ny - 1, Math.max(0, y / k - 0.5)), j = Math.min(ny - 2 < 0 ? 0 : ny - 2, fy | 0), ty = ny > 1 ? fy - j : 0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(nx - 1, Math.max(0, x / k - 0.5)), i = Math.min(nx - 2 < 0 ? 0 : nx - 2, fx | 0), tx = nx > 1 ? fx - i : 0, a = j * nx + i, b = ny > 1 ? a + nx : a, q = nx > 1 ? 1 : 0;
      const bg = (m[a] * (1 - tx) + m[a + q] * tx) * (1 - ty) + (m[b] * (1 - tx) + m[b + q] * tx) * ty;
      const r = d[y * w + x] / bg; von[y * w + x] = r >= 0.92 ? 255 : r <= 0.3 ? 0 : Math.round((r - 0.3) / 0.62 * 255);
    }
  }
  return { w, h, d: von };
}

export function otoc90({ w, h, d }) { const v = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) v[(w - 1 - x) * h + y] = d[y * w + x]; return { w: h, h: w, d: v }; } // proti smeru hodín
export function otoc180({ w, h, d }) { const v = new Uint8Array(d); v.reverse(); return { w, h, d: v }; }

const PRAH = 150; // tmavšie než toto je tlač (po vyrovnaní)

/** Osnovy: [{ x0, x1, s, y(x) -> [5 čiar] }] zhora nadol. */
export function najdiOsnovy(o) {
  const a = hladaj(o, PRAH), b = hladaj(o, 205); // bledé tenké čiary v malých skenoch chcú miernejší prah
  const tesne = (v) => v.some((q, i) => i && Math.min(q.x1, v[i - 1].x1) > Math.max(q.x0, v[i - 1].x0) && q.y((q.x0 + q.x1) / 2)[0] - v[i - 1].y((q.x0 + q.x1) / 2)[4] < q.s * 2.5); // na štvorčekovom papieri tvoria falošné osnovy aj linajky
  const v = dlzka(b) > dlzka(a) * 1.12 && !(a.length && tesne(b) && !tesne(a)) ? b : a;
  // kópia s prerušovanými čiarami: skúsi sa ešte raz na obraze, kde sú vodorovné ťahy zliate
  if (!v.length || v.reduce((n, q) => n + q.kr, 0) / v.length >= 0.8) return v;
  const c = hladaj(rozmaz(o, 12, 2.2), PRAH); return dlzka(c) > dlzka(v) * 1.1 && !(tesne(c) && !tesne(v)) ? c : v;
}
function rozmaz(o, R, z) {
  const { w, h, d } = o, e = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { let s = 0; for (let x = -R; x < w; x++) { if (x + R < w) s += 255 - d[y * w + x + R]; if (x - R - 1 >= 0) s -= 255 - d[y * w + x - R - 1]; if (x >= 0) e[y * w + x] = Math.max(0, 255 - z * s / (2 * R + 1)); } }
  return { w, h, d: e };
}
function hladaj(o, PRAH) {
  const { w, h, d } = o, L = Math.max(14, Math.round(w / 90)), pas = Math.max(12, Math.round(w / 110)), n = Math.floor(w / pas);
  // ostanú len vodorovné ťahy dlhé aspoň L (medzera do 3 bodov nevadí)
  const c = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) { let z = -1, posl = -9; const r = y * w;
    const uzavri = (k) => { if (z >= 0 && k - z >= L) c.fill(1, r + z, r + k + 1); z = -1; };
    for (let x = 0; x < w; x++) if (d[r + x] < PRAH) { if (z < 0) z = x; posl = x; } else if (z >= 0 && x - posl > 3) uzavri(posl);
    uzavri(posl); }
  const pasy = [];
  for (let i = 0; i < n; i++) {
    const p = new Uint16Array(h), v = []; for (let y = 0; y < h; y++) { let q = 0; const r = y * w + i * pas; for (let x = 0; x < pas; x++) q += c[r + x]; p[y] = q; }
    for (let y = 1; y < h - 1; y++) if (p[y] >= pas * 0.45) { let k = y, s = 0, m = 0; while (k < h && p[k] >= pas * 0.3) { s += p[k] * k; m += p[k]; k++; } v.push({ y: s / m, hr: k - y }); y = k; }
    pasy.push(v);
  }
  // hrebene: päť čiar s rovnakým rozostupom
  const hrebene = pasy.map((v) => { const von = [];
    for (let a = 0; a < v.length; a++) for (let b = a + 1; b < v.length; b++) {
      const s = v[b].y - v[a].y; if (s < 5) continue; if (s > h / 18) break; const y = [v[a].y, v[b].y], hr = [v[a].hr, v[b].hr]; let chyb = 0;
      for (let q = 2; q < 5; q++) { const ck = y[q - 1] + (y[q - 1] - y[0]) / (q - 1); let naj = null; for (const z of v) if (Math.abs(z.y - ck) < Math.max(1.3, s * 0.16) && (!naj || Math.abs(z.y - ck) < Math.abs(naj.y - ck))) naj = z; if (naj) { y.push(naj.y); hr.push(naj.hr); } else { y.push(ck); chyb++; } }
      const r = (y[4] - y[0]) / 4; if (chyb > 1 || median(hr) > r * 0.45) continue;
      // tesne nad a pod osnovou ďalšia čiara s rovnakým rozostupom nesmie byť
      if (v.some((z) => Math.abs(z.y - (y[0] - r)) < r * 0.15) && chyb) continue;
      von.push({ y, s: r, chyb }); }
    von.sort((p, q) => p.chyb - q.chyb || p.s - q.s); for (const p of von) if (p.chyb === 0) for (const q of von) if (q.s > p.s * 2.5) q.zle = true; const cis = []; for (const p of von) if (!p.zle && !cis.some((q) => p.y[0] < q.y[4] + q.s * 0.5 && p.y[4] > q.y[0] - q.s * 0.5)) cis.push(p); return cis; });
  // spojenie susedných pásov
  const retaze = [];
  hrebene.forEach((v, i) => { for (const p of v) {
    let naj = null; for (const r of retaze) { const q = r.at(-1), di = i - q.i; if (di < 1 || di > 9 || Math.abs(q.s - p.s) > p.s * 0.12) continue;
      const pred = r.length > 6 ? (q.y[2] - r.at(-6).y[2]) / (q.i - r.at(-6).i) : 0, e = Math.abs(p.y[2] - q.y[2] - pred * di); if (e < p.s * (0.3 + 0.04 * di) && (!naj || e < naj.e)) naj = { r, e }; }
    if (naj) naj.r.push({ ...p, i }); else retaze.push([{ ...p, i }]); } });
  // kúsky tej istej osnovy za sebou
  retaze.sort((a, b) => a[0].i - b[0].i);
  for (let zmena = true; zmena;) { zmena = false;
    for (const a of retaze) { const b = retaze.find((q) => q !== a && q.length > 2 && a.length > 2 && q[0].i > a.at(-1).i && q[0].i - a.at(-1).i < n * 0.25 && Math.abs(q[0].s - a.at(-1).s) < a.at(-1).s * 0.12 && Math.abs(q[0].y[2] - a.at(-1).y[2] - (a.at(-1).y[2] - a[0].y[2]) / Math.max(1, a.at(-1).i - a[0].i) * (q[0].i - a.at(-1).i)) < a.at(-1).s * 0.6);
      if (b) { a.push(...b); retaze.splice(retaze.indexOf(b), 1); zmena = true; break; } } }
  const von = [];
  for (const r of retaze) {
    if (r.length < Math.max(5, (r.at(-1).i - r[0].i) * 0.35) || r.length < 6) continue; const s = median(r.map((q) => q.s)); if ((r.at(-1).i - r[0].i + 1) * pas < s * 14) continue;
    // hladký priebeh každej čiary: medián zo susedných pásov
    const body = [0, 1, 2, 3, 4].map((k) => r.map((q, i) => ({ x: (q.i + 0.5) * pas, y: median(r.slice(Math.max(0, i - 3), i + 4).map((z) => z.y[k] - (z.y[2] - q.y[2]) * 0)) })));
    const cara = (k, x) => { const b = body[k]; if (b.length < 2) return b[0].y; let i = 0; while (i < b.length - 2 && b[i + 1].x < x) i++; const kraj = x < b[0].x || x > b.at(-1).x, A = kraj && x < b[0].x ? b[0] : kraj ? b[Math.max(0, b.length - 8)] : b[i], B = kraj && x < b[0].x ? b[Math.min(b.length - 1, 7)] : kraj ? b.at(-1) : b[i + 1], zak = kraj && x > b.at(-1).x ? B : A; return zak.y + (B.y - A.y) / (B.x - A.x || 1) * (x - zak.x); };
    const y = (x) => [0, 1, 2, 3, 4].map((k) => cara(k, x));
    // presné konce: kde aspoň tri čiary pokračujú
    const je = (x) => { const v = y(x); let q = 0; for (const t of v) { let j = false; for (let e = -2; e <= 2; e++) { const yy = Math.round(t) + e; if (yy >= 0 && yy < h && d[yy * w + x] < PRAH + 30) j = true; } q += j; } return q >= 4; };
    const kon = (x, k) => { let posl = x, z = 0; for (let q = x; q >= 0 && q < w; q += k) { if (je(q)) { posl = q; z = 0; } else if (++z > s * 0.6) break; } return posl; };
    const x0 = kon(Math.round((r[0].i + 1) * pas), -1), x1 = kon(Math.min(w - 1, Math.round((r.at(-1).i) * pas)), 1);
    if (x1 - x0 < s * 14) continue;
    // dve osnovy vedľa seba (dva refrény): medzi nimi je úsek úplne bez čiar
    const prazdno = (x) => { let q = 0; for (const t of y(x)) for (let e = -2; e <= 2; e++) { const yy = Math.round(t) + e; if (yy >= 0 && yy < h && d[yy * w + x] < 215) { q++; break; } } return q <= 1; }, useky = []; let od = x0, pr = 0;
    for (let x = x0; x <= x1; x++) { if (prazdno(x)) { pr++; continue; } if (pr > s * 4) { if (!je(x) || !je(x + Math.round(s))) continue; useky.push([od, x - pr]); od = x; } pr = 0; } useky.push([od, x1]);
    const kryt = () => { let n = 0, c = 0; for (let X = x0; X + pas <= x1; X += pas) for (let k = 0; k < 5; k++) { let naj = 0; for (let e = -2; e <= 2; e++) { let m = 0; for (let x = X; x < X + pas; x++) { const yy = Math.round(cara(k, x)) + e; m += yy >= 0 && yy < h && d[yy * w + x] < PRAH + 30; } naj = Math.max(naj, m); } n += naj >= pas * 0.8; c++; } return c ? n / c : 0; }, kr = kryt(); // aká časť piatich čiar je naozaj vytlačená
    if (useky.every(([a, b]) => b - a >= s * 14)) for (const [a, b] of useky) von.push({ x0: a, x1: b, s, y, kr }); else von.push({ x0, x1, s, y, kr });
  }
  von.sort((a, b) => a.y((a.x0 + a.x1) / 2)[2] - b.y((b.x0 + b.x1) / 2)[2]);
  const ms = median(von.map((q) => q.s)); for (let i = von.length - 1; i >= 0; i--) if (von.length > 2 && (von[i].s > ms * 1.7 || von[i].s < ms * 0.5)) von.splice(i, 1);
  // vedľa seba stojace dvojice sa čítajú postupne: najprv celá ľavá sústava, potom pravá
  const vedla = (a, b) => a && b && (a.x1 < b.x0 || b.x1 < a.x0) && Math.abs(a.y((a.x0 + a.x1) / 2)[2] - b.y((b.x0 + b.x1) / 2)[2]) < a.s * 4;
  for (let i = 0; i + 3 < von.length; i++) if (vedla(von[i], von[i + 1]) && vedla(von[i + 2], von[i + 3])) { const L = von.slice(i, i + 4).sort((a, b) => a.x0 - b.x0), hore = (a, b) => a.y(a.x0)[0] - b.y(b.x0)[0]; von.splice(i, 4, ...L.slice(0, 2).sort(hore), ...L.slice(2).sort(hore)); i += 3; }
  // presvitajúca osnova je bledá a prekrýva sa so skutočnou: nechá sa dlhšia
  const lepsia = (b, a, skor) => Math.abs(b.kr - a.kr) > 0.04 && Math.min(b.x1 - b.x0, a.x1 - a.x0) > 0.8 * Math.max(b.x1 - b.x0, a.x1 - a.x0) ? b.kr > a.kr : b.x1 - b.x0 > a.x1 - a.x0 || (b.x1 - b.x0 === a.x1 - a.x0 && skor); // osnova posunutá o jednu čiaru má krajnú čiaru len kde-tu
  return von.filter((a, i) => !von.some((b, j) => j !== i && lepsia(b, a, j < i) && Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.abs(a.y((a.x0 + a.x1) / 2)[2] - b.y((a.x0 + a.x1) / 2)[2]) < b.s * 4));
}

const dlzka = (v) => v.reduce((a, q) => a + q.x1 - q.x0, 0);
const cierne = (o, x0, x1, y0, y1) => { let n = 0; for (let y = Math.max(0, y0 | 0); y < Math.min(o.h, y1); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(o.w, x1); x++) n += o.d[y * o.w + x] < PRAH; return n; };

/** Koľko štvorcových medzier zaberá atrament mimo čiar osnovy medzi x0 a x1 (aj kúsok za koncom osnovy, kde býva zátvorka). */
const mimoCiar = (o, q, x0, x1, P = 215) => { let n = 0; const T = q.s * 0.2; for (let x = Math.max(0, x0 | 0); x < Math.min(o.w, x1); x++) { const y = q.y(Math.max(q.x0, Math.min(q.x1, x))); let k = 0, v = 0; for (let r = Math.max(0, (y[0] - q.s * 1.3) | 0); r < Math.min(o.h, y[4] + q.s * 1.3); r++) if (!y.some((c) => Math.abs(c - r) <= T)) { v++; k += o.d[r * o.w + x] < P; } if (k < v * 0.8) n += k; } return n / (q.s * q.s); }; // súvisle čierny stĺpec je okraj obrázka alebo taktová čiara

/** Otočí stranu tak, aby osnovy išli zľava doprava. Vráti { obr, osnovy, uhol }. */
export function narovnaj(o) {
  let obr = o, osnovy = najdiOsnovy(o), uhol = 0; const b = otoc90(o), ob = najdiOsnovy(b);
  // kľúč a predznamenanie sú vždy na začiatku, na konci je len čiara; samotné čiary osnovy sa nerátajú, na jednej strane fotky bývajú hrubšie
  const vpred = (o, v) => v.reduce((a, q) => a + Math.max(-3, Math.min(3, mimoCiar(o, q, q.x0 - q.s * 3, q.x0 + q.s * 5) - mimoCiar(o, q, q.x1 - q.s * 5, q.x1 + q.s * 3))), 0);
  const A = dlzka(ob) / b.w, B = dlzka(osnovy) / o.w, sporne = Math.min(A, B) > Math.max(A, B) * 0.6; // na štvorčekovom papieri vyzerajú ako osnovy aj zvislé linky, tie však nemajú kľúče
  if (sporne ? Math.abs(vpred(b, ob)) > Math.abs(vpred(o, osnovy)) : A > B * 1.2) { obr = b; osnovy = ob; uhol = 90; }
  if (!osnovy.length) return { obr: o, osnovy, uhol: 0 };
  const h = vpred(obr, osnovy);
  if (h < 0) { const o2 = otoc180(obr), v2 = najdiOsnovy(o2); if (vpred(o2, v2) > h) { obr = o2; osnovy = v2; uhol += 180; } } // pri tesnom orezaní môže vyjsť záporne oboje, vtedy platí lepšie
  return { obr, osnovy, uhol };
}

/** Prázdne osnovy (bez kľúča a nôt) nemá zmysel čítať. */
export const neprazdne = (o, osnovy) => osnovy.filter((q) => mimoCiar(o, q, q.x0, q.x1 - q.s * 2, 150) > 1.5 || mimoCiar(o, q, q.x0, q.x1 - q.s * 2, 185) > 4.5);
/** Zoskupí osnovy: sústavy v poradí na strane, v nich časti po jednej alebo dvoch osnovách. */
export function zoskup(o, osnovy) {
  const plna = (x0, x1, y0, y1, kolko) => { // je medzi y0 a y1 takmer neprerušený zvislý ťah?
    let ma = 0, sp = 0; for (let y = Math.round(y0); y < y1; y++) { sp++; for (let x = Math.max(0, Math.round(x0)); x <= Math.min(o.w - 1, x1); x++) if (o.d[y * o.w + x] < PRAH + 30) { ma++; break; } } return sp > 0 && ma / sp >= kolko; };
  const spoj = osnovy.slice(1).map((b, i) => { const a = osnovy[i], s = a.s; if (Math.abs(a.x0 - b.x0) > s * 4) return null;
    const y0 = a.y(a.x0)[4] + s * 0.4, y1 = b.y(b.x0)[0] - s * 0.4; if (y1 < y0 || y1 - y0 > s * 22) return null; const x = Math.min(a.x0, b.x0), X = Math.max(a.x0, b.x0);
    return { ciara: plna(x - s * 0.5, X + s * 0.6, y0, y1, 0.93), zatvorka: plna(x - s * 2.6, x - s * 0.5, a.y(a.x0)[1], b.y(b.x0)[3], 0.8) && !plna(x - s * 2.6, x - s * 0.5, a.y(a.x0)[0] - s * 5, a.y(a.x0)[0] - s * 2, 0.8) }; });
  const sustavy = []; let sus = null;
  for (let i = 0; i < osnovy.length; i++) { const z = i ? spoj[i - 1] : null; if (sus && (z?.ciara || z?.zatvorka)) sus.push(i); else sustavy.push(sus = [i]); }
  // dve samostatné osnovy pod sebou môže spájať bledá alebo ručne kreslená zátvorka, ktorá je kúsok pred ich začiatkom
  const kreslena = (a, b) => { const s = a.s, L = Math.min(a.x0, b.x0), y0 = a.y(a.x0)[1], y1 = b.y(b.x0)[3]; if (y1 - y0 > s * 20 || Math.abs(a.s - b.s) > s * 0.2) return false; let ma = 0, sp = 0; for (let y = Math.round(y0); y < y1; y++) { sp++; for (let x = Math.max(0, Math.round(L - s * 3.5)); x < L + s * 0.3; x++) if (o.d[y * o.w + x] < 215) { ma++; break; } } return ma / sp >= 0.88; };
  for (let k = 0; k + 1 < sustavy.length; k++) if (sustavy[k].length === 1 && sustavy[k + 1].length === 1 && kreslena(osnovy[sustavy[k][0]], osnovy[sustavy[k + 1][0]])) sustavy.splice(k, 2, [sustavy[k][0], sustavy[k + 1][0]]);
  const dvojica = (i) => sustavy.some((v) => v.length === 2 && v[0] === i), N = osnovy.length; // keď je väčšina strany po dvojiciach, platí to aj pre riadky, kde zátvorku nevidno
  if (N >= 4 && N % 2 === 0 && sustavy.every((v) => v.length <= 2)) { let k = 0; for (let i = 0; i < N; i += 2) k += dvojica(i); if (k >= N / 4 && k < N / 2) { sustavy.length = 0; for (let i = 0; i < N; i += 2) sustavy.push([i, i + 1]); } }
  return sustavy.map((v) => { const casti = [];
    for (let k = 0; k < v.length; k++) { const i = v[k]; if (k + 1 < v.length && (spoj[i]?.zatvorka || v.length === 2)) { casti.push([osnovy[i], osnovy[v[k + 1]]]); k++; } else casti.push([osnovy[i]]); }
    return casti; });
}

/** Vystrihne a vyrovná jednu časť do plátna 1280 × 256, aké čaká čítačka nôt. */
export function vystrihni(o, cast, osnovy, W = 1280, H = 256) {
  const a = cast[0], b = cast.at(-1), s = (a.s + b.s) / 2, x0 = Math.min(a.x0, b.x0) - s * 2, x1 = Math.max(a.x1, b.x1) + s * 2;
  const i = osnovy.indexOf(a), j = osnovy.indexOf(b), nad = osnovy[i - 1], pod = osnovy[j + 1], str = (x0 + x1) / 2;
  const hore = Math.min(4 * s, nad ? Math.max(1.5 * s, a.y(str)[0] - nad.y(str)[4]) : 1e9), dole = Math.min(4 * s, pod ? Math.max(1.5 * s, pod.y(str)[0] - b.y(str)[4]) : 1e9);
  const vA = s * 4, med = b === a ? 0 : median([0.1, 0.3, 0.5, 0.7, 0.9].map((q) => { const x = x0 + (x1 - x0) * q; return b.y(x)[0] - a.y(x)[4]; }));
  const vys = hore + vA + (b === a ? 0 : med + vA) + dole, k = Math.min(H / vys, W / (x1 - x0)), sir = Math.min(W, Math.floor((x1 - x0) * k)), vyr = Math.min(H, Math.floor(vys * k)), oy = (H - vyr) >> 1;
  const von = new Uint8Array(W * H).fill(255), krok = Math.max(1, Math.round(1 / k)), zdrojY = new Float32Array(vyr);
  for (let X = 0; X < sir; X++) {
    const xs = x0 + X / k, A = a.y(xs), B = b === a ? A : b.y(xs), t = (A[4] - A[0]) / vA, tb = (B[4] - B[0]) / vA;
    for (let Y = 0; Y < vyr; Y++) { const v = Y / k - hore; zdrojY[Y] = v < 0 ? A[0] + v * t : v < vA ? A[0] + v * t : b === a ? A[4] + (v - vA) * t : v < vA + med ? A[4] + (v - vA) / med * (B[0] - A[4]) : B[0] + (v - vA - med) * tb; }
    for (let Y = 0; Y < vyr; Y++) { let q = 0, n = 0;
      for (let e = 0; e < krok; e++) for (let f = 0; f < krok; f++) { const x = xs + f / krok / k, y = zdrojY[Y] + e / krok / k, xi = Math.floor(x), yi = Math.floor(y); n++; if (xi < 0 || yi < 0 || xi >= o.w - 1 || yi >= o.h - 1) { q += 255; continue; }
        const tx = x - xi, ty = y - yi, p = yi * o.w + xi; q += (o.d[p] * (1 - tx) + o.d[p + 1] * tx) * (1 - ty) + (o.d[p + o.w] * (1 - tx) + o.d[p + o.w + 1] * tx) * ty; }
      von[(Y + oy) * W + X] = q / n; }
  }
  return { obraz: { w: W, h: H, d: von }, x0, k, s: s * k, ciary: cast.map((c, z) => oy + (hore + (z ? vA + med : 0)) * k), hore, lavo: s * 2 * k, pravo: (Math.min(a.x1, b.x1) - x0) * k };
}
