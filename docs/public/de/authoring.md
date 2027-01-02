# Arbeitsblätter gestalten

Beginne mit [deinem ersten Arbeitsblatt](index.md). Ein umfangreicheres Beispiel findest du als
[englische](../../../fixtures/content/documents/physics/example-1/document.yaml) und
[deutsche Fassung](../../../fixtures/content/documents/physics/example-1-de/document.yaml).
Schlüssel, erlaubte Werte und Standardwerte schlägst du in der [Feldreferenz](fields.md) nach.

## Inhaltsordner und Konfiguration

Lege jedes Dokument unter `documents/<subject>/<slug>/document.yaml` ab. Die `sheetsmith.config.yaml`
liegt direkt im Inhaltsordner. Der Ordnername des Dokuments ist der Kurzname für `check` und `build`.
YAML an anderen Stellen unter `documents/` führt ebenso zu einem Fehler wie ein Dokumentordner ohne
die exakt so benannte `document.yaml`. `subject` im Dokument muss mit dem Fachordner und einem
Fachschlüssel in der Konfiguration übereinstimmen.

[`sheetsmith new`](commands.md#ein-arbeitsblatt-anlegen) erzeugt beide Dateien.
Die [Minimalkonfiguration](index.md#was-new-angelegt-hat) zeigt ein funktionierendes Beispiel.

`tool` muss zur installierten Sheetsmith-Version passen. Optionale Vorgaben sind `theme`, `lang`,
`paper`, `license`, `header_fields`, `suffixes` und `publish`. Standardmäßig gelten das Design `default`
([eigenes Design erstellen](themes.md)), die Sprache `en` und das Papierformat `a4`.
`publish` ist für die Veröffentlichung reserviert und schränkt `build` nicht ein.
`header_fields` bestimmt die Zeile zum Ausfüllen auf Seite 1 von `write` und `compact`. Die Einträge
`name`, `date` und `class` erscheinen in der angegebenen Reihenfolge. `header_fields: []` blendet
die Zeile aus. Eine Liste im Dokument ersetzt die Liste der Konfiguration. Fehlen beide, entscheidet
das Design. Die [Konfigurationsfelder](fields.md#konfiguration) zeigen alle Schlüssel, Standardwerte und
möglichen Änderungen pro Dokument. Unbekannte Schlüssel führen auch in verschachtelten Objekten zu Fehlern.

## Dokumente, Aufgaben und Teilaufgaben

Jedes Dokument braucht `schema: 1`, `kind: worksheet`, `title`, `subject`, `level`, `topic` und entweder
`problems` oder `items`. Für die Klassenstufe eignen sich `level: { from: 9 }`, ein Bereich wie
`{ from: 9, to: 10 }` oder `uni`. Die [Dokumentfelder](fields.md#dokument) listen optionale Metadaten
und Standardwerte auf. Verwende etwa `eyebrow: Practice · Year six` für die Zeile über dem Titel oder
`source: Practice collection` für die [Fußzeile](themes.md#fußzeile). Beides ist einfacher Text, den die
Klasse sieht. Ein Design kann die [Überschrift anpassen](themes.md#kopfzeile-und-titel).

Verwende `problems` für nummerierte Aufgaben. Jede braucht `id` und `items` und kann `title`, `source`,
`columns` und `given` enthalten. Für eine einzelne Aufgabe ohne Aufgabenkopf setzt du `items` direkt auf
Dokumentebene. Die Einträge erscheinen der Reihe nach. Jeder enthält genau einen Blockschlüssel aus
`text`, `heading`, `break`, `part`, `figure`, `figures`, `side`, `table`, `note`, `wordbank` oder `code`.

Alles vor dem ersten `part` nutzt die volle Spaltenbreite. Ein Merkkasten beginnt zum Beispiel bündig
mit dem Aufgabentitel, eine kleinere Abbildung steht mittig zwischen den Rändern. Das gilt bei jeder
Aufgabe von Neuem. Auch eine Teilaufgabe [neben einer Abbildung](figures.md#bildreihen-und-text-neben-bildern)
zählt. Das Design bestimmt die [Ausrichtung nach einer Teilaufgabe](themes.md#platz-zum-schreiben).

Eine kurze Quelle in `source` steht rechts neben dem Aufgabentitel. Bliebe zu wenig Platz für den Titel,
rückt sie darunter. Ist ein Wort in Titel oder Quelle noch immer zu breit, meldet `build` am betroffenen
Feld `layout/oversize`. Kürze das Wort oder füge an einer möglichen Trennstelle einen Bindestrich ein.
Ein Titel oder eine Quelle mit mehr als einer Seite läuft auf der nächsten Seite weiter. Folgt eine
Teilaufgabe, erscheint stattdessen `layout/oversize`. Kürze den Text in beiden Fällen.

Im Standarddesign teilen sich `authors` und Lizenz den linken Teil der [Fußzeile](themes.md#fußzeile).
Eine längere Liste kann eine zweite Zeile beanspruchen und den Revisionsvermerk nach rechts schieben.
Prüfe auch die Ergebnisübersicht. Ihr Variantenname braucht Platz, der in Schülerfassungen frei bleibt.
Meldet die Fußzeile `layout/oversize`, kürze die Namen oder vergrößere den unteren Rand des Designs.

Eine Teilaufgabe hat `id` und `prompt`. Optional sind `marks`, `work`, `solution` und `result`.
Jede Teilaufgabe braucht eine Lösung, außer sie enthält eine ihr zugeordnete Lücke,
[Kästchen zum Ankreuzen](#auswahl-und-richtig-falsch-aussagen) oder [Zuordnungspaare](#zuordnungen).
Eine Lösung ist Text oder eine Liste aus `text`, `heading`, `figure`, `figures`, `table`, `note` und
`code`. Lösungsblöcke haben keine IDs oder Nummern. `result` ist eine kurze abschließende Antwort.
Sie erscheint hervorgehoben in der Musterlösung und als Eintrag in der Ergebnisübersicht.
`answer`, `hints` und `mistakes` sind experimentell und werden nie gedruckt.
Mehr dazu steht bei den [Ausgabevarianten](commands.md#varianten).

`lead` leitet das Dokument ein. `given` im Dokument oder in einer Aufgabe ist eine Liste von
`{ label, value }`. Beschriftung und Wert erlauben Inline-Formatierung.

Für die Bewertung einer Teilaufgabe gib eine positive ganze Zahl wie `marks: 2` an.
Rechts neben der Aufgabenstellung steht dann „2 BE“ auf Deutsch oder „2 marks“ auf Englisch.
Eine lange Aufgabenstellung bricht vor der Punktzahl um. Das Schreibfeld behält seine Breite.

### Teilaufgaben in Spalten

Für zwei kurze Rechnungen nebeneinander setze `columns: 2` in einer nummerierten Aufgabe. In diesem
Ausschnitt aus `document.yaml` stehen a) und b) in einer Zeile. Teilaufgabe c) nutzt die volle Breite.

```yaml
problems:
  - id: sums
    columns: 2
    items:
      - part:
          id: first
          prompt: Add 9 and 6.
          marks: 1
          work: { dots: 20mm }
          solution: Start at 9 and count on six.
          result: '15'
      - part:
          id: second
          prompt: Add 8 and 7.
          marks: 1
          work: { dots: 20mm }
          solution: Start at 8 and count on seven.
          result: '15'
      - part:
          id: compare
          span: full
          prompt: Explain why the two sums agree.
          marks: 2
          work: { lines: 2 }
          solution: Moving one from the first number to the second keeps the total.
          result: One addend loses what the other gains.
```

`write` und `compact` stellen aufeinanderfolgende Teilaufgaben paarweise von links nach rechts zusammen.
Nach Text, Abbildungen und anderen Blöcken sowie beim Seitenwechsel beginnt eine neue Zeile.
Eine einzelne Teilaufgabe bleibt links. Mit `span: full` oder `fill` erhält sie immer die volle Breite.
`solution` und `key` bleiben einspaltig.

Eine Zeile bleibt auf einer Seite. Die ersten Schreibfelder beginnen unter beiden Aufgabenstellungen
und möglichen Beschriftungen auf gleicher Höhe. Ist die Zeile zu hoch oder ein Inhalt zu breit,
meldet `build` den Fehler `layout/oversize`. Gib der längeren Teilaufgabe `span: full` oder kürze die
Aufgabe. Das [Design](themes.md#platz-zum-schreiben) bestimmt Spaltenabstand und linke Kante der Schreibfelder.

## Vervollständigung im Editor

Ein YAML-Editor, der Kommentare für `yaml-language-server` versteht, kann beim Tippen Feldnamen und
Beschreibungen anzeigen. Verknüpfe dafür das [Dokumentschema](../../../schema/document.v1.json).
Sheetsmith liefert es mit. Kopiere es und das Konfigurationsschema in deinem Arbeitsblattordner in
einen neuen Ordner `schema`. So bleiben die Dateien auch auf einem anderen Rechner bei deinen
Arbeitsblättern. Ersetze `0.1.0` unten durch den Wert von `tool` in deiner `sheetsmith.config.yaml`.
Die [Standardversion](commands.md#programmversion-prüfen) kann neuer sein.

```sh
mkdir schema
version=0.1.0
cp ~/.local/share/sheetsmith/"$version"/schema/config.v1.json schema/
cp ~/.local/share/sheetsmith/"$version"/schema/document.v1.json schema/
```

Findet `cp` die Dateien nicht, suche in der [Installationsausgabe](install.md#was-der-befehl-macht)
nach der Zeile `Program:`. Dort steht der Ordner, in dem `schema` liegt.

Setze den passenden Kommentar an die erste Stelle jeder Datei und ersetze einen alten Schemakommentar.
Der Pfad beginnt bei der gerade bearbeiteten Datei.

| Datei im Arbeitsblattordner | Erste Zeile |
| --- | --- |
| `sheetsmith.config.yaml` | `# yaml-language-server: $schema=./schema/config.v1.json` |
| `documents/<subject>/<slug>/document.yaml` | `# yaml-language-server: $schema=../../../schema/document.v1.json` |

Nach einem [Projektupdate](commands.md#ein-projekt-aktualisieren) setze `version` auf den neuen Wert von `tool`
und führe die beiden `cp`-Zeilen erneut aus. Starte [`check`](commands.md#inhalte-prüfen) auch dann,
wenn der Editor keine Fehler findet. Der Befehl prüft zusätzlich Zusammenhänge zwischen Feldern,
Verweise und Formeln.

## Platz zum Schreiben und Seitenumbrüche

| Feld | Auf dem Blatt |
| --- | --- |
| `{ lines: 4 }` | Schreiblinien |
| `{ box: 40mm }` | Leerer Kasten |
| `{ squares: 40mm }`, `{ dots: 40mm }` | Karos oder Punktraster |
| `{ graph: 80mm }` | Gitter mit zwei Achsen zum Einzeichnen |
| `canvas` | [Nummerierte Achsen oder ein Bild zum Weiterzeichnen](#zeichenflächen) |
| `{ code: 6 }` | Nummerierte Zeilen für handgeschriebenen Code |
| `{ table: { head: [Time, Distance], rows: 3 } }` | [Tabelle zum Ausfüllen](#tabellen-zum-ausfüllen) |
| `choices`, `truefalse` | [Kästchen zum Ankreuzen](#auswahl-und-richtig-falsch-aussagen) |
| `matching` | [Paare über Buchstaben zuordnen](#zuordnungen) |

Die [Referenz der Arbeitsfelder](fields.md#arbeitsfeld) zeigt, welche Option zu welchem Feld gehört.
Jedes Feld darf ein `label` haben. Verwende für mehrere Felder eine Liste und für Längen `mm` oder
`cm`. Beschriftungen stehen fett über der Fläche oder auf der ersten Schreiblinie. Ist eine Beschriftung
breiter als die halbe Spalte, rückt sie über die Linien. Nur `write` druckt den Platz zum Schreiben.
Kästchen zum Ankreuzen, Zuordnungen und Tabellen erscheinen auch in `compact` und `solution`.

Enthält die Beschriftung eines Schreibfelds eine Lücke, ist sie selbst eine Frage, etwa
`label: '0.5 H in mH: {{500}}'`. `compact` zeigt sie mit freier Lücke, `solution` mit Antwort.
In beiden Varianten entfällt die Schreibfläche. Andere Beschriftungen wie „Rechnung“ bleiben auf
`write` beschränkt. In `solution` folgt die Musterlösung auf die Beschriftung des ersten Schreibfelds.
Weitere Beschriftungen mit Lücken stehen danach. Schreibe Anweisungen wie „Begründe“ in `prompt`,
damit sie auf beiden Schülerfassungen stehen.

Karos, Punktraster und Koordinatengitter bestehen aus ganzen Kästchen des Designs (standardmäßig 5 mm).
Die Höhe wird abgerundet. `dots: 62mm` ergibt also 12 Reihen. Die Obergrenze ist `2000mm`.
Außerhalb von [paarweise angeordneten Teilaufgaben](#teilaufgaben-in-spalten) können Flächen und Zeilen
über 120 mm Höhe auf mehrere Seiten verteilt werden. `graph` und `canvas` bleiben immer zusammen.

Ein Koordinatengitter unterstützt diese Optionen.

```yaml
work: { graph: 80mm, x: $t$ in s, y: $v$ in m/s, origin: center, ticks: true }
```

`origin` ist `bottom-left` (Standard, eine Zelle Abstand zu den Rändern) oder `center`.
`ticks` markiert jede Gitterlinie auf beiden Achsen ohne Zahlen. `x` und `y` sind jeweils eine Zeile
Inline-Text an den Pfeilen. Lücken führen dort zu `lint/gap-in-axis-label`.
Das [Design](themes.md#koordinatensysteme) wählt Linien oder Punkte. Mit `ruling: squares` erzwingst
du Gitterlinien in jedem Design.

Ein Codefeld kann mit vorgedrucktem Code beginnen. Jede Anweisung steht hier auf einer eigenen Zeile.

```yaml
work:
  code: 6
  language: python
  starter: |
    def y(x):
```

Nutze für mehrere Zeilen `starter: |` und rücke den Code wie gezeigt ein. Bei `starter: >` kann YAML
zwei Anweisungen zusammenziehen. `check` meldet an der zweiten nicht leeren Zeile `text/folded-scalar`.
Für eine einzelne Zeile eignet sich jede YAML-Schreibweise für Text.

`compact` druckt den Startcode als einfache Zeilen. `solution` und `key` lassen ihn weg. Wiederhole in
der Lösung den Code, der zum Verständnis nötig ist. Der Startcode darf höchstens so viele Zeilen wie
das Feld haben (`schema/starter-too-long`). Zu breite Zeilen führen ohne Umbruch zu `layout/oversize`.
`language` wird gespeichert und bleibt im Druck unsichtbar. `code` darf bis zu 200 Zeilen haben.

Im Startcode ist `{{` ausgeschlossen, auch bei verschachtelten Java-Arrays oder einer maskierten
Klammer in einem Python-f-String. `lint/gap-in-string` verhindert, dass eine versehentliche Lücke
ihre Antwort im Druck verrät. Auch `\{{` schlägt fehl. Wähle Code ohne doppelte Klammern oder lass
die Klasse diese Zeile selbst schreiben.

`break: [write, solution]` beginnt in den genannten Varianten eine neue Seite. `break: []` gilt
für alle Varianten. Eine Teilaufgabe darf außerhalb von `side` mit `page_break` eine Liste von
Varianten angeben. Umbrüche gelten auch in der Ergebnisübersicht, selbst wenn eine Teilaufgabe dort
keinen Eintrag hat. Endet eine Aufgabe in dieser Variante mit `break`, entfällt die Trennlinie zur
nächsten Aufgabe. So beginnt die neue Seite ohne Trennlinie.

Bei `lines`, `box`, `dots` und `squares` kannst du als Größe `fill` angeben.

```yaml
work: { dots: fill }
```

In `write` füllt ein solches Feld den Rest der Seite. Danach beginnt eine neue Seite. Die Mindesthöhe
beträgt 40 mm, auf ganze Zeilen oder Kästchen aufgerundet. Reicht der Platz nicht aus, rückt die
ganze Teilaufgabe auf die nächste Seite. Nur wenn sie zusammen mit den vorangehenden Überschriften
und Vorgaben länger als eine Seite ist, kann der Umbruch zwischen ihren Feldern erfolgen. Dann rückt
das `fill`-Feld allein weiter. `fill` ist nur im letzten Feld einer Teilaufgabe und nie in einem
`side`-Block erlaubt (`schema/misplaced-fill`).

Für Code, den die Klasse nur lesen soll, eignet sich ein [Codebeispiel](#codebeispiele).

`max_pages: { write: 2, compact: 1 }` begrenzt die Seitenzahl pro Variante auf eine ganze Zahl ab 1.
Lass Varianten ohne Obergrenze weg. `check` prüft nur die Zahlen. `build` vergleicht sie mit den
fertigen Seiten. Mehr dazu unter [Seitenlimits und Seitenbericht](commands.md#seitenlimits-und-seitenbericht).

## Zeichenflächen

Ein `canvas` setzt nummerierte Achsen oder ein Bild direkt unter die Aufgabenstellung. Die Klasse
zeichnet dort hinein. Die ausgearbeitete Zeichnung gehört in `solution`.

```yaml
- part:
    id: draw
    prompt: |
      Draw the graph of $y = x - 1$ for $x$ from $-2$ to $4$.
    work:
      canvas:
        plot:
          x: { from: -2, to: 4, step: 1, label: $x$ }
          y: { from: -3, to: 3, step: 1, label: $y$ }
        alt: An empty coordinate system, x from minus 2 to 4 and y from minus 3 to 3.
        width: 80mm
    solution:
      - figure:
          plot:
            x: { from: -2, to: 4, step: 1, label: $x$ }
            y: { from: -3, to: 3, step: 1, label: $y$ }
            lines:
              - { slope: 1, intercept: -1 }
          alt: A straight line through 0, minus 1 and 1, 0.
          width: 80mm
```

`plot` funktioniert wie in einer [Abbildung](plots.md), auch mit [Funktionsgraphen](plots.md#funktionen).
Kopiere den Eintrag in die Lösung und ergänze dort die Antwort. Ändere die Achsen immer an beiden
Stellen. `width` ist ein Anteil der Spaltenbreite oder eine Länge. Das [Design](themes.md#koordinatensysteme)
bestimmt den Standard (meist 0.6) und kann die Zahlen direkt an die Achsen setzen, damit das Gitter
die volle Breite nutzen kann. Die Kästchen sind quadratisch. Mit der Breite legst du daher auch die
Höhe fest. Ist eine Länge größer als die Spaltenbreite, etwa [neben Text](figures.md#bildreihen-und-text-neben-bildern),
erscheint `layout/oversize`. Wähle eine kleinere Länge oder `width: 1` für die volle Spaltenbreite.

Verwende für eine Skizze oder ein Schaubild eine Bilddatei. Sie braucht `height` und wie jede
[Bilddatei](figures.md) Angaben zu `source` und `license`.

```yaml
work:
  canvas:
    src: figures/lens.svg
    height: 50mm
    alt: A lens on its axis with an arrow as the object. No rays are drawn.
    source: Synthetic illustration
    license: MIT
  label: 'Construction:'
```

Wäre das Bild bei dieser Höhe zu breit, nennt `layout/oversize` eine passende Höhe oder empfiehlt,
ein sehr langes Bild zuzuschneiden. `styled` und das Entfernen
[privater Fotodaten](figures.md#fotos-und-private-daten) funktionieren wie bei Abbildungen.

**Die Klasse erhält die Zeichnung samt Alternativtext.** Eine Funktion erscheint als Kurve mit
deiner Beschriftung. Zeichne nur Linien ein, die zur Aufgabe gehören, etwa eine zu spiegelnde Gerade.
Die Antwort gehört in `solution`. Verwende bei Bildern je eine Datei ohne und mit Lösung.

Nur `write` druckt die Zeichenfläche. In `compact` zeichnet die Klasse auf eigenem Papier. Nenne in der
Aufgabenstellung das Zeichenmotiv und die Achsenbereiche. In der Musterlösung steht deine ausgearbeitete
Zeichnung. Wähle das passende Feld danach aus, was die Klasse braucht.

| Gewünschte Darstellung | Feld |
| --- | --- |
| Nummerierte Achsen oder ein Bild zum Weiterzeichnen | `canvas` |
| Gitter mit frei wählbarem Maßstab | `graph` |
| Bild zum Ablesen, auch in `compact` und der Lösung | Ein `figure`-Eintrag vor der Teilaufgabe |

Eine Zeichenfläche hat weder `id` noch Nummer oder Bildunterschrift. Verweise wie `[@…]` sind daher
unmöglich. Gib ihr mit `label` einen Namen. Beschriftungen innerhalb des Diagramms dürfen keine Lücke
enthalten (`lint/gap-in-plot`). Das [Zeichenbeispiel](../../../fixtures/content/documents/physics/drawing/document.yaml)
zeigt ein vollständiges Blatt.

## Auswahl und Richtig-falsch-Aussagen

Beides sind Felder von `work`. Markiere die richtigen Einträge. Die Schülerfassungen zeigen leere
Kästchen, die Musterlösung kreuzt die richtigen an und die Ergebnisübersicht listet sie auf.

```yaml
- part:
    id: slope
    prompt: |
      Which line falls? Tick **exactly one**, and give a reason.
    work:
      - choices:
          - text: $y = 2x - 3$
          - text: $y = -2x + 3$
            correct: true
          - text: $y = 3$
        columns: 3
      - { lines: 2, label: 'Reason:' }
    solution: |
      Its slope $-2$ is negative.
- part:
    id: lines
    prompt: |
      True or false?
    work:
      truefalse:
        - { text: Every straight line has a slope., correct: false }
        - { text: Parallel lines have the same slope., correct: true }
```

`choices` enthält 2 bis 8 Optionen. Genau eine trägt `correct: true`. Mit `multiple: true` können es
eine oder mehrere sein. Auf dem Blatt sieht man diese Einstellung nicht. Nenne in der Aufgabenstellung
die Zahl der anzukreuzenden Kästchen. `columns` (1 bis 4) setzt kurze Optionen nebeneinander.
Die Reihenfolge läuft spaltenweise von oben nach unten. Bei ungleicher Aufteilung enthalten die ersten
Spalten je eine Option mehr. `truefalse` enthält eine oder mehrere Aussagen, jede mit `correct`.

Optionen erscheinen in der angegebenen Reihenfolge. Wechsle deshalb die Position der richtigen
Antwort ab. Die Texte erlauben Inline-Formatierung. Lücken sind weder darin noch in `label` erlaubt
(`lint/gap-in-choice`).

Eine solche Teilaufgabe braucht kein `solution`. Schreibst du eine Lösung, erscheint sie an der Stelle
des ersten anderen Felds, oben etwa bei den Linien für die Begründung. Gibt es kein anderes Feld,
folgt die Lösung auf alle Optionen und Aussagen.

Jedes Feld bleibt auf einer Seite, das erste zusammen mit der Aufgabenstellung. Teile lange
Aussagenlisten auf zwei Felder auf. Passt ein Wort oder eine Formel nicht in die Option oder Aussage,
erscheint `layout/oversize`. Kürze den Inhalt oder setze einen Bindestrich als Trennstelle. Bei
nebeneinanderstehenden Optionen helfen auch weniger `columns`. Das Beispiel
[quick-check](../../../fixtures/content/documents/maths/quick-check/document.yaml) zeigt ein vollständiges Blatt.

## Zuordnungen

Schreibe jeden Ausgangsbegriff zusammen mit der passenden Antwort auf.

```yaml
- part:
    id: symbols
    prompt: |
      Which symbol belongs to which term? Write the letter in the box.
    work:
      matching:
        - [Slope, $m$]
        - ['Intercept, on the $y$-axis', $b$]
        - [Zero, $x_0$]
```

Die Klasse sieht die Begriffe in deiner Reihenfolge, nummeriert und mit je einem Kästchen für einen
Buchstaben. Die Antworten bekommen Buchstaben und erscheinen in einer anderen Reihenfolge.
Die Musterlösung trägt die Buchstaben ein. Die Ergebnisübersicht listet sie auf, hier „1: A, 2: C, 3: B“.
Die Teilaufgabe braucht kein `solution`. Für eine zusätzliche Lösung gilt die
[gleiche Platzierung wie bei Auswahlaufgaben](#auswahl-und-richtig-falsch-aussagen).

`matching` nimmt 3 bis 8 Paare mit Inline-Text auf. Setze Text mit Komma in `[…]` wie oben in
Anführungszeichen. Sonst zählt er als zwei Einträge (`schema/wrong-type`). Formeln mit geschweiften
oder eckigen Klammern brauchen ebenfalls Anführungszeichen, etwa `[Frequency, '$\frac{1}{T}$']`.
Sonst kann Sheetsmith die Datei nicht lesen (`yaml/syntax`). Verwende einfache Anführungszeichen,
damit der Rückstrich erhalten bleibt. Schreibe auch Zahlen als Text wie `'2'`.
Texte und `label` dürfen keine Lücke enthalten (`lint/gap-in-matching`).

Die Reihenfolge der Antworten ergibt sich allein aus deren Texten, unabhängig von der Zuordnung.
Sie bleibt bei jedem Durchlauf gleich. Für eine andere Reihenfolge, etwa für eine zweite Gruppe,
ergänze `seed` mit einer ganzen Zahl. Standard ist 0.

```yaml
work:
  matching: [[Slope, $m$], [Intercept, $b$], [Zero, $x_0$]]
  seed: 2
```

Erzeuge vor dem Druck eine Vorschau mit `--png` und prüfe die Lösung.

- **Ist jeder Buchstabe die einzige richtige Antwort?** Identische Ausgangsbegriffe oder Antworten
  führen zu `lint/duplicate-match`. Prüfe selbst, ob verschiedene Schreibweisen denselben Wert ergeben,
  etwa `$0.5$` und `$\frac{1}{2}$`, oder im Druck gleich aussehen, etwa `'2'` und `$2$`. Prüfe auch,
  ob eine Antwort zu mehr als einem Begriff passt.
- **Verraten die Texte die Zuordnung?** Ein gemeinsames Wort, eine Einheit oder eine grammatische
  Form kann schon genügen.
- **Ist die Reihenfolge brauchbar?** Manchmal steht eine Antwort zufällig neben ihrem Begriff.
  Lass einzelne solche Treffer stehen. Vermeidest du sie immer, kann die Klasse sie ausschließen.
  Wähle erst dann einen anderen `seed`, wenn alle Buchstaben der Reihe nach A, B, C und so weiter ergeben.

Das Feld bleibt auf einer Seite. Begriffe und Antworten erhalten jeweils die halbe Breite.
Lange Wörter oder Formeln können daher besonders in einem `side`-Block zu `layout/oversize` führen.
Der Fehler nennt den gedruckten Buchstaben und zeigt auf den zugehörigen Text im Paar.
[match](../../../fixtures/content/documents/maths/match/document.yaml) zeigt ein vollständiges Blatt.

## Wortliste

Eine `wordbank` ist ein Kasten mit Wörtern zur Auswahl. Setze ihn als eigenen Eintrag vor die
Teilaufgaben, die ihn verwenden.

```yaml
- text: |
    Complete the sentences with words from the box. Two words are left over.
- wordbank:
    words: [amplitude, frequency, period, spring]
- part:
    id: time
    prompt: |
      The time of one full swing is the {{period}}.
- part:
    id: count
    prompt: |
      The number of swings per second is the {{frequency}}.
```

**Die Klasse sieht alles im Kasten.** Liste alle Einträge selbst auf, sowohl die Antworten als auch
einige Wörter, die in keine Lücke passen. Aus den Lücken übernimmt Sheetsmith nichts. Die Schlüssel
`auto` und `extra` führen zu `schema/unknown-key`. `compact` und `solution` drucken denselben Kasten,
`key` lässt ihn weg.

`words` enthält mindestens zwei Einträge mit Inline-Text ohne Lücken (`lint/gap-in-wordbank`).
Setze in `[…]` Einträge mit Kommas, geschweiften oder eckigen Klammern in Anführungszeichen.
Das gilt auch für Zahlen und Wörter wie `'true'` und `'null'`.

Die Druckreihenfolge ergibt sich aus den Einträgen selbst. Sie bleibt bei jedem Durchlauf gleich
und lässt sich nicht vorgeben. Du kannst die Antworten also zuerst auflisten.

Erzeuge vor dem Druck eine Vorschau mit `--png` und prüfe diese Punkte.

- **Steht jede Antwort im Kasten** und ist sie genauso geschrieben wie in der Lücke? Ein fehlendes
  Wort löst keine Fehlermeldung aus.
- **Passt in jede Lücke nur ein Eintrag?** Auch ein Großbuchstabe oder eine Endung kann die Lösung verraten.
- **Wie oft darf man ein Wort verwenden?** Erkläre das im Text darüber oder liste ein zweimal benötigtes
  Wort zweimal auf.

Der Kasten bleibt auf einer Seite. Ein kurzer Kasten bleibt bei der nachfolgenden Aufgabe.
Ist er höher als eine Seite oder ein Wort breiter als der Kasten, erscheint `layout/oversize`.
In einem `side`-Block oder einer Lösung ist er ausgeschlossen. Das Beispiel
[tenses](../../../fixtures/content/documents/english/tenses/document.yaml) zeigt ein vollständiges deutsches Blatt.

## Codebeispiele

Ein `code`-Eintrag druckt ein Programm oder dessen Ausgabe zum Lesen. Für Zeilen zum Schreiben gibt
es das [Arbeitsfeld](#platz-zum-schreiben-und-seitenumbrüche) `code`. Oft braucht eine Aufgabe beides und in
der Musterlösung zusätzlich das geänderte Programm als Codebeispiel.

```yaml
- code:
    language: python
    caption: Counting laps
    numbers: true
    body: |
      laps = 0
      for day in range(1, 5):
          laps = laps + 2 * day
      print(laps)
- part:
    id: change
    prompt: |
      Change line 2 so that the program counts six days.
    work:
      code: 4
      starter: |
        laps = 0
    solution:
      - code:
          caption: The changed program
          body: |
            laps = 0
            for day in range(1, 7):
                laps = laps + 2 * day
            print(laps)
```

**Ein Codebeispiel zwischen den Teilaufgaben ist für die Klasse sichtbar.** Es erscheint in `write`,
`compact` und `solution`. Innerhalb von `solution` erscheint es nur dort. `key` lässt beide Arten aus.
Für einen Eintrag in der Ergebnisübersicht ergänze `result`.

- Schreibe `body: |` und darunter den eingerückten Code. Einzüge und Leerzeilen bleiben erhalten.
  Leerzeilen am Ende entfallen. Andere Formen können Zeilen verbinden (`text/folded-scalar`).
  Ist bereits die erste Codezeile eingerückt, nutze `body: |2` und beginne jede Zeile zwei Leerzeichen
  weiter rechts als `body`. YAML entfernt diese beiden und behält den restlichen Einzug.
- `numbers: true` nummeriert die Zeilen ab 1. Das hilft bei Aufgaben mit Verweisen wie „Zeile 3“.
- Ist die Einrückung wichtig, beschreibe sie in einem Satz beim Code wie in der
  [Schleifenaufgabe](../../../fixtures/content/documents/computing/schleifen/document.yaml).
  Beim Auslesen einer PDF kann die Einrückung verloren gehen. Prüfe auch die gedruckten Zeilen.
- `caption` steht als Inline-Text über dem Code.
- `language` wird gespeichert, bleibt im Druck unsichtbar und schaltet keine Hervorhebung ein.
- Sheetsmith führt den Code weder aus noch prüft es ihn. Starte das Programm selbst und vergleiche
  das Ergebnis mit der abgedruckten Ausgabe.

Ein Codebeispiel hat 1 bis 40 Zeilen (`schema/listing-too-long`) und bleibt auf einer Seite.
Ein Zeilenumbruch könnte die Bedeutung ändern. Deshalb bricht Sheetsmith Code nie um.
Im Standarddesign passen etwa 70 Zeichen in eine Zeile, neben einer Abbildung weniger.
Eine längere Zeile führt zu `layout/oversize`. Die Meldung nennt Zeile und verfügbare Zeichenzahl.

`body` darf auch in einer Lösung weder `{{` noch `\gap{` oder `\gap[` enthalten (`lint/gap-in-string`).
Eine versehentlich eingesetzte Lücke würde ihre Antwort im Druck verraten. Manchen gültigen Code
musst du dafür umschreiben. Setze in einem verschachtelten Java-Array Leerzeichen zwischen die
Klammern wie in `{ {1, 2}, {3, 4} }`. Für einen f-String mit maskierten Klammern brauchst du ein
anderes Beispiel. Soll die Klasse Code ergänzen, lass die Zeile weg und frage in einem Codefeld danach.

Eine `id` ist erlaubt. Da `[@id]` nicht auf ein Codebeispiel verweisen kann, nenne es über die Beschriftung.
In einem `side`-Block darf Code nur in der Lösung einer Teilaufgabe stehen. Das Beispiel
[schleifen](../../../fixtures/content/documents/computing/schleifen/document.yaml) zeigt ein vollständiges
deutsches Blatt.

## Tabellen zum Ausfüllen

Für eine Tabelle direkt unter der Aufgabenstellung setze sie als Feld in `work` der Teilaufgabe.
Ein eigenständiger [`table`-Eintrag](#tabellen-und-hinweise) zwischen zwei Teilaufgaben ist zum Lesen
gedacht. Er erscheint nach der Lösung der vorherigen Teilaufgabe. In der Ergebnisübersicht gehören
seine Lücken zu dieser Teilaufgabe.

Gib bei einer Wertetabelle die bekannten Zellen vor und schreibe die übrigen als Lücken.

```yaml
- part:
    id: values
    prompt: |
      Complete the value table of $y = 2x + 1$.
    work:
      table:
        head: [$x$, $y$]
        align: [center, center]
        transpose: true
        rows:
          - ['0', '1']
          - ['1', '{{3}}']
          - ['2', '{{5}}']
```

Eine Lücke, die ihre Zelle ganz ausfüllt, erscheint als leere Zelle. Ein `\gap` in einer Formel zeichnet
dort einen eigenen Kasten. Nutze deshalb `{{…}}`, sofern die Antwort keine Formel braucht.

Die Musterlösung zeigt die ausgefüllte Tabelle. Die Ergebnisübersicht listet die Antworten bei der
Teilaufgabe auf. Ein zusätzliches `solution` ist optional. Wiederhole die Tabelle dort nicht.

Die Ergebnisübersicht bezeichnet jede Antwort anhand der gedruckten Zeile und Spalte, hier
„$y$: 1 → 3; 2 → 5“. Als Namen dienen die erste Zeile und die erste Spalte im Druck, mit und ohne
`transpose`. Du brauchst nichts zu ergänzen. Jede gedruckte Zeile mit Lücken erhält eine eigene Zeile.
Liegen die Lücken mehrerer Zeilen alle in derselben Spalte, teilen sie sich eine Zeile. Darin steht
auch die linke obere Zelle, etwa „Speed in m/s → Distance in m: 0.8 → 8; 2.0 → 20“.

Gib jeder Zeile und Spalte einen eigenen Namen aus Text oder einer Formel. In folgenden Fällen außerhalb
der linken oberen Zelle listet die Ergebnisübersicht alle Antworten ohne Namen in Druckreihenfolge auf.

- Eine Beschriftung fehlt, enthält eine Lücke, wiederholt sich oder enthält weitere Formatierung,
  `;` oder `→`.
- Eine Lücke teilt ihre Zelle mit Text oder ist ein `\gap` in einer Formel.

Für Messungen gibt `rows` die Anzahl leerer Zeilen von 1 bis 20 an.

```yaml
- part:
    id: walk
    prompt: |
      Walk at a steady speed and measure three times.
    work:
      table: { head: [Time in s, Distance in m], rows: 3 }
      label: 'My readings:'
    solution: |
      The readings differ. Twice the time gives about twice the distance.
```

`compact` druckt eine leere Zeile als Vorlage fürs Heft. Nenne die Anzahl der Messungen in der
Aufgabenstellung. Wähle `write`, wenn die Klasse alle Messwerte direkt auf dem Blatt eintragen soll.

Die Musterlösung zeigt nur den Tabellenkopf. Enthält `solution` selbst einen `table`-Block, etwa mit
typischen Messwerten, entfällt auch dieser Kopf. Die Ergebnisübersicht bleibt für diese Tabelle leer.
Eine solche Teilaufgabe braucht weiterhin ein `solution` (`lint/missing-solution`). Beschreibe, was
zu erwarten ist. Ergänze für die Ergebnisübersicht außerdem ein `result` mit den erwarteten Messwerten.
[`check --require-key`](commands.md#eine-vollständige-ergebnisübersicht-verlangen) meldet jede Teilaufgabe ohne Eintrag.

Der Zellinhalt entscheidet, wer was sieht.

| Zelle | Schülerfassungen | Musterlösung | Ergebnisübersicht |
| --- | --- | --- | --- |
| `'1.5'` | 1.5 | 1.5 | – |
| `'{{1.5}}'` | leer | 1.5, hervorgehoben | 1.5 mit Zeile und Spalte |
| `''` | leer | leer | – |

Nutze `''` mit beiden Anführungszeichen für eine Beobachtung ohne feste Antwort. Das funktioniert in
jeder Tabelle außerhalb von `head`. Eine Zelle ohne jeden Eintrag führt zu `schema/wrong-type`,
eine Zelle nur mit Leerzeichen zu `text/empty`. So fällt ein vergessener Wert auf.

`head`, `rows`, `align`, `widths` und `transpose` funktionieren wie bei [jeder Tabelle](#tabellen-und-hinweise).
Die Tabelle nutzt die Textbreite und teilt sie gleichmäßig auf. Mit `widths` kannst du einer Spalte für
Bemerkungen mehr Platz geben. Bei `transpose` ergibt `rows: 3` drei leere Spalten. Für etwa acht ist
Platz. `id`, Nummer und `caption` entfallen. Verwende `label` ohne Lücke (`lint/gap-in-table-label`).

Mit `transpose: true` stehen die Überschriften links in einer Spalte. Jede Liste in `rows` ergibt
dann eine Wertespalte. Hier stehen die beiden Versuche nebeneinander. Darunter bleibt Platz für eine
Rechnung.

```yaml
- part:
    id: difference
    prompt: How much longer did trial B take?
    work:
      - table:
          head: [Trial, Time in seconds]
          transpose: true
          rows: [[A, '7'], [B, '12']]
      - lines: 2
    solution: Subtract 7 seconds from 12 seconds.
    result: 5 seconds
```

Das [Design](themes.md#tabellen-zum-ausfüllen) bestimmt die Breite der linken Kopfspalte und kann den
Außenrahmen entfernen. Bei reinen Innenlinien zentriert es die Zellen, sofern du kein `align` setzt.
Die Kopfspalte bleibt bei beiden Stilen linksbündig.

Die Tabelle bleibt auf einer Seite und als erstes Feld bei der Aufgabenstellung. Teile lange Tabellen
in zwei Felder. [walk](../../../fixtures/content/documents/physics/walk/document.yaml) zeigt ein vollständiges Blatt.

## Tabellen und Hinweise

Eine `table` braucht `head` und `rows`. Jede Zeile hat eine Zelle pro Kopfzeileneintrag. Zellen enthalten
Inline-Text. Schreibe Zahlen als Text wie `'1.0'`. Verwende `–` für einen fehlenden Messwert oder `''`
für eine [leere Zelle](#tabellen-zum-ausfüllen). Setze in einer Liste mit `[…]` auch Texte mit Komma in
Anführungszeichen, etwa `'1,5'` oder `'$10\,T$ in s'`. Eine abweichende Zellenzahl führt zu
`schema/column-count`.

| Optionaler Schlüssel | Bedeutung |
| --- | --- |
| `id` | Macht die Tabelle zu einem nummerierten Verweisziel |
| `caption` | Inline-Text über der Tabelle |
| `align` | Pro Spalte `left` (Standard), `center`, `right` oder `decimal` |
| `widths` | Pro Spalte ein Anteil der Textbreite oder `auto` |
| `transpose` | Macht aus jeder Überschrift und ihren Werten eine Zeile |

Numerische Breiten dürfen zusammen höchstens 1 ergeben. Für `auto` muss etwas Breite übrig bleiben.
`transpose: true` und `widths` schließen einander aus (`schema/widths-and-transpose`).
Die Dezimalausrichtung orientiert sich am ersten `.` oder `,`. Lass genug Platz, da Zahlen in
Dezimalspalten nie umbrechen. Eine transponierte Tabelle bekommt für jede ursprüngliche Zeile
eine Spalte. Teile lange Reihen in kleinere Tabellen.

Eine Tabelle bis zu einem Viertel der Texthöhe einer Seite bleibt samt Beschriftung auf einer Seite.
Dadurch kann auf der vorherigen Seite Platz frei bleiben. Höhere Tabellen brechen zwischen den Zeilen
um. Eine gewöhnliche Tabelle wiederholt die Kopfzeile auf jeder Seite.

Eine Zelle wie `'{{2.0 s}}'` bleibt in Schüler-PDFs leer. Kopfzeilen dürfen wegen ihrer Wiederholung
keine Lücken enthalten (`lint/gap-in-table-head`).

Ein Hinweisblock `note` braucht `kind` und `text`. `title` und `id` sind optional. Für `kind` stehen
`definition`, `rule`, `formula`, `example` und `warning` zur Auswahl. Die Bezeichnung erscheint in der
Dokumentsprache. Lösungen dürfen Tabellen und Hinweise ohne IDs enthalten.

### Wenn ein Wort breiter als seine Spalte ist

Zeilen können zwischen Wörtern, nach einem Bindestrich und in einer Formel nach einem Operator oder
Relationszeichen wie `+` oder `=` umbrechen. Das Standarddesign trennt Wörter nicht automatisch.
Ein langes Wort in einer schmalen Spalte führt deshalb an der betroffenen Zelle zu `layout/oversize`.

```yaml
- table:
    head: [Schwingungsdauer, Fadenlänge]
    widths: [0.2, 0.8]
    rows:
      - ['2,0 s', '1,0 m']
```

Der Fehler nennt die Breite des Wortes und den verfügbaren Platz. Dieser entspricht der Spaltenbreite
abzüglich 3 mm Rand auf jeder Seite (im Design `space.paragraph`). Gib der Spalte mehr Platz, hier
`widths: [0.3, 0.7]`, verwende ein kürzeres Wort oder setze einen Bindestrich an einer möglichen
Trennstelle (`Schwingungs-Dauer`). Brüche und Inline-Code ohne Leerzeichen brechen ebenfalls nicht um.
Bei einer transponierten Tabelle bekommst du pro Überschrift eine Meldung am ersten zu breiten Wert.
Dieselbe Prüfung gilt für Text und Beschriftungen [neben Abbildungen](figures.md#bildreihen-und-text-neben-bildern),
wo `ratio` die Breiten festlegt, für Beschriftungen von Bildreihen und [Codebeispielen](#codebeispiele)
sowie für Text über die volle Seitenbreite.

Eine abgesetzte Formel (`$$ … $$`) bricht nie von selbst um. Teile eine lange Formel mit
`\begin{aligned} … \\ … \end{aligned}` auf. Unter [Befehle](commands.md#layoutfehler-und-grenzen)
erfährst du, was die Prüfung auslässt.

## Verweise

Mit `[@id]` verweist du auch im Voraus auf eine Aufgabe, Teilaufgabe, Abbildung oder Tabelle.
IDs müssen im ganzen Dokument eindeutig sein. `main` ist reserviert. Hinweise und Codebeispiele sind
keine Verweisziele. Ungültige Verweise führen zu `lint/unknown-reference`.

Aufgaben zählen ab 1, Teilaufgaben innerhalb jeder Aufgabe ab a. Abbildungen und Tabellen zählen
jeweils ab 1 über das ganze Dokument. Die Bezeichnungen bleiben über alle Varianten stabil, etwa
„Aufgabe 1“, „1 b)“, „Abbildung 2“ oder „Tabelle 1“, mit Wörtern der Dokumentsprache und geschützten
Leerzeichen. In einem Dokument mit `items` heißt ein Verweis auf eine Teilaufgabe einfach „b)“.
Abbildungen und Tabellen in Lösungen haben keine Nummern. Bildreihen zählen von links nach rechts.

Lies weiter zu [Text und Formeln](text-math.md), [Abbildungen](figures.md) oder
[Prüfung und Ausgabe](commands.md).
