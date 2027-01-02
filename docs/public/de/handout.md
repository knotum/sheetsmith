# Schülerfassungen verteilen

Mit `handout` erzeugst du die Schüler-PDFs eines Arbeitsblatts in einem neuen, leeren Ordner.
Gib nur diesen Ordner weiter. In `build/` liegen auch Musterlösungen, Ergebnisübersichten und
weitere Dateien mit Antworten.

Führe das Beispiel in deinem Arbeitsblattordner aus. `class-trip` ist das Beispiel aus
[Dein erstes Arbeitsblatt](index.md#ein-blatt-anlegen).

```sh
sheetsmith handout class-trip
```

```text
Handout: handout/class-trip
  class-trip.pdf (write, 1 page)
Created 1 student PDF. Read the pages before you share the folder.
```

Öffne die PDF im angegebenen Ordner und lies jede Seite. [Prüfe auch den Inhalt der Datei](#den-inhalt-der-pdf-prüfen).
Für die erste Schülerausgabe geht das so.

```sh
sheetsmith inspect handout/class-trip/class-trip.pdf
```

Vergleiche Seitentext, Alternativtexte und Metadaten vor der Weitergabe mit der Lehrkraftfassung.
Der Bericht erkennt nicht, welcher Text eine Lösung verrät. Verwende bei späteren Ausgaben den
neuen Pfad, den `handout` ausgibt.

## Optionen

| Option | Wirkung |
| --- | --- |
| `--variant write\|compact` | Wählt eine Schülerfassung. Für beide Varianten wiederholen. Standard ist `write` |
| `--root <dir>` | Wählt den [Inhaltsordner](commands.md#inhalte-prüfen) mit deinen Arbeitsblättern |
| `--paper a4\|letter` | Überschreibt das Papierformat aus der Konfiguration |
| `--out <new-directory>` | Legt den angegebenen Ordner relativ zum Arbeitsverzeichnis an |
| `--png` | Erzeugt zusätzlich [Vorschaubilder für deine Prüfung](#vorschaubilder) außerhalb der Schülerausgabe |
| `--format text\|json` | Gibt Text (Standard) oder JSON aus |

Mit `write` kann die Klasse direkt auf das Blatt schreiben. Gib bei `compact` zusätzlich Papier aus.
Eine [offene Messtabelle](authoring.md#tabellen-zum-ausfüllen) zeigt in dieser Variante zum Beispiel nur
eine Zeile als Vorlage, auch wenn die Aufgabe mehrere Messungen verlangt.

Gib genau einen Kurznamen an. `solution` und `key` sind ausgeschlossen. `publish` in der Konfiguration
oder im Dokument hat hier keine Wirkung. Wie bei [`build`](commands.md#pdfs-erstellen) prüft Typst die
PDFs auf Einhaltung von PDF/UA-1.

## Vorschaubilder

Mit `--png` bekommst du im selben Durchlauf auch Bilder der Seiten.

```sh
sheetsmith handout class-trip --png
```

Bei der zweiten Schülerausgabe dieses Arbeitsblatts erscheint diese Meldung.

```text
Handout: handout/class-trip_2
  class-trip.pdf (write, 1 page)
Created 1 student PDF. Read the pages before you share the folder.
Private review images, not in the handout. Do not share them or their folder:
  build/class-trip/class-trip-1.png (write)
```

Die Bilder stammen aus demselben Durchlauf wie die PDFs. Du erhältst pro Seite und gewählter Variante
ein Bild. Die Bilder bleiben in `build/<slug>/` neben Dateien mit Antworten. Ihre Namen richten sich
nach `suffixes` in der Konfiguration. Der nächste Aufruf von `build` oder `handout` für dieses Blatt
kann sie ersetzen oder löschen. Alternativtexte und Metadaten sind darauf unsichtbar.
[Prüfe deshalb auch den PDF-Inhalt](#den-inhalt-der-pdf-prüfen).

## Ordner- und Dateinamen

Ohne `--out` entsteht `handout/<slug>/` im Inhaltsordner. Ist der Name belegt, wählt Sheetsmith den
nächsten freien Namen aus `<slug>_2`, `<slug>_3` und so weiter. Frühere Ausgaben bleiben erhalten.
Der Unterstrich unterscheidet die zweite Ausgabe von `quiz` (`quiz_2`) vom Arbeitsblatt `quiz-2`.
Eine Nummer, die zum Namen eines anderen Arbeitsblatts im Inhaltsordner führen würde, wird übersprungen.
Gelöschte Ordnernamen werden wieder frei. Die höchste Zahl bezeichnet also nicht immer die neueste Ausgabe.
Gib den Ordner weiter, den der Befehl nennt.

Für `--out` muss der übergeordnete Ordner schon existieren, der Zielordner selbst muss neu sein.
Bei einem vorhandenen Ordner, einer Datei oder einem Link meldet Sheetsmith `handout/exists`, selbst
bei einem leeren Ordner. Ein Ziel unter `build/` oder `documents/` im Inhaltsordner führt zu
`handout/folder`. Das gilt auch für `handout/` selbst, unabhängig von der Groß- und Kleinschreibung,
und für Ziele innerhalb seiner Unterordner. Einen neuen Ordner direkt unter `handout/` darfst du anlegen.

Für `write` heißt die Datei immer `<slug>.pdf`, für `compact` immer `<slug>-compact.pdf`.
`suffixes` bestimmt die Dateinamen in `build/`. Ein Fehler dort könnte Schülerfassung und Musterlösung
vertauschen. Deshalb gelten für die Ausgabe feste Namen. Der Befehl übernimmt für jede Variante genau
die PDF, die sein eigener Durchlauf meldet. Er durchsucht keine Ordner.

Nur du kannst den neuen Ordner öffnen (Modus `700`). Passe die Rechte bei Bedarf selbst an, wenn
andere Personen am selben Rechner darauf zugreifen sollen.

Verwaltest du deine Inhalte mit Git, ergänze die `.gitignore` im Inhaltsordner um diese Zeilen.

```gitignore
/build/
/handout/
```

Der Schrägstrich am Anfang beschränkt die Regeln auf diese beiden Ordner. Sonst würde Git auch ein
Arbeitsblatt oder Fach namens `handout` auslassen.

## In einem Skript verwenden

```sh
sheetsmith handout class-trip --variant write --variant compact --format json
```

Nach den beiden Beispielen oben sieht die Ausgabe so aus.

```json
{
  "root": ".",
  "slug": "class-trip",
  "handout": "handout/class-trip_3",
  "files": [
    {
      "variant": "write",
      "file": "handout/class-trip_3/class-trip.pdf",
      "pages": 1
    },
    {
      "variant": "compact",
      "file": "handout/class-trip_3/class-trip-compact.pdf",
      "pages": 1
    }
  ],
  "errors": [],
  "notes": []
}
```

Mit `--png` enthält der Bericht zusätzlich `previews` mit einem Eintrag pro Variante.

```json
"previews": [
  { "variant": "write", "pngs": ["build/class-trip/class-trip-1.png"] }
]
```

Das sind die privaten Vorschaubilder in Seitenreihenfolge. Gib nur die Dateien aus `files` weiter.
Ohne `--png` fehlt `previews`. Bei einem Fehler bleibt das Feld leer, selbst wenn einzelne Bilder
entstanden sind.

Alle Pfade beziehen sich auf das Arbeitsverzeichnis. Bei einem Fehler steht in `handout` der Wert
`null`, `files` bleibt leer und `errors` enthält die Diagnosen im Format von `check`. Unter `notes`
können [unfertige Arbeitsblätter](commands.md#andere-unfertige-arbeitsblätter) auftauchen. Sie sind
in der Schülerausgabe nicht enthalten. Der Exitcode ist 0 bei einer vollständigen Ausgabe, 1 bei einem
Fehler und 2 bei falschem Aufruf. Im letzten Fall erscheint nur eine Meldung auf der Standardfehlerausgabe.

## Wenn die Ausgabe fehlschlägt

Scheitert eine von zwei Varianten, erhältst du keine der beiden. Behebe den Fehler an der genannten
Stelle und rufe den Befehl erneut auf.

| Code | Was du tun kannst |
| --- | --- |
| `build/busy` | Im selben Inhaltsordner läuft bereits `build`, `check` oder `handout`. Warte, bis der Befehl fertig ist |
| `build/lock` | Stelle sicher, dass `build/` ein beschreibbarer Ordner ist, und starte `handout` erneut |
| `handout/exists` | Wähle einen neuen Namen für `--out` oder lass die Option weg |
| `handout/folder` | Lege den übergeordneten Ordner für `--out` an oder wähle ein Ziel außerhalb von `build/`, `documents/` und früheren Ausgaben |
| `handout/write` | Prüfe Schreibrechte und freien Speicherplatz am Ziel |

Weitere Diagnosen findest du in der [Fehlerreferenz](error-codes.md).

Wie `build` erzeugt der Befehl die gewählten Varianten unter `build/<slug>/`. Er ersetzt dort ihre PDFs
und `pages.json` und löscht frühere PNGs dieser Varianten. Mit `--png` entstehen neue Bilder. Scheitert
nur die Seitenbegrenzung, bekommst du [Bilder der betroffenen Seiten](commands.md#sehen-was-nicht-mehr-passt).
PDFs und PNGs anderer Varianten bleiben normalerweise erhalten.
[Lies nach, wann ältere Dateien verschoben oder entfernt werden](commands.md#pdfs-erstellen).
Scheitert die Prüfung, löscht der Befehl normalerweise alle PDFs und PNGs dieses Arbeitsblatts aus
`build/`, auch die Musterlösungen. Bei einem [Hinweis `build/cleanup-skipped`](commands.md#inhalte-prüfen)
können ältere Kopien übrig sein. Behalte diese Dateien für dich und teile nur eine frische Schülerausgabe.

Bei einem Abbruch während des Kopierens kann ein leerer Ordner oder ein versteckter Ordner namens
`.sheetsmith-handout-*` zurückbleiben. Lösche ihn. In einem sichtbaren Ordner liegt nie eine
unvollständige Ausgabe.

## Den Inhalt der PDF prüfen

Eine PDF enthält auch Text, der auf der Seite unsichtbar ist. Gib den Pfad deiner Datei an, um ihn
zu lesen.

```sh
sheetsmith inspect handout/class-trip/class-trip.pdf
```

Der Bericht nennt zuerst die Datei und die Seitenzahl. Danach folgen diese Abschnitte.

| Abschnitt | Worauf du achten solltest |
| --- | --- |
| Document properties, Custom properties, XMP metadata | Titel, Autorinnen und Autoren, Datumsangaben und zusätzliche Schlüssel |
| Bookmarks | Überschriften, die der PDF-Reader neben der Seite anzeigt |
| Page n: text with header and footer | Gesamter Seitentext. Brüche und andere Formeln erscheinen in Einzelteilen |
| Page n: tagged reading order, [alt text] | Text in der Reihenfolge der PDF-Tags mit Alternativtexten in Klammern. Kopf- und Fußzeile fehlen hier |
| Alt texts, Actual texts | Alle Beschreibungen und Ersatztexte in Anführungszeichen. Formeln haben LaTeX als Alternativtext. `\u{a0}` steht für ein geschütztes Leerzeichen wie in „Figure 1“ |
| Links and annotations, Attachments | Ziele, Anmerkungen und Dateinamen. Anhänge bleiben geschlossen |
| Limits | Was sich nicht auslesen ließ, etwa die Lesereihenfolge einer PDF ohne Tags |

Das Erstellungsdatum richtet sich nach der [Revision des Arbeitsblatts (englisch)](../../dev/architecture.md#revision-and-reproducibility).
Fehlt sie, kann in den PDF-Eigenschaften der 1. Januar 1970 stehen. Die neueste Kopie findest du im
Ordner aus dem letzten erfolgreichen `handout`-Aufruf.

Suche in der Lesereihenfolge nach Lücken. Bei einer Tabelle mit drei Lücken siehst du dort womöglich
dreimal `[[Lücke]]` und unter **Alt texts** **sechsmal** `[Lücke]`. Eine PDF kann dieselbe Beschriftung
in der Struktur und im Seiteninhalt speichern. Der Bericht listet beide Vorkommen zur Prüfung auf.

Vergleiche den Bericht mit deinen Lösungen. Der Befehl sucht nicht nach Antworten und erteilt keine
Freigabe. Text in Bildern oder als Form gezeichneter Text bleibt ihm verborgen. Sieh dir deshalb auch
die Seiten an. Der Bericht für eine Lehrkraftfassung enthält die Antworten. Behalte ihn für dich.

Wie ein Screenreader Formeln, Tabellen und Ersatztexte vorliest, hängt vom jeweiligen Programm ab.
Der Bericht nutzt dieselben Tags und zeigt die Zeichen auf der Seite. Ersatztexte führt er getrennt auf.
Überschriften, Listen und Tabellenstruktur erkennst du darin nicht. Hör dir das Blatt mit der Software
an, die deine Schülerin oder dein Schüler verwendet.

Für Skripte gibt es `--format json`. Bei einer PDF ohne Tags hat `readingOrder` in JSON den Wert `null`.

Der Befehl liest eine lokale Datei und schreibt keine Dateien. Exitcode 0 bedeutet nur, dass der Bericht
ausgegeben wurde. Bei 1 mit `inspect/unreadable` ließ sich die Datei nicht lesen, etwa weil sie fehlt,
beschädigt oder passwortgeschützt ist. Exitcode 2 steht für einen falschen Aufruf, etwa mit einer URL
oder zwei Dateien. Beide Fehler erscheinen auch mit `--format json` nur auf der Standardfehlerausgabe.

## Was du selbst prüfen musst

Beim Erstellen der Schülerfassung entfernt Sheetsmith `solution`, `result`, `answer`, `hints`, `mistakes`,
Lückenantworten, Markierungen richtiger Auswahlmöglichkeiten und die Zuordnung passender Paare.
Dein eigener Text kann trotzdem eine Lösung verraten. Prüfe vor dem Verteilen besonders diese Stellen.

- **Antworten an der falschen Stelle** können in Aufgabenstellung, Titel, Bildunterschrift, Tabelle,
  vorgegebenen Werten, Startcode, Feldbeschriftung oder in einem [Codebeispiel](authoring.md#codebeispiele)
  außerhalb der Lösung stehen, etwa in einem Kommentar.
- **Alternativtexte** von Abbildungen sind auf der Seite unsichtbar. Screenreader lesen sie vor und
  jeder kann sie auslesen. Beschreibe, was zu sehen ist, ohne die Lösung zu verraten.
  [Ein Diagramm als Beispiel](agent-guide.md#1-datei-anlegen) zeigt, wie das geht.
- **Abbildungen** können eingezeichnete Lösungen enthalten. Text in SVGs lässt sich suchen und kopieren.
- **Metadaten und Fußzeile** enthalten den Titel, `authors` und die vom Design vorgesehenen Angaben,
  standardmäßig auch einen Revisionsvermerk. Der Kurzname steht im Dateinamen. Vermeide Namen wie
  `test-answers-7b`.

[Den Inhalt der PDF prüfen](#den-inhalt-der-pdf-prüfen) zeigt dir die unsichtbaren Teile.

Der Ausgabeordner ist ein gewöhnlicher Ordner. Später hinzugefügte Dateien werden nicht geprüft und
Programme mit deinen Rechten können ihn verändern. Erzeuge nach jeder Änderung am Arbeitsblatt eine
neue Ausgabe, damit alle Dateien zusammenpassen.
