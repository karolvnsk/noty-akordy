/**
 * Noty a akordy: zber skladieb na Google Drive.
 *
 * Beží v účte toho, kto ho nasadil. Prijme fotku alebo výstup z aplikácie a uloží ho do priečinka
 * „Noty a akordy - zber“. Vie súbory len pridávať: nič nečíta späť, neprepisuje a nemaže.
 * Oprávnenie drive.file znamená, že skript vidí len súbory, ktoré sám vytvoril, nie zvyšok Drive.
 *
 * Prvé spustenie: funkcia „priprava“. V zázname vypíše tajný kľúč.
 * Zmena kľúča: funkcia „novyKluc“. Starý kľúč hneď prestane platiť.
 */
const PRIECINOK = 'Noty a akordy - zber';
const NAJVIAC_BAJTOV = 25 * 1024 * 1024; // jeden súbor
const NAJVIAC_ZA_DEN = 600;              // súborov spolu, poistka proti zahlteniu
const TYPY = { jpg: 'image/jpeg', json: 'application/json', pdf: 'application/pdf' };
const JE_PRIECINOK = 'application/vnd.google-apps.folder';

function priprava() {
  const v = PropertiesService.getScriptProperties();
  if (!v.getProperty('koren')) v.setProperty('koren', Drive.Files.create({ name: PRIECINOK, mimeType: JE_PRIECINOK }).id);
  if (!v.getProperty('kluc')) v.setProperty('kluc', vyrobKluc_());
  console.log('Kľúč: ' + v.getProperty('kluc'));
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
  if (!kluc || d.kluc !== kluc) return { ok: false, chyba: 'kluc' };
  if (d.akcia === 'skuska') return { ok: true };

  // názvy skladá aplikácia, tu sa len overí ich tvar
  const pripona = /^[a-z0-9-]{1,60}\.(jpg|json|pdf)$/.exec(d.subor || '');
  if (!pripona || !/^[\p{L}\p{N} _-]{8,90}$/u.test(d.priecinok || '') || typeof d.data !== 'string') return { ok: false, chyba: 'tvar' };
  if (d.data.length * 0.75 > NAJVIAC_BAJTOV) return { ok: false, chyba: 'velke' };

  const zamok = LockService.getScriptLock(); zamok.waitLock(60000);
  try {
    const den = new Date().toISOString().slice(0, 10), p = (v.getProperty('pocet') || '').split(' '), pocet = p[0] === den ? +p[1] : 0;
    if (pocet >= NAJVIAC_ZA_DEN) return { ok: false, chyba: 'limit' };
    const kam = priecinok_(d.priecinok, v.getProperty('koren'));
    if (najdi_(d.subor, kam)) return { ok: true, uz: true }; // odoslané druhýkrát, napríklad po výpadku spojenia
    Drive.Files.create({ name: d.subor, parents: [kam] }, Utilities.newBlob(Utilities.base64Decode(d.data), TYPY[pripona[1]], d.subor));
    v.setProperty('pocet', den + ' ' + (pocet + 1));
    return { ok: true };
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
