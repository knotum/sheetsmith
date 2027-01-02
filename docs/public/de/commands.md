# Befehle und Ausgabe

Führe die Beispiele nach der [Installation](install.md) in deinem Arbeitsblattordner aus. Sie verwenden
das Blatt `class-trip` aus [Dein erstes Arbeitsblatt](index.md#ein-blatt-anlegen). `sheetsmith --help` listet
die verfügbaren Befehle auf. Das sind `setup`, [`update`](install.md#aktualisieren), [`upgrade`](#ein-projekt-aktualisieren),
`new`, `list`, `check`, `build`, `watch`, `handout` und `inspect`. Einen Befehl zum Veröffentlichen
gibt es noch nicht.

Für die Hilfe zu einem einzelnen Befehl ergänze `--help` oder `-h`.

```sh
sheetsmith check --help
```

Du siehst Aufruf, Optionen, Standardwerte und Beispiele zum Kopieren. Selbst bei anderen fehlerhaften
Argumenten wird nichts weiter ausgeführt. Der Exitcode ist 0. Soll `--help` selbst ein Wert sein,
hänge ihn mit `=` an, etwa `--title='--help'`. Nach einem eigenständigen `--` ist er ein gewöhnliches
Argument.

Auch die Beispiele in der Hilfe bauen auf einem Arbeitsblatt auf. Beginne in einem leeren Ordner
mit dem ersten Beispiel aus `new --help`. Die Beispiele für `update` funktionieren mit Internetzugang
in jedem Ordner. `inspect` liest die PDF aus dem ersten Beispiel von `handout --help`. Führe dieses
deshalb zuerst aus.

Direkt nach einer Option ohne Wert ist der Aufruf mehrdeutig, etwa bei `build --variant --help`.
Das kann zu einem Aufruffehler mit Exitcode 2 führen. Ergänze den Wert oder lass die Option weg.

## Programmversion prüfen

```sh
sheetsmith --version
```

Dieser Befehl zeigt in jedem Ordner die Standardversion. Die Version eines Projekts steht unter `tool`
in seiner `sheetsmith.config.yaml`. Wenn du etwa [Sheetsmith aktualisierst](install.md#aktualisieren) und
von 0.1.0 auf 0.2.0 wechselst, arbeitet ein Projekt mit `tool: 0.1.0` weiter mit 0.1.0.
Ein neues Projekt beginnt mit 0.2.0.

Der installierte Befehl sucht die nächste Konfiguration im aktuellen Ordner oder darüber.
Mit `--root` liest er sie im angegebenen Ordner. In einem vorhandenen Projekt laufen `check`, `build`,
`watch`, `handout`, `list` und `new` genau mit der dort festgelegten Version. Das geht offline und
lässt die Standardversion unverändert.

Fehlt die Version, stoppt der Befehl mit `config/tool-version`, bevor er etwas erzeugt oder entfernt.
Folge dem Hinweis, um genau diese Version zu installieren. Jede Installation setzt ihre Version als
Standard. Die zweite Zeile im Hinweis stellt den vorherigen Standard wieder her. Du kannst auch
[das Projekt aktualisieren](#ein-projekt-aktualisieren), wenn du eine bereits installierte neuere Version
verwenden möchtest.

## Ein Projekt aktualisieren

Beende vor dem Versionswechsel alle laufenden `watch`-Prozesse mit Strg+C. Bewahre eine private Kopie
des Ordners für den Seitenvergleich auf. Sieh dir im Originalordner zunächst die geplante Änderung an
und wende sie dann an.

```sh
sheetsmith upgrade --dry-run
sheetsmith upgrade
```

Beide Befehle zeigen bisherige und neue Version. Du kannst jeweils `--root <dir>` ergänzen.
Nur `tool` in der `sheetsmith.config.yaml` dieses Projekts ändert sich. Kommentare, Formatierung,
Arbeitsblätter, bisherige Ausgaben und Schülerkopien bleiben erhalten. Das funktioniert offline,
auch wenn die alte Version fehlt. Braucht das Projekt eine neuere Version als dein Standard,
[aktualisiere zuerst Sheetsmith](install.md#aktualisieren). Ist die Konfigurationsdatei selbst ein
symbolischer Link, ersetze ihn vor dem Wechsel durch eine eigene Kopie.

In einem gemeinsam genutzten Ordner sollte die Person, der die Datei gehört, das Update ausführen.
Der Befehl ersetzt die Konfiguration. Kann er Eigentümer, Gruppe oder grundlegende Zugriffsrechte
nicht beibehalten, bricht er ab. Prüfe besondere Zugriffsregeln im Anschluss.

Prüfe danach alle Arbeitsblätter im Projekt und erzeuge sie neu.

```sh
sheetsmith check
sheetsmith build --png
```

Vergleiche Seitenzahlen, Umbrüche und Ergebnisübersichten mit deiner Kopie. Bestehende Schülerausgaben
behalten ihre alten PDFs. Erstelle für die Weitergabe eine neue [Schülerausgabe](handout.md).

## Ein Arbeitsblatt anlegen

```sh
sheetsmith new maths/percentages
sheetsmith new maths/ausflug --lang de --title 'Ausflug ins Museum'
```

`new <subject>/<slug>` schreibt ein vollständiges Beispiel zum Bearbeiten nach
`documents/<subject>/<slug>/document.yaml`. Danach zeigt Sheetsmith die passenden Befehle für
`check` und `build` an. Fach und Kurzname beginnen jeweils mit einem Buchstaben und bestehen aus
Kleinbuchstaben a bis z, Ziffern und einzelnen Bindestrichen.

| Option | Wirkung |
| --- | --- |
| `--root <dir>` | Wählt einen Inhaltsordner oder den Ort für einen neuen |
| `--lang de\|en` | Sprache des Beispiels. Standard ist `lang` aus der Konfiguration, in einem neuen Ordner `en` |
| `--title <text>` | Ersetzt den Beispieltitel. Beginnt er mit einem Bindestrich, schreibe etwa `--title='-5 degrees'` |
| `--from <document.yaml>` | [Kopiert ein Arbeitsblatt](#ein-arbeitsblatt-kopieren). Lässt sich weder mit `--lang` noch mit `--title` kombinieren |

**In einem vorhandenen Inhaltsordner** ergänzt der Befehl das Dokument und lässt die Konfiguration
unverändert. Er findet den Ordner wie `check`. Fehlt das Fach oder dessen Name in der gewählten Sprache,
zeigt die Fehlermeldung genau die Zeile, die du unter `subjects` ergänzen musst.

**Ohne vorhandenen Inhaltsordner** schreibt der Befehl zusätzlich eine `sheetsmith.config.yaml` mit
Programmversion, Sprache und Fach. Dafür reicht eine der folgenden Voraussetzungen.

- Du gibst mit `--root` einen neuen Ordner oder einen Ordner ohne `documents`, `build` und
  `sheetsmith.config.yaml` an. Andere Dateien darin bleiben unverändert.
- Dein aktueller Ordner ist leer. Versteckte Einträge wie `.git` zählen nicht mit.

Ein neuer Inhaltsordner darf weder in einem anderen Inhaltsordner noch im Installationsordner
von Sheetsmith liegen.

`documents` und der Fachordner müssen echte Ordner sein. `new` lehnt dort symbolische Links ab,
obwohl `check` und `build` einem verlinkten `documents` folgen.

Wähle einen Kurznamen, der in allen Fächern frei ist. Auch ein
[unfertiger Entwurf](#andere-unfertige-arbeitsblätter) kann den Namen belegen. `new` überschreibt
keine Datei. Scheitert der Befehl, entfernt er seine gerade angelegten Dateien und Ordner wieder.

### Ein Arbeitsblatt kopieren

```sh
sheetsmith new maths/class-trip-2 --from documents/maths/class-trip/document.yaml
```

Gib mit `--from` die `document.yaml` eines Blatts aus diesem oder einem anderen Inhaltsordner an.
Der Pfad gilt relativ zum aktuellen Ordner. Beide Projekte müssen dieselbe Sheetsmith-Version verwenden.
Für die Kopie gelten die obigen Regeln. Das Original wird nur gelesen. Für eine
[fertige Unterrichtsstunde (englisch)](../../../README.md#adapt-a-finished-lesson) kannst du
[das Beispiel durch die Vorlage ersetzen](first-lesson.md#die-vorlage-kopieren).
Diese Vorlagen nennen Sprache und Lizenz selbst und brauchen keine Bilddateien. Ergänze bei anderen
Beispielen aus Sheetsmith gegebenenfalls `lang: en` und `license: MIT` und kopiere die unter `src`
genannten Bilder mit.

- **Kopiert werden** die unveränderte `document.yaml` und die über `src` eingebundenen Bilder an
  denselben relativen Ort im neuen Ordner. Notizen, Skripte und PDFs bleiben zurück.
- **Fach und Sprache bleiben gleich.** Verwende in `<subject>/<slug>` das ursprüngliche Fach. Ein neuer
  Inhaltsordner übernimmt Sprache und Fachbezeichnungen.
- **Für Design, Papierformat, `header_fields` und Lizenz** gelten die Vorgaben des Zielordners.
  Die Kopie kann deshalb anders aussehen.

Halte die Pfade innerhalb des Arbeitsblatts. Schreibe in einem Ordner `drawing` etwa
`src: figures/lens.svg`. Der längere Pfad `../drawing/figures/lens.svg` funktioniert vielleicht
im Original, würde aber nach dem Kopieren nach `drawing-2` weiterhin das Originalbild lesen.
Der Befehl lehnt diese Kopie ab und schlägt den kürzeren Pfad vor.

Hat das Arbeitsblatt kein eigenes `license` und unterscheiden sich die beiden Inhaltsordner, nennt
eine Zeile mit `note:` die Lizenz vor und nach dem Kopieren. `new` trägt keine Lizenz für dich ein.
Kläre vor der Weitergabe, welche Lizenz gilt, und ergänze sie als `license` in der neuen `document.yaml`.

Ändere den Titel in der neuen `document.yaml`. Lehnt der Befehl die Kopie ab, entsteht keine neue Datei.

| Code | Korrektur |
| --- | --- |
| `new/exists` | Wähle einen anderen Kurznamen |
| `config/missing-document` | Repariere den genannten Entwurf oder wähle einen anderen Kurznamen |
| `new/from-file` | Gib eine `documents/<subject>/<slug>/document.yaml` unterhalb einer `sheetsmith.config.yaml` an, ohne symbolische Links |
| `new/from-subject` | Verwende das Fach aus dem Hinweis |
| `new/from-language` | Im Original fehlt `lang` und dein Inhaltsordner hat eine andere Standardsprache. [Verwende einen eigenen Ordner](#in-einen-ordner-mit-anderer-sprache-kopieren) |
| `new/from-figure` | Verwende den vorgeschlagenen lokalen `src`-Pfad. Halte das Bild selbst in einem sichtbaren Ordner ohne Links. Stammt es aus einem Skript, ergänze `source` und `license` in der Abbildung |

Alle anderen Fehler liegen an der genannten Stelle im Original oder in einer Konfiguration.
Korrigiere sie zuerst dort.

#### In einen Ordner mit anderer Sprache kopieren

Ein Arbeitsblatt ohne `lang` übernimmt die Sprache seiner Konfiguration. Ist sie Englisch, lehnt ein
deutscher Inhaltsordner die Kopie ab. Sonst entstünden deutsche Beschriftungen auf englischem Text.
Gehört dir das Original, ergänze darin `lang: en` und kopiere es erneut.

Soll das Original unverändert bleiben, kopiere es in einen neuen Inhaltsordner. Dieser übernimmt
die Sprache. Angenommen, das Original liegt im Nachbarordner `english`.

```text
sheetsmith new physics/spring --root ../my-sheets-en --from ../english/documents/physics/spring/document.yaml
```

Du kannst dort weiterarbeiten. Möchtest du das Blatt in deinen deutschen Inhaltsordner übernehmen,
ergänze `lang: en` in `../my-sheets-en/documents/physics/spring/document.yaml` und kopiere anschließend
diese Datei.

```text
sheetsmith new physics/spring --from ../my-sheets-en/documents/physics/spring/document.yaml
```

#### Eine Zeile für den Editor

Manche Vorlagen beginnen mit `# yaml-language-server: $schema=../../../../../schema/document.v1.json`.
Der Pfad führt den Editor zur Liste der erlaubten Felder. In deinem Ordner zeigt er meist ins Leere.
Der Editor meldet dann eventuell ein fehlendes Schema. `check` und `build` ignorieren die Zeile.
Lösche sie oder [richte die Vervollständigung ein](authoring.md#vervollständigung-im-editor) und passe den
Pfad an. `new --from` kopiert diese Zeile unverändert.

## Ein Arbeitsblatt finden

```sh
sheetsmith list 'museum mathematik'
```

```text
ausflug  Ausflug ins Museum
  Mathematik · year 5 · de · Rechnen im Alltag
  documents/maths/ausflug/document.yaml
1 of 4 worksheets matched "museum mathematik".
```

Die letzte Zeile jedes Eintrags enthält den Pfad für [`new --from`](#ein-arbeitsblatt-kopieren).
Du kannst ihn im selben Ordner direkt in eine POSIX-Shell einfügen. Bei Leerzeichen und anderen
Sonderzeichen steht er in Anführungszeichen. Einem führenden Bindestrich stellt Sheetsmith `./` voran.
Ohne Suchbegriff zeigt `list` alle Arbeitsblätter. Der Befehl schreibt nichts und funktioniert auch
während `build` oder `watch` läuft.

Ein Blatt passt, wenn jedes Suchwort irgendwo in Kurzname, Fach, Titel, Thema, Einheit, Schlagwörtern
oder Sprache vorkommt. Groß- und Kleinschreibung spielen keine Rolle. `linear` findet auch „Lineare“.
Ein Wort mit einem oder zwei Buchstaben muss allein stehen. So findet `list de` die deutschen Blätter.
Das Fach zählt in jeder Sprache der Konfiguration. `Mathematik` findet also auch englische Blätter.
Klassenstufe und Dauer werden angezeigt, aber bei der Suche ausgelassen.

**Fehlerhafte Arbeitsblätter** überspringt Sheetsmith und nennt sie unabhängig von der Suche unter den
Treffern. Dasselbe gilt für Ordner ohne `document.yaml`. Der Exitcode ist dann 1. Die Treffer darüber
sind weiterhin gültig.

```text
documents/maths/sums/document.yaml:14:15 list/invalid-document the worksheet "sums" is not listed, it has errors: schema/wrong-type
  hint: Run sheetsmith check sums with the same --root for the details. They can quote answers.
```

Ein doppelt verwendeter Kurzname führt ebenfalls zu Exitcode 1. Beide Blätter erscheinen in der Liste.
Für eine Suche ohne Treffer gilt Exitcode 0.

Für andere Programme liefert `sheetsmith list … --format json` folgende Felder.

| Feld | Bedeutung |
| --- | --- |
| `root` | Inhaltsordner oder `null`, wenn keiner gefunden wurde |
| `query` | Suchwörter mit je einem Leerzeichen dazwischen. Ohne Suchanfrage leer |
| `documents` | Treffer mit `slug`, `subject`, `subject_name`, `title`, `topic`, `unit`, `level`, `lang`, `duration` in Minuten, `tags` und `file`. `level` ist `"uni"` oder `{ from, to, school }`. Fehlende Angaben haben den Wert `null` |
| `searched` | Anzahl durchsuchter Arbeitsblätter |
| `skipped` | Pfade, die sich nicht durchsuchen ließen |
| `errors` | Wie bei [`check`](#inhalte-prüfen) |
| `notes` | Immer leer. Das Feld gehört zur JSON-Ausgabe aller Befehle |

Pfade beziehen sich auf das Arbeitsverzeichnis. Sie erhalten keine Anführungszeichen für die Shell.
Die Ausgabe enthält Aufgaben oder Antworten nur dann, wenn jemand sie in Titel, Thema, Einheit oder
Schlagwörter geschrieben hat. Die [Entwurfsnotizen (englisch)](../../specs/list.md) erklären die Gründe.

## Inhalte prüfen

```sh
sheetsmith check
sheetsmith check class-trip --format json
```

Der Ordner mit deiner `sheetsmith.config.yaml` ist der Inhaltsordner. Ohne `--root` sucht Sheetsmith
die Datei im aktuellen Ordner und von dort aufwärts bis zum ersten Treffer. Mit `--root ~/my-sheets`
wählst du den Inhaltsordner von überall aus. Ohne Kurznamen prüft der Befehl alle Dokumente, mit
Kurznamen ein einzelnes. Beachte auch die Regeln für [unfertige Blätter](#andere-unfertige-arbeitsblätter).

Mit `--root .` wählst du den aktuellen Ordner. Ein leerer Wert wie `--root ""` beendet den Befehl mit
Exitcode 2, bevor er ein Arbeitsblatt liest oder schreibt. Für die automatische Suche lass die Option weg.

Diagnosen haben die Form `path:line:col code message`, gefolgt von einer Zeile mit `hint:`.
Die zugehörige Regel findest du über den Code in der [Fehlerreferenz](error-codes.md).
Sieht ein unbekannter Schlüssel nach einem Tippfehler bei genau einem erlaubten Schlüssel aus,
beginnt der Hinweis mit einem Vorschlag. Bei `work: { liens: 4 }` steht dort `Did you mean "lines"?`,
danach folgen alle erlaubten Schlüssel. Sheetsmith ändert die Datei nicht. `--format json` liefert
strukturierte Diagnosen und nennt die geschriebenen IR-Dateien. Der Exitcode ist 0 bei Erfolg,
1 bei Inhalts- oder Ausgabefehlern und 2 bei einem falschen Aufruf.

Nach erfolgreicher Prüfung liegt im Inhaltsordner die Datei `build/<slug>/ir.json`. Bei einem
einzelnen Dokument zeigt der Befehl ihren Pfad an. Sie enthält das eingelesene Dokument mit
Standardwerten, Nummerierung und Antworten. Das [IR-Schema](../../../schema/ir.v1.json) beschreibt
dieses interne Format. Es kann sich vor der Webphase noch ändern.

Bei einer fehlgeschlagenen Prüfung entfernt Sheetsmith normalerweise die veralteten IR-Dateien der
geprüften Dokumente. Ist `build/` ein symbolischer Link und verhindert ein Inhaltsfehler die
Aktualisierung eines gewählten Blatts, melden `check` und `build` den Hinweis `build/cleanup-skipped`.
Hinter dem Link können alte Dateien liegen bleiben, auch PDFs mit Antworten. Halte sie privat.
Behebe die Fehler und verwende nur Dateien aus einem erfolgreichen Durchlauf. Für automatisches
Aufräumen brauchst du einen gewöhnlichen Ordner `build/`.

Geprüft werden Schemas, Text- und Formelsyntax, eindeutige IDs, Verweise, Bilddateien und ihre
Quellenangaben sowie fehlende Lösungen. Eine Teilaufgabe braucht eine Lösung, sofern sie keine Lücke
und kein Feld vom Typ `choices`, `truefalse` oder `matching` hat. `check` lädt auch das konfigurierte
Design und meldet fehlende Schriften für Formeln und Abbildungen (`render/missing-font`) sowie
schlecht druckbare Designwerte (`theme/print-safety`). Typst wird dabei nie gestartet.

### Eine vollständige Ergebnisübersicht verlangen

```sh
sheetsmith check class-trip --require-key
```

Die [Ergebnisübersicht](#varianten) lässt Teilaufgaben ohne Eintrag aus, auch wenn sie eine Musterlösung
haben. `--require-key` meldet jede solche Teilaufgabe mit `lint/missing-key-entry`. Im Beispiel hat jede
Teilaufgabe einen Eintrag. Löschst du das `result` der Teilaufgabe `duration`, erscheint diese Meldung.

```text
documents/maths/class-trip/document.yaml:40:9 lint/missing-key-entry the part 2 a) (id "duration") has no entry in the answer key
```

Ein Eintrag entsteht durch `result`, eine eigene Lücke oder ein Feld vom Typ `choices`, `truefalse`
oder `matching`. Zu den eigenen Lücken zählen auch Lücken in Feldbeschriftungen und in nachfolgenden
Einträgen bis zur nächsten Teilaufgabe. Eine Lücke vor der ersten Teilaufgabe gehört zur Aufgabe
selbst und zählt für keine Teilaufgabe.

Ergänze `result` mit der abschließenden Antwort. Bei einer offenen Aufgabe nenne die erwarteten Punkte
oder eine Beispielantwort. Ohne diese Option akzeptiert `check` solche Teilaufgaben. `build` meldet
sie nie. Die Option prüft weder die Richtigkeit noch die Vollständigkeit einer einzelnen Antwort.
Lies deshalb auch die gedruckte Ergebnisübersicht. Bei fehlenden Einträgen gilt Exitcode 1 mit den
üblichen [Regeln zum Aufräumen](#inhalte-prüfen). Die [Entwurfsnotizen (englisch)](../../specs/key-coverage.md)
erklären die Gründe.

### Zugelassene Abweichungen

Eine im [Design zugelassene Abweichung](themes.md#lesbarkeit-im-druck) erscheint bei `check` und `build`
als Zeile mit `note:` oder in JSON als Eintrag in `notes` neben `errors`. Der Exitcode bleibt 0.

### Andere unfertige Arbeitsblätter

Bei der Prüfung oder Ausgabe des gesamten Inhaltsordners führt ein Ordner ohne `document.yaml` oder
eine YAML-Datei außerhalb eines Arbeitsblattordners zu `config/missing-document`. Wählst du ein
anderes Blatt gezielt aus, arbeiten `check`, `build`, `watch` und `handout` weiter und geben nur
einen Hinweis aus.

```text
note: documents/maths/fit-probe:1:1 config/missing-document the document folder "fit-probe" holds no document.yaml
  hint: Each document is documents/<subject>/<slug>/document.yaml, in a file named exactly document.yaml: …
```

Trägt der Entwurf den angefragten Namen, bleibt es ein Fehler, selbst wenn in einem anderen Fach ein
gültiges Blatt gleichen Namens liegt. Fehler in der Konfiguration und doppelte Kurznamen
(`config/duplicate-slug`) stoppen alle vier Befehle.

Verschwindet `document.yaml` aus dem Ordner des gewählten Blatts, entfernt `check` dessen frühere
`ir.json`. Bei der Ausgabe entfernt Sheetsmith außerdem frühere PDFs, PNGs und den Seitenbericht.
Es erkennt diese Dateien an den [Zwischendateien (englisch)](../../dev/architecture.md#pipeline-and-intermediate-representation).
Alte Ausgaben können erhalten bleiben, wenn diese Dateien fehlen oder beschädigt sind, der gesamte
Ordner schon vor dem nächsten Aufruf fehlt oder [`build/` ein symbolischer Link ist](#inhalte-prüfen).
Betrachte nur Dateien als aktuell, die ein erfolgreicher Durchlauf nennt.

## PDFs erstellen

```sh
sheetsmith build class-trip
sheetsmith build class-trip --variant write --paper letter
```

`build` prüft zuerst und erzeugt anschließend die ausgewählten Dokumente. Folgende Optionen sind möglich.

| Option | Wirkung |
| --- | --- |
| `--root <dir>` | Wählt den Inhaltsordner |
| `--variant write\|compact\|solution\|key` | Wählt eine Variante. Für mehrere Varianten wiederholen |
| `--paper a4\|letter` | Überschreibt das Papierformat aus der Konfiguration |
| `--png` | Schreibt zusätzlich jede Seite als PNG mit 144 ppi zur Kontrolle |
| `--pdf-standard ua-1\|none` | Lässt Typst PDF/UA-1 durchsetzen (`ua-1`, Standard) oder überspringt diese Prüfung (`none`) |
| `--format text\|json` | Gibt lesbaren Text (`text`, Standard) oder einen [Bericht für Programme](#maschinenlesbarer-bericht-zur-ausgabe) aus |

Führe in einem Inhaltsordner immer nur einen Aufruf von `build`, `check` oder `handout` gleichzeitig
aus. Ein zweiter stoppt mit `build/busy` und ändert nichts. Wiederhole ihn nach Abschluss des ersten.
Nach einem Absturz funktioniert der nächste Aufruf meist von selbst. Bleibt `build/busy` bestehen,
lies die [Anleitung zur Wiederherstellung (englisch)](../../dev/architecture.md#one-writer-per-content-root).

Standardmäßig entstehen unabhängig von `publish` alle vier Varianten. Die PDFs liegen unter
`build/<slug>/<slug><suffix>.pdf`. Mit `suffixes` änderst du die Standardwerte `''`, `-compact`,
`-solution` und `-key`. Die Namen müssen auch ohne Berücksichtigung der Groß- und Kleinschreibung
unterschiedlich sein. Auf manchen Systemen bezeichnen `-Blatt` und `-blatt` dieselbe Datei.

Änderst du eine Endung, entfernt die nächste Ausgabe dieses Blatts die bisherige PDF und die
nummerierten Vorschaubilder für diese Variante. Das gilt auch, wenn du nur eine andere Variante
ausgewählt hast. So behält eine alte Lösung keinen Dateinamen, der jetzt für die Klasse gedacht ist.
Erzeuge für die umbenannte PDF die betreffende Variante und öffne den ausgegebenen Pfad.

Erzeuge nach einem Update einmal alle vier Varianten, bevor du Endungen änderst. Ohne gültige
`build/<slug>/suffixes.json` erkennt Sheetsmith frühere Namen nicht. Alte Dateien können liegen bleiben.

Verhindert `config/duplicate-suffix` diesen ersten Durchlauf, beende laufende `watch`-Prozesse und
bewahre den alten `build/`-Ordner getrennt und privat auf. Er kann Antworten unter einem für die
Klasse vorgesehenen Namen enthalten. Gib allen vier Varianten auch in Kleinschreibung unterschiedliche
Endungen und erzeuge dann alle vier im Inhaltsordner neu. Prüfe vor dem Verteilen eine frische
Schülerausgabe.

Das gemeinsame Design und das Typst-Paket liegen unter `build/.sheetsmith/`. Bei einem Blatt namens
`theme.json`, `theme-assets` oder `_packages` verschiebt der erste schreibende Aufruf von `check` oder
`build` nach dem Update den gesamten alten Pfad nach `build/.sheetsmith-legacy-*/`. Das schließt
frühere PDFs ein. Erzeuge einmal alle vier Varianten neu, damit sie wieder im Arbeitsblattordner
liegen. Behalte die Sicherung für dich.

Bei `build/output-names` prüfe die Zugriffsrechte und ob ein Ordner den Pfad belegt. Schließe offene
PDFs und erzeuge alle Varianten neu. Mit [`handout`](handout.md) bekommst du frische Schülerfassungen
in einem eigenen Ordner.

Jede PDF enthält Tags. Formeln und Abbildungen haben Alternativtexte. Titel, Aufgaben- und
Inhaltsüberschriften bilden eine Gliederung ohne ausgelassene Ebenen. Standardmäßig prüft Typst jede PDF
auf PDF/UA-1, den Standard für barrierefreie PDFs, und bricht bei erkannten Verstößen ab.
Für eine vollständige Validierung verwende `verapdf --flavour ua1 <pdf>`.

## Beim Bearbeiten neu erstellen

```sh
sheetsmith watch class-trip --variant write
```

`watch <slug>` erzeugt ein Arbeitsblatt und wiederholt den Vorgang, sobald du dessen `document.yaml`,
eine Abbildung in seinem Ordner, die Konfiguration oder eine Datei seines Designs speicherst.

```text
[14:03:20] Watching class-trip. Ctrl-C stops.
[14:03:20] Building…
build/class-trip/class-trip.pdf (1 page)
Built 1 PDF.
[14:03:22] Waiting for changes…
```

Öffne die PDF in einem Programm, das geänderte Dateien neu lädt. `watch` öffnet selbst keine Datei.
Es unterstützt `--root`, `--variant`, `--paper` und `--png` mit denselben Standardwerten wie
[`build`](#pdfs-erstellen). Mit einer Variante geht es am schnellsten.

- **Nach einem Fehler** korrigiere und speichere die Datei. Eine fehlgeschlagene Variante erzeugt
  keine neue PDF. Bei [`build/cleanup-skipped`](#inhalte-prüfen) kann eine alte PDF übrig sein.
  Manche Programme müssen die Datei nach dem nächsten erfolgreichen Durchlauf erneut öffnen.
- **Bei einem [Entwurf](#andere-unfertige-arbeitsblätter)** wie einem Ordner ohne `document.yaml` meldet
  `watch` den Fehler `config/missing-document` und startet die Ausgabe, sobald die Datei da ist.
  Trägt ein leerer Ordner in einem anderen Fach denselben Namen, löst auch sein Entfernen die Ausgabe aus.
- **Verschiebst du das ganze Arbeitsblatt**, kann ein laufendes `watch`, das es schon gefunden hatte,
  die alten Ausgaben noch erkennen und entfernen. Es wartet dann auf die Rückkehr des Arbeitsblatts.
- **Speicherst du während der Ausgabe**, folgt ein weiterer Durchlauf mit dem neuesten Stand.
- **Verwendet ein anderer Befehl gerade `build/`**, wartet `watch` und startet danach die Ausgabe.
  Umgekehrt können `build`, `check` oder `handout` während eines `watch`-Durchlaufs `build/busy` melden.
  Wiederhole den Aufruf.
- **Zum Beenden** warte auf `Waiting for changes…` und drücke dann Strg+C. Während der Ausgabe kann
  Strg+C den Durchlauf unterbrechen, sodass PDFs fehlen. `watch` meldet dann, dass der letzte Stand
  noch aussteht. Starte `build` mit denselben Argumenten, um die PDFs zu erhalten. In beiden Fällen
  ist der Exitcode 0. Kann der erste Durchlauf gar nicht starten, gilt 1, etwa bei einem Kurznamen
  ohne Arbeitsblatt oder Entwurf.

Änderungen an Abbildungen außerhalb des Arbeitsblattordners, Dateien in verlinkten Ordnern, anderen
Arbeitsblättern und Git-Commits erkennt `watch` nicht. Speichere `document.yaml` erneut, um sie zu
übernehmen. Dateien mit `.` am Anfang oder `~` am Ende des Namens werden ignoriert. Die
[Entwurfsnotizen (englisch)](../../specs/watch.md) erklären die Gründe.

Die Ausgabe liegt weiterhin im Ordner `build`, der Antworten enthält. Verwende zur Weitergabe
[`handout`](#schülerfassungen-verteilen).

## Maschinenlesbarer Bericht zur Ausgabe

```sh
sheetsmith build class-trip --variant write --png --format json
```

Der Befehl gibt ausschließlich JSON aus.

```json
{
  "root": ".",
  "paper": "a4",
  "documents": [
    {
      "slug": "class-trip",
      "subject": "maths",
      "file": "documents/maths/class-trip/document.yaml",
      "variants": [
        {
          "variant": "write",
          "pages": 1,
          "max": null,
          "pdf": "build/class-trip/class-trip.pdf",
          "pngs": ["build/class-trip/class-trip-1.png"]
        }
      ]
    }
  ],
  "errors": [],
  "notes": []
}
```

Der Bericht gilt nur für diesen Durchlauf. `documents` nennt die ausgewählten Dokumente mit jeweils
allen angeforderten Varianten. Pfade beziehen sich auf das Arbeitsverzeichnis.

| Feld | Bedeutung |
| --- | --- |
| `pdf` | PDF aus diesem Durchlauf oder `null`, wenn die Variante fehlschlug oder nicht erzeugt wurde. Im Ordner kann noch eine ältere Datei liegen |
| `pngs` | Vorschaubilder in Seitenreihenfolge. Ohne `--png` oder bei einem Fehler der Variante leer |
| `pages` | Seitenzahl, auch bei einem späteren Fehler der Variante. Ohne Seitenlayout `null` |
| `max` | Wert aus `max_pages`. Ohne Angabe oder bei fehlgeschlagener Dokumentprüfung `null` |
| `overflow` | Nur bei [überschrittenem Seitenlimit](#sehen-was-nicht-mehr-passt) mit `--png`. PNGs der letzten erlaubten und der ersten zusätzlichen Seite in dieser Reihenfolge, nur zur Kontrolle |
| `errors`, `notes` | Wie bei [`check`](#inhalte-prüfen) mit `file`, `line`, `column`, `code`, `message` und `hint`. Bei einem Fehler ohne Datei ist der Ort `null` |

Exitcode 0 gibt es nur bei leerem `errors`. Auch bei Exitcode 1 zeigt der Bericht, was entstanden ist.
Endet der Befehl vor dem Einlesen der Inhalte, etwa bei `build/busy`, `config/not-found` oder einem
unbekannten Kurznamen, sind `root` und `paper` jeweils `null` und `documents` ist leer.
Bei falschem Aufruf (Exitcode 2) erscheint nur eine Meldung auf der Standardfehlerausgabe, ohne JSON.
Dasselbe gilt mit Exitcode 1 für unerwartete Fehler wie einen vollen Datenträger.

Der Bericht selbst enthält keine Aufgaben oder Antworten. Meldungen können aber kurze Ausschnitte
der Quelle oder absolute Pfade zitieren. Die aufgeführten Dateien für `solution` und `key` enthalten
die Antworten.

## Schülerfassungen verteilen

```sh
sheetsmith handout class-trip
```

`handout <slug>` erzeugt die Schüler-PDFs eines Blatts neu. Sie liegen allein in einem neuen Ordner,
standardmäßig `handout/<slug>/` im Inhaltsordner. Gib diesen Ordner weiter, niemals `build/`.
Mit `--png` erhältst du im selben Durchlauf zusätzlich [private Vorschaubilder](handout.md#vorschaubilder).
Diese bleiben in `build/<slug>/`. Unter [Schülerfassungen verteilen](handout.md) findest du Optionen,
Ordnernamen, Fehler und die Schritte zur Prüfung vor der Weitergabe.

## PDF-Inhalt auslesen

Nimm den Ordner aus dem letzten erfolgreichen Aufruf von `handout`. Das Beispiel unten gilt für
die erste Ausgabe. Zeigt der Befehl `handout/class-trip_2`, verwende `handout/class-trip_2/class-trip.pdf`,
damit du die neue Kopie prüfst.

```sh
sheetsmith inspect handout/class-trip/class-trip.pdf
```

`inspect <file.pdf>` gibt Text, Lesereihenfolge, Alternativtexte, Metadaten, Links und Anhänge einer
lokalen PDF aus, etwa der Schülerausgabe aus dem vorigen Beispiel. Vergleiche diese Angaben vor dem
Teilen mit deinen Antworten. `--format json` gibt denselben Bericht für Programme aus. Der Befehl
schreibt nichts und braucht keinen Inhaltsordner.

Er sucht nicht nach Lösungen. Der Bericht einer Musterlösung oder Ergebnisübersicht enthält die
Antworten. Gib ihn nicht weiter. Lässt sich die Datei nicht lesen, endet der Befehl mit
`inspect/unreadable` und Exitcode 1. [Den Inhalt der PDF prüfen](handout.md#den-inhalt-der-pdf-prüfen)
erklärt die Abschnitte und ihre Grenzen.

## Seitenlimits und Seitenbericht

`build` nennt für jede PDF die Seitenzahl, etwa `class-trip.pdf (1 page)`, und schreibt
`build/<slug>/pages.json`.

```json
{
  "paper": "letter",
  "variants": {
    "write": { "pages": 2, "max": 1, "built": false },
    "compact": { "pages": 1, "built": true }
  }
}
```

`max` ist der Wert der Variante in [`max_pages`](authoring.md#platz-zum-schreiben-und-seitenumbrüche).
Überschreitet die Variante das Limit, erscheint an dieser Zahl `layout/page-budget`. Für die
Variante entstehen keine regulären PDFs oder PNGs. Die übrigen Varianten werden weiter erzeugt.
Die Prüfung gilt nur für die Varianten und das Papierformat des aktuellen Durchlaufs.
Auf A4 und Letter kann die Seitenzahl unterschiedlich ausfallen.

Der Bericht enthält alle Varianten, für die der letzte Durchlauf ein Seitenlayout erstellt hat.
Ältere PDFs nicht ausgewählter Varianten können erhalten bleiben, wenn ihre [Endungen](#pdfs-erstellen)
gleich geblieben sind. `built` ist `true`, wenn die PDF und mit `--png` auch die PNGs geschrieben wurden.
Scheitert die Variante nach dem Seitenlayout, etwa am Limit oder mit `layout/oversize`, ist `built`
gleich `false`. Konnte Typst kein Layout erstellen, fehlt die Variante. Scheitert ein Dokument schon
bei der Prüfung, verliert es normalerweise den früheren Bericht und die PDFs.
[Wurde das Aufräumen übersprungen](#inhalte-prüfen), zeigt der [aktuelle Bericht](#maschinenlesbarer-bericht-zur-ausgabe),
welche Dateien neu geschrieben wurden.

### Wie viel gekürzt werden muss

Darf eine Variante nur eine Seite haben und ist die Seitenzahl der einzige Fehler, nennt der Hinweis
zu `layout/page-budget` die einzusparende Höhe. Der Wert wird auf 0,1 mm aufgerundet und erscheint
auch ohne `--png`.

```text
hint: The content is about 23.4 mm too tall for one page. Make it at least that much shorter in print, …
```

Die Angabe gilt nur für diese Variante, dieses Papierformat und dieses Design. Beachte dabei Folgendes.

- **Schrittweiten** ergeben sich bei Karos und Punktrastern aus ganzen Kästchen, bei Schreiblinien
  und Code aus ganzen Zeilen. Der Hinweis nennt beide Maße aus dem Design. Kürzerer Text hilft erst,
  wenn eine gedruckte Zeile entfällt.
- **Ein abschließendes `fill`-Feld** zählt mit seiner Mindesthöhe. Kürze den Inhalt davor.
- **Bei zwei Spalten** in einem `side`-Block oder bei zwei Teilaufgaben zählt nur die höhere Spalte.
- **Für `compact`, `solution` und `key`** ändert weniger Platz zum Schreiben nichts an der Höhe.

Prüfe vor dem Verkleinern der Schreibflächen, ob ein `label` auf einer eigenen Zeile steht.
Erklärt die Aufgabenstellung schon, was einzutragen ist, kannst du durch Streichen der Wiederholung
eine Zeile sparen. Behalte Beschriftungen mit Fragen oder Lücken.

Erzwingt ein Seitenumbruch oder weiterer Inhalt nach einem `fill`-Feld eine neue Seite, fehlt die Zahl
im Hinweis. Er erklärt dann, dass Kürzen allein nicht genügt. Auch bei einem Limit von zwei oder mehr
Seiten bleibt der Hinweis allgemein, weil ganze Blöcke beim Verschieben Platz frei lassen.
Dasselbe gilt bei einem `break` ganz am Ende.

### Sehen, was nicht mehr passt

Erzeuge mit `--png` eine Vorschau, um das Arbeitsblatt bei gleichem Limit zu kürzen.
Bei `max_pages: { write: 1 }` und zwei Seiten erscheint für `build class-trip --variant write --png`
folgende Ausgabe.

```text
class-trip, write: over budget, not built. The last allowed and the first extra page, for review only:
  build/class-trip/overflow/write/page-1.png
  build/class-trip/overflow/write/page-2.png
```

Sieh nach, wo am Ende der ersten Seite Platz frei ist und was auf die zweite gerutscht ist.
Kürze dann den Text oder den [Platz zum Schreiben](authoring.md#platz-zum-schreiben-und-seitenumbrüche)
und erzeuge das Blatt erneut.

- Du erhältst immer zwei Bilder, unabhängig von der Anzahl überzähliger Seiten. Die PDF/UA-1-Prüfung
  läuft erst, wenn das Blatt ins Limit passt.
- Die Bilder erscheinen nur, wenn das Seitenlimit der einzige Fehler der Variante ist.
  Behebe andere Fehler zuerst.
- Der nächste Aufruf von `build` oder `handout`, der dieses Blatt erreicht, entfernt die Bilder unabhängig
  von den gewählten Varianten. Bricht die Verarbeitung mehrerer Blätter früh ab, etwa weil Typst beendet
  wurde, können Bilder späterer Blätter erhalten bleiben.
- Bei `solution` und `key` zeigen die Bilder Antworten. `handout` kopiert sie nie.

## Varianten

| Variante | Inhalt |
| --- | --- |
| `write` | Aufgabenstellungen, leere Lücken, Schreibfelder samt Beschriftungen, leere Kästchen und Zuordnungspaare |
| `compact` | Aufgabenstellungen, leere Lücken, [Beschriftungen mit Lücke](authoring.md#platz-zum-schreiben-und-seitenumbrüche), Startcode eines Codefelds, leere Kästchen und Zuordnungspaare |
| `solution` | Aufgabenstellungen, Lösungen und hervorgehobene Ergebnisse, ausgefüllte Lücken auch in Beschriftungen, angekreuzte Kästchen und Buchstaben der Zuordnungen |
| `key` | Ergebnisse, zugeordnete Lückenantworten und richtige Optionen mit Semikolon dazwischen, Richtig-falsch-Antworten der Reihe nach, Zuordnungen wie „1: C, 2: A“ und Antworten einer [Ausfülltabelle](authoring.md#tabellen-zum-ausfüllen) mit Zeile und Spalte |

Bei jeder Aufgabenstellung steht, falls angegeben, die [Punktzahl](authoring.md#dokumente-aufgaben-und-teilaufgaben)
der Teilaufgabe. Die Ergebnisübersicht enthält je eine Zeile pro Aufgabe oder Teilaufgabe mit Eintrag.
Teilaufgaben heißen dort etwa „1 a)“, in einem Dokument mit `items` nur „a)“. Eigene Lücken der Aufgabe
stehen vor den Teilaufgaben, mit der Nummer „1“ oder bei `items` ohne Bezeichnung.
Ausgearbeitete Lösungen fehlen in der Ergebnisübersicht. Keine Variante druckt `answer`, `hints`
oder `mistakes`.

Jede Seite hat eine Kopfzeile mit Fach und Thema sowie eine Fußzeile. Der Titelblock erscheint
einmal am Anfang des Dokuments. Er zeigt Dokumentart, Fach, optionale Einheit und Titel.
Musterlösung und Ergebnisübersicht verwenden ihre Variantennamen. In den Schülerfassungen
erscheint auf Seite 1 die Ausfüllzeile `header_fields`.
Fußzeilen verwenden Designvorlagen und einen Revisionsvermerk. Dieser besteht aus Kurz-Hash und Datum
des letzten Commits, der den Dokumentordner betrifft. Ein `+` zeigt nicht eingecheckte Änderungen an.
Ein Ordner ohne Historie verwendet `HEAD` mit `+`. Außerhalb von Git kannst du `SHEETSMITH_REVISION`
und `SHEETSMITH_DATE` setzen. Mehr dazu unter [Revisionen (englisch)](../../dev/architecture.md#revision-and-reproducibility).

## Layoutfehler und Grenzen

Die Aufgabenstellung bleibt mit dem ersten Schreibfeld zusammen. Bei Feldern über 120 mm Höhe müssen
nur die ersten 30 mm bei der Aufgabenstellung bleiben. Weitere Felder bis 120 mm bleiben ganz.
Höhere Felder mit Schreiblinien, Codezeilen, Karos und Punkten können zwischen Zeilen umbrechen,
höhere Kästen an jeder Stelle. Koordinatengitter, Auswahlmöglichkeiten, Richtig-falsch-Aussagen
und Zuordnungspaare bleiben bei jeder Höhe ganz. In `compact` und `solution` bleiben Auswahl,
Aussagen oder Paare direkt nach der Aufgabenstellung ebenfalls bei ihr. Passt beides zusammen
nicht auf eine Seite, scheitert die Ausgabe. Eine Teilaufgabe mit abschließendem `fill`-Feld bleibt
ganz, wenn sie mit den vorherigen Überschriften auf eine Seite passt. Siehe
[Platz zum Schreiben](authoring.md#platz-zum-schreiben-und-seitenumbrüche).

In `solution` bleibt ein Ergebnis beim letzten Block der Lösung, sofern beide auf eine Seite passen.
Ist dieser Block Text, wandert nur der letzte Absatz, die letzte Liste oder die letzte abgesetzte
Formel mit dem Ergebnis.

Aufgabenköpfe, Überschriften und Vorgaben bleiben beim nachfolgenden Inhalt. Das gilt auch für kurze
Texte direkt davor bis zu insgesamt einem Sechstel der Texthöhe einer Seite. Frühere Texte können
auf der vorherigen Seite bleiben. Längerer Text darf zwischen Zeilen umbrechen. Passen Einleitung,
Aufgabenstellung und erstes gedrucktes Feld zusammen nicht auf eine Seite, stünde die Einleitung
allein auf einer Seite. Die Ausgabe bricht dann an der Teilaufgabe mit `layout/oversize` ab und
nennt die einzusparenden Millimeter. Kürze das Feld oder den Text oder teile eine lange Liste auf
zwei Teilaufgaben auf. Soll die Einleitung eine eigene Seite haben, setze `page_break` an der
Teilaufgabe. Tabellen brechen zwischen den Zeilen um und wiederholen ihre Kopfzeile.
Beschriftungen bleiben bei ihrer Tabelle. Hinweise, Abbildungen samt Beschriftungen, Bildreihen,
`side`-Blöcke, Wortlisten und Codebeispiele bleiben ganz.

Vor dem Kompilieren prüft Sheetsmith, ob unteilbare Inhalte zu groß sind. `layout/oversize` gilt für
Teilaufgaben, Zeilen, Tabellenköpfe, Hinweise, Abbildungen, Bildreihen, `side`-Blöcke, Wortlisten und
Codebeispiele. Die Prüfung erfasst auch zu große Lücken, zu breite Dezimalzahlen, durch `widths`
verdrängte Spalten und zu breite Zeilen eines [Codebeispiels](authoring.md#codebeispiele).
In Arbeitsfeldern erkennt sie Platzmangel bei einer Startcodezeile, einer Achsenbeschriftung,
einer Gitterzelle oder einem Wort in einer Option oder Aussage. Verschachtelte Fehler erscheinen
nur einmal. In Text, Hinweisen, Beschriftungen, Tabellenzellen und Wortlisten erkennt sie auch
[zu breite Wörter, Formeln und Inline-Code](authoring.md#wenn-ein-wort-breiter-als-seine-spalte-ist), sowohl
über die ganze Seite als auch in Spalten. Das schließt Titel, Zeile über dem Titel, Aufgabentitel,
Quellen und Einträge in `key` ein. Ein mit einem Pfeil verbundenes Paar aus Tabellenbeschriftung
und Antwort kann zusammen zu breit sein. Kürze dann einen der beiden Teile. Braucht die Kennzeichnung
einer Teilaufgabe mehr Platz, übernimm die empfohlene [Breite für den Einzug](themes.md#platz-zum-schreiben).
Auch eine zu große [Kopfzeile](themes.md#kopfzeile-und-titel) oder [Fußzeile](themes.md#fußzeile)
verhindert die Ausgabe.

Typst-Warnungen brechen die Ausgabe mit `typst/warning` ab. Fehlende Designschriften werden an den
entsprechenden Designwerten gemeldet. Eine fehlgeschlagene Variante liefert keine neue PDF.

### Zeichen, die das Design nicht drucken kann

Ein Emoji oder ein Buchstabe aus einer anderen Schrift kann in den Designschriften fehlen.
`check` erkennt das nicht. `build` bricht mit `typst/error` ab und nennt Zeichen, Unicode-Codepunkt
und Schrift.

```text
typst/error Typst fails for class-trip, write: the character "🙂" (U+1F642) could not be displayed with the font "Source Sans 3"
```

Suche das Zeichen im Arbeitsblatt und ersetze es oder [ergänze eine passende Schrift](themes.md#wenn-einer-schrift-zeichen-fehlen).
Die Meldung enthält keine Zeilennummer. Das Zeichen kann auch aus einer Abbildung, der Konfiguration
oder dem Design kommen.

- Bei einem unsichtbaren Zeichen erscheint nur der Codepunkt, etwa `\u{200d}` in einem zusammengesetzten Emoji.
- Wird ein gewöhnlicher Buchstabe genannt, suche direkt danach nach einem kombinierenden Zeichen.
- Mit `--pdf-standard none` meldet Typst fehlende Zeichen nicht. Sie können dann in der PDF fehlen.
  Nutze die Standardeinstellung, um sie zu finden.

Benennt ein Hinweis einen Fehler in Sheetsmith selbst, melde ihn mit einem kleinen erfundenen Beispiel.
Schicke niemals dein eigenes Arbeitsblatt mit. Es kann Antworten und private Angaben enthalten.

Die [Architektur (englisch)](../../dev/architecture.md) erklärt die Zwischendateien und das Entfernen der Antworten.
Unter [Tests (englisch)](../../testing.md) findest du automatisierte und manuelle Prüfungen.
