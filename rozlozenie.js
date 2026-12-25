// Spoločné pre obrazovku aj PDF: rozdelí riadok na slová a úseky, nad každým úsekom môže stáť akord.
export function slova(r) {
  const dlzka = Math.max(r.text.length, ...r.akordy.map((a) => a.poz + 1), 0), text = r.text.padEnd(dlzka), ak = r.akordy.map((a, i) => ({ ...a, i })).sort((x, y) => x.poz - y.poz), von = [];
  for (const m of text.matchAll(/\S+\s*|\s+/g)) {
    const od = m.index, po = od + m[0].length, rezy = [...new Set([od, ...ak.filter((a) => a.poz > od && a.poz < po).map((a) => a.poz)])];
    von.push(rezy.map((x, j) => ({ od: x, text: text.slice(x, rezy[j + 1] ?? po), akord: ak.find((a) => a.poz === x) })));
  }
  return von;
}
