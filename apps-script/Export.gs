/**
 * Kleinteile Lager App Meffle – Export
 * Fügt in der Tabelle ein Menü "Lager" hinzu. Die Dateien landen
 * neben der Tabelle, mit Datum und Uhrzeit im Namen: Bestand im Unterordner "Bestandsexporte",
 * Buchungen im Unterordner "Buchungsexporte", die ganze Excel-Datei direkt bei der Tabelle.
 * CSV: Semikolon getrennt, UTF-8 – öffnet sich direkt in deutschem Excel.
 */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Lager')
    .addItem('Buchungen als CSV exportieren', 'exportBuchungenCsv')
    .addItem('Bestand als CSV exportieren', 'exportBestandCsv')
    .addSeparator()
    .addItem('Ganze Tabelle als Excel-Datei (.xlsx)', 'exportExcel')
    .addToUi();
}

/** Ordner der Tabelle oder, mit Name, ein Unterordner darin. Fehlt der (oder liegt er im Papierkorb), wird er angelegt. */
function exportOrdner_(unterordner) {
  var file = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId());
  var parents = file.getParents();
  var ordner = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
  if (!unterordner) return ordner;
  var treffer = ordner.getFoldersByName(unterordner);
  while (treffer.hasNext()) {
    var unter = treffer.next();
    if (!unter.isTrashed()) return unter;
  }
  return ordner.createFolder(unterordner);
}

function zeitstempel_() {
  return Utilities.formatDate(new Date(), 'Europe/Berlin', 'yyyy-MM-dd_HH-mm');
}

function csvFeld_(v) {
  var s = String(v == null ? '' : v);
  return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function csvSpeichern_(name, unterordner, zeilen) {
  var text = '\uFEFF' + zeilen.map(function (r) { return r.map(csvFeld_).join(';'); }).join('\r\n');
  var datei = exportOrdner_(unterordner).createFile(name + '_' + zeitstempel_() + '.csv', text, 'text/csv');
  fertig_(datei, unterordner);
}

function fertig_(datei, unterordner) {
  var html = HtmlService.createHtmlOutput(
    '<p style="font-family:Arial">Gespeichert im Drive-Ordner' + (unterordner ? ' „' + unterordner + '“' : '') + ':<br><b>' + datei.getName() + '</b></p>' +
    '<p style="font-family:Arial"><a href="' + datei.getUrl() + '" target="_blank">Datei öffnen</a></p>'
  ).setWidth(380).setHeight(140);
  SpreadsheetApp.getUi().showModalDialog(html, 'Export fertig');
}

function exportBuchungenCsv() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Buchungen');
  var werte = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 17).getDisplayValues();
  csvSpeichern_('Buchungen', 'Buchungsexporte', werte.filter(function (r, i) { return i === 0 || r[0] !== ''; }));
}

function exportBestandCsv() {
  var kopf = [['Lagerplatz', 'Artikel', 'Einheit', 'Stück je Karton', 'Anzahl', 'Stück']];
  var daten = [];
  getBestand().forEach(function (b) {
    b.kartons.forEach(function (k) { daten.push([b.platz, b.name, 'Karton', k.je, k.n, k.je * k.n]); });
    b.anbruch.forEach(function (je) { daten.push([b.platz, b.name, 'Anbruchkarton', je, 1, je]); });
  });
  csvSpeichern_('Bestand', 'Bestandsexporte', kopf.concat(daten));
}

function exportExcel() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var url = 'https://docs.google.com/spreadsheets/d/' + ss.getId() + '/export?format=xlsx';
  var blob = UrlFetchApp.fetch(url, {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }
  }).getBlob().setName('Kleinteilelager_' + zeitstempel_() + '.xlsx');
  fertig_(exportOrdner_().createFile(blob));
}
