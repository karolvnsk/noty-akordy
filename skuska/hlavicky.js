// Druhé oko: hlavičky nôt a posuvky nájdené priamo v obraze podľa tvaru a polohy na čiarach.
// Poloha q = počet polmedzier od hornej čiary osnovy (0 = horná čiara, 8 = spodná).
const PRAH = 140;

export function najdiHlavicky(v, odX = 0) {
  const { w, h, d } = v.obraz, s = v.s, von = [], slabe = [], T = Math.max(1, Math.round(s * 0.13));
  const tma = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[y * w + x] < PRAH ? 1 : 0;
  const body = (f) => { const b = []; for (let y = -Math.ceil(s); y <= s; y++) for (let x = -Math.ceil(s * 1.2); x <= s * 1.2; x++) if (f(x / s, y / s)) b.push([x, y]); return b; };
  const el = (a, b, u) => { const c = Math.cos(u), z = Math.sin(u); return (x, y) => ((x * c + y * z) / a) ** 2 + ((-x * z + y * c) / b) ** 2 <= 1; };
  const plna = body(el(0.6, 0.38, -0.45)), dieraC = body(el(0.17, 0.27, 0.35)), dieraP = body(el(0.36, 0.13, -0.6)), bokL = body((x, y) => x < -0.42 && x > -0.8 && Math.abs(y) < 0.2), bokP = body((x, y) => x > 0.42 && x < 0.8 && Math.abs(y) < 0.2), viecka = body((x, y) => Math.abs(x) < 0.32 && Math.abs(y) > 0.33 && Math.abs(y) < 0.47), obrys = body((x, y) => el(0.78, 0.5, -0.45)(x, y) && !el(0.46, 0.24, -0.55)(x, y)), konce = body((x, y) => Math.abs(x) > 1.0 && Math.abs(x) < 1.18 && Math.abs(y) < 0.3);
  v.ciary.forEach((top, os) => {
    const naC = (y) => { const k = (y - top) / s; return k > -0.3 && k < 4.3 && Math.abs(k - Math.round(k)) * s <= T; };
    const podiel = (b, x, y, bezC) => { let n = 0, c = 0; for (const [dx, dy] of b) { if (bezC && naC(y + dy)) continue; c++; n += tma(x + dx, y + dy); } return c ? n / c : bezC ? NaN : 0; };
    const druha = v.ciary[1 - os], qMin = os === 0 ? -5 : Math.max(-7, Math.ceil(-(top - v.ciary[0] - 4 * s) / s * 2) + 1), qMax = os === 0 && druha !== undefined ? Math.min(15, Math.floor((druha - top) / s * 2) - 1) : 13;
    const kand = [];
    for (let q = qMin; q <= qMax; q++) for (let ex = -1; ex <= 1; ex++) { const y = Math.round(top + q * s / 2) + ex; if (y < 0 || y >= h) continue;
      for (let x = Math.round(Math.max(odX, s)); x < w - s; x++) {
        if (!tma(x - Math.round(s * 0.5), y) && !tma(x + Math.round(s * 0.5), y)) continue;
        // mimo osnovy musia byť pomocné čiary
        if (q < -1 || q > 9) { let ok = 1; const r = q < 0 ? [-2, -4, -6].filter((z) => z >= q) : [10, 12, 14].filter((z) => z <= q); for (const z of r) { let a = 0; const yy = Math.round(top + z * s / 2); for (const X of [Math.round(x - s * 0.92), Math.round(x + s * 0.92)]) { let k = 0; for (let e = -2; e <= 2; e++) k |= tma(X, yy + e) | tma(X - 1, yy + e) | tma(X + 1, yy + e); a += k; } if (!a) ok = 0; } if (!ok) continue; }
        const p = podiel(plna, x, y), kr = podiel(konce, x, y, true); if (kr > 0.6) continue; const dc = podiel(dieraC, x, y, true); let typ = null, sk = 0;
        if (p >= 0.88 && (Number.isNaN(dc) || dc > 0.8)) { typ = "plna"; sk = p - Math.abs(ex) * 0.02 - kr * 0.1; }
        else { const bl = podiel(bokL, x, y), bp = podiel(bokP, x, y);
          const vi = podiel(viecka, x, y); if (bl > 0.72 && bp > 0.72 && (Number.isNaN(dc) || dc < 0.45) && vi > 0.55) { typ = "cela"; sk = 0.6 + (bl + bp + vi) / 10 - (dc || 0) * 0.3 - Math.abs(ex) * 0.02; }
          else { const dp = podiel(dieraP, x, y, true), ob = podiel(obrys, x, y); if (ob > 0.8 && dp < 0.45) { typ = "pol"; sk = 0.4 + ob * 0.4 - dp * 0.2 - Math.abs(ex) * 0.02; } } }
        if (typ) kand.push({ x, y, q, os, typ, sk }); else if (p > 0.7 || (podiel(bokL, x, y) > 0.55 && podiel(bokP, x, y) > 0.55 && podiel(viecka, x, y) > 0.4)) slabe.push({ x, y, q, os, typ: p > 0.8 && !(dc < 0.6) ? "plna" : "cela", sk: p * 0.5 - Math.abs(ex) * 0.05, slaba: true }); } }
    kand.sort((a, b) => b.sk - a.sk); const ok = []; for (const k of kand) if (!ok.some((o) => Math.abs(o.x - k.x) < s * 1.05 && Math.abs(o.y - k.y) < s * 0.72)) ok.push(k); von.push(...ok);
  });
  von.sort((a, b) => a.x - b.x || a.y - b.y); return { hl: von, slabe };
}

/** Drobné noty na konci pomlčky v speve žalmu: osamelá plná bodka v osnove. */
export function maleNoty(v, odX, doX, pod = []) { // nad plnou notou druhého hlasu (pod) stačí aj menej zreteľná bodka
  const { w, h, d } = v.obraz, s = v.s, top = v.ciary[0], von = [], T = Math.max(1.3, s * 0.14), tma = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[y * w + x] < PRAH;
  const naC = (y) => { const k = (y - top) / s; return k > -0.3 && k < 4.3 && Math.abs(k - Math.round(k)) * s <= T; };
  const plne = (x0, x1, y0, y1, bezC) => { let n = 0, c = 0; for (let y = Math.round(y0); y <= y1; y++) for (let x = Math.round(x0); x <= x1; x++) { if (bezC && naC(y)) continue; c++; n += tma(x, y); } return c ? n / c : 0; };
  for (let q = -1; q <= 9; q++) for (let x = Math.round(odX); x < doX; x++) { const y = top + q * s / 2, r = s * 0.24, nad = pod.some((h) => Math.abs(h.x - x) < s * 0.5 && h.q - q >= 3 && h.q - q <= 5); if (plne(x - r, x + r, y - r, y + r) < (nad ? 0.8 : 0.93)) continue;
    if (plne(x - s * 0.6, x + s * 0.6, y - s * 0.95, y - s * 0.5, true) > 0.1 || plne(x - s * 0.6, x + s * 0.6, y + s * 0.5, y + s * (nad ? 0.75 : 0.95), true) > (nad ? 0.2 : 0.1) || plne(x + s * 0.62, x + s * 1.2, y - s * 0.5, y + s * 0.5, true) > 0.12) continue;
    const p = von.at(-1), sk = plne(x - s * 0.33, x + s * 0.33, y - s * 0.26, y + s * 0.26); if (p && Math.abs(p.x - x) < s) { if (sk > p.sk0) Object.assign(p, { x, y, q, sk0: sk, nad }); } else von.push({ x, y, os: 0, q, typ: "plna", sk: 0.94, sk0: sk, mala: true, nad }); }
  return von;
}

/** Dve zvislé čiarky krížika vľavo od hlavičky: siahajú vysoko nad ňu aj pod ňu, čiarky recitačnej noty len po jej okraj. */
export function zvislyKrizik(v, hl) {
  const { w, h, d } = v.obraz, s = v.s, plne = []; for (let x = Math.round(hl.x - s * 3); x <= hl.x - s * 1.05; x++) { if (x < 0) continue; let n = 0, m = 0; for (let y = Math.round(hl.y - s * 1.2); y <= hl.y + s * 1.15; y++) if (y >= 0 && y < h) { m++; n += d[y * w + x] < PRAH || (x + 1 < w && d[y * w + x + 1] < PRAH); } if (m && n >= m * 0.88) plne.push(x); }
  const sk = []; for (const x of plne) { const p = sk.at(-1); if (p && x - p.b <= 1) p.b = x; else sk.push({ a: x, b: x }); }
  return sk.some((p) => p.b - p.a > s * 0.45) ? false : sk.some((p, i) => sk.slice(i + 1).some((q) => { const r = (q.a + q.b - p.a - p.b) / 2; return r > s * 0.3 && r < s * 0.95; }));
}
/** Krížik, odrážka alebo béčko tesne vľavo od hlavičky. Vráti "#", "N", "b", null, alebo "?" ak tam niečo je, ale nedá sa určiť. */
export function posuvka(v, hl, vyska = 1.9) {
  const { w, h, d } = v.obraz, s = v.s, tma = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[y * w + x] < PRAH;
  const x0 = Math.round(hl.x - s * 2.9), x1 = Math.round(hl.x - s * 0.95), behy = [];
  for (let x = x0; x <= x1; x++) for (let y = Math.round(hl.y - s * 2.6); y <= hl.y + s * 1.9; y++) if (tma(x, y)) { let k = y, z = 0; while (tma(x, k) || (z++ < 1 && tma(x, k + 1))) k++; const dl = k - y; if (dl >= s * 1.35) { const p = behy.find((b) => x - b.x1 <= 1 && Math.abs(b.y0 - y) < s * 0.5 && Math.abs(b.y1 - k) < s * 0.5); if (p) { p.x1 = x; if (k - y > p.y1 - p.y0) { p.y0 = y; p.y1 = k; } } else behy.push({ x0: x, x1: x, y0: y, y1: k }); } y = k; }
  const c = behy.filter((b) => b.x1 - b.x0 < s * 0.45 && b.y1 - b.y0 < s * 3.25).map((b) => ({ ...b, x: (b.x0 + b.x1) / 2, dl: b.y1 - b.y0 })); const blizko = (y) => Math.abs(y - hl.y) < s * (vyska > 1.9 ? 0.7 : 0.42);
  for (const a of c) for (const b of c) { const r = b.x - a.x; if (r < s * 0.3 || r > s * 0.85) continue; const y = (Math.min(a.y0, b.y0) + Math.max(a.y1, b.y1)) / 2; if (!blizko(y)) continue;
    if (a.y0 < b.y0 - s * 0.35 && a.y1 < b.y1 - s * 0.35) return "N"; if (b.y0 <= a.y0 + s * 0.2 && a.dl > s * vyska && b.dl > s * vyska) return "#"; }
  for (const a of c) { if (a.dl < s * 1.8 || a.dl > s * 3) continue; if (Math.abs(a.y1 - (hl.y + s * 0.5)) > s * 0.45) continue; // bruško béčka je vpravo dole
    let n = 0, m = 0; for (let y = Math.round(a.y1 - s * 0.95); y < a.y1; y++) for (let x = a.x1 + 1; x <= a.x1 + s * 0.75; x++) { m++; n += tma(x, y); } if (n / m > 0.3 && a.x < hl.x - s * 1.1) return "b"; }
  return c.some((a) => blizko((a.y0 + a.y1) / 2)) ? "?" : null;
}
