/**
 * Noty a akordy: zber skladieb na Google Drive.
 *
 * Beží v účte toho, kto ho nasadil. Prijme fotku alebo výstup z aplikácie a uloží ho do priečinka
 * „Noty a akordy - zber“, pre každú funkciu zvlášť (Akordy zlepšovanie, Noty zlepšovanie…). Zo zberu nič nečíta späť, neprepisuje a nemaže.
 * Z priečinka „spevnik žalmy“ dáva aplikácii schválené strany, má v ňom samostatné priečinky Žalmy, Aleluja a Sekvencie. Pridať alebo opraviť ich vie len správca
 * s vlastným kľúčom, prístupový kód používateľov na to nestačí.
 * Oprávnenie drive.file znamená, že skript vidí len súbory, ktoré sám vytvoril, nie zvyšok Drive.
 *
 * Prvé spustenie: funkcia „priprava“. V zázname vypíše tajný kľúč a kľúč správcu.
 * Zmena kľúča: funkcia „novyKluc“. Starý kľúč hneď prestane platiť.
 */
const PRIECINOK = 'Noty a akordy - zber';
const SPEVNIK = 'spevnik žalmy';
const DRUHY = ['Žalmy', 'Aleluja', 'Sekvencie', 'Jednotný katolícky spevník', 'Omšové spevy', 'Predohry a dohry']; // priečinky v spevníku
const ZLEPSOVANIE = { akordy: 'Akordy zlepšovanie', noty: 'Noty zlepšovanie', rukopis: 'Noty písané rukou zlepšovanie', zalm: 'Žalmy zlepšovanie' }; // priečinky v zbere
const NAJVIAC_NARAZ = 10;                // žalmov v jednej odpovedi
const NAJVIAC_BAJTOV = 25 * 1024 * 1024; // jeden súbor
const NAJVIAC_ZA_DEN = 600;              // súborov spolu, poistka proti zahlteniu
const TYPY = { jpg: 'image/jpeg', json: 'application/json', pdf: 'application/pdf' };
const JE_PRIECINOK = 'application/vnd.google-apps.folder';

function priprava() {
  const v = PropertiesService.getScriptProperties();
  if (!v.getProperty('koren')) v.setProperty('koren', Drive.Files.create({ name: PRIECINOK, mimeType: JE_PRIECINOK }).id);
  if (!v.getProperty('kluc')) v.setProperty('kluc', vyrobKluc_());
  if (!v.getProperty('spevnik')) v.setProperty('spevnik', Drive.Files.create({ name: SPEVNIK, mimeType: JE_PRIECINOK }).id);
  if (!v.getProperty('spravca')) v.setProperty('spravca', vyrobKluc_());
  console.log('Kľúč: ' + v.getProperty('kluc'));
  console.log('Správca: ' + v.getProperty('spravca'));
}

function novyKluc() {
  PropertiesService.getScriptProperties().setProperty('kluc', vyrobKluc_());
  priprava();
}

function vyrobKluc_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }

function doGet() { return ContentService.createTextOutput('Zber skladieb beží.'); }

function doPost(e) {
  let von;
  try { von = prijmi_(JSON.parse(e.postData.contents)); }
  catch (x) { console.error(x); von = { ok: false, chyba: 'server' }; }
  return ContentService.createTextOutput(JSON.stringify(von)).setMimeType(ContentService.MimeType.JSON);
}

function prijmi_(d) {
  const v = PropertiesService.getScriptProperties(), kluc = v.getProperty('kluc');
  if (d.akcia === 'pridaj-zalm') return pridajZalm_(d, v);
  if (d.akcia === 'zorad-spevnik') return zoradSpevnik_(d, v);
  if (d.akcia === 'zorad-zber') return zoradZber_(d, v);
  if (!kluc || d.kluc !== kluc) return { ok: false, chyba: 'kluc' };
  if (d.akcia === 'skuska') return { ok: true };
  if (d.akcia === 'zalmy') return { ok: true, zalmy: zoznamZalmov_(v).map((z) => z.udaje) };
  if (d.akcia === 'zalm') return dajZalmy_(d, v);

  // názvy skladá aplikácia, tu sa len overí ich tvar
  const pripona = /^[a-z0-9-]{1,60}\.(jpg|json|pdf)$/.exec(d.subor || '');
  if (!pripona || !/^[\p{L}\p{N} _-]{8,90}$/u.test(d.priecinok || '') || typeof d.data !== 'string') return { ok: false, chyba: 'tvar' };
  if (d.data.length * 0.75 > NAJVIAC_BAJTOV) return { ok: false, chyba: 'velke' };

  const zamok = LockService.getScriptLock(); zamok.waitLock(60000);
  try {
    const den = new Date().toISOString().slice(0, 10), p = (v.getProperty('pocet') || '').split(' '), pocet = p[0] === den ? +p[1] : 0;
    if (pocet >= NAJVIAC_ZA_DEN) return { ok: false, chyba: 'limit' };
    const kam = priecinok_(d.priecinok, funkcia_(d.priecinok, v.getProperty('koren')));
    if (najdi_(d.subor, kam)) return { ok: true, uz: true }; // odoslané druhýkrát, napríklad po výpadku spojenia
    Drive.Files.create({ name: d.subor, parents: [kam] }, Utilities.newBlob(Utilities.base64Decode(d.data), TYPY[pripona[1]], d.subor));
    v.setProperty('pocet', den + ' ' + (pocet + 1));
    return { ok: true };
  } finally { zamok.releaseLock(); }
}

/** Schválené žalmy v spevníku. Údaje do zoznamu sú v popise súboru, aby sa súbory nemuseli otvárať. */
function zoznamZalmov_(v, lenKoren) {
  const koren = v.getProperty('spevnik'), von = []; let dalej; if (!koren) return von;
  const kde = [koren].concat(lenKoren ? [] : DRUHY.map((x) => v.getProperty('spevnik ' + x)).filter(Boolean)).map((x) => "'" + x + "' in parents").join(' or ');
  do {
    const r = Drive.Files.list({ q: '(' + kde + ') and trashed = false', pageSize: 500, pageToken: dalej, fields: 'nextPageToken, files(id, description)' });
    for (const f of r.files || []) { try { const u = JSON.parse(f.description); if (u.id) von.push({ subor: f.id, udaje: u }); } catch (x) { /* cudzí súbor */ } }
    dalej = r.nextPageToken;
  } while (dalej);
  return von;
}

/** Vydá len žalmy zo zoznamu, nikdy nie iný súbor. */
function dajZalmy_(d, v) {
  if (!Array.isArray(d.ids) || !d.ids.length || d.ids.length > NAJVIAC_NARAZ) return { ok: false, chyba: 'tvar' };
  const subory = zoznamZalmov_(v).filter((z) => d.ids.includes(z.udaje.id)).map((z) => obsah_(z.subor));
  return subory.length ? { ok: true, subory: subory } : { ok: false, chyba: 'nie je' };
}

/** Google JSON pri čítaní rozoberie a zmení poradie údajov. Žalm je preto v súbore ako jeden text, ten príde presne. */
function obsah_(id) { return Drive.Files.get(id, { alt: 'media' }).text; }

/** Správca pridá schválený žalm alebo nahradí jeho staršiu podobu. */
function pridajZalm_(d, v) {
  const spravca = v.getProperty('spravca');
  if (!spravca || d.spravca !== spravca) return { ok: false, chyba: 'kluc' };
  let s; try { s = JSON.parse(d.data); } catch (x) { return { ok: false, chyba: 'tvar' }; }
  const z = s.druh === 'noty-akordy-spevnik' && s.zalmy && s.zalmy.length === 1 && s.zalmy[0];
  if (!z || !/^[\w-]{1,60}$/.test(z.id) || !z.overene || !z.overene.odtlacok || !/^[\p{L}\p{N} _.,-]{1,90}\.json$/u.test(d.subor || '')) return { ok: false, chyba: 'tvar' };
  const udaje = { id: z.id, nazov: z.nazov, cislo: z.original.cislo, strana: z.zdroj && z.zdroj.strana, odtlacok: z.overene.odtlacok };
  if (z.zaradenie) udaje.zaradenie = z.zaradenie; // druh, obdobia a časti omše, na ktoré sa skladba hodí
  const zamok = LockService.getScriptLock(); zamok.waitLock(60000);
  try {
    const uz = zoznamZalmov_(v).find((x) => x.udaje.id === z.id), blob = Utilities.newBlob(JSON.stringify({ druh: s.druh, text: d.data }), TYPY.json, d.subor), popis = { name: d.subor, description: JSON.stringify(udaje) };
    if (uz) Drive.Files.update(popis, uz.subor, blob); else Drive.Files.create(Object.assign({ parents: [druh_(z.id, v)] }, popis), blob);
    return { ok: true, uz: !!uz };
  } finally { zamok.releaseLock(); }
}

/** Priečinok v spevníku podľa označenia strany, ako v aplikácii. Keď ešte nie je, vytvorí ho. */
function druh_(id, v) {
  const m = /-(aleluja|sekvencia)(?=-|$)/.exec(id), meno = id.startsWith('jks-') ? DRUHY[3] : id.startsWith('spev-') ? DRUHY[4] : id.startsWith('predohra-') ? DRUHY[5] : !m ? DRUHY[0] : m[1] === 'aleluja' ? DRUHY[1] : DRUHY[2];
  if (!v.getProperty('spevnik ' + meno)) v.setProperty('spevnik ' + meno, Drive.Files.create({ name: meno, mimeType: JE_PRIECINOK, parents: [v.getProperty('spevnik')] }).id);
  return v.getProperty('spevnik ' + meno);
}

/** Správca: strany, ktoré ležia priamo v spevníku, presunie do ich priečinkov. Skončí pred časovým limitom Googlu a povie, koľko zostáva. */
function zoradSpevnik_(d, v) {
  const spravca = v.getProperty('spravca');
  if (!spravca || d.spravca !== spravca) return { ok: false, chyba: 'kluc' };
  const zamok = LockService.getScriptLock(); zamok.waitLock(60000);
  try {
    const koren = v.getProperty('spevnik'), L = zoznamZalmov_(v, true), koniec = Date.now() + 200000; let n = 0;
    for (const x of L) { if (Date.now() > koniec) break; Drive.Files.update({}, x.subor, null, { addParents: druh_(x.udaje.id, v), removeParents: koren }); n++; }
    return { ok: true, presunute: n, zostava: L.length - n };
  } finally { zamok.releaseLock(); }
}

/** Priečinok funkcie podľa druhu, ktorý aplikácia píše na koniec názvu, napríklad „2026-12-28 101500 Meno akordy 1a2b3c4d“. Iný názov ostane priamo v zbere. */
function funkcia_(meno, koren) {
  const m = / (akordy|noty|rukopis|zalm|undefined) [\w-]{1,8}$/.exec(meno); // staršia aplikácia pri akordoch písala „undefined“
  return m ? priecinok_(ZLEPSOVANIE[m[1]] || ZLEPSOVANIE.akordy, koren) : koren;
}

/** Správca: skladby, ktoré ležia priamo v zbere, presunie do priečinkov funkcií. */
function zoradZber_(d, v) {
  const spravca = v.getProperty('spravca');
  if (!spravca || d.spravca !== spravca) return { ok: false, chyba: 'kluc' };
  const zamok = LockService.getScriptLock(); zamok.waitLock(60000);
  try {
    const koren = v.getProperty('koren'), koniec = Date.now() + 200000, L = []; let dalej, n = 0;
    for (const k in ZLEPSOVANIE) priecinok_(ZLEPSOVANIE[k], koren);
    do {
      const r = Drive.Files.list({ q: "'" + koren + "' in parents and trashed = false", pageSize: 500, pageToken: dalej, fields: 'nextPageToken, files(id, name)' });
      for (const f of r.files || []) { const kam = funkcia_(f.name, koren); if (kam !== koren) L.push([f.id, kam]); }
      dalej = r.nextPageToken;
    } while (dalej);
    for (const x of L) { if (Date.now() > koniec) break; Drive.Files.update({}, x[0], null, { addParents: x[1], removeParents: koren }); n++; }
    return { ok: true, presunute: n, zostava: L.length - n };
  } finally { zamok.releaseLock(); }
}

function priecinok_(meno, koren) {
  const pamat = CacheService.getScriptCache(), uz = pamat.get('p ' + meno) || najdi_(meno, koren);
  const id = uz || Drive.Files.create({ name: meno, mimeType: JE_PRIECINOK, parents: [koren] }).id;
  pamat.put('p ' + meno, id, 21600);
  return id;
}

function najdi_(meno, kde) {
  const r = Drive.Files.list({ q: "name = '" + meno + "' and '" + kde + "' in parents and trashed = false", pageSize: 1, fields: 'files(id)' });
  return r.files && r.files.length ? r.files[0].id : null;
}
