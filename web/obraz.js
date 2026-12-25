// Úprava fotky pred čítaním textu: odtiene sivej, vyrovnanie tieňov, narovnanie, rozdelenie na stĺpce.
const novePlatno = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

export async function nacitajObrazok(blob) {
  const url = URL.createObjectURL(blob);
  try { const o = new Image(); o.src = url; await o.decode(); return o; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

/** Zmenší obrázok na uloženie a zobrazenie pri kontrole. */
export async function zmensi(blob, max = 1600) {
  const o = await nacitajObrazok(blob), k = Math.min(1, max / Math.max(o.naturalWidth, o.naturalHeight));
  const p = novePlatno(Math.round(o.naturalWidth * k), Math.round(o.naturalHeight * k)), c = p.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, p.width, p.height); c.drawImage(o, 0, 0, p.width, p.height);
  const von = await new Promise((r) => p.toBlob(r, "image/jpeg", 0.8)); p.width = p.height = 0; return von;
}

function siva(platno) {
  const c = platno.getContext("2d", { willReadFrequently: true }), d = c.getImageData(0, 0, platno.width, platno.height), g = new Uint8Array(d.width * d.height);
  for (let i = 0; i < g.length; i++) g[i] = (d.data[i * 4] * 77 + d.data[i * 4 + 1] * 150 + d.data[i * 4 + 2] * 29) >> 8;
  return g;
}

// Papier má byť všade rovnako biely: jas sa delí jasom okolia, čím zmizne tieň ruky či ohyb strany.
function vyrovnajTiene(platno) {
  const w = platno.width, h = platno.height, g = siva(platno), S = 24, bw = Math.ceil(w / S), bh = Math.ceil(h / S), papier = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const v = []; for (let j = y * S; j < Math.min(h, (y + 1) * S); j += 2) for (let i = x * S; i < Math.min(w, (x + 1) * S); i += 2) v.push(g[j * w + i]);
    v.sort((a, b) => a - b); papier[y * bw + x] = v[Math.floor(v.length * 0.85)];
  }
  // najsvetlejšie okolie, aby hrubé písmo nevyzeralo ako tieň, potom vyhladenie
  const okolie = (zdroj, f) => { const von = new Float32Array(bw * bh); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const v = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (y + j >= 0 && y + j < bh && x + i >= 0 && x + i < bw) v.push(zdroj[(y + j) * bw + x + i]); von[y * bw + x] = f(v); } return von; };
  const p = okolie(okolie(papier, (v) => Math.max(...v)), (v) => v.reduce((a, b) => a + b) / v.length);
  const c = platno.getContext("2d"), d = c.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const fy = Math.max(0, Math.min(bh - 1, y / S - 0.5)), y0 = Math.floor(fy), y1 = Math.min(bh - 1, y0 + 1), ay = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.max(0, Math.min(bw - 1, x / S - 0.5)), x0 = Math.floor(fx), x1 = Math.min(bw - 1, x0 + 1), ax = fx - x0;
      const poz = (p[y0 * bw + x0] * (1 - ax) + p[y0 * bw + x1] * ax) * (1 - ay) + (p[y1 * bw + x0] * (1 - ax) + p[y1 * bw + x1] * ax) * ay;
      const v = Math.max(0, Math.min(255, (g[y * w + x] / Math.max(30, poz) - 0.25) / 0.65 * 255)), i = (y * w + x) * 4;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
    }
  }
  c.putImageData(d, 0, 0);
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

/** Vráti pole pripravených plátien, jedno pre každý stĺpec strany. */
export async function pripravStranu(blob) {
  const o = await nacitajObrazok(blob), W = o.naturalWidth, H = o.naturalHeight;
  const k = Math.min(W < 1700 ? 1700 / W : W > 2400 ? 2400 / W : 1, 3400 / H, 3);
  let p = novePlatno(Math.round(W * k), Math.round(H * k)), c = p.getContext("2d", { willReadFrequently: true });
  c.fillStyle = "#fff"; c.fillRect(0, 0, p.width, p.height); c.imageSmoothingQuality = "high"; c.drawImage(o, 0, 0, p.width, p.height);
  vyrovnajTiene(p);
  const u = najdiUhol(p);
  if (Math.abs(u) >= 0.2) { const r = novePlatno(p.width, p.height), rc = r.getContext("2d", { willReadFrequently: true }); rc.fillStyle = "#fff"; rc.fillRect(0, 0, r.width, r.height); rc.translate(r.width / 2, r.height / 2); rc.rotate(-u * Math.PI / 180); rc.drawImage(p, -p.width / 2, -p.height / 2); p.width = 0; p = r; }
  const s = stlpce(p); if (s.length === 1) return [p];
  const von = s.map(([a, b]) => { const q = novePlatno(b - a, p.height); q.getContext("2d", { willReadFrequently: true }).drawImage(p, -a, 0); return q; }); p.width = 0; return von;
}

export function vyrez(platno, x, y, w, h, k = 1, okraj = 20) {
  const q = novePlatno(Math.round(w * k) + 2 * okraj, Math.round(h * k) + 2 * okraj), c = q.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, q.width, q.height); c.imageSmoothingQuality = "high"; c.drawImage(platno, x, y, w, h, okraj, okraj, w * k, h * k); return q;
}
