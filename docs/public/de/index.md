# Dein erstes Arbeitsblatt

Installiere Sheetsmith, passe ein fertiges Arbeitsblatt an und drucke es für deine Klasse aus.
Du brauchst einen Computer mit macOS oder Linux. [Windows wird noch nicht unterstützt](install.md#systemvoraussetzungen).

Wenn ein KI-Agent das Blatt für dich schreiben soll, kannst du ihm direkt [diesen Auftrag geben](agent-guide.md#auftrag-zum-kopieren).

## Sheetsmith installieren

Sheetsmith hat kein eigenes Fenster. Du gibst die Befehle in einem Textfenster ein, dem Terminal.

1. Öffne ein Terminal. Drücke auf dem Mac die Befehlstaste und die Leertaste, tippe `Terminal` und drücke die
   Eingabetaste. Unter Linux findest du das Terminal in der Programmsuche.
2. Kopiere diese Zeile ins Terminal und drücke die Eingabetaste.

   ```sh
   curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh
   ```

Das Skript lädt rund 80 MB herunter und installiert Sheetsmith für dein Benutzerkonto. Du brauchst kein Passwort.
Unter [Installieren, aktualisieren und entfernen](install.md) erfährst du, was sich auf deinem Computer ändert
und wie du das Skript vorher lesen kannst.

Zum Schluss siehst du `Sheetsmith … is ready.` mit der Versionsnummer. In den letzten Zeilen steht, wie es
weitergeht. Auf den meisten Computern liest du dort unter anderem Folgendes.

```text
Open a new terminal. There you can type:
  sheetsmith --help
```

Schließe das Terminal und öffne wie in Schritt 1 ein neues. Prüfe, ob die Installation geklappt hat.

```sh
sheetsmith --version
```

Du solltest nur die Versionsnummer sehen. Falls das Terminal den Befehl nicht findet oder die Installation
abbricht, findest du [hier Hilfe](install.md#probleme-bei-der-installation).

## Ein Blatt anlegen

Lege einen Ordner an, wechsle hinein und erstelle das Beispielblatt.

```sh
mkdir my-sheets
cd my-sheets
sheetsmith new maths/class-trip --lang en
```

Ein neues Terminal startet normalerweise in deinem persönlichen Ordner. Dort findest du nun `my-sheets`.
Führe alle weiteren Befehle auf dieser Seite in `my-sheets` aus. Öffnest du ein neues Terminal, gib zuerst
`cd my-sheets` ein.

`maths` ist das Fach, `class-trip` der Kurzname des Blatts. Mit `--lang en` erhältst du genau das englische
Beispiel, das wir gleich bearbeiten. Für ein deutsches Arbeitsblatt verwendest du `--lang de`.

## PDFs erstellen

Sheetsmith zeigt dir die nächsten beiden Befehle zum Kopieren an.

```sh
sheetsmith check class-trip
sheetsmith build class-trip
```

`check` sucht nach Fehlern. `build` erstellt in `build/class-trip/` vier PDFs.

| Datei | Inhalt |
| --- | --- |
| `class-trip.pdf` | Zwei Aufgaben mit Platz zum Schreiben |
| `class-trip-compact.pdf` | Dieselben Aufgaben ohne Platz zum Schreiben |
| `class-trip-solution.pdf` | Musterlösungen mit hervorgehobenen Ergebnissen |
| `class-trip-key.pdf` | Nur die Ergebnisse |

Gib unter macOS `open .` ein, unter Linux `xdg-open .`. Dann öffnet sich `my-sheets` im Finder oder Dateimanager.
Öffne dort `build` und anschließend `class-trip`.

**Gib den Ordner `build` niemals weiter.** Er enthält die Lösungen. Erstelle für deine Klasse eine
[eigene Schülerausgabe](#das-blatt-austeilen).

## Eine Aufgabe ändern

Öffne in `my-sheets` die Datei `documents/maths/class-trip/document.yaml` mit einem Texteditor wie TextEdit
auf dem Mac. Verwende reinen Text. Eine Textverarbeitung wie Word ist ungeeignet. Suche diesen Ausschnitt.

```yaml
- part:
    id: duration
    prompt: |
      How many minutes does the train journey take?
    work: { lines: 2 }
    solution: |
      It is 20 minutes from 8:40 to 9:00 and another 25 minutes to 9:25.
    result: The journey takes 45 minutes.
```

Ersetze `lines: 2` durch `lines: 4`. Lass die Leerzeichen am Zeilenanfang stehen. Speichere die Datei und führe
`check` und `build` erneut aus. In `class-trip.pdf` hat die Aufgabe jetzt vier Schreiblinien. Die drei anderen PDFs
sehen aus wie vorher, denn nur die erste Fassung enthält Schreiblinien.

Während du am Blatt arbeitest, kann Sheetsmith die PDFs auch
[nach jedem Speichern neu erstellen](commands.md#beim-bearbeiten-neu-erstellen).

Für eine eigene Aufgabe änderst du `prompt`, `solution` und `result` zusammen. Die Schülerfassungen lassen
`solution` und `result` weg. **Alles in `prompt` ist sichtbar.** Passe anschließend `title`, `topic`, `level`, `lead`
und `given` am Anfang der Datei an.

Bei einem Fehler nennt `check` die Stelle und gibt unter `hint:` einen Hinweis zur Korrektur.
`document.yaml:45:11` bedeutet Zeile 45, Spalte 11. Prüfe auch die Zeile davor. Solange der Fehler besteht,
entfernt `build` die PDFs dieses Blatts. Der nächste erfolgreiche Durchlauf erstellt sie wieder.

## Das Blatt austeilen

```sh
sheetsmith handout class-trip
```

Sheetsmith erstellt die Schülerfassung neu und legt sie allein in einem neuen Ordner ab.

```text
Handout: handout/class-trip
  class-trip.pdf (write, 1 page)
Created 1 student PDF. Read the pages before you share the folder.
```

Öffne die PDF in diesem Unterordner von `my-sheets` und lies jede Seite. PDFs enthalten auch unsichtbare Texte.
[Prüfe deshalb den Inhalt](handout.md#den-inhalt-der-pdf-prüfen) der ersten Ausgabe mit diesem Befehl.

```sh
sheetsmith inspect handout/class-trip/class-trip.pdf
```

Vergleiche Text, Alternativtexte und Metadaten mit deinen Lösungen. Der Bericht listet auf, was in der PDF steht.
Du entscheidest, ob etwas eine Lösung verrät.

Drucke die PDF in Originalgröße (100 %) aus oder gib ausschließlich den geprüften Schülerordner weiter.

Nach Änderungen führst du `handout` erneut aus. Du erhältst `class-trip_2`. Der erste Ordner bleibt bestehen.
Prüfe die PDF unter dem neuen Pfad. Für beide Schülerfassungen ergänzt du `--variant write --variant compact` und
[prüfst jede Datei einzeln](handout.md#was-du-selbst-prüfen-musst).

Wenn du Git nutzt, trage `/build/` und `/handout/` in die `.gitignore` von `my-sheets` ein.
Auch die Dateien `document.yaml` enthalten Lösungen. Gib deiner Klasse keinen Zugriff auf das Repository.

## Was `new` angelegt hat

Im neuen Ordner findest du neben dem Blatt die Datei `sheetsmith.config.yaml`. Sie enthält die gemeinsamen
Einstellungen. Hier siehst du ein Beispiel für Version 0.1.0. In deiner Datei steht unter `tool` die Version,
mit der du den Ordner angelegt hast.

```yaml
# The settings of every worksheet in this folder. A new subject gets a line under subjects.
tool: 0.1.0
lang: en
subjects:
  maths: { en: Maths, de: Mathematik }
```

Auch nach einem [Update](install.md#aktualisieren) bleibt `tool` gleich, bis du
[das Projekt aktualisierst](commands.md#ein-projekt-aktualisieren).

Für das nächste Blatt führst du in `my-sheets` wieder `new` mit einem anderen Kurznamen aus.
Für ein weiteres Fach ergänzt du vorher unter `subjects` zum Beispiel `physics: { en: Physics, de: Physik }`.

Wenn du ein Blatt wiederverwenden möchtest, entscheide zuerst, ob du es
[bearbeiten oder kopieren](first-lesson.md#die-nächste-stunde-auf-dieser-aufbauen) willst.

Als Nächstes kannst du [eine fertige Stunde vorbereiten](first-lesson.md),
[eine Aufgabe hinzufügen](authoring.md#dokumente-aufgaben-und-teilaufgaben),
[eine Formel schreiben](text-math.md#formeln) oder [Platz zum Schreiben einplanen](authoring.md#platz-zum-schreiben-und-seitenumbrüche).
In der Referenz findest du [alle Optionen von `new`](commands.md#ein-arbeitsblatt-anlegen).
