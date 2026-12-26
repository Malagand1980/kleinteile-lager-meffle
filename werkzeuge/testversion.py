#!/usr/bin/env python3
"""Testversion und echte App der Kleinteile-App ineinander umwandeln.

Gearbeitet wird in test/index.html (Testversion, nur Demo, nichts wird gespeichert).
Erst wenn Marcel die Testversion freigibt, wird daraus die echte App (index.html):

  python3 werkzeuge/testversion.py freigeben   # test/index.html  -> index.html
  python3 werkzeuge/testversion.py neu         # index.html       -> test/index.html

Unterschiede der Testversion: Titel mit TEST, kein Server (nur Demo), eigener Handy-Speicher,
kein Service Worker, Symbole aus dem Ordner darüber.
"""
import re, sys, pathlib

WURZEL = pathlib.Path(__file__).resolve().parent.parent
ECHT, TEST = WURZEL / 'index.html', WURZEL / 'test' / 'index.html'

# (echte App, Testversion) – jeder Text muss genau einmal vorkommen
PAARE = [
    ('<title>Kleinteile Lager Meffle</title>', '<title>TEST Kleinteile Lager Meffle</title>'),
    ('content="Kleinteile Meffle"', 'content="TEST Kleinteile"'),
    ('<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icon-180.png', '<link rel="apple-touch-icon" href="../icon-180.png'),
    ('href="icon-192.png', 'href="../icon-192.png'),
    ('class="appIcon" alt="Meffle" src="icon-192.png', 'class="appIcon" alt="Meffle" src="../icon-192.png'),
    ('<h1>Kleinteilelager<small id="version"></small></h1>', '<h1>TEST Kleinteile<small id="version"></small></h1>'),
    ("var SPEICHER = 'kleinteileMeffle.v1';", "var SPEICHER = 'kleinteileMeffle.test';"),
    ("navigator.serviceWorker.register('sw.js').catch(function () {});", "/* Testversion: ohne Service Worker */"),
    ('<div class="alsWer">', '<div class="testHinweis">TESTVERSION – nur Demo, nichts wird gespeichert</div>\n        <div class="alsWer">'),
    ('<button class="zweit" id="btnDemo" type="button">Demo ausprobieren (wird nicht gespeichert)</button>',
     '<button class="gross primär" id="btnDemo" type="button">Testversion starten (Demo)</button>'),
]
API = re.compile(r"var API_URL = '[^']*';")


def umwandeln(text, richtung):
    for echt, test in PAARE:
        alt, neu = (echt, test) if richtung == 'neu' else (test, echt)
        if text.count(alt) != 1:
            sys.exit('Nicht genau einmal gefunden: ' + alt[:60])
        text = text.replace(alt, neu)
    return text


def main():
    richtung = sys.argv[1] if len(sys.argv) > 1 else ''
    if richtung == 'neu':
        text = ECHT.read_text(encoding='utf-8')
        text = API.sub("var API_URL = '';   // Testversion: kein Server, nur Demo", umwandeln(text, 'neu'))
        TEST.parent.mkdir(exist_ok=True)
        TEST.write_text(text, encoding='utf-8')
    elif richtung == 'freigeben':
        text = TEST.read_text(encoding='utf-8')
        url = API.search(ECHT.read_text(encoding='utf-8')).group(0)   # Server-Adresse bleibt die der echten App
        text = text.replace("var API_URL = '';   // Testversion: kein Server, nur Demo", url)
        ECHT.write_text(umwandeln(text, 'freigeben'), encoding='utf-8')
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
