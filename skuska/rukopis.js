// Ručne písané noty (ceruzka, pero). Dve malé siete naučené na rukopisoch: prvá hľadá hlavičky, druhá určí zástavku, bodku a posuvku.
// v = výrez riadka z osnovy.js { obraz: { w, h, d }, s, ciary, lavo, pravo }
export const SIRKA = 2800, VYSKA = 760;
const S = 10; // medzera medzi čiarami osnovy v zmenšenom obraze

/** Zmenší riadok na 10 bodov na medzeru, atrament = 1, papier = 0. */
export function zmensi(v) {
  const { w, h, d } = v.obraz, k = S / v.s, W = Math.round(w * k), H = Math.round(h * k), a = new Float32Array(W * H), fx = w / W, fy = h / H, p = new Float32Array(W * h);
  for (let x = 0; x < W; x++) { const x0 = x * fx, x1 = Math.min(w, x0 + fx); for (let y = 0; y < h; y++) { let s = 0; for (let i = Math.floor(x0); i < x1; i++) s += d[y * w + i] * (Math.min(i + 1, x1) - Math.max(i, x0)); p[y * W + x] = s / (x1 - x0); } }
  for (let y = 0; y < H; y++) { const y0 = y * fy, y1 = Math.min(h, y0 + fy); for (let x = 0; x < W; x++) { let s = 0; for (let i = Math.floor(y0); i < y1; i++) s += p[i * W + x] * (Math.min(i + 1, y1) - Math.max(i, y0)); a[y * W + x] = Math.max(0, 1 - s / (y1 - y0) / 255 - 0.08) / 0.92; } }
  const t = a.filter((q) => q > 0.15).sort(), m = Math.max(0.35, t.length ? t[Math.floor(t.length * 0.9)] : 1); for (let i = 0; i < a.length; i++) a[i] = Math.min(1.3, a[i] / m);
  return { a, w: W, h: H, ciary: v.ciary.map((c) => c * k), lavo: v.lavo * k, pravo: v.pravo * k, k };
}

// konvolúcia bez okrajov s následným max(0, x); vstup [kanály][výška][šírka]
function konv(x, ci, h, w, { W, b, k, co }) {
  const H = h - k + 1, V = w - k + 1, o = new Float32Array(co * H * V);
  for (let c = 0; c < co; c++) { const z = c * H * V; o.fill(b[c], z, z + H * V);
    for (let i = 0; i < ci; i++) for (let u = 0; u < k; u++) for (let q = 0; q < k; q++) { const g = W[(c * ci * k + i * k + u) * k + q]; if (!g) continue; for (let y = 0; y < H; y++) { let r = z + y * V, s = (i * h + y + u) * w + q; for (const kon = r + V; r < kon;) o[r++] += g * x[s++]; } }
    for (let r = z; r < z + H * V; r++) if (o[r] < 0) o[r] = 0; }
  return { o, h: H, w: V };
}
const linea = (x, { W, b }) => { const n = x.length, o = new Float32Array(b.length); for (let i = 0; i < b.length; i++) { let s = b[i]; for (let j = 0, z = i * n; j < n; j++) s += W[z++] * x[j]; o[i] = s; } return o; };
const zmax = (r, co, krok) => { const { o, h, w } = r, H = krok === 2 ? h >> 1 : h - 1, V = krok === 2 ? w >> 1 : w - 1, m = new Float32Array(co * H * V); for (let c = 0; c < co; c++) for (let y = 0; y < H; y++) for (let x = 0; x < V; x++) { const i = (c * h + y * krok) * w + x * krok; m[(c * H + y) * V + x] = Math.max(o[i], o[i + 1], o[i + w], o[i + w + 1]); } return { o: m, h: H, w: V }; };
const mocniny = (o) => { const m = Math.max(...o), e = Array.from(o, (q) => Math.exp(q - m)), s = e.reduce((a, b) => a + b); return e.map((q) => q / s); };

/** Jeden výrez h × w cez sieť. */
export function siet(x, h, w, n) {
  const a = zmax(konv(x, 1, h, w, n[0]), n[0].co, 2), b = zmax(konv(a.o, n[0].co, a.h, a.w, n[1]), n[1].co, 2), f = linea(b.o, n[2]); for (let i = 0; i < f.length; i++) if (f[i] < 0) f[i] = 0; return linea(f, n[3]);
}

/** Hlavičky: [{ x, y, istota, duta }] v bodoch zmenšeného obrazu. Celý riadok prejde sieťou naraz, čo je oveľa rýchlejšie. */
export function hlavicky(m, n) {
  const { a, w, h } = m, x0 = Math.floor(m.lavo) + 26, y0 = 6, O = 32, W = w + 2 * O, H = h + 2 * O, zx = (x0 - 15 + O) % 2, zy = (y0 - 15 + O) % 2, B = new Float32Array((W - zx) * (H - zy)); // okraj, a aby okná začínali na párnych bodoch
  for (let y = 0; y < h; y++) B.set(a.subarray(y * w, y * w + w), (y + O - zy) * (W - zx) + O - zx);
  const p = zmax(konv(B, 1, H - zy, W - zx, n[0]), n[0].co, 2), q = zmax(konv(p.o, n[0].co, p.h, p.w, n[1]), n[1].co, 1), C = n[1].co, f = new Float32Array(C * 36), z = [];
  // iba miesta, kde je dosť atramentu: priemer 7×7, potom najväčší v okolí 5×5
  const I = new Float64Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) I[(y + 1) * (w + 1) + x + 1] = a[y * w + x] + I[y * (w + 1) + x + 1] + I[(y + 1) * (w + 1) + x] - I[y * (w + 1) + x];
  const pr = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X0 = Math.max(0, x - 3), X1 = Math.min(w, x + 4), Y0 = Math.max(0, y - 3), Y1 = Math.min(h, y + 4); pr[y * w + x] = (I[Y1 * (w + 1) + X1] - I[Y0 * (w + 1) + X1] - I[Y1 * (w + 1) + X0] + I[Y0 * (w + 1) + X0]) / 49; }
  const okolie = (x, y) => { for (let j = Math.max(0, y - 2); j <= Math.min(h - 1, y + 2); j++) for (let i = Math.max(0, x - 2); i <= Math.min(w - 1, x + 2); i++) if (pr[j * w + i] > 0.16) return true; return false; };
  for (let y = y0; y < h - 6; y += 2) for (let x = x0; x < Math.min(w - 3, Math.floor(m.pravo) + 4); x += 2) { if (!okolie(x, y)) continue; const X = (x - 15 + O - zx) >> 1, Y = (y - 15 + O - zy) >> 1; let i = 0;
    for (let c = 0; c < C; c++) for (let u = 0; u < 6; u++) for (let v = 0; v < 6; v++) f[i++] = q.o[(c * q.h + Y + 2 * u) * q.w + X + 2 * v];
    const g = linea(f, n[2]); for (let j = 0; j < g.length; j++) if (g[j] < 0) g[j] = 0; const P = mocniny(linea(g, n[3])), s = P[1] + P[2]; if (s > 0.35) z.push({ x, y, s, duta: P[2] / s }); }
  const von = []; for (const k of [...z].sort((a, b) => b.s - a.s)) { if (von.some((o) => Math.abs(o.x - k.x) < 8.5 && Math.abs(o.y - k.y) < 6.5)) continue; let t = 0, X = 0, Y = 0; for (const o of z) if (Math.abs(o.x - k.x) <= 5 && Math.abs(o.y - k.y) <= 4) { const g = o.s ** 4; t += g; X += g * o.x; Y += g * o.y; } von.push({ x: X / t, y: Y / t, istota: k.s, duta: k.duta }); }
  return von;
}

/** Vlastnosti hlavičky: { trojuholník pravdepodobností } */
export function vlastnosti(m, k, R, P) {
  m.pol ??= (() => { const W = Math.ceil(m.w / 2), H = Math.ceil(m.h / 2), o = new Float32Array(W * H); for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) o[(y >> 1) * W + (x >> 1)] += m.a[y * m.w + x] / 4 * 1.25; return { a: o, w: W, h: H }; })();
  const s = siet(vzorka(m.pol, k.x / 2 - 0.25, k.y / 2 - 0.25, 48, 40), 48, 40, R), u = (q) => 1 / (1 + Math.exp(-q)); return { zast: u(s[0]), bodka: u(s[1]), recit: u(s[2]), nozicka: u(s[3]), posuvka: mocniny(siet(vzorka(m, k.x - 13, k.y, 32, 32), 32, 32, P)) };
}
export function vzorka({ a, w, h }, x, y, H, W) {
  const o = new Float32Array(H * W), b = (i, j) => i < 0 || j < 0 || i >= w || j >= h ? 0 : a[j * w + i];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const X = x + c - (W - 1) / 2, Y = y + r - (H - 1) / 2; if (X < 0 || Y < 0 || X > w - 1 || Y > h - 1) continue; const i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j; o[r * W + c] = (b(i, j) * (1 - u) + b(i + 1, j) * u) * (1 - v) + (b(i, j + 1) * (1 - u) + b(i + 1, j + 1) * u) * v; }
  return o;
}

/** Súbor s váhami: hlavička JSON s rozmermi, potom čísla po 8 bitov s mierkou pre každý riadok váh. */
export function nacitajVahy(buf) {
  const D = new DataView(buf), n = D.getUint32(0, true), hl = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let p = 4 + n; p += (4 - p % 4) % 4; const von = {};
  for (const [meno, vrstvy] of Object.entries(hl)) von[meno] = vrstvy.map(({ r, s, k }) => { const sk = new Float32Array(buf.slice(p, p + r * 4)); p += r * 4; const b = new Float32Array(buf.slice(p, p + r * 4)); p += r * 4; const q = new Int8Array(buf, p, r * s); p += r * s; p += (4 - p % 4) % 4; const W = new Float32Array(r * s); for (let i = 0; i < r; i++) for (let j = 0; j < s; j++) W[i * s + j] = q[i * s + j] * sk[i]; return { W, b, k, co: r }; });
  return von;
}

/** Nožička od hlavičky hore (-1) alebo dole (1): { x, y, l } jej konca, l = dĺžka. */
export function nozicka({ a, w, h }, x, y, smer) {
  let naj = null; for (let ox = -8; ox <= 8; ox++) { let cx = Math.round(x) + ox, cy = Math.round(y) + smer * 3, med = 0, kon = cy, kx = cx, sila = 0; const sx = cx;
    for (let i = 0; i < 62; i++) { cy += smer; if (cy < 1 || cy >= h - 1) break; let m = -1, d = 0; for (const e of [0, 1, -1]) { const v = cx + e >= 0 && cx + e < w ? a[cy * w + cx + e] - (e ? 0.02 : 0) : 0; if (v > m) { m = v; d = e; } } if (m < 0.15) { if (++med > 2) break; continue; } med = 0; cx += d; kon = cy; kx = cx; sila += Math.min(m, 0.8); if (Math.abs(cx - sx) > 9) break; }
    const l = Math.abs(kon - y), s = l + sila * 0.15 - Math.abs(Math.abs(ox) - 5) * 0.3; if (l >= 12 && (!naj || s > naj.s)) naj = { s, x: kx, y: kon, l }; }
  return naj;
}

/** Posuvka so stredom v okolí: najlepšia zhoda { c: 1 krížik, 2 béčko, 3 odrážka, p } v okne. */
function hladajPosuvku(m, Z, x0, x1, y, dy, c0 = 0) {
  let naj = { c: 0, p: 0 }; for (let v = -dy; v <= dy; v += 2) for (let x = Math.round(x0); x <= x1; x += 2) { const q = mocniny(siet(vzorka(m, x + 0.5, Math.round(y) + v + 0.5, 32, 32), 32, 32, Z)); for (let c = 1; c < 4; c++) if ((!c0 || c === c0) && !(c === 2 && v > 1 && !c0) && q[c] > naj.p) naj = { c, p: q[c], x }; }
  return naj;
}
/** Koľko krížikov (+) alebo béčok (−) je na začiatku riadka: body pre každú možnosť. Rozhodne sa až zo všetkých riadkov strany. */
export function bodyToniny(m, Z) {
  const S0 = {}; S0[0] = 0; const K = [[0, 3, -1, 2], [2, 5, 1, 4]], B = [[4, 1, 5, 2], [6, 3, 7, 4]];
  m.ciary.forEach((c, os) => { for (const [zn, Q, cl, dy] of [[1, K, 1, 0], [-1, B, 2, -3]]) { let s = 0, x0 = m.lavo + 26, x1 = m.lavo + 58; for (let t = 0; t < 4; t++) { const g = hladajPosuvku(m, Z, x0, x1, c + Q[os][t] * 5 + dy, 3, cl); s += g.p - 0.5; S0[zn * (t + 1)] = (S0[zn * (t + 1)] ?? 0) + s; if (g.p < 0.05) { for (let k = t + 1; k < 4; k++) S0[zn * (k + 1)] = (S0[zn * (k + 1)] ?? 0) + (s -= 0.5); break; } x0 = g.x + 5; x1 = g.x + 16; } } });
  return S0;
}
export const vyberToninu = (body) => { const s = {}; for (const b of body) for (const [k, v] of Object.entries(b)) s[k] = (s[k] ?? 0) + v; return +Object.entries(s).sort((a, b) => b[1] - a[1])[0][0]; };

/** Čo treba skontrolovať podľa fotky: slabo viditeľná hlavička, výška medzi dvoma miestami, nejasná nožička alebo zástavka, nezhoda sietí. */
export const neistaHlavicka = (h, dlzka) => { const p = /^[84]/.test(dlzka); return h.istota < 0.93 || Math.abs(h.duta - 0.5) < 0.25 || (h.q0 !== undefined && Math.abs(h.q0 - Math.round(h.q0)) > 0.38) || (p && (Math.abs(h.zast - 0.5) < 0.3 || (h.zK != null && h.zK > 0.5 !== h.zR > 0.5))) || (dlzka[0] === "2" && h.nozicka < 0.8) || (dlzka[0] === "1" && h.nozicka > 0.2); };
/** Predznamenanie jedného riadka: rozhoduje hlavne on sám, ostatné riadky strany len pri neistote (na jednej strane bývajú aj rôzne skladby). */
export const toninaRiadka = (body, j, W = 0.1) => vyberToninu([body[j], ...body.filter((_, i) => i !== j).map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v * W])))]);

const PRAH_CIARY = globalThis.PC ?? 0.6;
/** Taktové čiary: zvislý ťah cez celú výšku všetkých osnov, pri ktorom nie je hlavička. */
export function taktoveCiary(m, hl) {
  const { a, w } = m, von = [], pokryte = (x, y0) => { let naj = 0; for (const sk of [-3, -2, -1, 0, 1, 2, 3]) { let n = 0; for (let y = 0; y <= 40; y++) { const X = Math.round(x + sk * (y - 20) / 20), i = Math.round(y0 + y) * w + X; if (Math.max(a[i] ?? 0, a[i - 1] ?? 0, a[i + 1] ?? 0) > 0.28 && !(y % 10 < 2 || y % 10 > 8)) n++; } naj = Math.max(naj, n); } return naj / 28; };
  const sila = []; for (let x = Math.floor(m.lavo) + 40; x < Math.min(w - 2, m.pravo + 6); x++) { const q = m.ciary.map((c) => { let n = 0; for (let e = -3; e <= 3; e++) n = Math.max(n, pokryte(x + e, c)); return n; }); sila[x] = Math.max(...q) > 0.84 && Math.min(...q) > PRAH_CIARY ? Math.min(...q) + pokryte(x, m.ciary[0]) : 0; }
  for (let x = 0; x < sila.length; x++) if (sila[x] > 0) { let k = x, b = x; while (sila[k + 1] > 0) { k++; if (sila[k] > sila[b]) b = k; } const vrch = []; for (let i = x; i <= k; i++) if (sila[i] >= sila[b] - 0.12) vrch.push(i); const s = (vrch[0] + vrch.at(-1)) / 2; if (!hl.some((h) => Math.abs(h.x - s) < 9 && m.ciary.some((c) => h.y > c - 8 && h.y < c + 48))) von.push({ x: s, sirka: vrch.at(-1) - vrch[0] }); x = k; }
  // dvojitá čiara: dve blízko seba
  const sp = []; for (const c of von) { const p = sp.at(-1); if (p && c.x - p.x < 16) { p.dvojita = true; p.x = (p.x + c.x) / 2; } else sp.push(c); } return sp.map((c) => ({ x: c.x, dvojita: !!c.dvojita || c.sirka >= 5 }));
}

/** Aká časť priamky medzi dvoma koncami nožičiek je hrubý ťah (0 až 1). */
function tram({ a, w }, p, q) {
  const n = Math.round(Math.hypot(q.x - p.x, q.y - p.y)); let naj = 0; for (let o = -3; o <= 3; o++) { let k = 0; for (let i = 4; i < n - 3; i++) { const z = (Math.round(p.y + (q.y - p.y) * i / n) + o) * w + Math.round(p.x + (q.x - p.x) * i / n), v = a[z] ?? 0, h = a[z - w] ?? 0, d = a[z + w] ?? 0; k += (Math.max(v, h, d) > 0.25) + (v > 0.2 && (h > 0.2 || d > 0.2)); } naj = Math.max(naj, k / (2 * (n - 7))); } return naj;
}

/** Koľko pomocných čiar je nakreslených medzi osnovou a hlavičkou. V rukopise bývajú ďalej, než majú byť, preto rozhoduje počet, nie vzdialenosť. */
function pomocne(m, h, okraj, smer) {
  const { a, w } = m, X = Math.round(h.x), riad = (y) => { let naj = 0; for (const s of [-1, 0, 1]) { let l = 0, r = 0; for (let e = 6; e <= 9; e++) { l += Math.max(a[(y + s) * w + X - e] ?? 0, a[y * w + X - e] ?? 0) > 0.25; r += Math.max(a[(y - s) * w + X + e] ?? 0, a[y * w + X + e] ?? 0) > 0.25; } naj = Math.max(naj, Math.min(l, r)); } return naj >= 3; };
  const von = []; let y = Math.round(okraj + smer * 5); const kon = Math.round(h.y + smer * 7); for (; smer > 0 ? y <= kon : y >= kon; y += smer) if (riad(y)) { let k = y; while (riad(k + smer) && Math.abs(k - y) < 5) k += smer; von.push((y + k) / 2); y = k + smer * 2; }
  return von;
}

const VAHY = [-0.49, 0.25, -1.06, 0.61, 1.56]; // ako veľmi sa pri osminách verí okoliu hlavičky, koncu nožičky a trámcu
/** Riadok rukopisu -> { stlpce, kluc, tonina, bezNoziciek, rytmus } v rovnakom tvare ako čítanie tlače. x je v bodoch výrezu v.obraz. */
export function precitajRiadok(v, m, hl, N, tonina) {
  const dve = m.ciary.length > 1, stredy = m.ciary.map((c) => c + 20); let H = hl.filter((h) => h.istota >= 0.5);
  H = H.filter((h) => h.x > m.lavo + 42 && h.y > m.ciary[0] - 45 && h.y < m.ciary.at(-1) + 80); // text piesne nad a pod osnovami
  for (const h of H) { h.os = dve && Math.abs(h.y - stredy[1]) < Math.abs(h.y - stredy[0]) ? 1 : 0; const c = m.ciary[h.os]; let q = (h.y - c) / 5 + 0.15; h.q0 = q; // hlavičky sa kreslia o vlások vyššie
    const von = q > 9.4 ? 1 : q < -1.4 ? -1 : 0; if (von) { const o = von > 0 ? c + 40 : c, cc = pomocne(m, h, o, von); h.pom = cc.length; if (cc.length) { const p = cc.at(-1), e = (h.y - p) * von / 5; q = (von > 0 ? 8 : 0) + von * (2 * cc.length + (Math.abs(e) < 0.55 ? 0 : e > 0 ? 1 : -1)); } }
    h.q = Math.round(q); Object.assign(h, vlastnosti(m, h, N.R, N.P));
    h.st = [-1, 1].map((k) => nozicka(m, h.x, h.y, k)).filter(Boolean); h.dlha = Math.max(0, ...h.st.map((k) => k.l)); // dve nezávislé siete: okolie hlavičky a koniec nožičky
    h.zR = h.zast; h.zK = h.st.length ? Math.max(...h.st.map((z) => mocniny(siet(vzorka(m, z.x, z.y, 32, 32), 32, 32, N.K))[1])) : null; h.nozicka = (h.nozicka + (h.dlha >= 20 ? 1 : 0)) / 2 + 0.01; }
  // ďaleko od osnovy bez pomocnej čiary ide o písmeno alebo bodku
  H = H.filter((h) => !((h.q0 > 11 || h.q0 < (h.os ? -3 : -1.6)) && !h.pom)).sort((a, b) => a.x - b.x);
  // trámec medzi koncami dvoch nožičiek znamená osminy; hlavičky na spoločnej nožičke majú rovnakú dĺžku aj bodku
  const lg = (p) => Math.log(Math.min(0.99, Math.max(0.01, p)) / (1 - Math.min(0.99, Math.max(0.01, p))));
  for (const h of H) { let t = 0; for (const s of h.st) for (const o of H) { const e = Math.abs(o.x - h.x); if (o === h || e < 13 || e > 75) continue; for (const z of o.st) if (Math.sign(s.y - h.y) === Math.sign(z.y - o.y) && Math.abs(z.y - s.y) <= Math.abs(z.x - s.x) * 0.6) t = Math.max(t, tram(m, s, z)); } h.tram = t; const u = VAHY[0] + VAHY[1] * lg(h.zR) + (h.zK === null ? VAHY[2] : VAHY[3] * lg(h.zK)) + VAHY[4] * (t > 0.65); h.zast = 1 / (1 + Math.exp(-u)); }
  for (const h of H) { const sp = H.filter((o) => o === h || o.os === h.os && Math.abs(o.x - h.x) < 9 && o.duta > 0.5 === h.duta > 0.5 && o.st.some((a) => h.st.some((b) => Math.abs(a.x - b.x) < 5 && Math.abs(a.y - b.y) < 6))); h.zast2 = sp.reduce((q, o) => q + o.zast, 0) / sp.length; h.bodka2 = Math.max(h.bodka, sp.reduce((q, o) => q + o.bodka, 0) / sp.length); }
  for (const h of H) { h.zast = h.zast2; h.bodka = h.bodka2; }
  const ciary = taktoveCiary(m, H), st = [];
  const skup = (z, d) => { const s = []; for (const h of z) { const p = s.at(-1); if (p && h.x - p.x < d && !p.h.some((o) => Math.abs(o.y - h.y) < 3.5 && Math.abs(o.x - h.x) > 6 && !(o.duta > 0.5 !== h.duta > 0.5))) { p.h.push(h); p.x = p.h.reduce((q, o) => q + o.x, 0) / p.h.length; } else s.push({ x: h.x, h: [h] }); } return s; };
  const po = m.ciary.map((_, os) => skup(H.filter((h) => h.os === os), 12)); st.push(...po[0]);
  if (dve) { const par = []; for (const d of po[1]) for (const u of po[0]) { const e = Math.abs(d.x - u.x); if (e < 15) par.push({ d, u, e }); } par.sort((a, b) => a.e - b.e); const mam = new Map(); for (const p of par) if (!mam.has(p.d) && ![...mam.values()].includes(p.u)) mam.set(p.d, p.u); for (const d of po[1]) { const u = mam.get(d); if (u) u.h.push(...d.h); else st.push(d); } }
  st.sort((a, b) => a.x - b.x);
  const KR = "FCGDAEB", P = "CDEFGAB", zakl = (p) => tonina > 0 && KR.slice(0, tonina).includes(p) ? "#" : tonina < 0 && KR.slice(7 + tonina).includes(p) ? "b" : "", von = []; let stav = {}, ci = 0;
  const pridCiary = (x) => { while (ci < ciary.length && ciary[ci].x < x) { von.push({ ciara: ciary[ci].dvojita ? "doublebarline" : "barline", x: ciary[ci].x / m.k }); stav = {}; ci++; } };
  let recit = 0; for (const s of st) { pridCiary(s.x); const noty = s.h.map((h) => { const vyska = (h.os ? 26 : 38) - h.q, kl = `${h.os}/${vyska}`, z = N.Z ? hladajPosuvku(m, N.Z, h.x - 20, h.x - 8, h.y, 3) : { c: 0, p: 0 }, spolu = z.c ? (z.p + h.posuvka[z.c]) / 2 : 0;
      if (spolu > 0.55) stav[kl] = ["", "#", "b", ""][z.c]; const lift = stav[kl] ?? zakl(P[vyska % 7]), duta = h.duta > 0.5, r = h.recit > 0.5; if (r) recit++;
      const dlzka = r ? (duta ? "0" : "x") : (duta ? (h.nozicka > 0.5 ? "2" : "1") : h.zast > 0.5 ? "8" : "4") + (h.bodka > 0.5 ? "." : ""); return { os: h.os, vyska, lift, dlzka, ...(neistaHlavicka(h, dlzka) && { neiste: true }) }; });
    // v súzvuku s celou notou je dutá hlavička tiež celá: nožičku jej urobí susedná linka alebo pomocná čiara
    if (noty.some((q) => q.dlzka === "1")) for (const q of noty) if (q.dlzka === "2") q.dlzka = "1"; von.push({ x: s.x / m.k, noty }); }
  pridCiary(1e9); return { stlpce: von, kluc: m.ciary.map((_, i) => i ? "F4" : "G2"), tonina, bezNoziciek: recit > 0, rytmus: false };
}
