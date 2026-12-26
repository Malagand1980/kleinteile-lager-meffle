/**
 * Kleinteile Lager App Meffle – Server-Teil (Google Apps Script), ab Version 2.0
 * Gehört in die EIGENE Tabelle "Kleinteilelager Meffle", nicht in die Tabelle des Materiallagers:
 * Erweiterungen > Apps Script, diesen Code in Code.gs einfügen (dazu Export.gs),
 * danach Bereitstellen > Bereitstellungen verwalten > Bearbeiten > Neue Version.
 *
 * Aufbau des Kleinteilelagers:
 * - Lagerplätze sind Regalplätze (RK1, RK2 …). Auf einem Platz liegen beliebig viele Artikel gemischt.
 * - Ware liegt in Kartons. Ein voller Karton hat "Stück pro Karton" (beim Artikel eingetragen).
 * - Wird nur ein Teil entnommen, bleibt ein Anbruchkarton mit den restlichen Stück zurück.
 * - Gebucht wird in Kartons, Anbruchkartons oder Stück. Bei Stück rechnet die App selbst,
 *   welche Kartons geöffnet werden (zuerst Anbruchkartons, dann ein voller Karton).
 */

var BLATT = {
  BUCHUNGEN: 'Buchungen',
  LAGERPLAETZE: 'Lagerplätze',
  ARTIKEL: 'Artikel',
  MITARBEITER: 'Mitarbeiter',
  BUERO: 'E-Mail Büro'   // A Name, B E-Mail-Adresse, C Aktiv (leer = ja). Adressen stehen nur hier, nie im App-Code.
};

// Blatt Buchungen, Spalten (1 = A):
// A Zeitpunkt, B Mitarbeiter, C Gerät, D Aktion, E Lagerplatz, F Artikel (Artikelnummer, ohne Nummer die Bezeichnung),
// G Bezeichnung, H Menge, I Einheit (Karton / Anbruchkarton), J Stück je Karton, K Stück (+ Zugang, − Abgang),
// L Storniert von, M Storniert am, N Storno zu Zeile, O Stück der ganzen Buchung (nur erste Zeile),
// P Gehört zu Zeile (weitere Zeilen derselben Buchung), Q Beschreibung (nur erste Zeile)
var SP = { PLATZ: 5, ART: 6, BEZ: 7, MENGE: 8, EINHEIT: 9, JE: 10, STUECK: 11, STORNO_VON: 12, STORNO_AM: 13, STORNO_ZU: 14, GESAMT: 15, GEHOERT_ZU: 16, TEXT: 17 };
var SPALTEN = 17;
var KOPF_BUCHUNGEN = ['Zeitpunkt', 'Mitarbeiter', 'Gerät', 'Aktion', 'Lagerplatz', 'Artikelnummer', 'Bezeichnung', 'Menge', 'Einheit',
  'Stück je Karton', 'Stück', 'Storniert von', 'Storniert am', 'Storno zu Zeile', 'Stück der Buchung', 'Gehört zu Zeile', 'Beschreibung'];

var AKTIONEN = ['Einlagern', 'Auslagern', 'Anfangsbestand'];

/** Liefert die App-Seite aus (nur falls die Seite direkt aus Apps Script geöffnet wird). */
function doGet() {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Kleinteile Lager Meffle')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Daten-Schnittstelle für die installierbare App (GitHub Pages).
 * Die App schickt {fn: 'buchen', args: [...]} als Text und bekommt JSON zurück.
 * Nur die unten erlaubten Funktionen sind aufrufbar.
 */
function apiFunktionen_() {
  return {
    getStammdaten: getStammdaten, login: login, getBestand: getBestand,
    getLetzteBuchungen: getLetzteBuchungen, getVerlaufNamen: getVerlaufNamen, buchen: buchen,
    anlegen: anlegen, artikelSpeichern: artikelSpeichern, stornieren: stornieren, mailBuero: mailBuero
  };
}

function doPost(e) {
  var antwort;
  try {
    var anfrage = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var f = apiFunktionen_();
    var fn = String(anfrage.fn || '');
    if (!Object.prototype.hasOwnProperty.call(f, fn)) throw new Error('Diese App-Version ist veraltet. Bitte die App schließen und neu öffnen.');
    var args = Array.isArray(anfrage.args) ? anfrage.args : [];
    antwort = { ok: true, data: f[fn].apply(null, args) };
  } catch (err) {
    antwort = { ok: false, error: (err && err.message) || String(err) };
  }
  return ContentService.createTextOutput(JSON.stringify(antwort))
    .setMimeType(ContentService.MimeType.JSON);
}

// ---------- Hilfsfunktionen ----------

function blatt_(name) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) throw new Error('Blatt "' + name + '" fehlt in der Tabelle.');
  return sh;
}

/** Liest ein Blatt ab Zeile 2 als Liste von Zeilen (nur die ersten n Spalten, als angezeigter Text). */
function zeilen_(name, n) {
  var sh = blatt_(name);
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, n).getDisplayValues()
    .filter(function (r) { return String(r[0]).trim() !== '' || String(r[1]).trim() !== ''; });
}

function istJa_(v) {
  return String(v).trim().toLowerCase() === 'ja';
}

/** Ganze Zahl lesen, auch mit Tausenderpunkt ("1.500"). Keine Zahl = 0. */
function zahl_(v) {
  var t = String(v == null ? '' : v).trim().replace(/\./g, '').replace(',', '.');
  return Number(t) || 0;
}

/** Ganze Zahl prüfen: 1 bis max (oder 0 bis max mit null0). */
function ganz_(v, was, max, null0) {
  var n = Number(v);
  if (!(Math.floor(n) === n && n >= (null0 ? 0 : 1) && n <= max)) {
    throw new Error('Bitte bei ' + was + ' eine ganze Zahl ' + (null0 ? 'ab 0' : 'ab 1') + ' eingeben.');
  }
  return n;
}

function tausend_(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
function stueckText_(n) { return tausend_(n) + ' Stück'; }
function kartonText_(n) { return n + (Math.abs(n) === 1 ? ' Karton' : ' Kartons'); }
function anbruchText_(n) { return n + (Math.abs(n) === 1 ? ' Anbruchkarton' : ' Anbruchkartons'); }

// Rechte im Blatt Mitarbeiter: Überschrift der Spalte -> Feld in der App.
// Gelesen wird nach der Überschrift, die Reihenfolge der Spalten ist egal.
// Fehlt eine Überschrift oder steht sie doppelt da, hat niemand dieses Recht.
var RECHTE = {
  'Darf Anfangsbestand': 'darfAnfangsbestand',
  'Darf Lagerort': 'darfStammdaten',
  'Darf Einlagern': 'darfEinlagern',
  'Darf Auslagern': 'darfAuslagern',
  'Darf Artikel': 'darfArtikel',
  'Admin': 'admin'
};

/**
 * Blatt Mitarbeiter: Überschriften und Zeilen, in einem Zug gelesen, damit beides zusammenpasst.
 * Fest sind nur A Name und B PIN, alles andere wird nach der Überschrift gesucht.
 */
function mitarbeiterBlatt_() {
  var sh = blatt_(BLATT.MITARBEITER);
  var werte = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues();
  var kopf = werte[0].map(function (k) { return String(k).trim().toLowerCase(); });
  /** Spalte zu einer Überschrift, -1 wenn sie fehlt oder doppelt dasteht. */
  function spalte(titel) {
    var sp = kopf.indexOf(titel.toLowerCase());
    return kopf.lastIndexOf(titel.toLowerCase()) === sp ? sp : -1;
  }
  var aktiv = spalte('Aktiv');
  if (aktiv < 0) throw new Error('Im Blatt Mitarbeiter muss die Überschrift „Aktiv“ genau einmal stehen.');
  return {
    spalte: spalte,
    aktive: werte.slice(1).filter(function (r) { return r[0].trim() && istJa_(r[aktiv]); })
  };
}

/** Prüft Name, PIN und Aktiv und liefert die Rechte. */
function mitarbeiterPruefen_(name, pin) {
  var blatt = mitarbeiterBlatt_();
  var r = blatt.aktive.filter(function (z) { return z[0].trim() === String(name).trim(); })[0];
  if (!r || r[1].trim() !== String(pin).trim()) throw new Error('Name oder PIN ist falsch.');
  var ma = { name: r[0].trim() };
  Object.keys(RECHTE).forEach(function (titel) {
    var sp = blatt.spalte(titel);
    ma[RECHTE[titel]] = sp >= 0 && istJa_(r[sp]);
  });
  return ma;
}

// ---------- Stammdaten ----------

/** Blatt Lagerplätze: A Lagerplatz, B Beschreibung, C Aktiv. */
function plaetze_() {
  return zeilen_(BLATT.LAGERPLAETZE, 3)
    .filter(function (r) { return r[0].trim() && istJa_(r[2]); })
    .map(function (r) { return { code: r[0].trim(), name: r[1].trim() }; });
}

/**
 * Blatt Artikel: A Artikelnummer, B Bezeichnung, C Stück pro Karton, D Mindestbestand (Stück), E Aktiv,
 * F Bestand gesamt (Formel), G Hinweis (Formel).
 * Schlüssel (nr) ist die Artikelnummer, ohne Nummer die Bezeichnung. Unter diesem Schlüssel stehen die Buchungen.
 */
function artikelAlle_() {
  return zeilen_(BLATT.ARTIKEL, 5).map(function (r, i) {
    var nummer = r[0].trim(), bez = r[1].trim();
    return {
      zeile: i + 2, nr: nummer || bez, nummer: nummer, bez: bez,
      name: bez ? bez + (nummer ? ' · ' + nummer : '') : nummer,
      pro: zahl_(r[2]), min: r[3].trim() === '' ? null : zahl_(r[3]), aktiv: istJa_(r[4])
    };
  }).filter(function (a) { return a.nr; });
}

function getStammdaten() {
  var artikel = artikelAlle_().filter(function (a) { return a.aktiv; }).map(function (a) {
    return { nr: a.nr, nummer: a.nummer, bez: a.bez, name: a.name, pro: a.pro, min: a.min };
  });
  var mitarbeiter = mitarbeiterBlatt_().aktive.map(function (r) { return r[0].trim(); });
  // Vom Büro nur die Namen, die Adressen bleiben in der Tabelle
  return { plaetze: plaetze_(), artikel: artikel, mitarbeiter: mitarbeiter, buero: bueroListe_().map(function (b) { return b.name; }) };
}

/** Blatt „E-Mail Büro“: A Name, B E-Mail-Adresse, C Aktiv (leer zählt als ja). Fehlt das Blatt, gibt es keine Empfänger. */
function bueroListe_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BLATT.BUERO);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 3).getDisplayValues()
    .filter(function (r) { return r[0].trim() && r[1].trim() && (r[2].trim() === '' || istJa_(r[2])); })
    .map(function (r) { return { name: r[0].trim(), mail: r[1].trim() }; });
}

function login(name, pin) {
  return mitarbeiterPruefen_(name, pin);
}

// ---------- Bestand ----------

/** Alle Buchungszeilen mit Zeilennummer (ab Zeile 2), Werte wie in der Tabelle. */
function buchungen_() {
  var sh = blatt_(BLATT.BUCHUNGEN);
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, SPALTEN).getValues().map(function (r, i) { r.zeile = i + 2; return r; })
    .filter(function (r) { return String(r[3]).trim() !== ''; });
}

/** Wirkung einer Zeile auf den Bestand: Auslagern zieht ab, alles andere (Einlagern, Anfangsbestand, Storno) zählt mit Vorzeichen. */
function wirkung_(aktion, menge) {
  return aktion === 'Auslagern' ? -Number(menge) : Number(menge);
}

/**
 * Bestand als Zähler: Schlüssel "Platz|Artikel|Einheit|Stück je Karton" -> Anzahl Kartons.
 * Einheit "Karton" = voller Karton, "Anbruchkarton" = angebrochen.
 */
function bestandMap_(zeilen) {
  var map = {};
  (zeilen || buchungen_()).forEach(function (r) {
    var k = String(r[SP.PLATZ - 1]).trim() + '|' + String(r[SP.ART - 1]).trim() + '|' + String(r[SP.EINHEIT - 1]).trim() + '|' + Number(r[SP.JE - 1]);
    map[k] = (map[k] || 0) + wirkung_(String(r[3]), r[SP.MENGE - 1]);
  });
  return map;
}

/** Was von einem Artikel auf einem Platz liegt: { Karton: {je: n}, Anbruchkarton: {je: n} }. */
function standVon_(map, platz, art) {
  var s = { Karton: {}, Anbruchkarton: {} };
  Object.keys(map).forEach(function (k) {
    var t = k.split('|');
    if (t[0] !== platz || t[1] !== art || map[k] <= 0 || !s[t[2]]) return;
    s[t[2]][t[3]] = map[k];
  });
  return s;
}

/** Stück auf dem Platz zusammen. */
function standStueck_(s) {
  var n = 0;
  ['Karton', 'Anbruchkarton'].forEach(function (e) { Object.keys(s[e]).forEach(function (je) { n += Number(je) * s[e][je]; }); });
  return n;
}

/**
 * Aktueller Bestand, sortiert nach Lagerplatz.
 * Jeder Eintrag: { platz, nr, name, kartons: [{ je, n }], anbruch: [Stück, Stück …], stueck }
 */
function getBestand() {
  var zeilen = buchungen_();
  var map = bestandMap_(zeilen);
  var artikel = {};
  artikelAlle_().forEach(function (a) { artikel[a.nr] = a; });
  var bez = {};
  zeilen.forEach(function (r) { bez[String(r[SP.ART - 1]).trim()] = String(r[SP.BEZ - 1]).trim(); });
  var liste = {};
  Object.keys(map).forEach(function (k) {
    if (map[k] <= 0) return;
    var t = k.split('|'), id = t[0] + '|' + t[1], je = Number(t[3]);
    var a = artikel[t[1]];
    var e = liste[id] || (liste[id] = { platz: t[0], nr: t[1], name: a ? a.name : (bez[t[1]] || t[1]), kartons: [], anbruch: [], stueck: 0 });
    if (t[2] === 'Anbruchkarton') { for (var i = 0; i < map[k]; i++) e.anbruch.push(je); }
    else e.kartons.push({ je: je, n: map[k] });
    e.stueck += je * map[k];
  });
  return Object.keys(liste).map(function (id) {
    liste[id].anbruch.sort(function (x, y) { return y - x; });
    liste[id].kartons.sort(function (x, y) { return y.je - x.je; });
    return liste[id];
  }).sort(function (a, b) { return a.platz.localeCompare(b.platz, 'de', { numeric: true }) || a.name.localeCompare(b.name, 'de', { numeric: true }); });
}

// ---------- Buchung planen (ohne Tabelle, damit es auch in der Demo gleich rechnet) ----------

/**
 * Rechnet aus, welche Zeilen eine Buchung braucht.
 * stand = standVon_(…), pro = Stück pro Karton beim Artikel.
 * d.modus: 'karton' (volle Kartons), 'anbruch' (Anbruchkarton mit d.je Stück), 'stueck' (nur beim Auslagern)
 * d.menge: Anzahl Kartons bzw. Stück, beim Anfangsbestand d.kartons und d.anbruch (Stück im Anbruchkarton, 0 = keiner)
 * Ergebnis: { zeilen: [{ einheit, je, menge }], stueck: Stück der Buchung, text }
 * menge in der Schreibweise der Aktion: beim Auslagern positiv = raus, negativ = zurück (z. B. der Rest eines geöffneten Kartons).
 */
function planBuchung_(aktion, d, stand, pro, artName, platz) {
  var zeilen = [];
  function zeile(einheit, je, menge) { if (menge) zeilen.push({ einheit: einheit, je: Number(je), menge: menge }); }
  if (!(pro >= 1)) throw new Error('Beim Artikel fehlt noch „Stück pro Karton / Verpackungseinheit“. Bitte unter „Artikel“ eintragen.');

  if (aktion === 'Anfangsbestand') {
    // In Stück angegeben: volle Kartons plus ein Anbruchkarton mit dem Rest
    if (d.modus === 'stueck') { var ges = ganz_(d.menge, 'Stück', 9999999, true); d = { kartons: Math.floor(ges / pro), anbruch: ges % pro }; }
    else if (d.modus === 'karton') d = { kartons: d.menge, anbruch: 0 };
    var nk = ganz_(d.kartons, 'Kartons', 9999, true), an = ganz_(d.anbruch || 0, 'Stück im Anbruchkarton', 999999, true);
    if (an >= pro) throw new Error('Im Anbruchkarton müssen weniger als ' + stueckText_(pro) + ' sein, sonst ist es ein voller Karton.');
    var ziel = { Karton: {}, Anbruchkarton: {} };
    if (nk) ziel.Karton[pro] = nk;
    if (an) ziel.Anbruchkarton[an] = 1;
    ['Karton', 'Anbruchkarton'].forEach(function (e) {
      var alle = {};
      Object.keys(stand[e]).concat(Object.keys(ziel[e])).forEach(function (je) { alle[je] = true; });
      Object.keys(alle).forEach(function (je) { zeile(e, je, (ziel[e][je] || 0) - (stand[e][je] || 0)); });
    });
    if (!zeilen.length) throw new Error('Auf ' + platz + ' ist genau dieser Bestand schon eingetragen.');
    var neu = nk * pro + an;
    var teile = [];
    if (nk) teile.push(kartonText_(nk) + ' à ' + stueckText_(pro));
    if (an) teile.push('1 Anbruchkarton mit ' + stueckText_(an));
    return { zeilen: zeilen, stueck: neu, text: 'Bestand gesetzt: ' + (teile.join(' + ') || 'leer') + (teile.length ? ' (' + stueckText_(neu) + ')' : '') };
  }

  if (aktion === 'Einlagern') {
    if (d.modus === 'stueck') {
      // Lose Stück: so viele volle Kartons wie möglich, der Rest als ein Anbruchkarton
      var xs = ganz_(d.menge, 'Stück', 9999999), ks = Math.floor(xs / pro), rs = xs % pro;
      // d.zu: der Rest kommt zu einem Anbruchkarton mit d.zu Stück, der schon auf dem Platz liegt
      var zu = rs && d.zu ? Number(d.zu) : 0;
      if (zu) {
        if (!stand.Anbruchkarton[zu]) throw new Error('Auf ' + platz + ' liegt kein Anbruchkarton mit ' + stueckText_(zu) + ' mehr.');
        var sum = zu + rs, voll2 = sum >= pro, rest2 = voll2 ? sum - pro : sum;
        zeile('Karton', pro, ks + (voll2 ? 1 : 0));
        zeile('Anbruchkarton', zu, -1);
        zeile('Anbruchkarton', rest2, rest2 ? 1 : 0);
        var tz = [];
        if (ks) tz.push(kartonText_(ks) + ' à ' + stueckText_(pro));
        tz.push(voll2 ? 'Anbruchkarton mit ' + stueckText_(zu) + ' aufgefüllt zu 1 vollen Karton' + (rest2 ? ', ' + stueckText_(rest2) + ' als neuer Anbruchkarton' : '')
          : stueckText_(rs) + ' zum Anbruchkarton mit ' + stueckText_(zu) + ' dazugelegt, jetzt ' + stueckText_(sum));
        return { zeilen: zeilen, stueck: xs, text: stueckText_(xs) + ' (' + tz.join(' + ') + ')' };
      }
      zeile('Karton', pro, ks);
      zeile('Anbruchkarton', rs, rs ? 1 : 0);
      var tt = [];
      if (ks) tt.push(kartonText_(ks) + ' à ' + stueckText_(pro));
      if (rs) tt.push('1 Anbruchkarton mit ' + stueckText_(rs));
      return { zeilen: zeilen, stueck: xs, text: stueckText_(xs) + (ks ? ' (' + tt.join(' + ') + ')' : ' (Anbruchkarton)') };
    }
    if (d.modus === 'anbruch') {
      var x = ganz_(d.je, 'Stück im Anbruchkarton', 999999);
      var n1 = ganz_(d.menge || 1, 'Anbruchkartons', 999);
      if (x > pro) throw new Error('Ein Karton hat höchstens ' + stueckText_(pro) + '.');
      if (x === pro) { zeile('Karton', pro, n1); return { zeilen: zeilen, stueck: n1 * pro, text: kartonText_(n1) + ' à ' + stueckText_(pro) + ' (' + stueckText_(n1 * pro) + ')' }; }
      zeile('Anbruchkarton', x, n1);
      return { zeilen: zeilen, stueck: n1 * x, text: anbruchText_(n1) + ' mit ' + stueckText_(x) + (n1 > 1 ? ' (' + stueckText_(n1 * x) + ')' : '') };
    }
    var n = ganz_(d.menge, 'Kartons', 9999);
    zeile('Karton', pro, n);
    return { zeilen: zeilen, stueck: n * pro, text: kartonText_(n) + ' à ' + stueckText_(pro) + ' (' + stueckText_(n * pro) + ')' };
  }

  if (aktion !== 'Auslagern') throw new Error('Unbekannte Aktion.');
  var da = standStueck_(stand);
  if (!da) throw new Error(artName + ' liegt nicht auf ' + platz + '.');

  if (d.modus === 'karton') {
    var m = ganz_(d.menge, 'Kartons', 9999);
    // Volle Kartons: zuerst die mit der aktuellen Stückzahl, dann die übrigen (größte zuerst)
    var sorten = Object.keys(stand.Karton).map(Number).sort(function (a, b) { return (b === pro) - (a === pro) || b - a; });
    var voll = sorten.reduce(function (s, je) { return s + stand.Karton[je]; }, 0);
    if (m > voll) throw new Error('Auf ' + platz + ' ' + (voll === 1 ? 'liegt nur 1 voller Karton' : 'liegen nur ' + voll + ' volle Kartons') + ' ' + artName + '.' + (voll ? '' : ' Bitte „Stück“ wählen.'));
    var rest = m, summe = 0;
    sorten.forEach(function (je) { var t = Math.min(rest, stand.Karton[je]); zeile('Karton', je, t); rest -= t; summe += t * je; });
    return { zeilen: zeilen, stueck: summe, text: kartonText_(m) + ' (' + stueckText_(summe) + ')' };
  }

  if (d.modus === 'anbruch') {
    var je1 = Number(d.je), na = ganz_(d.menge || 1, 'Anbruchkartons', 999);
    var hat = stand.Anbruchkarton[je1] || 0;
    if (na > hat) throw new Error('Auf ' + platz + ' ' + (hat ? 'liegen nur ' + anbruchText_(hat) : 'liegt kein Anbruchkarton') + ' mit ' + stueckText_(je1) + '.');
    zeile('Anbruchkarton', je1, na);
    return { zeilen: zeilen, stueck: na * je1, text: anbruchText_(na) + ' mit ' + stueckText_(je1) + (na > 1 ? ' (' + stueckText_(na * je1) + ')' : '') };
  }

  // Stück: genau passender Anbruchkarton, sonst zuerst die kleinsten Anbruchkartons leeren, dann volle Kartons öffnen
  var x2 = ganz_(d.menge, 'Stück', 999999);
  if (x2 > da) throw new Error('Auf ' + platz + ' liegen nur ' + stueckText_(da) + ' ' + artName + '.');
  if (stand.Anbruchkarton[x2]) {
    zeile('Anbruchkarton', x2, 1);
    return { zeilen: zeilen, stueck: x2, text: stueckText_(x2) + ' (ganzer Anbruchkarton)' };
  }
  var offen = x2, info = [];
  var anbr = [];
  Object.keys(stand.Anbruchkarton).map(Number).sort(function (a, b) { return a - b; })
    .forEach(function (je) { for (var i = 0; i < stand.Anbruchkarton[je]; i++) anbr.push(je); });
  var aus = {}, zurueck = {};
  function plus(o, je, n) { o[je] = (o[je] || 0) + n; }
  anbr.forEach(function (je) {
    if (!offen) return;
    plus(aus, 'Anbruchkarton|' + je, 1);
    if (je <= offen) { offen -= je; info.push('Anbruchkarton mit ' + stueckText_(je) + ' geleert'); }
    else { plus(zurueck, je - offen, 1); info.push('aus Anbruchkarton ' + stueckText_(offen) + ' entnommen'); offen = 0; }
  });
  var volle = Object.keys(stand.Karton).map(Number).sort(function (a, b) { return (b === pro) - (a === pro) || b - a; });
  volle.forEach(function (je) {
    var hier = stand.Karton[je];
    while (offen && hier) {
      hier--;
      plus(aus, 'Karton|' + je, 1);
      if (je <= offen) { offen -= je; info.push('1 voller Karton'); }
      else { plus(zurueck, je - offen, 1); info.push('1 Karton geöffnet'); offen = 0; }
    }
  });
  Object.keys(aus).forEach(function (k) { var t = k.split('|'); zeile(t[0], t[1], aus[k]); });
  // Was nach dem Öffnen im Karton bleibt, kommt als Anbruchkarton zurück (Zeile mit Menge −1)
  Object.keys(zurueck).forEach(function (je) { zeile('Anbruchkarton', je, -zurueck[je]); });
  var rueck = Object.keys(zurueck).map(function (je) { return 'Anbruchkarton mit ' + stueckText_(Number(je)) + ' bleibt liegen'; });
  // "1 voller Karton" mehrfach zusammenfassen
  var vollN = info.filter(function (t) { return t === '1 voller Karton'; }).length;
  info = info.filter(function (t) { return t !== '1 voller Karton'; });
  if (vollN) info.unshift(kartonText_(vollN) + ' ganz');
  return { zeilen: zeilen, stueck: x2, text: stueckText_(x2) + ' (' + info.concat(rueck).join(', ') + ')' };
}

// ---------- Buchen ----------

/**
 * daten: { name, pin, geraet, aktion, platz, artikel (Schlüssel), modus, menge, je, kartons, anbruch }
 */
function buchen(daten) {
  var ma = mitarbeiterPruefen_(daten.name, daten.pin);
  var aktion = String(daten.aktion);
  if (AKTIONEN.indexOf(aktion) < 0) throw new Error('Unbekannte Aktion.');
  if (aktion === 'Einlagern' && !ma.darfEinlagern) throw new Error('Du darfst nicht einlagern.');
  if (aktion === 'Auslagern' && !ma.darfAuslagern) throw new Error('Du darfst nicht auslagern.');
  if (aktion === 'Anfangsbestand' && !ma.darfAnfangsbestand) throw new Error('Du darfst keinen Anfangsbestand erfassen.');
  var platz = String(daten.platz || '').trim(), artNr = String(daten.artikel || '').trim();
  if (!plaetze_().some(function (p) { return p.code === platz; })) throw new Error('Lagerplatz ' + platz + ' gibt es nicht oder ist nicht aktiv.');
  var art = artikelAlle_().filter(function (a) { return a.nr === artNr && a.aktiv; })[0];
  if (!art) throw new Error('Artikel nicht gefunden oder nicht aktiv.');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var stand = standVon_(bestandMap_(), platz, art.nr);
    var plan = planBuchung_(aktion, daten, stand, art.pro, art.name, platz);
    gruppeSchreiben_(ma, daten.geraet, aktion, platz, art, plan.zeilen, plan.stueck, plan.text);
    var wort = { Einlagern: 'Eingelagert', Auslagern: 'Ausgelagert', Anfangsbestand: 'Anfangsbestand' }[aktion];
    return { ok: true, text: wort + ': ' + art.name + ' auf ' + platz + ', ' + plan.text };
  } finally {
    lock.releaseLock();
  }
}

/** Schreibt die Zeilen einer Buchung untereinander. Die erste trägt Stück und Beschreibung, die weiteren verweisen auf sie. */
function gruppeSchreiben_(ma, geraet, aktion, platz, art, zeilen, stueck, text, stornoZu) {
  var sh = blatt_(BLATT.BUCHUNGEN);
  var erste = sh.getLastRow() + 1, zeit = new Date();
  sh.getRange(erste, SP.PLATZ, zeilen.length, 2).setNumberFormat('@');   // Platz und Artikelnummer als Text
  sh.getRange(erste, 1, zeilen.length, SPALTEN).setValues(zeilen.map(function (z, i) {
    return [zeit, ma.name, String(geraet || '').slice(0, 40), aktion, platz, art.nr, art.bez || art.name, z.menge, z.einheit, z.je,
      wirkung_(aktion, z.menge) * z.je, '', '', stornoZu ? stornoZu[i] : '', i ? '' : stueck, i ? erste : '', i ? '' : text];
  }));
  SpreadsheetApp.flush();
  return erste;
}

// ---------- Verlauf ----------

/** Wer im Verlauf vorkommt (Auswahl für den Filter), alphabetisch. */
function getVerlaufNamen() {
  var da = {};
  zeilen_(BLATT.BUCHUNGEN, 2).forEach(function (r) { var n = String(r[1]).trim(); if (n) da[n] = true; });
  return Object.keys(da).sort(function (a, b) { return a.localeCompare(b, 'de'); });
}

/** Die letzten Buchungen (neueste zuerst), je Buchung eine Zeile. wer = nur dieser Mitarbeiter, leer = alle. */
function getLetzteBuchungen(anzahl, wer) {
  var sh = blatt_(BLATT.BUCHUNGEN);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var gesucht = Math.max(Number(anzahl) || 20, 1);
  var n = wer ? last - 1 : Math.min(last - 1, gesucht * 6);   // eine Buchung kann mehrere Zeilen haben
  var start = last - n + 1;
  var werte = sh.getRange(start, 1, n, SPALTEN).getDisplayValues();
  var out = [];
  for (var i = werte.length - 1; i >= 0 && out.length < gesucht; i--) {
    var r = werte[i];
    if (!String(r[3]).trim() || String(r[SP.GEHOERT_ZU - 1]).trim() !== '') continue;
    if (wer && String(r[1]).trim() !== wer) continue;
    out.push({
      zeile: start + i, zeit: r[0], wer: r[1], aktion: r[3], platz: r[SP.PLATZ - 1], nr: r[SP.ART - 1], bez: r[SP.BEZ - 1],
      text: r[SP.TEXT - 1] || (r[SP.MENGE - 1] + ' ' + r[SP.EINHEIT - 1]),
      stornoVon: r[SP.STORNO_VON - 1], stornoAm: r[SP.STORNO_AM - 1], stornoZu: r[SP.STORNO_ZU - 1]
    });
  }
  return out;
}

// ---------- Storno ----------

/** Nimmt eine ganze Buchung (alle ihre Zeilen) zurück. Eigene Buchungen darf jeder, fremde nur der Admin. */
function stornieren(daten) {
  var ma = mitarbeiterPruefen_(daten.name, daten.pin);
  var zeile = Number(daten.zeile);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var alle = buchungen_();
    var erste = alle.filter(function (r) { return r.zeile === zeile; })[0];
    if (!erste) throw new Error('Buchung nicht gefunden.');
    var aktion = String(erste[3]);
    if (aktion === 'Storno') throw new Error('Ein Storno kann nicht storniert werden.');
    if (String(erste[SP.STORNO_VON - 1]).trim()) throw new Error('Diese Buchung ist schon storniert.');
    if (String(erste[SP.GEHOERT_ZU - 1]) !== '') throw new Error('Diese Zeile gehört zu einer anderen Buchung. Bitte die ganze Buchung stornieren.');
    if (String(erste[1]).trim() !== ma.name && !ma.admin) throw new Error('Fremde Buchungen darf nur der Admin stornieren.');
    var gruppe = alle.filter(function (r) { return r.zeile === zeile || Number(r[SP.GEHOERT_ZU - 1]) === zeile; });
    var platz = String(erste[SP.PLATZ - 1]).trim(), artNr = String(erste[SP.ART - 1]).trim();
    // Reicht der Bestand, um alles zurückzunehmen?
    var map = bestandMap_(alle);
    var gegen = gruppe.map(function (r) {
      return { einheit: String(r[SP.EINHEIT - 1]), je: Number(r[SP.JE - 1]), menge: -wirkung_(aktion, r[SP.MENGE - 1]) };
    });
    var nach = {};
    gegen.forEach(function (g) { var k = platz + '|' + artNr + '|' + g.einheit + '|' + g.je; nach[k] = (nach[k] === undefined ? (map[k] || 0) : nach[k]) + g.menge; });
    Object.keys(nach).forEach(function (k) {
      if (nach[k] < 0) throw new Error('Storno nicht möglich: Die Kartons dieser Buchung sind auf ' + platz + ' nicht mehr alle da (inzwischen ausgelagert).');
    });
    var art = { nr: artNr, bez: String(erste[SP.BEZ - 1]) };
    var text = 'Storno: ' + aktion + ' ' + String(erste[SP.TEXT - 1]);
    gruppeSchreiben_(ma, daten.geraet, 'Storno', platz, art, gegen, erste[SP.GESAMT - 1], text, gruppe.map(function (r) { return r.zeile; }));
    var sh = blatt_(BLATT.BUCHUNGEN), jetzt = new Date();
    gruppe.forEach(function (r) { sh.getRange(r.zeile, SP.STORNO_VON, 1, 2).setValues([[ma.name, jetzt]]); });
    SpreadsheetApp.flush();
    return { ok: true, text: 'Storniert: ' + aktion + ' ' + art.bez + ' auf ' + platz };
  } finally {
    lock.releaseLock();
  }
}

// ---------- Lagerplatz anlegen und ändern ----------

/** daten: { name, pin, alt (bisheriger Code, leer = neu), code, bezeichnung } */
function anlegen(daten) {
  var ma = mitarbeiterPruefen_(daten.name, daten.pin);
  if (daten.typ !== 'Lagerplatz') throw new Error('Diese App-Version ist veraltet. Bitte die App schließen und neu öffnen.');
  if (!ma.darfStammdaten) throw new Error('Du darfst keine Lagerplätze anlegen oder ändern.');
  var alt = String(daten.alt || '').trim();
  var code = String(daten.code || '').trim() || alt;
  var bez = String(daten.bezeichnung || '').trim();
  if (!code) throw new Error('Bitte einen Lagerplatz eingeben.');
  if (code.length > 80 || bez.length > 80) throw new Error('Eingabe ist zu lang.');
  if (code.indexOf('|') >= 0) throw new Error('Das Zeichen | ist im Namen nicht erlaubt.');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = blatt_(BLATT.LAGERPLAETZE);
    var row = zeileVon_(BLATT.LAGERPLAETZE, 1, code);
    if (alt) {
      var altRow = zeileVon_(BLATT.LAGERPLAETZE, 1, alt);
      if (!altRow) throw new Error('Lagerplatz ' + alt + ' nicht gefunden.');
      if (row && row !== altRow) throw new Error('Lagerplatz ' + code + ' gibt es schon.');
      if (code !== alt) {
        umbenennen_(SP.PLATZ, alt, code);
        sh.getRange(altRow, 1).setNumberFormat('@').setValue(code);
      }
      sh.getRange(altRow, 2).setValue(bez);
    } else {
      if (row) throw new Error('Lagerplatz ' + code + ' gibt es schon.');
      row = sh.getLastRow() + 1;
      sh.getRange(row, 1).setNumberFormat('@');
      sh.getRange(row, 1, 1, 3).setValues([[code, bez, 'ja']]);
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  if (alt && code !== alt) return { ok: true, text: 'Lagerplatz ' + alt + ' heißt jetzt ' + code + (bez ? ' (' + bez + ')' : '') };
  return { ok: true, text: 'Lagerplatz ' + code + (bez ? ' (' + bez + ')' : '') + (alt ? ' geändert' : ' angelegt') };
}

/** Schreibt in allen Buchungen in Spalte sp den Wert alt auf neu um. Nur innerhalb der Sperre aufrufen. */
function umbenennen_(sp, alt, neu) {
  var sh = blatt_(BLATT.BUCHUNGEN);
  var last = sh.getLastRow();
  if (last < 2) return;
  var zellen = [], buchstabe = String.fromCharCode(64 + sp);
  sh.getRange(2, sp, last - 1, 1).getDisplayValues().forEach(function (r, i) {
    var p = r[0].trim();
    // Buchungen eines früher gelöschten Eintrags würden sich sonst untrennbar mit diesem mischen
    if (p !== alt && p.toLowerCase() === neu.toLowerCase()) throw new Error('Der Name ' + neu + ' kommt schon in alten Buchungen vor. Bitte einen anderen nehmen.');
    if (p === alt) zellen.push(buchstabe + (i + 2));
  });
  if (zellen.length) sh.getRangeList(zellen).setNumberFormat('@').setValue(neu);
}

/** Zeilennummer eines Eintrags in Spalte sp (Groß/Klein egal), 0 = nicht vorhanden. */
function zeileVon_(blattName, sp, wert) {
  var sh = blatt_(blattName);
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var werte = sh.getRange(2, sp, last - 1, 1).getDisplayValues();
  for (var i = 0; i < werte.length; i++) {
    if (werte[i][0].trim().toLowerCase() === String(wert).toLowerCase()) return i + 2;
  }
  return 0;
}

// ---------- Artikel anlegen und ändern ----------

/** daten: { name, pin, alt (bisheriger Schlüssel, leer = neu), nummer, bez, pro, min ('' = kein Mindestbestand) } */
function artikelSpeichern(daten) {
  var ma = mitarbeiterPruefen_(daten.name, daten.pin);
  if (!ma.darfArtikel) throw new Error('Du darfst keine Artikel anlegen oder ändern.');
  var alt = String(daten.alt || '').trim();
  var nummer = String(daten.nummer || '').trim(), bez = String(daten.bez || '').trim();
  if (!nummer) throw new Error('Bitte eine Artikelnummer eingeben.');
  if (!bez) throw new Error('Bitte eine Bezeichnung eingeben.');
  if (nummer.length > 40 || bez.length > 80) throw new Error('Eingabe ist zu lang.');
  if ((nummer + bez).indexOf('|') >= 0) throw new Error('Das Zeichen | ist nicht erlaubt.');
  var pro = ganz_(daten.pro, 'Stück pro Karton / Verpackungseinheit', 1000000);
  var min = daten.min === '' || daten.min == null ? '' : ganz_(daten.min, 'Mindestbestand', 10000000, true);
  var nr = nummer || bez;

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var alle = artikelAlle_();
    var vorher = alt ? alle.filter(function (a) { return a.nr === alt; })[0] : null;
    if (alt && !vorher) throw new Error('Artikel ' + alt + ' nicht gefunden.');
    var gleich = alle.filter(function (a) { return a !== vorher && (a.nr.toLowerCase() === nr.toLowerCase() || (nummer && a.nummer.toLowerCase() === nummer.toLowerCase())); })[0];
    if (gleich) throw new Error(nummer ? 'Die Artikelnummer ' + nummer + ' gibt es schon (' + gleich.name + ').' : 'Einen Artikel „' + bez + '“ ohne Nummer gibt es schon.');
    var sh = blatt_(BLATT.ARTIKEL);
    var row = vorher ? vorher.zeile : letzteZeile_(sh) + 1;
    if (vorher && nr !== alt) umbenennen_(SP.ART, alt, nr);
    sh.getRange(row, 1).setNumberFormat('@');
    sh.getRange(row, 1, 1, 5).setValues([[nummer, bez, pro, min, 'ja']]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return { ok: true, text: 'Artikel ' + bez + (nummer ? ' · ' + nummer : '') + (alt ? ' geändert' : ' angelegt'), nr: nr };
}

/** Letzte Zeile mit Eintrag in Spalte A oder B (Formeln weiter rechts zählen nicht). */
function letzteZeile_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return 1;
  var werte = sh.getRange(2, 1, last - 1, 2).getDisplayValues();
  for (var i = werte.length - 1; i >= 0; i--) if (werte[i][0].trim() || werte[i][1].trim()) return i + 2;
  return 1;
}

// ---------- E-Mail ans Büro bei Mindestbestand ----------

/**
 * daten: { name, pin, artikel (Schlüssel), empfaenger: [Namen aus dem Blatt „E-Mail Büro“] }
 * Verschickt über das Google-Konto, unter dem die Web-App läuft, mit dem Absendernamen „Kleinteilelager“.
 */
function mailBuero(daten) {
  var ma = mitarbeiterPruefen_(daten.name, daten.pin);
  var artNr = String(daten.artikel || '').trim();
  var art = artikelAlle_().filter(function (a) { return a.nr === artNr; })[0];
  if (!art) throw new Error('Artikel nicht gefunden.');
  if (!(art.min > 0)) throw new Error('Für ' + art.name + ' ist kein Mindestbestand eingetragen.');
  var wahl = Array.isArray(daten.empfaenger) ? daten.empfaenger.map(function (n) { return String(n).trim(); }) : [];
  var an = bueroListe_().filter(function (b) { return wahl.indexOf(b.name) >= 0; });
  if (!an.length) throw new Error('Bitte mindestens einen Empfänger ankreuzen.');

  var map = bestandMap_(), orte = {}, ges = 0;
  Object.keys(map).forEach(function (k) {
    var t = k.split('|');
    if (t[1] !== art.nr || map[k] <= 0) return;
    var n = Number(t[3]) * map[k];
    ges += n;
    orte[t[0]] = (orte[t[0]] || 0) + n;
  });
  var tz = Session.getScriptTimeZone(), jetzt = new Date();
  var d = {
    bez: art.bez || art.name, nummer: art.nummer, gesamt: ges, min: art.min, wer: ma.name,
    datum: Utilities.formatDate(jetzt, tz, 'dd.MM.yyyy'), zeit: Utilities.formatDate(jetzt, tz, 'HH:mm'),
    plaetze: Object.keys(orte).sort(function (x, y) { return x.localeCompare(y, 'de', { numeric: true }); })
      .map(function (p) { return { platz: p, stueck: orte[p] }; })
  };
  var text = 'Bitte auf diese E-Mail nicht antworten. Rückfragen bitte ausschließlich über 3CX, Telefon Kurzwahl 36.\n\n' +
    'Hallo,\nim Kleinteilelager ' + (d.gesamt < d.min ? 'ist ein Artikel unter den Mindestbestand gefallen' : 'ist ein Artikel auf den Mindestbestand gefallen') + ':\nStand: ' + d.datum + '\n\n' +
    'Artikel: ' + d.bez + '\nArtikelnummer: ' + (d.nummer || '–') + '\nBestand gesamt: ' + stueckText_(d.gesamt) +
    '\nMindestbestand: ' + stueckText_(d.min) + '\nEs fehlen: ' + stueckText_(Math.max(0, d.min - d.gesamt)) +
    '\nLagerplatz: ' + (d.plaetze.map(function (p) { return p.platz + ': ' + stueckText_(p.stueck); }).join(', ') || 'nirgends mehr') +
    '\n\nGemeldet von ' + d.wer + ' am ' + d.datum + ' um ' + d.zeit + ' Uhr';
  MailApp.sendEmail({
    to: an.map(function (b) { return b.mail; }).join(','),
    subject: mailBetreff_(d), body: text, htmlBody: mailHtml_(d), name: 'Kleinteilelager'
  });
  return { ok: true, text: 'E-Mail an ' + an.map(function (b) { return b.name; }).join(', ') + ' gesendet' };
}

/** Inhalt der E-Mail ans Büro (gleich wie in index.html). d = { bez, nummer, gesamt, min, plaetze: [{ platz, stueck }], wer, datum, zeit } */
function mailBetreff_(d) { return 'Kleinteilelager: ' + d.bez + (d.gesamt < d.min ? ' unter Mindestbestand' : ' auf Mindestbestand'); }
function mailHtml_(d) {
  function e(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function zeile(k, v, stil) {
    return '<tr><td style="padding:6px 16px 6px 0;color:#555;vertical-align:top">' + k + '</td><td style="padding:6px 0;' + (stil || '') + '">' + v + '</td></tr>';
  }
  var orte = d.plaetze.length ? d.plaetze.map(function (p) { return e(p.platz) + ': ' + e(stueckText_(p.stueck)); }).join('<br>') : 'nirgends mehr';
  return '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.4;color:#222;max-width:560px">' +
    '<div style="background:#fff3cd;border:2px solid #c49b2d;border-radius:6px;padding:10px 12px;margin:0 0 16px;font-weight:bold">' +
    'Bitte auf diese E-Mail nicht antworten. Rückfragen bitte ausschließlich über 3CX, Telefon Kurzwahl 36.</div>' +
    '<p style="margin:0 0 8px">Hallo,</p>' +
    '<p style="margin:0 0 2px">im Kleinteilelager ' + (d.gesamt < d.min ? 'ist ein Artikel unter den Mindestbestand gefallen' : 'ist ein Artikel auf den Mindestbestand gefallen') + ':</p>' +
    '<p style="margin:0 0 12px;color:#555">Stand: ' + e(d.datum) + '</p>' +
    '<table style="border-collapse:collapse;margin:0 0 16px">' +
    zeile('Artikel', '<b>' + e(d.bez) + '</b>') +
    zeile('Artikelnummer', e(d.nummer || '–')) +
    zeile('Bestand gesamt', e(stueckText_(d.gesamt)), 'color:' + (d.gesamt < d.min ? '#c62828' : '#e67e00') + ';font-weight:bold') +
    zeile('Mindestbestand', e(stueckText_(d.min))) +
    zeile('Es fehlen', e(stueckText_(Math.max(0, d.min - d.gesamt))), 'font-weight:bold') +
    zeile('Lagerplatz', orte) +
    '</table>' +
    '<p style="margin:0;color:#555">Gemeldet von ' + e(d.wer) + ' am ' + e(d.datum) + ' um ' + e(d.zeit) + ' Uhr</p></div>';
}
