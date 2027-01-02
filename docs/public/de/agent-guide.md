# Ein Arbeitsblatt mit einem KI-Agenten erstellen

Gib einem Agenten einen Auftrag für ein druckfertiges Arbeitsblatt. Danach kannst du gezielt eine Aufgabe
ändern und die anderen unverändert lassen. Alle Schritte funktionieren auch von Hand.

Sheetsmith selbst enthält keine KI. Der Agent muss auf deinem Rechner Befehle ausführen, Dateien bearbeiten
und PNG-Bilder ansehen können. Ein Webchat ohne Zugriff auf diese Funktionen reicht dafür nicht aus.

## Auftrag zum Kopieren

Ersetze den Teil unter der Trennlinie durch deinen Auftrag. Lass Namen und andere persönliche Daten weg.

```text
Erstelle mit Sheetsmith auf diesem Computer ein Arbeitsblatt. Der Befehl lautet ~/.local/bin/sheetsmith.
Verwende immer diesen vollständigen Pfad. Arbeite in ~/my-sheets und lege den Ordner bei Bedarf an.
Falls der Befehl fehlt, installiere ihn für mein Benutzerkonto ohne sudo.
curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh
Lies https://docs.knotum.io/de/sheetsmith/agent-guide und folge der Anleitung.
Falls du die Seite nicht öffnen kannst, gehe so vor.
1. Lies "new --help", erstelle das Blatt mit "new <subject>/<slug>" und ersetze das Beispiel in document.yaml.
   Alle Felder stehen in ~/.local/share/sheetsmith/<version>/schema/document.v1.json.
2. Schreibe Antworten nur in solution, result, Lücken wie {{4 cm}}, correct oder die Paare von matching.
   Alles andere kann die Klasse sehen, auch Überschriften und Alternativtexte.
3. Führe "check <slug> --require-key" und dann "build <slug> --png" aus.
   Sieh dir jede Seite an und löse jede Aufgabe selbst.
4. Erstelle die Schülerausgabe mit "handout <slug>" und führe "inspect" für die genannte PDF aus.
   Vergleiche Text, Alternativtexte und Metadaten mit den Antworten. Berichte mir das Ergebnis.
Zeige mir die Seiten, bevor du eine Schülerausgabe erstellst.
Gib niemals build/ oder document.yaml weiter. Beide enthalten die Antworten.
Ändere weder Sheetsmith selbst noch meine anderen Blätter. Frag bei Namens- oder Versionskonflikten nach.
Sag mir, was du nicht prüfen konntest.
---
Kurzname mit Fach: physics/spring. Sprache: Englisch. Klasse 8, 20 Minuten, eine A4-Seite.
Thema: Die Verlängerung einer Feder ist proportional zur Kraft.
Die Lernperson kann Tabellen lesen, verwechselt aber die Achsen eines Diagramms.
Daten: 1 N verlängert die Feder um 2 cm.
a) Tabelle von 0 bis 4 N mit zwei fehlenden Werten vervollständigen.
b) Werte auf kariertem Papier einzeichnen.
c) Verlängerung für 5 N vorhersagen und auf drei Zeilen begründen.
Ich brauche Musterlösungen und eine Ergebnisübersicht mit einem Eintrag für jede Teilaufgabe.
```

Ein guter Auftrag nennt Niveau, Umfang, Lernschwierigkeiten, Daten und den nötigen Platz zum Schreiben.
Lass den Agenten seine weiteren Annahmen offenlegen.

Soll der Agent selbstständig arbeiten, ersetze „Zeige mir die Seiten …“ durch
`Du darfst ohne Rückfrage eine lokale Schülerausgabe erstellen. Gib sie nicht weiter.`
Über die Weitergabe entscheidest du.

Der Agent fragt eventuell vor der Installation nach. Lies dazu, [was die Installation ändert](install.md#was-der-befehl-macht).

## Wo die Befehle laufen

In den Beispielen steht `sheetsmith`. **Als Agent verwendest du `~/.local/bin/sheetsmith`**, da deine Shell
die Kurzform möglicherweise nicht kennt. Beide starten dasselbe Programm. Führe alle Befehle im
Arbeitsblattordner aus. Wenn jeder Befehl in einer neuen Shell startet, wechsle zuerst dorthin.

```sh
mkdir -p ~/my-sheets
cd ~/my-sheets
~/.local/bin/sheetsmith --version
```

Fehlt die Datei, [installiere Sheetsmith](install.md). Die angezeigte Version ist der Standard. Bei einem
vorhandenen Projekt bestimmt `tool` in `sheetsmith.config.yaml` die Version für Blätter und Schema.
Sheetsmith wählt sie offline aus. Frag vor der Installation einer fehlenden Version oder einer Änderung der
festgelegten Version nach.

## 1. Datei anlegen

```sh
sheetsmith new physics/spring --lang en --title 'Stretching a spring'
```

Für ein deutsches Blatt verwendest du `--lang de` und trägst in der Datei `lang: de` ein.

Du kannst auch [ein Blatt suchen](commands.md#ein-arbeitsblatt-finden), etwa mit
`sheetsmith list 'physics forces' --format json`, und es mit `new --from` und seinem Wert für `file`
[kopieren](commands.md#ein-arbeitsblatt-kopieren). Lies `documents` auch bei Status 1. Ein unfertiger Entwurf an
anderer Stelle kann diesen Status auslösen, obwohl die Treffer gültig sind. Setze Pfade mit Leerzeichen
oder Sonderzeichen in der Shell in Anführungszeichen.

Fehlt in einem vorhandenen Ordner das Fach `physics`, nennt die Fehlermeldung die nötige Zeile für die
Konfiguration. Ersetze das gesamte Beispiel in `documents/physics/spring/document.yaml` für diesen Auftrag
durch das folgende englische Blatt.

```yaml
schema: 1
kind: worksheet
lang: en
title: Stretching a spring
subject: physics
level: { from: 8 }
duration: 20
topic: Forces
max_pages: { write: 1, compact: 1 }
lead: |
  Weights hang from a spring. The extension is how much longer the spring gets.
  It grows in proportion to the force.
items:
  - part:
      id: readings
      prompt: |
        Complete the table.
      work:
        table:
          head: [Force, Extension]
          align: [center, center]
          transpose: true
          rows:
            - [0 N, 0 cm]
            - [1 N, 2 cm]
            - [2 N, '{{4 cm}}']
            - [3 N, 6 cm]
            - [4 N, '{{8 cm}}']
  - part:
      id: diagram
      prompt: |
        Plot the extension against the force. Use one square for 1 N and one square for 1 cm.
      work: { graph: 60mm, x: force in N, y: extension in cm, ticks: true }
      solution:
        - text: |
            Plot the five pairs of values and join them with a ruler.
        - figure:
            plot:
              x: { from: 0, to: 5, step: 1, label: force in N }
              y: { from: 0, to: 9, step: 1, label: extension in cm }
              lines:
                - { connect: [[0, 0], [4, 8]] }
              points:
                - { at: [0, 0] }
                - { at: [1, 2] }
                - { at: [2, 4] }
                - { at: [3, 6] }
                - { at: [4, 8] }
            alt: A straight line from the origin to 4 newtons and 8 centimetres.
            width: 0.4
      result: a straight line from the origin to 4 N and 8 cm
  - part:
      id: predict
      prompt: |
        Predict the extension for a force of 5 N. Give a reason.
      work: { lines: 3 }
      solution: |
        Each newton stretches the spring by 2 cm, so 5 N stretch it by 5 · 2 cm = 10 cm.
      result: 10 cm, because each newton adds 2 cm
```

Lösungen gehören ausschließlich in `solution`, `result`, Lücken wie `{{4 cm}}`, die `correct`-Markierungen
von Auswahlaufgaben und die Paare von `matching`. Die Klasse bekommt die Paare getrennt.
Die Schüler-PDF kann alle anderen Angaben enthalten, auch Titel und Beschriftungen.
Der Alternativtext `alt` einer Abbildung ist auf Papier unsichtbar. Er lässt sich aus der PDF auslesen.

**Alternativtexte für Diagramme.** Nenne in `alt` die Achsen mit Einheiten und Bereichen sowie ein oder zwei
ablesbare Punkte. Lass die gesuchten Punkte aus. „Eine steigende Gerade“ reicht nicht aus. Wenn nach dem
Weg eines Fahrrads in 10 s und seiner Geschwindigkeit gefragt wird, eignet sich zum Beispiel dieser Text.

```yaml
alt: >-
  Distance in metres (0 to 100) against time in seconds (0 to 30). A straight line
  starts at the origin and passes through the grid points 5 s, 20 m and 25 s, 100 m.
```

Damit lässt sich beides berechnen, ohne dass der Text die Ergebnisse verrät.

Für a) steht in der Ergebnisübersicht `Extension: 2 N → 4 cm; 4 N → 8 cm`. Wähle eindeutige Zeilen- und
Spaltenbeschriftungen. Sind sie ungeeignet, erscheinen die Antworten in
[Druckreihenfolge](authoring.md#tabellen-zum-ausfüllen). Muss die Einheit mit ins Feld, gehört sie in die Lücke.
Verwende `result` für eine zusätzliche Antwort. Wiederholte Lückenlösungen erscheinen sonst doppelt.

## 2. Prüfen und PDFs erstellen

```sh
sheetsmith check spring --require-key --format json
sheetsmith build spring --png --format json
```

Führe die Befehle nacheinander aus. Starte `build` nur, wenn `check` mit Status 0 endet.
Die Standardausgabe enthält JSON. Jeder Eintrag unter `errors` nennt die Stelle, `code`, `message` und `hint`.
Öffne nach dem Erstellen die unter `pngs` im [Bericht](commands.md#maschinenlesbarer-bericht-zur-ausgabe) genannten
Bilder. Im Ordner können ältere Dateien liegen.

`--require-key` meldet jedes `part` [ohne Eintrag in der Ergebnisübersicht](commands.md#eine-vollständige-ergebnisübersicht-verlangen).
Schon ein Eintrag genügt, selbst bei zwei Fragen. Kein Befehl prüft die Vollständigkeit oder Richtigkeit
der Antworten. Löse jede Aufgabe selbst.

## 3. Jede Seite ansehen

Status 0 sagt wenig über die Qualität des Blatts aus. Öffne jedes PNG und prüfe die folgenden Punkte.

- **`write`** – Ist alles lesbar und in der richtigen Reihenfolge? Reicht der Platz? Der Graph braucht hier
  mindestens acht Kästchen nach oben. Keine Lösung darf sichtbar sein.
- **`compact`** – Jede Aufgabe muss ohne Schreibfeld verständlich bleiben. Anweisungen wie „Begründe“
  gehören in `prompt`. Eine [Feldbeschriftung](authoring.md#platz-zum-schreiben-und-seitenumbrüche) ohne Lücke
  verschwindet mit den Linien.
- **`solution`** – Löse die Aufgaben anhand der Schülerfassung. Vergleiche Rechenweg, Zahlen, Einheiten und Graph.
- **`key`** – Jeder Eintrag muss zur Musterlösung passen und die ganze Frage beantworten.
- **Auftrag** – Stimmen Niveau und Länge? Sind alle gewünschten Aufgaben enthalten?

Trenne Zahl und Einheit bei Bedarf mit einem geschützten Leerzeichen wie in `8 €` (U+00A0).
Füge das Zeichen direkt in den `|`-Block ein. Für eine Programmausgabe schreibst du `` `total` = {{6}} ``
mit der [Lücke außerhalb der Backticks](text-math.md#yaml-und-text).

Berichte über deine Prüfung, Annahmen und offene Punkte. Kannst du keine Bilder öffnen, sage das ausdrücklich
und überlasse die Sichtprüfung einer Person.

## 4. Eine Teilaufgabe ändern

> Ersetze c). Frage, welche Kraft die Feder um 7 cm verlängert. Gib karierten Platz für den Rechenweg.
> Lass a) und b) unverändert.

Bearbeite nur den Abschnitt mit der ID `predict`.

```yaml
  - part:
      id: predict
      prompt: |
        Which force stretches the spring by 7 cm? Show your working.
      work: { squares: 60mm }
      solution: |
        Each newton stretches the spring by 2 cm. 7 ÷ 2 = 3.5, so the force is 3.5 N.
      result: 3.5 N
```

- Ändere `prompt`, `work`, `solution` und `result` zusammen, damit keine alte Antwort stehen bleibt.
- Erhalte jede `id` und verwende sie für Verweise wie `[@predict]`. Im
  [Blatt zu den Zeitformen](../../../fixtures/content/documents/english/tenses/document.yaml) erscheint `[@house]` als d).
  Verschiebst du den Satz eine Position nach oben, verweist die Frage automatisch auf c).
- Lass den Rest einschließlich Formatierung unverändert. Vergleiche die Datei mit der alten Fassung,
  etwa mit `git diff` in einem Git-Ordner.

Wiederhole Schritt 2 und 3 für alle vier Fassungen. Eine längere Aufgabe kann die anderen verschieben.

Wenn du selbst bearbeitest, erstellt `watch` nach jedem Speichern die Schülerfassung neu.

```sh
sheetsmith watch spring --variant write
```

Der Befehl läuft bis Strg+C. Als Agent wiederholst du deshalb besser `check` und `build`.

## 5. Fehler beheben

Gehe zu `file`, `line` und `column`. Lies `hint`, behebe die Ursache und wiederhole denselben Befehl.
Behalte die vereinbarten Aufgaben, Lösungen und Grenzen bei.

| Code | Beispiel | Korrektur |
| --- | --- | --- |
| `schema/wrong-type` | `result: 3.5` ist eine Zahl | Schreibe Text wie `result: 3.5 N` oder `result: '3.5'` |
| `schema/column-count` | In einer Zeile fehlt eine Zelle | Eine Zelle pro `head`-Eintrag, `''` für eine leere Zelle |
| `lint/missing-key-entry` | Eine Zeichenaufgabe hat nur `solution` | Ergänze `result` mit den erwarteten Punkten |
| `layout/page-budget` | `squares: 120mm` braucht eine zweite Seite | Beachte den Hinweis unten |
| `new/exists` | Der Kurzname ist vergeben | Lass das Blatt unverändert. Frag nach oder wähle einen anderen Namen |
| `build/busy` | Ein anderer Befehl verwendet den Ordner | Warte auf dessen Ende und versuche es erneut |
| `config/tool-version` | Das Projekt benötigt eine andere Version | Frag, ob du [die Version installieren oder das Projekt aktualisieren](commands.md#programmversion-prüfen) sollst |

**Bei Platzmangel** gibt es für die betroffene Fassung keine PDF. `pngs` bleibt leer. Ist das der einzige
Fehler und eine Seite erlaubt, nennt `hint` die überschüssige Höhe. Bei `squares: 120mm` in c) erscheint diese Meldung.

```text
The content is about 23.4 mm too tall for one page.
```

Die Kästchen haben 5 mm Abstand. Ziehe also 25 mm ab. `squares: 95mm` passt.
Orientiere dich am Hinweis, weil ganze Blöcke auf die zweite Seite rutschen können. Nennt er einen
Seitenumbruch, hilft Kürzen nicht. Siehe [Seitenlimits](commands.md#wie-viel-gekürzt-werden-muss).

Mit `--png` stehen unter `overflow` die letzte erlaubte und die erste überzählige Seite als Bilder.

```text
build/spring/overflow/write/page-1.png
build/spring/overflow/write/page-2.png
```

Hier ist c) komplett verschoben. Kürze dort, wo Platz übrig ist. Lass genug Platz für die Antwort.

**Bei widersprüchlichen Vorgaben**, etwa einem längeren c) auf einer Seite bei unverändertem a) und b),
kürze zuerst nur die angeforderte Änderung. Reicht das nicht, lass die anderen Aufgaben und `max_pages`
unverändert und erstelle keine Schülerausgabe. Beschreibe den Konflikt und die Folgen jeder Option.
Die Person, die den Auftrag erteilt hat, entscheidet.

## 6. Schülerausgabe erstellen

Erstelle die Ausgabe, wenn die Seiten freigegeben wurden oder wenn der Auftrag eine lokale Ausgabe ohne
Rückfrage erlaubt und du jede Seite geprüft hast.

```sh
sheetsmith handout spring --png
```

Der Befehl erstellt nur einen lokalen Ordner. Ausschließlich die Lehrkraft entscheidet über die Weitergabe.
Teile nur den neu genannten Ordner. **Gib niemals `build/` oder `document.yaml` weiter.**
Darin stehen auch dann Lösungen, wenn du zuletzt nur Schülerfassungen erstellt hast.

`--png` schreibt zusätzlich private Bilder nach `build/spring/` und listet sie getrennt auf.
Sieh dir alle Vorschaubilder oder jede Seite der PDF im neuen Ordner an. Prüfe danach den Inhalt unter dem ausgegebenen Pfad.

```sh
sheetsmith inspect handout/spring/spring.pdf
```

Vergleiche Titel, Seitentext, Lesereihenfolge, Alternativtexte und Metadaten mit den Antworten.
Der Bericht erkennt Lösungen nicht selbst und [kann nicht alles lesen](handout.md#den-inhalt-der-pdf-prüfen).
Er läuft lokal und versendet nichts. Sag der Lehrkraft, was du gelesen hast und was offen bleibt.
Sie sollte die PDF vor der Weitergabe selbst ansehen.

Ohne `--png` entfernt `handout` frühere PNGs dieser Schülerfassung aus `build/`.
Erstelle nach jeder Änderung eine neue Ausgabe.

## Felder nachschlagen

| Gesucht | Anleitung |
| --- | --- |
| Linien, Kästchen, Koordinatensystem oder Seitenumbruch | [Schreibfelder](authoring.md#platz-zum-schreiben-und-seitenumbrüche) |
| Kästchen zum Ankreuzen | [Auswahl und Aussagen](authoring.md#auswahl-und-richtig-falsch-aussagen) |
| Paare zum Zuordnen | [Zuordnung](authoring.md#zuordnungen) |
| Wörter zur Auswahl | [Wortliste](authoring.md#wortliste) |
| Werte- oder Messtabelle | [Tabellen zum Ausfüllen](authoring.md#tabellen-zum-ausfüllen) |
| Programmcode oder Ausgabe | [Codeblöcke](authoring.md#codebeispiele) |
| Graph oder Funktionskurve | [Diagramme](plots.md) und [Funktionen](plots.md#funktionen) |
| Formeln, Einheiten und Lücken | [Text und Mathematik](text-math.md) |
| Ein Schlüssel mit Werten und Standard | [Feldreferenz](fields.md) |
