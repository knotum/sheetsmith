# Feldreferenz

Hier findest du alle Schlüssel für die Konfiguration und ein einzelnes Dokument.
Für ein erstes Blatt und praktische Beispiele beginne mit [Arbeitsblätter gestalten](authoring.md).

**Konfiguration und Dokument** teilen sich vier Einstellungen. Die Konfiguration gilt für alle
Dokumente im Inhaltsordner. Setzt ein Dokument `lang`, `license`, `publish` oder `header_fields`
selbst, ersetzt sein Wert die Vorgabe. Alle anderen Schlüssel gehören jeweils nur in eine der beiden
Dateien. Ein unbekannter Schlüssel ist ein Fehler.

Mit `header_fields: [name, date]` in der Konfiguration erscheint die Ausfüllzeile auf allen
Schülerfassungen. `header_fields: []` in einem Dokument blendet sie dort aus. Für `lang` kannst du
`de` oder `en` wählen, auch mit einer Region wie `de-CH`.

Die Spalte **Verwendung** erklärt, wann du einen Schlüssel brauchst.

- **Pflicht** gilt überall, wo du das zugehörige Objekt verwendest.
- **Genau eine Wahl** bedeutet, dass du genau einen der so markierten Schlüssel auswählst.
- **Nur mit** bedeutet, dass die Option den genannten Schlüssel voraussetzt.
- **Pflicht mit** bedeutet, dass du beide Schlüssel zusammen angibst oder beide weglässt.
- **Standard** nennt den Wert, der ohne diesen Schlüssel gilt.
- **Optional** bedeutet, dass du den Schlüssel weglassen kannst. Die Beschreibung erklärt mögliche Folgen.

Die Spalte **Wert** nennt die erlaubte Eingabe. Eine Länge ist eine positive Zahl mit Einheit, etwa
`40mm` oder `4.5cm`. Text hat mindestens ein Zeichen. Darf er leer sein, ist auch `''` gültig.
Setze Texte wie `'2.50'` in Anführungszeichen, wenn YAML sie sonst anders lesen würde. In Inline-Texten
und Textblöcken kannst du [Formeln und Formatierungen](text-math.md) verwenden. `check` prüft zusätzlich
Zusammenhänge zwischen Feldern. Diese Regeln stehen in den Beschreibungen und Anleitungen.

## Inhalt

- [Konfiguration](#konfiguration)
  - [Dateiendungen](#dateiendungen)
- [Dokument](#dokument)
  - [Klassenstufe](#klassenstufe)
  - [Parameter](#parameter)
  - [Vorgegebener Wert](#vorgegebener-wert)
  - [Aufgabe](#aufgabe)
  - [Eintrag](#eintrag)
    - [Teilaufgabe](#teilaufgabe)
      - [Arbeitsfeld](#arbeitsfeld)
        - [Zeichenfläche](#zeichenfläche)
        - [Tabelle zum Ausfüllen](#tabelle-zum-ausfüllen)
        - [Option](#option)
        - [Aussage](#aussage)
      - [Lösungsblock](#lösungsblock)
      - [Antwort](#antwort)
    - [Abbildung](#abbildung)
      - [Diagramm](#diagramm)
        - [Waagerechte Achse](#waagerechte-achse)
        - [Senkrechte Achse](#senkrechte-achse)
        - [Linie](#linie)
        - [Punkt](#punkt)
    - [Abbildung in einer Reihe oder neben Text](#abbildung-in-einer-reihe-oder-neben-text)
    - [Block mit Bild und Text](#block-mit-bild-und-text)
      - [Eintrag neben dem Bild](#eintrag-neben-dem-bild)
    - [Tabelle](#tabelle)
    - [Hinweis](#hinweis)
    - [Wortliste](#wortliste)
    - [Codebeispiel](#codebeispiel)

## Konfiguration

Die Datei `sheetsmith.config.yaml` im Inhaltsordner. `publish` ist für einen späteren Befehl
zum Veröffentlichen reserviert und schränkt `build` nicht ein.

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `tool` | Pflicht | Text | Die exakte Sheetsmith-Version für diesen Inhaltsordner. `sheetsmith --version` zeigt die Standardversion. |
| `theme` | Standard `default` | Text | Name eines eingebauten Designs wie `default` oder Pfad zu einem Designordner wie `./themes/school`. |
| `lang` | Standard `en` | Text | Standardsprache der Dokumente als BCP-47-Sprachcode wie `en` oder `de-CH`. |
| `paper` | Standard `a4` | `a4` oder `letter` | Papierformat `a4` oder `letter`. |
| `license` | Optional | Text | Standardlizenz der Inhalte als SPDX-Kennung wie `CC-BY-NC-SA-4.0` oder `proprietary`. |
| `publish` | Standard `[]` | Liste aus `write`, `compact`, `solution` oder `key` | Vorgabe für die spätere Veröffentlichung von `write`, `compact`, `solution` und `key`, sofern das Dokument nichts anderes angibt. `[]` wählt keine Variante. |
| `header_fields` | Optional | Liste aus `name`, `date` oder `class` | Ausfüllzeile auf Seite 1 von `write` und `compact`. Die Liste aus `name`, `date` und `class` bestimmt die Reihenfolge. `[]` blendet die Zeile aus. Ohne Schlüssel gilt `header.fields` des Designs. |
| `subjects` | Pflicht | Zuordnung eigener Schlüssel zu weiteren Zuordnungen von Schlüsseln zu Text | Fächer in diesem Inhaltsordner. Jeder Schlüssel bezeichnet einen Ordner unter `documents/` aus Kleinbuchstaben, Ziffern und Bindestrichen. Er enthält die Fachnamen je Sprache, etwa für `physics` die Angabe `{ en: Physics, de: Physik }`. |
| `suffixes` | Optional | [Dateiendungen](#dateiendungen) | Wähle Endungen, die auch ohne Beachtung der Groß- und Kleinschreibung verschieden sind. Die Vorgaben für `write`, `compact`, `solution` und `key` sind `''`, `-compact`, `-solution` und `-key`. |

Mehr dazu in der [Anleitung](authoring.md#inhaltsordner-und-konfiguration).

### Dateiendungen

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `write` | Standard `''` | Text (darf leer sein) | Dateiendung dieser Variante in `<slug><suffix>.pdf`. Erlaubt sind Buchstaben, Ziffern, `.`, `_` und `-` oder `''`. |
| `compact` | Standard `-compact` | Text (darf leer sein) | Dateiendung dieser Variante in `<slug><suffix>.pdf`. Erlaubt sind Buchstaben, Ziffern, `.`, `_` und `-` oder `''`. |
| `solution` | Standard `-solution` | Text (darf leer sein) | Dateiendung dieser Variante in `<slug><suffix>.pdf`. Erlaubt sind Buchstaben, Ziffern, `.`, `_` und `-` oder `''`. |
| `key` | Standard `-key` | Text (darf leer sein) | Dateiendung dieser Variante in `<slug><suffix>.pdf`. Erlaubt sind Buchstaben, Ziffern, `.`, `_` und `-` oder `''`. |

## Dokument

Die Datei `documents/<subject>/<slug>/document.yaml`. Die Angaben `level`, `difficulty`, `duration`,
`tags`, `params` und `meta` werden gespeichert und bleiben im Druck unsichtbar. `publish` und
`default_variant` sind für einen späteren Befehl zum Veröffentlichen reserviert.

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `schema` | Pflicht | `1` | Formatversion 1. Jedes Dokument beginnt mit `schema: 1`. |
| `kind` | Pflicht | `worksheet` | Dokumentart `worksheet`. Weitere Arten sind für spätere Formatversionen vorgesehen. |
| `lang` | Optional | Text | Dokumentsprache als BCP-47-Sprachcode wie `en` oder `de-CH`. Standard ist `lang` aus der Konfiguration. |
| `title` | Pflicht | Text | Titel genau wie eingegeben. Er ist auch der Titel der PDF. |
| `subject` | Pflicht | Text | Fachschlüssel aus `subjects` der Konfiguration. Er muss mit dem Fachordner des Dokuments übereinstimmen. |
| `level` | Pflicht | [Klassenstufe](#klassenstufe) oder `uni` | Zielstufe als `{ from: 9 }` oder `{ from: 9, to: 10, school: … }` in Schuljahren oder als `uni`. |
| `eyebrow` | Optional | Text | Text über dem Titel auf Schülerfassungen. Er ersetzt Dokumentart, Fach und Einheit. |
| `source` | Optional | Text | Öffentliche Quellenangabe für den Platzhalter `{source}` in der Fußzeile. |
| `topic` | Pflicht | Text | Thema in der laufenden Kopfzeile. |
| `unit` | Optional | Text | Optionaler dritter Abschnitt der Zeile über dem Titel, etwa „Optik“. |
| `difficulty` | Optional | `basic`, `standard` oder `advanced` | Schwierigkeitsgrad zum Filtern mit `basic`, `standard` oder `advanced`. |
| `duration` | Optional | Ganze Zahl ab 1 | Erwartete Bearbeitungszeit in ganzen Minuten. |
| `tags` | Optional | Liste von Texten | Suchbegriffe als Liste von Texten. |
| `authors` | Optional | Liste von Texten | Liste der Namen für die Angabe der Verfassenden. |
| `license` | Optional | Text | Lizenz der Inhalte als SPDX-Kennung wie `CC-BY-NC-SA-4.0` oder `proprietary`. Standard ist `license` aus der Konfiguration. |
| `publish` | Optional | Liste aus `write`, `compact`, `solution` oder `key` | Für die spätere Veröffentlichung gewählte Varianten aus `write`, `compact`, `solution` und `key`. Standard ist `publish` aus der Konfiguration. `[]` wählt keine Variante. |
| `default_variant` | Optional | `write` oder `compact` | Schülerfassung, die eine Downloadseite zuerst anbieten soll. Standard ist `write`, alternativ `compact`. |
| `header_fields` | Optional | Liste aus `name`, `date` oder `class` | Ausfüllzeile auf Seite 1 von `write` und `compact` mit `name`, `date` und `class` in Listenreihenfolge. `[]` blendet sie aus. Ohne Angabe gilt die Konfiguration, danach das Design. |
| `params` | Optional | Zuordnung eigener Schlüssel zu [Parametern](#parameter) | Benannte Werte für Bildskripte und Prüfungen, etwa `name: { value: "2.50", unit: m }`. Der Name beginnt mit einem Buchstaben und enthält Buchstaben, Ziffern oder `_`. |
| `lead` | Optional | Text | Einleitender Absatz unter dem Titel. Verwende einen wörtlichen Block mit `lead: \|`. |
| `given` | Optional | Liste [vorgegebener Werte](#vorgegebener-wert) | Vorgegebene Werte als Liste aus `{ label, value }` mit jeweils zwei Inline-Texten. |
| `meta` | Optional | Zuordnung eigener Schlüssel zu beliebigen Werten | Frei wählbare Daten für andere Programme. Sie haben keinen Einfluss auf die Ausgabe. |
| `max_pages` | Optional | Zuordnung von `write`, `compact`, `solution` oder `key` zu einer ganzen Zahl ab 1 | Maximale Seitenzahl pro Variante als ganze Zahl ab 1, etwa `{ write: 2, compact: 1 }`. Eine Variante mit mehr Seiten schlägt fehl. |
| `problems` | Genau eine Wahl | Liste mit mindestens einer [Aufgabe](#aufgabe) | Nummerierte Aufgaben mit jeweils `{ id, items }`. Verwende entweder `problems` oder `items`. |
| `items` | Genau eine Wahl | Liste mit mindestens einem [Eintrag](#eintrag) | Kurzform für die Blöcke und Teilaufgaben einer einzelnen Aufgabe ohne Aufgabenkopf. Verwende entweder `problems` oder `items`. |

Mehr dazu in der [Anleitung](authoring.md#dokumente-aufgaben-und-teilaufgaben).

### Klassenstufe

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `from` | Pflicht | Ganze Zahl ab 1 | Erste Klassenstufe, etwa 9. |
| `to` | Optional | Ganze Zahl ab 1 | Letzte Klassenstufe bei einem Bereich, etwa 10. Der Wert muss mindestens `from` entsprechen. |
| `school` | Optional | Text | Schulart, falls relevant. Sie wird nicht gedruckt. |

### Parameter

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `value` | Pflicht | Text | Wert als Text, damit alle Ziffern erhalten bleiben. Setze Zahlen in Anführungszeichen wie `"2.50"`. |
| `unit` | Optional | Text | Einheit des Werts, etwa `m`. |

### Vorgegebener Wert

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `label` | Pflicht | Text | Bezeichnung der Vorgabe als Inline-Text, etwa „Länge“. |
| `value` | Pflicht | Text | Zugehöriger Wert als Inline-Text, etwa „1,0 m“. |

### Aufgabe

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `id` | Pflicht | Text | Dauerhafter Schlüssel der Aufgabe aus Kleinbuchstaben, Ziffern und einzelnen Bindestrichen. Er ist im Dokument eindeutig. `main` ist reserviert. |
| `title` | Optional | Text | Titel nach der Nummer oder in einem abgerundeten Feld rechts, je nach Design. |
| `source` | Optional | Text | Quellenangabe im Aufgabenkopf, rechtsbündig und wie eingegeben gedruckt. |
| `columns` | Optional | Ganze Zahl von 1 bis 2 | Mit `2` stehen aufeinanderfolgende Teilaufgaben in `write` und `compact` paarweise nebeneinander. Standard ist `1`. Musterlösung und Ergebnisübersicht bleiben einspaltig. |
| `given` | Optional | Liste [vorgegebener Werte](#vorgegebener-wert) | Vorgegebene Werte als Liste aus `{ label, value }` mit jeweils zwei Inline-Texten. |
| `items` | Pflicht | Liste mit mindestens einem [Eintrag](#eintrag) | Blöcke und Teilaufgaben in Lesereihenfolge aus `text`, `heading`, `break`, `part`, `figure`, `figures`, `side`, `table`, `note`, `wordbank` und `code`. Hintergrundtext zwischen zwei Teilaufgaben ist ein eigener `text`-Eintrag. |

Mehr dazu in der [Anleitung](authoring.md#dokumente-aufgaben-und-teilaufgaben).

### Eintrag

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `text` | Genau eine Wahl | Text | Textblock mit Absätzen, Listen und abgesetzten Formeln. Nutze einen wörtlichen Block mit `text: \|`. |
| `heading` | Genau eine Wahl | Text | Zwischenüberschrift in der Aufgabe als Inline-Text. |
| `break` | Genau eine Wahl | Liste aus `write`, `compact`, `solution` oder `key` | Seitenumbruch in den gewählten Varianten `write`, `compact`, `solution` oder `key`. `[]` erzeugt in jeder Variante einen Umbruch. |
| `part` | Genau eine Wahl | [Teilaufgabe](#teilaufgabe) | Teilaufgabe (a, b, c) mit `id` und `prompt`. Optional sind unter anderem `work`, `solution` und `result`. |
| `figure` | Genau eine Wahl | [Abbildung](#abbildung) | Zentrierte, nummerierte Abbildung. Für eine Bilddatei verwende `src` und `alt` mit `source` und `license`, für ein berechnetes Koordinatensystem `plot` und `alt`. Optional sind `id`, `caption`, `width` und bei Bilddateien `styled`. |
| `figures` | Genau eine Wahl | Liste mit 2 bis 3 [Abbildungen in einer Reihe oder neben Text](#abbildung-in-einer-reihe-oder-neben-text) | Zwei oder drei unten bündige Abbildungen nebeneinander, jeweils mit eigener Beschriftung darunter. Liste aus Abbildungen mit `src` oder `plot`, `alt` und weiteren Angaben. |
| `side` | Genau eine Wahl | [Block mit Bild und Text](#block-mit-bild-und-text) | Abbildung und Text in zwei Spalten mit `{ figure, items, ratio, position }`. Der Block bleibt auf einer Seite. |
| `table` | Genau eine Wahl | [Tabelle](#tabelle) | Nummerierte Tabelle mit wiederholtem Kopf auf jeder Seite. Von `{ id, head, rows, caption, align, widths, transpose }` sind `head` und `rows` Pflicht. Zellen enthalten Text. Setze Zahlen in Anführungszeichen wie `"1.0"`. |
| `note` | Genau eine Wahl | [Hinweis](#hinweis) | Hervorgehobener Kasten mit `{ id, kind, title, text }`. `kind` und `text` sind Pflicht. Ein Hinweis ist kein Verweisziel. |
| `wordbank` | Genau eine Wahl | [Wortliste](#wortliste) | Kasten mit Wörtern zur Auswahl als `{ words }`. Die Klasse sieht den gesamten Inhalt. Aus den Lücken wird nichts übernommen. |
| `code` | Genau eine Wahl | [Codebeispiel](#codebeispiel) | Gedruckter Code zum Lesen mit `{ id, language, body, caption, numbers }`. `body` ist Pflicht. Ein Codebeispiel ist kein Verweisziel. |

Mehr dazu in der [Anleitung](authoring.md#dokumente-aufgaben-und-teilaufgaben).

### Teilaufgabe

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `id` | Pflicht | Text | Dauerhafter Schlüssel der Teilaufgabe aus Kleinbuchstaben, Ziffern und einzelnen Bindestrichen. Er muss im Dokument eindeutig sein. Der gedruckte Buchstabe ergibt sich aus der Reihenfolge und eignet sich nicht als ID. |
| `prompt` | Pflicht | Text | Aufgabenstellung, auch mit Lücken wie `{{answer}}`. Verwende einen wörtlichen Block mit `prompt: \|`. |
| `marks` | Optional | Ganze Zahl größer als 0 | Erreichbare Punkte der Teilaufgabe. Die Zahl steht in `write`, `compact` und `solution` neben der Aufgabenstellung. |
| `work` | Optional | [Arbeitsfeld](#arbeitsfeld) oder Liste mit mindestens einem [Arbeitsfeld](#arbeitsfeld) | Platz zum Schreiben als einzelnes Feld wie `{ lines: 4 }` oder `{ squares: 40mm }` oder als Liste solcher Felder. Nur das letzte darf `fill` verwenden. |
| `solution` | Optional | Text oder Liste mit mindestens einem [Lösungsblock](#lösungsblock) | Musterlösung nur für `solution`. Verwende Text mit `solution: \|` oder eine Liste aus `text`, `heading`, `figure`, `figures`, `table`, `note` und `code`. Erforderlich, außer bei einer Lücke oder einem Feld vom Typ `choices`, `truefalse` oder `matching`. |
| `result` | Optional | Text | Abschließende Zeile als Inline-Text, in `solution` hervorgehoben und in `key` aufgelistet. |
| `answer` | Optional | [Antwort](#antwort) | Experimentelle Angabe in der Form `{ value, unit, tolerance }`, `{ choice }` oder `{ expr }`. Geprüft wird nur die Form. Die Angabe wird nie gedruckt. |
| `hints` | Optional | Liste von Texten | Experimentelle Hinweise zur Teilaufgabe. Sie werden nie gedruckt. |
| `mistakes` | Optional | Liste von Texten | Experimentelle Angabe typischer Fehler zur Teilaufgabe. Sie werden nie gedruckt. |
| `page_break` | Optional | Liste aus `write`, `compact`, `solution` oder `key` | Beginnt die Teilaufgabe in den gewählten Varianten `write`, `compact`, `solution` oder `key` auf einer neuen Seite. |
| `span` | Optional | `full` | Gibt der Teilaufgabe in einer zweispaltigen Aufgabe die volle Breite. |

Mehr dazu in der [Anleitung](authoring.md#dokumente-aufgaben-und-teilaufgaben).

### Arbeitsfeld

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `lines` | Genau eine Wahl | Ganze Zahl ab 1 oder `fill` | Anzahl der Schreiblinien als ganze Zahl ab 1 oder `fill` bis zum unteren Rand. Das Design bestimmt den Zeilenabstand. |
| `box` | Genau eine Wahl | Länge oder `fill` | Höhe eines leeren Kastens als Länge wie `40mm` oder `4cm` oder mit `fill` bis zum unteren Rand. |
| `dots` | Genau eine Wahl | Länge oder `fill` | Höhe eines Punktrasters als Länge wie `40mm`, höchstens `2000mm`. Sie wird auf ganze Rasterzellen des Designs abgerundet, mindestens eine. `fill` reicht bis zum unteren Rand. |
| `squares` | Genau eine Wahl | Länge oder `fill` | Höhe eines Karofelds als Länge wie `40mm`, höchstens `2000mm`. Sie wird auf ganze Kästchen des Designs abgerundet, mindestens eines. `fill` reicht bis zum unteren Rand. |
| `graph` | Genau eine Wahl | Länge | Höhe eines Gitters mit zwei Achsen als Länge wie `80mm`, höchstens `2000mm`. Sie wird auf ganze Kästchen des Designs abgerundet, mindestens zwei. Das Gitter bleibt auf einer Seite und erlaubt kein `fill`. |
| `x` | Nur mit `graph` | Text | Beschriftung am Pfeil der waagerechten Achse als Inline-Text ohne Lücke, etwa `$t$` in s. |
| `y` | Nur mit `graph` | Text | Beschriftung am Pfeil der senkrechten Achse als Inline-Text ohne Lücke, etwa `$v$` in m/s. |
| `ruling` | Nur mit `graph` | `squares` | Mit `squares` sind Gitterlinien vorgegeben. Sonst wählt das Design Linien oder Punkte. |
| `origin` | Nur mit `graph` | `bottom-left` oder `center` | Achsenschnittpunkt bei `bottom-left` (Standard, jeweils eine Zelle Abstand vom linken und unteren Rand) oder `center`. |
| `ticks` | Nur mit `graph` | `true` oder `false` | Teilstriche ohne Zahlen an jeder Gitterlinie auf beiden Achsen. Standard ist `false`. |
| `canvas` | Genau eine Wahl | [Zeichenfläche](#zeichenfläche) | Zeichenfläche, die vollständig in der Schülerfassung erscheint. Wähle `{ plot, alt, width }` für nummerierte Achsen oder `{ src, height, alt, source, license, styled }` für ein Bild. Die fertige Zeichnung gehört als Abbildung in die Lösung der Teilaufgabe. |
| `code` | Genau eine Wahl | Ganze Zahl von 1 bis 200 | Anzahl nummerierter Zeilen für handgeschriebenen Code als ganze Zahl von 1 bis 200. Der Abstand kommt aus dem Design. |
| `language` | Nur mit `code` | Text | Programmiersprache wie `python` für andere Programme. Sie erscheint nicht im Druck. |
| `starter` | Nur mit `code` | Text | Startcode auf den ersten Zeilen, auch in `compact`. Jede Zeile erscheint wie eingegeben. Nutze einen wörtlichen Block mit `starter: \|`. |
| `table` | Genau eine Wahl | [Tabelle zum Ausfüllen](#tabelle-zum-ausfüllen) | Ausfülltabelle mit `{ head, rows, align, widths, transpose }`. Pflicht sind `head` und `rows`. `rows: 3` erzeugt drei leere Zeilen. Eine Liste von Zeilen gibt Zellen vor. Verwende `label` zur Beschriftung. Die Tabelle hat keine ID, Nummer oder `caption`. |
| `choices` | Genau eine Wahl | Liste mit 2 bis 8 [Optionen](#option) | Zwei bis acht Optionen zum Ankreuzen als `{ text, correct }` in Druckreihenfolge. Genau eine ist richtig, bei `multiple: true` mindestens eine. |
| `multiple` | Nur mit `choices` | `true` oder `false` | Erlaubt mehrere richtige Optionen. Standard ist `false`. Da die Einstellung unsichtbar bleibt, nenne die Zahl der Kreuze in der Aufgabenstellung. |
| `columns` | Nur mit `choices` | Ganze Zahl von 1 bis 4 | Zahl der Spalten für die Optionen von 1 (Standard) bis 4. Die Reihenfolge läuft spaltenweise von oben nach unten. |
| `truefalse` | Genau eine Wahl | Liste mit mindestens einer [Aussage](#aussage) | Aussagen zum Ankreuzen als richtig oder falsch. Liste aus `{ text, correct }` in Druckreihenfolge. |
| `matching` | Genau eine Wahl | Liste mit 3 bis 8 Textpaaren | Drei bis acht Paare `[prompt, candidate]` wie `[Slope, $m$]`. Die Begriffe bekommen Nummern in Listenreihenfolge, die Antworten Buchstaben in eigener Reihenfolge. Begriffe und Antworten müssen jeweils eindeutig sein. Beide sind Inline-Text ohne Lücke. Setze in `[…]` Text mit Komma und Formeln mit geschweiften oder eckigen Klammern in einfache Anführungszeichen wie `['x = 0, y = 2', '$\frac{1}{2}$']`. |
| `seed` | Nur mit `matching` | Ganze Zahl ab 0 | Ganze Zahl ab 0 für eine andere Reihenfolge der Antworten. Sie bleibt über alle Ausgaben stabil. Standard ist 0. |
| `label` | Optional | Text | Fett gedruckte Beschriftung wie „Beobachtung“ am Anfang der ersten Schreiblinie oder über der Fläche. |

Mehr dazu in der [Anleitung](authoring.md#platz-zum-schreiben-und-seitenumbrüche).

### Zeichenfläche

Wähle `plot` mit optionaler `width` oder `src` mit `height`. Nur `write` druckt die Zeichenfläche.
Die Aufgabenstellung muss auch ohne sie verständlich sein. Eine Zeichenfläche bleibt auf einer Seite.
Passt ein Bild bei dieser Höhe oder ein Diagramm mit fester Breite nicht in die Spalte, scheitert die Ausgabe.

Es gelten die Felder der [Abbildung](#abbildung) ohne `id` und `caption`, mit folgenden Abweichungen.

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `height` | Pflicht mit `src` | Länge | Höhe des Bildes zum Weiterzeichnen als Länge wie `70mm`. Bei `src` ist sie Pflicht. Die Proportionen des Bildes bleiben erhalten. |
| `width` | Nur mit `plot` | Zahl größer als 0 bis einschließlich 1 oder Länge | Breite des Koordinatensystems einschließlich Zahlen als Spaltenanteil größer als 0 bis 1 oder als Länge wie `90mm`. Den Standard legt das Design mit `field.canvas-width` fest, meist 0.6. Wegen der quadratischen Kästchen ergibt sich daraus auch die Höhe. |
| `alt` | Pflicht | Text | Beschreibung der vorgegebenen Zeichnung für Screenreader und die Textebene der PDF. Die Klasse erhält diesen Text. Verrate darin nicht, was sie einzeichnen soll. |

Mehr dazu in der [Anleitung](authoring.md#zeichenflächen).

### Tabelle zum Ausfüllen

Ist `rows` eine Zahl, druckt `write` den Kopf und alle leeren Zeilen. `compact` zeigt den Kopf und
eine leere Zeile, bei `transpose` eine leere Spalte. `solution` zeigt nur den Kopf. Enthält die Lösung
der Teilaufgabe einen `table`-Block, entfällt auch dieser. `key` lässt die Tabelle weg.

Bei einer Zeilenliste zeigen `write` und `compact` die vorgegebenen Werte mit leeren Lücken.
`solution` druckt die ausgefüllte Tabelle und `key` listet die Antworten bei der Teilaufgabe auf.

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `head` | Pflicht | Liste mit mindestens einem Text | Eine Überschrift pro Spalte als Inline-Text ohne Lücke. Bei `transpose` beschriftet jede Überschrift eine Zeile. |
| `rows` | Pflicht | Ganze Zahl von 1 bis 20 oder Liste mit mindestens einer Zeile aus mindestens einem Text, der leer sein darf | Ganze Zahl von 1 bis 20 für leere Zeilen wie `rows: 3`, bei `transpose` für leere Spalten. Alternativ eine Liste von Zeilen mit einer Zelle je Überschrift. Kombiniere Vorgaben als Text wie `'1.0'`, Lücken wie `{{answer}}` und `''` für eine Beobachtung ohne feste Antwort. Letztere Zelle bleibt in jeder Variante leer. |
| `align` | Optional | Liste aus `left`, `center`, `right` oder `decimal` | Pro Überschrift `left`, `center`, `right` oder `decimal` zur Ausrichtung am ersten Punkt oder Komma. Standard ist `left` bei vollem Gitter und `center` bei reinen Innenlinien. Mit `transpose` bleiben die Beschriftungen links, `align` gilt für die Werte jeder Zeile. |
| `widths` | Optional | Liste aus Zahlen größer als 0 bis einschließlich 1 oder `auto` | Pro Spalte ein Anteil der Textbreite größer als 0 bis 1 oder `auto` für die Breite der breitesten Zelle. Die Summe ist höchstens 1. Ohne `widths` teilen sich alle Spalten die Textbreite gleichmäßig. Unvereinbar mit `transpose`. |
| `transpose` | Standard `false` | `true` oder `false` | Mit `true` steht jede Überschrift als Zeilenbeschriftung links neben den Werten, etwa bei einer Messreihe. Standard ist `false`. |

Mehr dazu in der [Anleitung](authoring.md#tabellen-zum-ausfüllen).

### Option

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `text` | Pflicht | Text | Option neben dem Kästchen als Inline-Text ohne Lücke. |
| `correct` | Standard `false` | `true` oder `false` | Gibt an, ob die Option richtig ist. Standard ist `false`. |

Mehr dazu in der [Anleitung](authoring.md#auswahl-und-richtig-falsch-aussagen).

### Aussage

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `text` | Pflicht | Text | Zu beurteilende Aussage als Inline-Text ohne Lücke. |
| `correct` | Pflicht | `true` oder `false` | Wahrheitswert der Aussage als `correct: true` oder `correct: false`. |

Mehr dazu in der [Anleitung](authoring.md#auswahl-und-richtig-falsch-aussagen).

### Lösungsblock

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `text` | Genau eine Wahl | Text | Textblock mit Absätzen, Listen und abgesetzten Formeln. Nutze einen wörtlichen Block mit `text: \|`. |
| `heading` | Genau eine Wahl | Text | Zwischenüberschrift in der Aufgabe als Inline-Text. |
| `figure` | Genau eine Wahl | [Abbildung](#abbildung) ohne `id` | Abbildung in der Lösung ohne ID. Verwende für ein Bild `src` und `alt` mit `source` und `license`, für ein berechnetes Koordinatensystem `plot` und `alt`. Optional sind `caption`, `width` und bei Bilddateien `styled`. |
| `figures` | Genau eine Wahl | Liste mit 2 bis 3 [Abbildungen in einer Reihe oder neben Text](#abbildung-in-einer-reihe-oder-neben-text) ohne `id` | Zwei oder drei Abbildungen nebeneinander in der Lösung, ohne IDs. Liste mit `src` oder `plot`, `alt` und weiteren Angaben. |
| `table` | Genau eine Wahl | [Tabelle](#tabelle) ohne `id` | Tabelle in der Lösung mit `{ head, rows, caption, align, widths, transpose }`, ohne ID oder Nummer. |
| `note` | Genau eine Wahl | [Hinweis](#hinweis) ohne `id` | Hinweis in der Lösung mit `{ kind, title, text }`, ohne ID. |
| `code` | Genau eine Wahl | [Codebeispiel](#codebeispiel) ohne `id` | Gedruckter Code in der Lösung mit `{ language, body, caption, numbers }`, ohne ID. |

Mehr dazu in der [Anleitung](authoring.md#dokumente-aufgaben-und-teilaufgaben).

### Antwort

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `value` | Genau eine Wahl | Text oder Zahl | Zahlenantwort, am besten in Anführungszeichen wie `"81e-6"`, damit alle Ziffern erhalten bleiben. |
| `choice` | Genau eine Wahl | Text | Schlüssel der richtigen Option, etwa `b`. |
| `expr` | Genau eine Wahl | Text | Ausdruck wie `"3/4*x"`. |
| `unit` | Optional | Text | Einheit von `value`, etwa `m`. |
| `tolerance` | Optional | Text oder Zahl | Zulässige Abweichung von `value`, etwa `3%`. |

### Abbildung

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `src` | Genau eine Wahl | Text | Bilddatei relativ zum Dokumentordner mit Schrägstrichen. Verwende eine `.svg`-, `.png`- oder `.jpg`-Datei wie `figures/pendulum.svg`. |
| `styled` | Nur mit `src` | `true` oder `false` | Mit `true` (Standard) übernimmt die Abbildung Farben und Schriften des Designs. `false` erlaubt andere Farben. Platzhalterfarben werden weiterhin ersetzt. |
| `source` | Nur mit `src` | Text | Quellenangabe für die Abbildung. Pflicht, außer neben `src` liegt ein gleichnamiges Skript mit der Endung `.py`. |
| `license` | Nur mit `src` | Text | Bildlizenz als SPDX-Kennung wie `CC-BY-4.0` oder `proprietary`. Pflicht, außer neben `src` liegt ein gleichnamiges Skript mit der Endung `.py`. |
| `plot` | Genau eine Wahl | [Diagramm](#diagramm) | Aus Zahlen oder Funktionen gezeichnetes Koordinatensystem anstelle einer Bilddatei. In `{ x, y, lines, points }` haben `x` und `y` jeweils die Form `{ from, to, step, unit, label }`. |
| `id` | Optional | Text | Dauerhafter Schlüssel wie `pendulum` oder `part-b`. Er beginnt mit einem Buchstaben und enthält Kleinbuchstaben, Ziffern und einzelne Bindestriche. Er muss im Dokument eindeutig sein. `main` ist reserviert. |
| `alt` | Pflicht | Text | Beschreibung für Screenreader und die Textebene der PDF. Die Klasse erhält diesen Text. Verrate darin keine Antwort. |
| `caption` | Optional | Text | Bildunterschrift als Inline-Text. |
| `width` | Standard `0.6` | Zahl größer als 0 bis einschließlich 1 oder Länge | Breite der Abbildung als Spaltenanteil größer als 0 bis 1 oder als Länge wie `60mm`. Standard ist 0.6. |

Mehr dazu in der [Anleitung](figures.md).

### Diagramm

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `x` | Pflicht | [Waagerechte Achse](#waagerechte-achse) | Waagerechte Achse mit `{ from, to, step, unit, label }`, etwa `{ from: -4, to: 6, step: 1, label: $x$ }`. `from` und `to` sind Vielfache von `step` und liegen höchstens 50 Schritte auseinander. |
| `y` | Pflicht | [Senkrechte Achse](#senkrechte-achse) | Senkrechte Achse mit `{ from, to, step, unit, label }`, etwa `{ from: -4, to: 6, step: 1, label: $y$ }`. `from` und `to` sind Vielfache von `step` und liegen höchstens 50 Schritte auseinander. |
| `lines` | Standard `[]` | Liste mit bis zu 6 [Linien](#linie) | Bis zu sechs Linien als `{ slope, intercept }`, `{ through: [[x, y], [x, y]] }`, `{ connect: [[x, y], …] }` oder `{ function: 'sin(x)' }`, jeweils optional mit `label`. Das Design vergibt Farbe und Strichart in Listenreihenfolge. |
| `points` | Standard `[]` | Liste mit bis zu 50 [Punkten](#punkt) | Bis zu 50 markierte Punkte in der Form `{ at: [x, y], label }`. `label` ist optional. |

Mehr dazu in der [Anleitung](plots.md).

### Waagerechte Achse

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `from` | Pflicht | Zahl von −1.000.000 bis 1.000.000 | Wert an der ersten Gitterlinie als Vielfaches von `step`, etwa `-4`. |
| `to` | Pflicht | Zahl von −1.000.000 bis 1.000.000 | Wert an der letzten Gitterlinie als Vielfaches von `step` oberhalb von `from`, etwa `6`. |
| `step` | Pflicht | Zahl größer als 0 bis einschließlich 1.000.000 | Abstand zweier Gitterlinien in der Achseneinheit als positive Zahl mit höchstens drei Nachkommastellen, etwa `1` oder `0.5`. Quadratische Kästchen dürfen auf `x` und `y` unterschiedliche Schrittweiten haben. |
| `unit` | Optional | `pi` | Bereich, Schrittweite und Punktkoordinaten dieser Achse in Vielfachen von π. Funktionen verwenden weiterhin die tatsächlichen Werte im Bogenmaß. |
| `label` | Optional | Text | Beschriftung der waagerechten Achse als Inline-Text ohne Lücke, etwa `$x$` oder `$t$` in s. |

Mehr dazu in der [Anleitung](plots.md#achsen).

### Senkrechte Achse

Es gelten die Felder der [waagerechten Achse](#waagerechte-achse) mit der folgenden Abweichung.

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `label` | Optional | Text | Beschriftung der senkrechten Achse als Inline-Text ohne Lücke, etwa `$y$` oder `$v$` in m/s. |

Mehr dazu in der [Anleitung](plots.md#achsen).

### Linie

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `slope` | Genau eine Wahl | Zahl von −1.000.000 bis 1.000.000 | Steigung einer Geraden als Zahl wie `0.5` zusammen mit `intercept`. Für eine Steigung wie 1/3 gib mit `through` zwei Punkte der Geraden an. |
| `intercept` | Pflicht mit `slope` | Zahl von −1.000.000 bis 1.000.000 | Schnittpunkt mit der senkrechten Achse als Wert bei x = 0, etwa `-1`. Bei `slope` ist er Pflicht. |
| `through` | Genau eine Wahl | Liste aus 2 Paaren von Zahlen zwischen −1.000.000 und 1.000.000 einschließlich | Zwei verschiedene Punkte einer Geraden als `[[x, y], [x, y]]` in Achseneinheiten. Die Gerade läuft von Rand zu Rand. Für eine senkrechte Gerade haben beide Punkte dasselbe x. Schreibe Zahlen in jeder Sprache mit Dezimalpunkt wie `[2.5, -1]`. |
| `connect` | Genau eine Wahl | Liste aus 2 bis 50 Paaren von Zahlen zwischen −1.000.000 und 1.000.000 einschließlich | Zwei bis 50 der Reihe nach verbundene Punkte wie die Messwerte `[[0, 1.2], [1, 1.9], [2, 3.1]]`. Die Linie endet am ersten und letzten Punkt. Alle Punkte `[x, y]` liegen im Diagramm und verwenden Achseneinheiten. Schreibe Zahlen mit Dezimalpunkt wie `[2.5, -1]`. |
| `function` | Genau eine Wahl | Text | Kurve wie `2*sin(x)` oder `x^2/4 - 1` mit höchstens 192 Zeichen. Erlaubt sind `x`, Dezimalzahlen, Klammern, `+`, `-`, `*`, `/` durch eine Konstante ungleich null, `^` mit einer ganzen Zahl von 0 bis 8, `sin` und `cos`. Nur der Graph wird gedruckt. |
| `label` | Optional | Text | Name der Linie wie `$g$`, daneben als Inline-Text ohne Lücke gedruckt. |

Mehr dazu in der [Anleitung](plots.md#linien).

### Punkt

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `at` | Pflicht | Paar von Zahlen zwischen −1.000.000 und 1.000.000 einschließlich | Ein Punkt `[x, y]` in Achseneinheiten. Schreibe Zahlen in jeder Sprache mit Dezimalpunkt wie `[2.5, -1]`. |
| `label` | Optional | Text | Name des Punkts wie `N` oder `$S$`, daneben als Inline-Text ohne Lücke gedruckt. |

Mehr dazu in der [Anleitung](plots.md#punkte).

### Abbildung in einer Reihe oder neben Text

Es gelten die Felder der [Abbildung](#abbildung) mit der folgenden Abweichung.

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `width` | Standard `1` | Zahl größer als 0 bis einschließlich 1 oder Länge | Breite der Abbildung in einer Reihe oder neben Text als Anteil der eigenen Spalte größer als 0 bis 1 oder als Länge wie `60mm`. Standard ist 1 für die ganze Spalte. |

Mehr dazu in der [Anleitung](figures.md#bildreihen-und-text-neben-bildern).

### Block mit Bild und Text

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `figure` | Pflicht | [Abbildung in einer Reihe oder neben Text](#abbildung-in-einer-reihe-oder-neben-text) | Abbildung in einer eigenen Spalte mit `src` oder `plot`, `alt`, `caption` und weiteren Angaben. Sie zählt bei der Nummerierung aller Abbildungen mit. |
| `items` | Pflicht | Liste mit mindestens einem [Eintrag neben dem Bild](#eintrag-neben-dem-bild) | Inhalt neben der Abbildung in Lesereihenfolge mit `text`, `heading` und `part`. |
| `ratio` | Standard `0.35` | Zahl von 0,2 bis 0,8 | Anteil der Bildspalte an der Textbreite von 0.2 bis 0.8. Standard ist 0.35. |
| `position` | Standard `right` | `left` oder `right` | Position der Abbildung rechts (`right`, Standard) oder links (`left`) von den Einträgen. |

Mehr dazu in der [Anleitung](figures.md#bildreihen-und-text-neben-bildern).

### Eintrag neben dem Bild

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `text` | Genau eine Wahl | Text | Textblock mit Absätzen, Listen und abgesetzten Formeln. Nutze einen wörtlichen Block mit `text: \|`. |
| `heading` | Genau eine Wahl | Text | Zwischenüberschrift in der Aufgabe als Inline-Text. |
| `part` | Genau eine Wahl | [Teilaufgabe](#teilaufgabe) ohne `page_break` oder `span` | Teilaufgabe (a, b, c) neben der Abbildung mit `id` und `prompt`. Optional sind etwa `work`, `solution` und `result`. Der Block bleibt auf einer Seite. `page_break` und Felder der Größe `fill` sind ausgeschlossen. |

### Tabelle

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `id` | Optional | Text | Dauerhafter Schlüssel wie `pendulum` oder `part-b`. Er beginnt mit einem Buchstaben und enthält Kleinbuchstaben, Ziffern und einzelne Bindestriche. Er muss im Dokument eindeutig sein. `main` ist reserviert. |
| `head` | Pflicht | Liste mit mindestens einem Text | Eine Überschrift pro Spalte als Inline-Text ohne Lücke. Bei `transpose` beschriftet jede Überschrift eine Zeile. |
| `rows` | Pflicht | Liste mit mindestens einer Zeile aus mindestens einem Text, der leer sein darf | Zeilen als Listen mit genau einer Zelle je Eintrag in `head`, in derselben Reihenfolge. Mit `transpose` wird jede Zeile zur Spalte. Zellen enthalten Inline-Text. Schreibe `'1.0'` als Text, damit die Null erhalten bleibt. `{{answer}}` erzeugt eine Lücke mit Antwort in Musterlösung und Ergebnisübersicht. `''` bleibt immer leer, `'–'` steht für einen fehlenden Messwert. |
| `caption` | Optional | Text | Beschriftung als Inline-Text nach „Tabelle n“ über der Tabelle. |
| `align` | Optional | Liste aus `left`, `center`, `right` oder `decimal` | Ausrichtung je Überschrift als `left` (Standard), `center`, `right` oder `decimal` am ersten Punkt oder Komma. Bei `transpose` gilt sie weiterhin je Überschrift, dann für die entsprechende Zeile. |
| `widths` | Optional | Liste aus Zahlen größer als 0 bis einschließlich 1 oder `auto` | Pro Spalte ein Anteil der Textbreite größer als 0 bis 1 oder `auto` (Standard) für die Breite der breitesten Zelle. Die Summe ist höchstens 1. Unvereinbar mit `transpose`. |
| `transpose` | Standard `false` | `true` oder `false` | Mit `true` steht jede Überschrift als Zeilenbeschriftung links neben den Werten, etwa bei einer Messreihe. Standard ist `false`. |

Mehr dazu in der [Anleitung](authoring.md#tabellen-und-hinweise).

### Hinweis

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `id` | Optional | Text | Dauerhafter Schlüssel wie `pendulum` oder `part-b`. Er beginnt mit einem Buchstaben und enthält Kleinbuchstaben, Ziffern und einzelne Bindestriche. Er muss im Dokument eindeutig sein. `main` ist reserviert. |
| `kind` | Pflicht | `definition`, `rule`, `formula`, `example` oder `warning` | Art des Hinweises als `definition`, `rule`, `formula`, `example` oder `warning`. Sie bestimmt die gedruckte Bezeichnung. |
| `title` | Optional | Text | Titel als Inline-Text nach der Bezeichnung der Hinweisart. |
| `text` | Pflicht | Text | Inhalt des Hinweises mit Absätzen, Listen und abgesetzten Formeln. Nutze einen wörtlichen Block mit `text: \|`. |

Mehr dazu in der [Anleitung](authoring.md#tabellen-und-hinweise).

### Wortliste

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `words` | Pflicht | Liste mit mindestens 2 Texten | Mindestens zwei Wörter, Wendungen oder Formeln als Inline-Text ohne Lücken. Die Klasse sieht alle Einträge in einer Reihenfolge, die sich aus den Einträgen selbst ergibt. |

Mehr dazu in der [Anleitung](authoring.md#wortliste).

### Codebeispiel

| Feld | Verwendung | Wert | Bedeutung |
| --- | --- | --- | --- |
| `id` | Optional | Text | Dauerhafter Schlüssel wie `pendulum` oder `part-b`. Er beginnt mit einem Buchstaben und enthält Kleinbuchstaben, Ziffern und einzelne Bindestriche. Er muss im Dokument eindeutig sein. `main` ist reserviert. |
| `language` | Optional | Text | Programmiersprache wie `python` für andere Programme. Sie erscheint nicht im Druck. |
| `numbers` | Standard `false` | `true` oder `false` | Mit `true` bekommt jede Zeile eine Nummer ab 1. Standard ist `false`. |
| `body` | Pflicht | Text | Code mit Einrückung und Leerzeilen wie eingegeben, 1 bis 40 Zeilen ohne Umbruch. Verwende einen wörtlichen Block mit `body: \|`. Lücken sind ausgeschlossen. |
| `caption` | Optional | Text | Beschriftung über dem Code als Inline-Text. |

Mehr dazu in der [Anleitung](authoring.md#codebeispiele).
