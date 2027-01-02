# Fehlercodes

Den Code findest du am Anfang der Meldung oder nach Dateiname, Zeile und Spalte.
Der Hinweis darunter schlägt eine zum Arbeitsblatt passende Korrektur vor. Unter
[Befehle und Ausgabe](commands.md#inhalte-prüfen) erfährst du, wie du einen Bericht liest.
[Fehler bei der Schülerausgabe](handout.md#wenn-die-ausgabe-fehlschlägt) hilft beim Verteilen.
Die letzte Spalte führt zur jeweiligen englischen Spezifikation.

[yaml](#yaml) · [config](#config) · [schema](#schema) · [text](#text) · [math](#math) · [lint](#lint) · [theme](#theme) · [locale](#locale) · [render](#render) · [layout](#layout) · [typst](#typst) · [runner](#runner) · [build](#build) · [handout](#handout) · [inspect](#inspect) · [list](#list) · [update](#update) · [upgrade](#upgrade) · [new](#new)

## yaml

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `yaml/anchor-or-tag` | Die Datei verwendet einen Anker, einen Alias oder einen Tag. | [YAML-Konventionen](../../specs/core.md#yaml-conventions) |
| `yaml/comment-after-text` | Hinter einem einfachen Skalar steht in derselben Zeile ein Kommentar. | [YAML-Konventionen](../../specs/core.md#yaml-conventions) |
| `yaml/control-character` | Die Datei enthält ein unzulässiges Steuerzeichen oder einen Tabulator außerhalb eines Blockskalars. Zeilenumbrüche sind zulässig. | [YAML-Konventionen](../../specs/core.md#yaml-conventions) |
| `yaml/double-quoted-backslash` | In einem Wert mit doppelten Anführungszeichen steht ein Rückstrich oder `$`. | [YAML-Konventionen](../../specs/core.md#yaml-conventions) |
| `yaml/syntax` | Die Datei enthält ungültiges YAML oder ist nicht als gültiges UTF-8 kodiert. | [YAML-Konventionen](../../specs/core.md#yaml-conventions) |
| `yaml/unreadable` | Die Datei lässt sich nicht lesen. | [YAML-Konventionen](../../specs/core.md#yaml-conventions) |

## config

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `config/duplicate-slug` | Zwei Dokumente haben denselben Kurznamen. | [Konfiguration](../../specs/core.md#config) |
| `config/duplicate-suffix` | Zwei Dateiendungen sind bis auf Groß- und Kleinschreibung gleich. | [Konfiguration](../../specs/core.md#config) |
| `config/missing-document` | Eine Datei oder ein Ordner unter `documents/` lässt sich in dieser Form nie verarbeiten. | [Konfiguration](../../specs/core.md#config) |
| `config/missing-field` | In der Konfiguration fehlt ein Pflichtschlüssel. | [Konfiguration](../../specs/core.md#config) |
| `config/not-found` | Sheetsmith findet keine `sheetsmith.config.yaml` und damit keinen Inhaltsordner. | [Konfiguration](../../specs/core.md#config) |
| `config/tool-version` | Die Konfiguration legt eine andere Sheetsmith-Version fest. | [Konfiguration](../../specs/core.md#config) |
| `config/unknown-key` | Die Konfiguration enthält einen unbekannten Schlüssel. | [Konfiguration](../../specs/core.md#config) |
| `config/unknown-slug` | Kein Dokument trägt den beim Aufruf angegebenen Kurznamen. | [CLI](../../specs/core.md#cli) |
| `config/wrong-type` | Ein Konfigurationswert hat den falschen Typ oder die falsche Form. | [Konfiguration](../../specs/core.md#config) |

## schema

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `schema/column-count` | Die Anzahl der Einträge in einer Tabellenzeile, in `align` oder in `widths` weicht vom Tabellenkopf ab. | [Blöcke](../../specs/core.md#blocks) |
| `schema/listing-too-long` | Ein Codebeispiel hat mehr Zeilen als für einen einzelnen Block erlaubt. | [Codebeispiele](../../specs/listings.md#contract) |
| `schema/misplaced-fill` | Ein `fill`-Feld steht in einem `side`-Block oder vor einem weiteren Feld derselben Teilaufgabe. | [Arbeitsfelder](../../specs/core.md#work-fields) |
| `schema/missing-field` | Ein Pflichtschlüssel fehlt. | [Dokumentformat](../../specs/core.md#document-format) |
| `schema/not-in-this-slice` | Ein Schlüssel oder Wert wie `ruling: mm` ist für eine spätere Version reserviert. | [Anforderungen](../../specs/core.md#requirements) |
| `schema/outside-plot` | Ein Punkt liegt außerhalb der Achsenbereiche oder eine Linie hat keinen sichtbaren Abschnitt im Diagramm. | [Diagramme](../../specs/plots.md#contract) |
| `schema/plot-axis` | Eine Achse läuft rückwärts, ist null Einheiten lang, hat zu viele Schritte oder endet zwischen zwei Schritten. | [Diagramme](../../specs/plots.md#contract) |
| `schema/plot-expression` | Die Funktion enthält einen nicht unterstützten Ausdruck oder braucht zu viele Stützpunkte zum Zeichnen. | [Funktionssyntax](../../specs/plots.md#function-grammar) |
| `schema/problems-and-items` | Das Dokument enthält sowohl `problems` als auch `items`. | [Dokumentfelder](../../specs/core.md#document-fields) |
| `schema/several-types` | Ein Eintrag, ein Arbeitsfeld, eine Abbildung oder eine Diagrammlinie hat mehrere Typschlüssel. | [Arbeitsfelder](../../specs/core.md#work-fields) |
| `schema/starter-too-long` | Der Startcode hat mehr Zeilen als das Codefeld. | [Anforderungen an den Arbeitsbereich](../../specs/lab.md#requirements) |
| `schema/unknown-key` | Ein Schlüssel ist unbekannt. | [Dokumentformat](../../specs/core.md#document-format) |
| `schema/widths-and-transpose` | Eine transponierte Tabelle enthält `widths`. | [Blöcke](../../specs/core.md#blocks) |
| `schema/wrong-type` | Ein Wert hat den falschen Typ oder die falsche Form. | [Dokumentformat](../../specs/core.md#document-format) |

## text

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `text/backslash` | Ein Rückstrich steht ohne zu maskierendes Zeichen. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/blockquote` | Der Text enthält ein Markdown-Blockzitat. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/code-block` | Der Text enthält einen durch Begrenzungszeichen markierten Codeblock. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/empty` | Text, Listeneintrag, Formel oder Inline-Code enthält nur Leerraum. Auch eine Lücke ohne Antwort oder ein leerer Link- oder Fetttext löst diesen Fehler aus. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/folded-scalar` | YAML faltet einen Zeilenumbruch weg. Die Zeile würde anders gedruckt als eingegeben. | [YAML-Konventionen](../../specs/core.md#yaml-conventions) |
| `text/gap-answer` | Die Antwort einer Textlücke enthält eine weitere Lücke oder ein `$`. | [Lücken](../../specs/core.md#gaps) |
| `text/gap-in-code` | Eine Lücke im Inline-Code würde die Antwort mitdrucken. | [Codebeispiele](../../specs/listings.md#contract) |
| `text/gap-in-math` | In einer Formel steht eine Textlücke. | [Lücken](../../specs/core.md#gaps) |
| `text/gap-option` | Eine Textlücke enthält eine unbekannte Option. | [Lücken](../../specs/core.md#gaps) |
| `text/gap-width` | Die Breite einer Textlücke ist weder eine Größenklasse noch eine Länge. | [Lücken](../../specs/core.md#gaps) |
| `text/heading` | Der Text enthält eine Markdown-Überschrift. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/html` | Der Text enthält ein HTML-Tag. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/image` | Der Text enthält ein Markdown-Bild. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/inside-link` | Ein Linktext enthält einen Link, einen Verweis oder eine Lücke. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/line-in-code` | Eine Zeile im Inline-Code würde einen Block beginnen. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/line-in-math` | Eine Zeile in einer Formel würde einen Block beginnen. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/link-definition` | Der Text enthält eine Markdown-Linkdefinition. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/link-url` | Die Linkadresse verwendet kein HTTPS. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/list-marker` | Die Liste verwendet ein anderes Aufzählungszeichen als `-` oder `1.`. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/list-number` | Eine nummerierte Liste folgt nicht der Reihenfolge 1, 2, 3. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/misplaced-display-math` | `$$` steht innerhalb einer Textzeile. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/nested-list` | Ein Listeneintrag ist eingerückt. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/not-inline` | Ein Feld für einen Absatz enthält einen zweiten Absatz, eine Liste oder eine abgesetzte Formel. | [Textarten](../../specs/core.md#text-classes) |
| `text/parameter` | `[[…]]` ist für Parameter reserviert. | [Entscheidungen](../../specs/core.md#decisions) |
| `text/raw-typst` | Der Text enthält direkten Typst-Quelltext. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/reference` | Das Ziel eines Verweises hat nicht die Form einer ID. | [IDs und Verweise](../../specs/core.md#ids-and-references) |
| `text/table` | Der Text enthält eine Markdown-Tabelle. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/thematic-break` | Der Text enthält eine waagerechte Trennlinie. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/unclosed` | Ein Begrenzungszeichen, eine Lücke, ein Verweis oder ein Link bleibt offen. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/unclosed-display-math` | Eine abgesetzte Formel ist nicht abgeschlossen. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/underscore` | Ein Unterstrich am Wortanfang kennzeichnet eine Markdown-Hervorhebung. | [Textsyntax](../../specs/core.md#grammar-closed) |
| `text/unpaired-dollar` | Zu einem `$` fehlt das Gegenstück. | [Textsyntax](../../specs/core.md#grammar-closed) |

## math

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `math/comment` | Die Formel enthält einen LaTeX-Kommentar. | [Formeln](../../specs/core.md#math) |
| `math/decimal-comma` | In einer Sprache mit Dezimalkomma steht in der Formel ein Komma zwischen zwei Ziffern. | [Formeln](../../specs/core.md#math) |
| `math/gap-answer` | Eine Formellücke hat keine Antwort oder enthält eine weitere Lücke. | [Lücken](../../specs/core.md#gaps) |
| `math/gap-width` | Die Breite einer Formellücke ist `line` oder weder Größenklasse noch Länge. | [Lücken](../../specs/core.md#gaps) |
| `math/katex` | KaTeX lehnt die Formel im strengen Modus ab. | [Formeln](../../specs/core.md#math) |
| `math/macro-definition` | Die Formel definiert ein Makro. | [Formeln](../../specs/core.md#math) |
| `math/num` | Das Argument von `\num` ist keine Dezimalzahl. | [Formeln](../../specs/core.md#math) |
| `math/style` | Die Formel legt eine Farbe oder Schriftgröße fest. | [Grundregeln](../../specs/core.md#rules-of-the-arc) |
| `math/text` | Ein Textargument in einer Formel enthält mehr als einfachen Text. | [Formeln](../../specs/core.md#math) |
| `math/unsupported` | Der Druckrenderer kann einen Befehl, eine Umgebung, ein Begrenzungszeichen oder ein Argument nicht setzen. | [Formeln](../../specs/core.md#math) |

## lint

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `lint/duplicate-id` | Eine ID ist doppelt vergeben oder reserviert. | [IDs und Verweise](../../specs/core.md#ids-and-references) |
| `lint/duplicate-match` | Zwei Paare haben denselben Ausgangstext oder dieselbe Antwort. | [Zuordnungen](../../specs/matching.md#contract) |
| `lint/figure-file` | Das Bildformat stimmt nicht, ein SVG verweist auf eine andere Datei oder JPEG-Metadaten lassen sich nicht entfernen. | [Abbildungen](../../specs/core.md#figures) |
| `lint/gap-in-axis-label` | Eine Achsenbeschriftung im Koordinatengitter enthält eine Lücke. | [Anforderungen an den Arbeitsbereich](../../specs/lab.md#requirements) |
| `lint/gap-in-choice` | Eine Auswahl oder eine Richtig-falsch-Aussage enthält eine Lücke. | [Anforderungen an den Arbeitsbereich](../../specs/lab.md#requirements) |
| `lint/gap-in-matching` | Eine Zuordnung enthält eine Lücke. | [Zuordnungen](../../specs/matching.md#contract) |
| `lint/gap-in-plot` | Eine Diagrammbeschriftung enthält eine Lücke. | [Diagramme](../../specs/plots.md#contract) |
| `lint/gap-in-side-caption` | Die Bildunterschrift eines `side`-Blocks enthält eine Lücke. | [Lücken](../../specs/core.md#gaps) |
| `lint/gap-in-solution` | Eine Lösung, ein Ergebnis, ein Hinweis oder ein typischer Fehler enthält eine Lücke. | [Teilaufgaben (`part:`)](../../specs/core.md#part-fields-part-item) |
| `lint/gap-in-string` | Ein Feld, das unverändert gedruckt wird, enthält eine Lücke. | [Textarten](../../specs/core.md#text-classes) |
| `lint/gap-in-table-head` | Ein Tabellenkopf enthält eine Lücke. | [Blöcke](../../specs/core.md#blocks) |
| `lint/gap-in-table-label` | Die Beschriftung einer Ausfülltabelle enthält eine Lücke. | [Tabellen](../../specs/tables.md#contract) |
| `lint/gap-in-wordbank` | Ein Eintrag der Wortliste enthält eine Lücke. | [Wortlisten](../../specs/wordbank.md#contract) |
| `lint/gap-outside-problem` | In `lead` oder `given` auf Dokumentebene steht eine Lücke. | [Lücken](../../specs/core.md#gaps) |
| `lint/missing-file` | Eine Bilddatei fehlt oder liegt außerhalb des Inhaltsordners. | [Blöcke](../../specs/core.md#blocks) |
| `lint/missing-key-entry` | Bei der Prüfung mit `--require-key` fehlt für eine Teilaufgabe der Eintrag in der Ergebnisübersicht. | [Vollständigkeit der Ergebnisübersicht](../../specs/key-coverage.md#decisions) |
| `lint/missing-solution` | Eine Teilaufgabe enthält weder eine Lösung noch eine Lücke oder ein Feld mit einer Antwort. | [Teilaufgaben (`part:`)](../../specs/core.md#part-fields-part-item) |
| `lint/sentinel` | Ein gestaltetes SVG verwendet eine Farbe oder Schriftfamilie ohne passenden Platzhalter. | [Abbildungen](../../specs/core.md#figures) |
| `lint/subject-folder` | Das Dokument liegt im Ordner eines anderen Fachs. | [Konfiguration](../../specs/core.md#config) |
| `lint/subject-name` | Für das Fach fehlt der Name in der Dokumentsprache. | [Dokumentfelder](../../specs/core.md#document-fields) |
| `lint/unknown-reference` | Ein Verweis nennt eine ID ohne gültiges Ziel. | [IDs und Verweise](../../specs/core.md#ids-and-references) |
| `lint/unknown-subject` | Das Fach fehlt in der Konfiguration. | [Dokumentfelder](../../specs/core.md#document-fields) |

## theme

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `theme/extends-cycle` | Die Kette unter `extends` führt zu einem bereits geladenen Design zurück. | [Anforderungen an den Arbeitsbereich](../../specs/lab.md#requirements) |
| `theme/missing-field` | Im Design fehlt ein erforderlicher Wert. | [Design](../../specs/core.md#theme) |
| `theme/not-found` | Ein Design in der Kette fehlt oder liegt außerhalb der erlaubten Ordner. | [Design](../../specs/core.md#theme) |
| `theme/print-safety` | Eine Designeinstellung kann den Druck schwer lesbar machen. Eine zugelassene Abweichung erscheint als Hinweis. | [Standarddesign](../../specs/core.md#default-theme) |
| `theme/syntax` | Die `tokens.json` des Designs enthält ungültiges JSON. | [Design](../../specs/core.md#theme) |
| `theme/unknown-key` | Das Design setzt einen unbekannten Schlüssel. | [Design](../../specs/core.md#theme) |
| `theme/unknown-placeholder` | Eine Vorlage im Design enthält einen unbekannten Platzhalter. | [Standarddesign](../../specs/core.md#default-theme) |
| `theme/wrong-type` | Ein Designwert hat den falschen Typ oder die falsche Form. | [Design](../../specs/core.md#theme) |

## locale

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `locale/missing-field` | In einer mitgelieferten Sprachdatei fehlt ein Text. | [Sprachen](../../specs/core.md#locales) |
| `locale/unknown-key` | Eine mitgelieferte Sprachdatei enthält einen unbekannten Texteintrag. | [Sprachen](../../specs/core.md#locales) |
| `locale/unknown-placeholder` | Ein übersetzter Text enthält einen unbekannten Platzhalter. | [Standarddesign](../../specs/core.md#default-theme) |
| `locale/wrong-type` | Ein Wert in einer mitgelieferten Sprachdatei hat den falschen Typ oder die falsche Form. | [Sprachen](../../specs/core.md#locales) |

## render

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `render/figure-file` | Typst kann eine Bilddatei nicht lesen. | [Abbildungen](../../specs/core.md#figures) |
| `render/missing-font` | Eine benötigte Schrift fehlt oder die gewählte Mathematikschrift hat keine OpenType-MATH-Tabelle. | [CLI](../../specs/core.md#cli) |
| `render/missing-package` | Das mitgelieferte Typst-Paket für den Formelsatz fehlt. | [Formeln](../../specs/core.md#math) |
| `render/revision` | Nur eine der beiden Revisionsvariablen ist gesetzt oder das Datum ist ungültig. | [Revisionsvermerk](../../specs/core.md#revision-stamp) |

## layout

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `layout/oversize` | Ein Element ist für den verfügbaren Platz auf der Seite zu breit oder zu hoch. | [Seitenumbruch](../../specs/core.md#page-breaking) |
| `layout/page-budget` | Die Seitenzahl einer Variante überschreitet ihr Limit aus `max_pages`. | [Ausgabebericht](../../specs/build-report.md#decisions) |

## typst

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `typst/error` | Typst ist fehlgeschlagen. | [PDF-Erstellung](../../specs/core.md#render-pipeline) |
| `typst/warning` | Typst hat eine Warnung ausgegeben. | [PDF-Erstellung](../../specs/core.md#render-pipeline) |

## runner

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `runner/checksum` | Die Typst-Veröffentlichung stimmt nicht mit der festgelegten SHA-256-Prüfsumme überein oder eine installierte Datei fehlt oder ist beschädigt. | [Entscheidungen](../../specs/core.md#decisions) |
| `runner/download` | Der Download von Typst ist fehlgeschlagen. | [Entscheidungen](../../specs/core.md#decisions) |
| `runner/exec` | Die installierte Typst-Version ließ sich nicht starten oder wurde gestoppt. | [Entscheidungen](../../specs/core.md#decisions) |
| `runner/extract` | Das heruntergeladene Typst-Archiv ließ sich nicht entpacken. | [Entscheidungen](../../specs/core.md#decisions) |
| `runner/platform` | Für diese Plattform ist keine Typst-Version festgelegt. | [Entscheidungen](../../specs/core.md#decisions) |
| `runner/toolchain` | Der Eintrag in `toolchain.json` ist fehlerhaft oder das installierte Typst passt nicht dazu. | [Entscheidungen](../../specs/core.md#decisions) |

## build

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `build/busy` | Ein anderer Befehl sperrt die Ausgabe im Inhaltsordner oder eine Sperre ist von einem früheren Durchlauf übrig. | [Ausgabeordner](../../specs/core.md#build-and-handout-folders) |
| `build/cleanup-skipped` | Ein symbolischer Link bei `build/` verhindert das Aufräumen nach einem Inhaltsfehler. Alte Dateien können zurückbleiben. | [Ausgabebericht](../../specs/build-report.md#decisions) |
| `build/lock` | Die Sperre für die Ausgabe ließ sich nicht anlegen. | [Ausgabeordner](../../specs/core.md#build-and-handout-folders) |
| `build/output-names` | Sheetsmith konnte eine Ausgabedatei oder die Liste der Dateinamen nicht aktualisieren. | [Ausgabebericht](../../specs/build-report.md#decisions) |

## handout

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `handout/exists` | Der mit `--out` angegebene Pfad existiert bereits. | [Ausgabeordner](../../specs/core.md#build-and-handout-folders) |
| `handout/folder` | Das Ziel der Schülerausgabe ist unsicher oder sein übergeordneter Ordner fehlt. | [Ausgabeordner](../../specs/core.md#build-and-handout-folders) |
| `handout/write` | Sheetsmith konnte die Schülerausgabe nicht schreiben. | [Ausgabeordner](../../specs/core.md#build-and-handout-folders) |

## inspect

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `inspect/unreadable` | Die Datei fehlt, ist keine vollständige PDF oder braucht ein Passwort. | [CLI](../../specs/core.md#cli) |

## list

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `list/invalid-document` | Ein Arbeitsblatt hat die Prüfung nicht bestanden. Führe `check` mit seinem Kurznamen aus. Die Details können Antworten enthalten. | [Suche](../../specs/list.md#decisions) |

## update

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `update/checkout` | `update` setzt eine Installation mit `install.sh` voraus. | [Installationsregeln](../../specs/install.md#rules) |

## upgrade

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `upgrade/linked-config` | Die zu aktualisierende Konfiguration ist ein symbolischer Link. | [Projekt aktualisieren](../../specs/core.md#upgrading-a-project) |
| `upgrade/newer-pin` | Die Konfiguration verlangt eine neuere Version als die gerade ausgeführte. | [Projekt aktualisieren](../../specs/core.md#upgrading-a-project) |
| `upgrade/write-failed` | Sheetsmith konnte die Konfiguration nicht aktualisieren. | [Projekt aktualisieren](../../specs/core.md#upgrading-a-project) |

## new

| Code | Ursache | Spezifikation |
| --- | --- | --- |
| `new/exists` | Der Zielordner des Arbeitsblatts existiert bereits. | [Regeln zur Erstellung](../../specs/authoring.md#rules) |
| `new/from-figure` | Ein Bild lässt sich nicht kopieren oder sein Pfad hängt vom ursprünglichen Arbeitsblattordner ab. | [Arbeitsblatt kopieren](../../specs/authoring.md#copying-a-worksheet) |
| `new/from-file` | `--from` zeigt auf keine `document.yaml` eines Arbeitsblatts in einem Inhaltsordner. | [Arbeitsblatt kopieren](../../specs/authoring.md#copying-a-worksheet) |
| `new/from-language` | Die Kopie würde die geerbte Sprache des Arbeitsblatts ändern. | [Arbeitsblatt kopieren](../../specs/authoring.md#copying-a-worksheet) |
| `new/from-subject` | Das Zielfach weicht vom Fach des ursprünglichen Blatts ab. | [Arbeitsblatt kopieren](../../specs/authoring.md#copying-a-worksheet) |
| `new/nested-root` | Der gewünschte Inhaltsordner liegt in einem bestehenden Inhaltsordner. | [Entscheidungen zur Erstellung](../../specs/authoring.md#decisions) |
| `new/no-starter` | Für die konfigurierte Sprache gibt es kein Beispielblatt. | [Entscheidungen zur Erstellung](../../specs/authoring.md#decisions) |
| `new/not-a-folder` | Ein benötigter Ordner ist eine Datei, ein defekter Link oder ein Link an einer Stelle, die einen echten Ordner verlangt. | [Regeln zur Erstellung](../../specs/authoring.md#rules) |
| `new/not-empty` | Vorhandene Dateien verhindern das Anlegen eines Inhaltsordners am Ziel. | [Entscheidungen zur Erstellung](../../specs/authoring.md#decisions) |
| `new/title` | Der gewünschte Arbeitsblatttitel ist ungültig. | [Regeln zur Erstellung](../../specs/authoring.md#rules) |
| `new/tool-folder` | Der gewünschte Inhaltsordner gehört zur Sheetsmith-Installation. | [Entscheidungen zur Erstellung](../../specs/authoring.md#decisions) |
| `new/write-failed` | Sheetsmith konnte das Blatt oder seine Dateien nicht anlegen. | [Regeln zur Erstellung](../../specs/authoring.md#rules) |
