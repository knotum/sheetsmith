# Ein eigenes Design erstellen

Ein Design legt Farben, Schriften, Größen und Abstände für alle Arbeitsblätter in einem Inhaltsordner
fest. Erweitere das eingebaute Design `default` und gib nur an, was sich ändern soll.

## Mit dem Standarddesign beginnen

Speichere diese Datei als `themes/school/tokens.json` in deinem Inhaltsordner. Der Ordner `themes/`
liegt neben `documents/`.

```json
{
  "extends": "default",
  "color": { "accent": "#0f766e", "field-line": "#6b7a90" },
  "field": { "grid": "10mm" }
}
```

Trage das Design in `sheetsmith.config.yaml` ein und erzeuge dein Blatt wie gewohnt.

```yaml
theme: ./themes/school
```

Karos, Punktraster und Koordinatengitter haben jetzt eine Schrittweite von 10 mm. `field.grid` bestimmt
auch die Größe der [Kästchen zum Ankreuzen](authoring.md#auswahl-und-richtig-falsch-aussagen). Sie wachsen
ebenfalls auf 10 mm. Gitter und Schreiblinien sind blaugrau, die Akzentfarbe ist Petrol.

Möchtest du die Farben übernehmen und die ursprünglichen Größen behalten, verwende im selben Ordner
diese kürzere `tokens.json`.

```json
{
  "extends": "default",
  "color": { "accent": "#0f766e", "field-line": "#6b7a90" }
}
```

`color.field-line` färbt Schreiblinien, Gitter, Umrandungen von Ausfülltabellen und die Linien für
Name, Datum und Klasse gemeinsam. Alle übrigen Werte kommen aus
[default](../../../themes/default/tokens.json).

Das [Schema für Designwerte](../../../schema/tokens.v1.json) beschreibt die erlaubten Werte. Du kannst es
in den Einstellungen deines Editors der Datei `tokens.json` zuordnen. Ein zusätzlicher Schlüssel
`$schema` in der Datei würde als unbekannt abgelehnt.

`color.accent` färbt ohne Kopfband den optionalen Strich unter dem Titel. Die Farbe gilt auch für
die Bezeichnung eines Hinweises wie „Regel“, den Balken neben einer Lösung und die Links.
Ergebnisse, ausgefüllte Lücken und angekreuzte Kästchen
in der Lösung verwenden `highlight.color`. Hier bleibt diese Farbe blau. Für denselben Farbton an
beiden Stellen ergänze `"highlight": { "color": "#0f766e" }`.

## Koordinatensysteme

Für Punkte an den Gitterschnittpunkten und Zahlen direkt an den Achsen ergänze diese Gruppen in
`tokens.json`. Führe sie mit deinen vorhandenen Einstellungen unter `figure` und `field` zusammen.

```json
{
  "extends": "default",
  "figure": { "grid-style": "dots", "numbers": "axes" },
  "field": { "canvas-width": 1 }
}
```

- `figure.grid-style` wählt `lines` (Standard) oder `dots` für [Diagramme](plots.md), auch auf
  [Zeichenflächen](authoring.md#zeichenflächen), sowie für
  [`graph`-Felder](authoring.md#platz-zum-schreiben-und-seitenumbrüche). Bei Diagrammen gilt `figure.grid`
  als Farbe, bei `graph` die Farbe `color.field-line`.
- `figure.numbers` setzt die Zahlen außerhalb des Gitters (`outside`, Standard) oder direkt an die
  Achsen (`axes`) mit Weißraum um jede Zahl. Bei `axes` nutzt das Gitter die volle Breite. Manchmal
  wandern beide Skalen nach außen und beanspruchen einen Teil dieser Breite. Das passiert, wenn
  auf einer Skala zu wenig Platz für zwei innere Zahlen mit Abstand zu markierten Punkten bleibt
  oder wenn beide Pfeile an derselben Ecke enden.
- `field.canvas-width` ist der Anteil der Spaltenbreite, den eine Zeichenfläche mit Diagramm nutzt.
  Er liegt über 0 und höchstens bei 1 (Standard 0.6). Eine Angabe von `width` in der Zeichenfläche
  hat Vorrang. Abbildungen behalten ihre eigenen Breiten.

Für 5-mm-Kästchen in einer 100 mm breiten Zeichnung wähle waagerecht 20 Schritte und setze die
Zahlen an die Achsen. Probiere diese `work`-Angabe in einer Teilaufgabe aus und drucke mit 100 %.

```yaml
work:
  canvas:
    plot:
      x: { from: -5, to: 5, step: 0.5 }
      y: { from: -2, to: 2, step: 0.5 }
    width: 100mm
    alt: A blank coordinate system with half units on each axis.
```

Lass `width` weg, um mit dem obigen Design die Spalte auszufüllen. Für 5-mm-Kästchen erhältst du
die Schrittzahl, indem du die Spaltenbreite in Millimetern durch 5 teilst. Bei `graph` bestimmt
`field.grid` den Abstand. Bei Diagrammen ergibt er sich aus der Breite.

## Welche Werte ein Design erbt

`extends` nimmt den Namen eines eingebauten Designs oder einen relativen Pfad wie `../base` an.
Ausgangspunkt für den Pfad ist der Ordner des Designs, in dem `extends` steht. Das andere Design
kann wiederum ein drittes erweitern.

- Objekte werden Schlüssel für Schlüssel zusammengeführt. Gib zum Einschalten oder Überschreiben
  von `header.bar` oder `title.accent-mark` das vollständige Objekt an. Listen wie `figure-series`
  und der Wert `null` ersetzen den geerbten Wert vollständig.
- Ein bloßer Name bezeichnet ein eingebautes Design. Für ein benachbartes Design brauchst du einen
  Pfad wie `../base`.
- Ein doppelter Schlüssel im selben Objekt führt zu `theme/syntax`.
- Mit `"extends": null` steht ein Design für sich und muss jeden Wert selbst setzen.
- Per Pfad darf ein Design im Inhaltsordner nur andere Designs innerhalb dieses Ordners erweitern.
- Eine Schleife in der Vererbung führt zu `theme/extends-cycle`, ein fehlendes Design zu `theme/not-found`.

Lege Schriften als TTF- oder OTF-Dateien im Ordner `fonts/` des Designs ab. Die Schriften aller
übergeordneten Designs bleiben verfügbar. Liefern zwei Designs dieselbe Familie, gewinnt für jeden
Schriftschnitt das nächstgelegene Design. Liefere alle verwendeten Strichstärken und Kursivschnitte
mit. Fehlt etwa der Fettschnitt, käme er aus dem anderen Design. Das gilt auch für die Mathematikschrift.
Verdeckt eine Datei ohne OpenType-MATH-Tabelle die geerbte Datei, erscheint `render/missing-font`.
Lege das PNG für `header.logo` immer im Ordner `assets/` des gewählten Designs ab, auch wenn der
Dateiname geerbt ist.

Eine fette Mathematikschrift verdeckt die geerbte nur für Formeln innerhalb von `**…**`, eine kursive
nur für Formeln innerhalb von `*…*`. `check` und `build` nennen bei einem Problem die Datei und lehnen
nur Arbeitsblätter mit einer solchen Formel ab. Entferne die Datei, ersetze sie durch eine mit
MATH-Tabelle oder verschiebe die Formel aus der Hervorhebung. Eine Formel mit Lücke braucht zusätzlich
die normale Mathematikschrift. Die Ergebnisübersicht druckt die Antwort ohne Hervorhebung.
Für Überschriften und `\mathbf` brauchst du keine fette Mathematikschrift.

Vermeide in einem Schriftordner zwei gleich gute Treffer für dieselbe Formel. Bei Gleichstand oder
widersprüchlichen Stilinformationen können Sheetsmith und Typst verschiedene Dateien wählen.
Dann kann `check` eine geeignete Schrift ablehnen oder die Ausgabe später wegen einer Typst-Warnung
abbrechen.

### Wenn einer Schrift Zeichen fehlen

Meldet die Ausgabe ein [nicht darstellbares Zeichen](commands.md#zeichen-die-das-design-nicht-drucken-kann),
lege eine Schriftdatei mit diesem Zeichen in `fonts/` des Designs. Typst kann fehlende Zeichen aus
jeder dort vorhandenen Schrift ergänzen. Dafür genügt die Datei. Möchtest du die neue Schrift für alle
Texte einer Art verwenden, trage die Familie in `font.body`, `font.heading` oder `font.mono` ein.
Es zählen nur Schriften in `fonts/`. Auf dem Rechner installierte Schriften bleiben außen vor.

## Kopfzeile und Titel

Mit dieser `tokens.json` erhält jede Seite ein Farbband über einer zweizeiligen Kopfzeile. Der größere
obere Rand schafft Platz für beides.

```json
{
  "extends": "default",
  "page": { "margin": { "top": "34mm" } },
  "header": {
    "bar": { "height": "4mm", "color": "#21334a", "line": "1mm", "line-colors": ["#0f766e", "#15803d"] },
    "name": "Study group",
    "tagline": "Revision series",
    "right": "title",
    "fields": []
  },
  "title": { "muted": true, "weight": 800, "accent-mark": { "width": "16mm", "height": "1mm" } },
  "problem": { "rule": false, "title": "pill", "weight": 700 },
  "footer": { "left": "{source}", "right": "{page}", "revision": false }
}
```

- Das Band reicht bis an beide PDF-Ränder. Zum randlosen Drucken brauchst du ein Gerät mit
  entsprechendem Modus. Verwende mindestens zwei Farben für die Verlaufslinie. Der Strich unter dem
  Titel übernimmt denselben Verlauf, ohne Band verwendet er `color.accent`. Fehlt Platz für die
  Kopfzeile, verkleinere `header.bar.height` oder `header.bar.line` oder erhöhe `page.margin.top`.
  `"bar": null` schaltet das Band aus, `"accent-mark": false` den Strich.
- Für ein Logo ergänze `"logo": "mark.png", "logo-size": "9mm"` in `header`. Verwende für die PNG-Datei
  einen einfachen Namen aus Buchstaben, Ziffern, Bindestrichen, Unterstrichen oder Punkten. Das Bild
  passt in ein abgerundetes Quadrat. Fehlt auch in den übergeordneten Designs `header.logo-size`,
  bestimmt `space.problem` dessen Seitenlänge. Mit `header.logo-size` verkleinerst du das Logo, ohne
  die Aufgabenabstände zu ändern. Mit `null` entfernst du Logo, Namen oder Unterzeile.
  `header.rule` steuert die feine Linie darunter.
- `header.right` stellt das Fach über den Dokumenttitel (`title`) oder über ein kürzeres Thema (`topic`).
  Standardmäßig stehen Fach und Thema nebeneinander (`inline`). Neben Logo und Namen kann die Kopfzeile
  umbrechen. Meldet `build` dort `layout/oversize`, kürze das genannte Feld, wechsle von `title` zu `topic`
  oder vergrößere `page.margin.top` für eine weitere Zeile. Prüfe den oberen Rand auf den
  [Vorschaubildern](commands.md#pdfs-erstellen).
- Im Dokument ersetzt `eyebrow: Practice · Year six` die übliche Zeile mit Dokumentart, Fach und Einheit.
  Lehrkraftfassungen zeigen weiterhin die Variante. Mit `title.eyebrow` auf `false` blendest du die Zeile
  in allen Varianten aus. `title.muted` verwendet `color.text-muted` für diese Zeile und eine etwas
  größere Einleitung.
- Liefere die gewählten Strichstärken der Überschriftenschrift mit. Beide haben den Standardwert 700.
  Mit `problem.title` auf `pill` erscheint rechts ein abgerundetes Titelfeld auf `color.surface`,
  eine Quellenangabe steht darunter. Aufgaben ohne Titel haben kein Titelfeld. `inline` stellt die
  übliche Überschrift wieder her. `problem.rule` steuert die Trennlinie zwischen Aufgaben.

## Platz zum Schreiben

Eine Kennzeichnung wie „a)“ braucht neben der Aufgabenstellung Platz. Für Nummer und Buchstabe
zusammen nutzt die Ergebnisübersicht den doppelten Wert von `space.label-gutter`. Ragt eine
Kennzeichnung in die nächste Spalte, nennt `build` den Mindestwert für diese Variante.

Mit folgender Ergänzung in `tokens.json` kann die Klasse auch unter der Kennzeichnung schreiben.
Bei [zwei Spalten](authoring.md#teilaufgaben-in-spalten) beginnt das Schreibfeld am linken Rand der
jeweiligen Spalte. Hier liegen die Spalten 8 mm auseinander, im Standarddesign 10 mm.

```json
{
  "extends": "default",
  "field": { "align": "page" },
  "space": { "column": "8mm" }
}
```

Der [Anfang jeder Aufgabe](authoring.md#dokumente-aufgaben-und-teilaufgaben) nutzt einschließlich der
vorgegebenen Werte immer die volle Breite. Ab der ersten Teilaufgabe bestimmt `field.align` die linke
Kante von Linien, Kästen, Punktrastern, Karos, Koordinatengittern, Zeichenflächen und Ausfülltabellen.
Text, Überschriften, Abbildungen und Tabellen nach einer Teilaufgabe folgen derselben Einstellung.
Aufgabenstellungen, Musterlösungen, Hinweisblöcke, Wortlisten und Codebeispiele behalten ihren Einzug.

Mit `"align": "text"` (Standard) beginnen Schreibfelder auf Höhe der linken Textkante der Aufgabenstellung.
Das erste Schreibfeld beginnt auch bei engem Absatzabstand mindestens eine halbe Fließtext-Schriftgröße
unter der Aufgabenstellung.

## Fußzeile

`footer.left` und `footer.right` sind Textvorlagen. Verwende `""` für eine leere Seite der Fußzeile.
`{source}` druckt die optionale Quelle `source` auf jeder Seite. Ergänze im Arbeitsblatt zum Beispiel
`source: Practice collection` neben `title`. Weitere Platzhalter sind `{page}`, `{pages}`, `{title}`,
`{topic}`, `{subject}`, `{license}`, `{authors}`, `{variant}` und `{t.<locale key>}`. Variantenname und
Revisionsvermerk stehen mittig dazwischen. Sie rücken zur Seite, wenn eine Seite mehr Platz braucht.
Der Text muss mindestens 3 mm über der Papierkante enden, sonst erscheint `layout/oversize`.
Der untere Standardrand von 18 mm bietet Platz für zwei Zeilen. Erhöhe für mehr Zeilen `page.margin.bottom`
oder kürze die Vorlagen. Ein größerer Rand lässt weniger Platz für Aufgaben.

## Tabellen zum Ausfüllen

Mit dieser `tokens.json` bekommen [Tabellen im Arbeitsbereich einer Teilaufgabe](authoring.md#tabellen-zum-ausfüllen)
Linien zwischen den Zellen und bleiben außen offen.

```json
{
  "extends": "default",
  "color": { "surface": "#dcebf7" },
  "field": { "table-style": "inner", "table-row": "10mm", "table-head-width": 0.45 }
}
```

Bei `"inner"` sind die Zellen zentriert, sofern die Tabelle kein `align` setzt. Jede Zeile ist mindestens
`field.table-row` hoch. Die Kopfzeile nutzt fette Schrift in `size.small` auf `color.surface`. Ihre beiden
äußeren Ecken verwenden `radius.box`, höchstens bis zum Innenabstand der Zelle (`space.paragraph`).
Beide Stile nutzen `stroke.field` und `color.field-line` für die Linien. Das Standardgitter `"grid"`
behält seinen Rahmen und richtet Inhalte standardmäßig links aus.

Mit `transpose: true` bilden die Überschriften eine linksbündige Spalte. Hier beansprucht sie 45 %
der Tabellenbreite. Die übrigen 55 % teilen sich die Wertespalten gleichmäßig. Wähle für
`field.table-head-width` einen Anteil größer als 0 und kleiner als 1 oder nutze den Standard `"auto"`
zur Anpassung an die Beschriftung. Das funktioniert bei beiden Stilen. Eine zu schmale Wertespalte
kann [`layout/oversize`](authoring.md#wenn-ein-wort-breiter-als-seine-spalte-ist) auslösen. Verkleinere dann den
Anteil der Überschriften oder verringere die Spaltenzahl.

## Lesbarkeit im Druck

Blasse Linien verschwinden beim Kopieren. Unterschreitet einer der folgenden Werte sein Minimum,
lehnen `check` und `build` das Design mit `theme/print-safety` ab.

| Designwerte | Minimum |
| --- | --- |
| `color.text`, `color.text-muted`, `color.line`, `color.field-line`, `figure.grid`, `highlight.color` | Schwärzungsgrad 0,40 wie bei `#999999` |
| `stroke.*`, `figure.stroke` | 0,4 pt |
| `size.body` | 10 pt |
| Andere Längen unter `size.*`, `figure.font-size` | 7 pt |

Weiß hat den Schwärzungsgrad 0, Schwarz 1. Transparenz zählt wie auf weißem Papier. Willst du
bewusst eine blasse Linie, nimm ihren Pfad in die Ausnahmeliste auf.

```json
{
  "extends": "default",
  "color": { "field-line": "#b8c4d0" },
  "lint": { "allow": ["color.field-line"] }
}
```

Der Befund erscheint dann als `note:` und die Ausgabe gelingt. Die Liste ersetzt eine geerbte Liste.
Drucke zuerst eine Seite auf deinem Drucker aus. Die Prüfung kennt nur die Zahlen. `field.grid` und
`field.line-pitch` müssen in jedem Fall mindestens 1 mm betragen.

Behalte für Schwarz-Weiß-Druck `highlight.underline: true` bei. Ein Ergebnis in Worten erscheint dann
fett und unterstrichen. Enthält es eine Formel, verläuft eine Linie der Stärke `stroke.rule` unter der
gesamten Antwort und der Fettdruck entfällt. Bei `false` kennzeichnet nur die Farbe ein Formelergebnis.

Das Papierformat legst du mit `paper: letter` in der Konfiguration oder mit
[`--paper`](commands.md#pdfs-erstellen) fest.
