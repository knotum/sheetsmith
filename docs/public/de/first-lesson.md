# Deine erste Unterrichtsstunde vorbereiten

Nimm ein fertiges Arbeitsblatt zur Addition von Brüchen, passe eine Aufgabe an und teile das Blatt aus.
Die frei erfundenen Aufgaben sind für Klasse 6 und etwa 20 Minuten gedacht.

[Installiere zuerst Sheetsmith](index.md#sheetsmith-installieren). Führe die Befehle in deinem Arbeitsblattordner aus.
Gib in einem neuen Terminal zuerst `cd my-sheets` ein. Falls der Ordner noch fehlt, lege ihn an und wechsle hinein.

```sh
mkdir my-sheets
cd my-sheets
```

Für andere Fächer gibt es [weitere fertige Stunden (englisch)](../../../README.md#adapt-a-finished-lesson).

## Die Vorlage kopieren

Lege ein Arbeitsblatt unter dem Namen der Vorlage an. Das Beispiel, das dabei entsteht, ersetzt du gleich.

```sh
sheetsmith new maths/brueche-addieren --lang de
```

Gibt es bereits ein Blatt mit diesem Namen, bricht der Befehl ohne Änderungen ab. Fehlt das Fach `maths`,
zeigt dir die Fehlermeldung die Zeile, die du in der Konfiguration ergänzen musst.

1. Öffne die [fertige Vorlage](../../../fixtures/content/documents/maths/brueche-addieren/document.yaml) auf GitHub.
   Kopiere mit _Copy raw file_ über dem Text die gesamte Datei.
2. Öffne in `my-sheets` die Datei `documents/maths/brueche-addieren/document.yaml` mit einem Texteditor.
3. Markiere alles, füge die Vorlage ein und speichere. Vom Beispiel soll nichts übrig bleiben.

Die Vorlage enthält die eigene Lizenz `MIT`. Sie steht später in der Fußzeile. Die erste Zeile mit `#` ist
ein Kommentar und erscheint nicht auf dem Blatt.

Prüfe das Blatt und erstelle die PDFs.

```sh
sheetsmith check brueche-addieren --require-key
sheetsmith build brueche-addieren
```

`--require-key` meldet auch Teilaufgaben, die in der Ergebnisübersicht fehlen.
In `build/brueche-addieren/` findest du vier PDFs mit je einer Seite.

| Teilaufgabe | Lernziel |
| --- | --- |
| a) und b) | Die Regel oben auf dem Blatt anwenden und bei b) zusätzlich kürzen |
| c) | Einen typischen Fehler erkennen, bei dem Zähler und Nenner getrennt addiert wurden |
| d) | Die Regel auf eine Sachaufgabe übertragen. Hier kannst du die Schwierigkeit anpassen |

Siehst du noch einen Klassenausflug ins Museum, wiederhole die Schritte 1 bis 3.

## Nur Teilaufgabe d ändern

Deine Schülerin oder dein Schüler kam mit a) bis c) gut zurecht und braucht jetzt eine schwierigere Aufgabe d)?
Suche gegen Ende von `documents/maths/brueche-addieren/document.yaml` nach `id: wanderung`.
Ersetze diese Teilaufgabe und behalte die Einrückung bei.

```yaml
  - part:
      id: wanderung
      prompt: |
        Eine Gruppe wandert $\frac{3}{4}$ Stunde bis zum See und dann $\frac{5}{6}$ Stunde bis zur Hütte.
        Wie viele Stunden wandert sie insgesamt? Schreibe das Ergebnis als gemischte Zahl.
      work: { squares: 30mm }
      solution: |
        Der gemeinsame Nenner ist 12. Erweitere $\frac{3}{4}$ mit 3 und $\frac{5}{6}$ mit 2:

        $$\frac{3}{4} + \frac{5}{6} = \frac{9}{12} + \frac{10}{12} = \frac{19}{12} = 1\frac{7}{12}$$
      result: Die Gruppe wandert insgesamt $1\frac{7}{12}$ Stunden.
```

- Ändere `prompt`, `solution` und `result` immer zusammen. `check` rechnet die Aufgabe nicht nach.
- Behalte die `id` bei. Dieser feste Bezeichner erscheint nicht im Druck.
- Lass die übrigen Abschnitte unverändert. So bleiben a) bis c) erhalten.

## Änderungen ansehen

Während du etwas ausprobierst, kann Sheetsmith nach jedem Speichern die Schülerfassung neu erstellen.

```sh
sheetsmith watch brueche-addieren --variant write
```

Öffne `build/brueche-addieren/brueche-addieren.pdf`. Sobald `Waiting for changes…` erscheint,
kannst du den Befehl mit Strg+C beenden. Für eine einmalige Änderung reicht ein einzelner Durchlauf.

```sh
sheetsmith build brueche-addieren --variant write
```

Beide Befehle aktualisieren nur die Schülerfassung. Führe zum Schluss wie [oben](#die-vorlage-kopieren)
`check` und `build` aus. Lies auch die Musterlösungen und die Ergebnisübersicht.

## Eine Namenszeile ergänzen

Die Vorlage hat keine Namenszeile. Ersetze in `document.yaml` den Eintrag `header_fields: []` durch folgende Zeile.

```yaml
header_fields: [name]
```

`[name, date]` ergänzt das Datum. Die Zeile erscheint nur auf Seite 1 der Schülerfassungen.

Auf A4 passt das Blatt weiterhin auf eine Seite. Für das Format Letter setzt du `squares` bei a) und b) auf `15mm`
und bei d) auf `25mm`. Ergänze bei `build` und `handout` jeweils `--paper letter`. Soll Letter für den ganzen
Ordner gelten, setze stattdessen `paper: letter` auf der obersten Ebene von `sheetsmith.config.yaml`.

## Mit einer Seite auskommen

`max_pages` begrenzt die Schülerfassung auf eine Seite. Setzt du bei d) auf A4 `squares: 60mm`,
bricht die Erstellung mit `layout/page-budget` ab. Mit `--png` siehst du den Grund.

```sh
sheetsmith build brueche-addieren --variant write --png
```

Unter `build/brueche-addieren/overflow/write/` zeigt `page-1.png` die letzte erlaubte Seite und `page-2.png`
die erste überzählige Seite. Hier ist d) auf die zweite Seite gerutscht. Du hast zwei Möglichkeiten.

- Verkleinere das Schreibfeld, etwa mit `squares: 30mm` in d).
- Erlaube unter `max_pages` mit `write: 2` eine zweite Seite.

Die Bilder sind nur für dich bestimmt. Beim nächsten Durchlauf verschwinden sie wieder.
Mehr dazu findest du unter [Seitenlimits](commands.md#seitenlimits-und-seitenbericht).

## Eine Regel vor die Aufgaben setzen

Die Vorlage verwendet `items` für eine Liste von Teilaufgaben a), b), c) ohne nummerierte Hauptaufgaben.
Eine `note` als erster Eintrag steht über allen Teilaufgaben.

Mit `problems` hat jede nummerierte Aufgabe eine eigene Liste `items`. Vor Aufgabe 1 können nur `lead` und
`given` stehen. Setze die Regel als ersten Eintrag in die Liste der passenden Aufgabe.

```yaml
problems:
  - id: ueben
    title: Üben
    items:
      - note:
          kind: rule
          text: Suche zuerst einen gemeinsamen Nenner.
      - part:
          id: achtel
          prompt: Berechne $\frac{1}{2} + \frac{1}{8}$.
          work: { squares: 20mm }
          solution: $\frac{4}{8} + \frac{1}{8} = \frac{5}{8}$
          result: $\frac{5}{8}$
```

Die Regel steht dann unter der Überschrift „Aufgabe 1 · Üben“. Ein Dokument enthält entweder `items` oder
`problems`. Für eine kurze Stunde zu einem Thema reicht `items`.

## Das Blatt austeilen

```sh
sheetsmith handout brueche-addieren
```

Der neue Ordner `handout/brueche-addieren/` enthält nur die Schüler-PDF. Prüfe sie vor der Weitergabe.

1. Öffne die PDF und lies jede Seite.
2. Lass dir auch den Text ausgeben, der auf der Seite unsichtbar bleibt.

   ```sh
   sheetsmith inspect handout/brueche-addieren/brueche-addieren.pdf
   ```

3. Suche deine Lösungen im Titel, im Seitentext und in den Alternativtexten. Dort erscheinen Formeln als LaTeX.
   In dieser Vorlage zeigt nur das Beispiel im Merksatz eine fertige Summe. Die falsche Summe in c) gehört zur Aufgabe.

Der Bericht bleibt auf deinem Computer. Er sucht nicht nach Lösungen. Du beurteilst selbst, was sichtbar sein darf.
Unter [PDF-Inhalte prüfen](handout.md#den-inhalt-der-pdf-prüfen) erfährst du, was die einzelnen Abschnitte zeigen
und wo die Grenzen liegen.

Drucke die PDF oder gib den geprüften Ordner weiter. **Teile niemals `build/` oder `document.yaml`.**
Beide enthalten die Antworten.

Nach einer Änderung führst du `handout` erneut aus. Die erste Ausgabe bleibt erhalten, die neue liegt in
`brueche-addieren_2`. Prüfe die neue PDF unter dem neuen Pfad.

## Die nächste Stunde auf dieser aufbauen

Entscheide zuerst, ob du das Blatt bearbeitest oder kopierst.

| Situation | Vorgehen |
| --- | --- |
| Du korrigierst einen Fehler oder arbeitest noch an der Stunde | Bearbeite das vorhandene Blatt. Frühere Schülerausgaben bleiben unverändert |
| Du brauchst eine andere Fassung für ein neues Schuljahr oder eine andere Person | Erstelle eine Kopie. Die alten Aufgaben und Lösungen bleiben verfügbar |

Suche für die Kopie das Blatt aus dem Vorjahr. Jedes Suchwort muss in Fach, Thema oder Titel vorkommen.

```sh
sheetsmith list 'mathematik brüche'
```

Die letzte Zeile des Treffers nennt den Quellpfad. Verwende ihn mit einem neuen Kurznamen.

```sh
sheetsmith new maths/brueche-addieren-2 --from documents/maths/brueche-addieren/document.yaml
```

Ändere `title` und die Aufgaben in der neuen `document.yaml`. Das bisherige Blatt bleibt unverändert.
`new` überschreibt nie ein Blatt. Ist der Name vergeben, erscheint `new/exists`. Wähle dann einen anderen.
Hier siehst du, [was kopiert wird](commands.md#ein-arbeitsblatt-kopieren).

## Ein zweites Fach hinzufügen

Ein neuer Ordner kennt nur das Fach des ersten Blatts. Bevor du die
[Physikstunde](../../../fixtures/content/documents/physics/widerstand/document.yaml) übernimmst,
ergänze in `sheetsmith.config.yaml` unter `subjects` die Zeile für Physik.

```yaml
subjects:
  maths: { en: Maths, de: Mathematik }
  physics: { en: Physics, de: Physik }
```

```sh
sheetsmith new physics/widerstand --lang de
```

Fehlt die Zeile, legt Sheetsmith nichts an und zeigt dir die Ergänzung. Ersetze wie [oben](#die-vorlage-kopieren)
das Beispiel durch die Vorlage. Die Physikvorlage beginnt mit `# yaml-language-server: …` für Texteditoren.
[Entferne diese Zeile](commands.md#eine-zeile-für-den-editor). Sheetsmith funktioniert mit und ohne sie.

Jetzt kannst du [andere Schreibfelder wählen](authoring.md#platz-zum-schreiben-und-seitenumbrüche)
oder [die Farben ändern](themes.md).
