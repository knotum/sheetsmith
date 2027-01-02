# Diagramme

Zeichne ein Koordinatensystem direkt aus Zahlen oder [Funktionen](#funktionen). Eine Bilddatei brauchst
du dafür nicht. Lege im Ordner aus [Dein erstes Arbeitsblatt](index.md) ein neues Blatt an.

```sh
sheetsmith new maths/line-plot --lang en
```

Öffne `documents/maths/line-plot/document.yaml` und ersetze den gesamten Inhalt durch dieses Beispiel.

```yaml
schema: 1
kind: worksheet
lang: en
title: Reading a straight line
subject: maths
level: { from: 8 }
topic: Linear functions
items:
  - figure:
      id: graph
      plot:
        x: { from: -4, to: 6, step: 1, label: $x$ }
        y: { from: -3, to: 5, step: 1, label: $y$ }
        lines:
          - { slope: 0.5, intercept: -1, label: $g$ }
        points:
          - { at: [2, 0], label: N }
      alt: >-
        A coordinate system with the straight line g. It passes through the grid
        points 0, minus 1 and 4, 1 and through the marked point N on the x axis.
      caption: The line $g$
  - part:
      id: equation
      prompt: |
        Find the slope of $g$ in [@graph] and write down its equation.
      work: { squares: 40mm }
      solution:
        - text: |
            From $(0 \mid -1)$ to $(2 \mid 0)$ the line rises by 1 over 2 units.
        - figure:
            plot:
              x: { from: -1, to: 3, step: 1, label: $x$ }
              y: { from: -2, to: 1, step: 1, label: $y$ }
              lines:
                - { slope: 0.5, intercept: -1, label: $g$ }
                - { connect: [[0, -1], [2, -1], [2, 0]], label: slope triangle }
            alt: The line g with a slope triangle, 2 to the right and 1 up.
            width: 0.4
      result: |
        $g(x) = \num{0.5}x - 1$
```

Erzeuge die Ausgabe und sieh dir die Seiten in `build/line-plot/` an.

```sh
sheetsmith build line-plot --png
```

Ein Diagramm ist eine [Abbildung](figures.md). Es braucht `alt`, kann `id`, `caption` und `width`
enthalten und bekommt eine Nummer, auf die `[@graph]` verweist. Du kannst es auch in
[Bildreihen und neben Text](figures.md#bildreihen-und-text-neben-bildern) einsetzen. Schreibe `plot` an die Stelle
von `src`. Die Schlüssel `styled`, `source` und `license` gelten nur für Bilddateien.

Um den Graphen zu ändern, ändere die Zahlen. Der Rest des Dokuments bleibt an seinem Platz.

## Achsen

`x` und `y` brauchen jeweils `from`, `to` und `step`. `unit` und `label` sind optional.

- `step` gibt den Abstand zwischen zwei Gitterlinien an und hat höchstens drei Nachkommastellen.
- `from` und `to` sind Vielfache von `step` und liegen höchstens 50 Schritte auseinander.
  `{ from: -3, to: 3, step: 0.5 }` ist gültig. Ein Startwert von `-3.2` passt hier nicht zur Schrittweite.
- Auf dem Papier sind die Kästchen quadratisch. Die Maßstäbe kannst du unabhängig wählen. Bei einer
  Schrittweite von 2 auf `x` und 0.5 auf `y` ist jedes Kästchen zwei Einheiten breit und eine halbe
  Einheit hoch. Für ein flacheres Diagramm erhöhe die Schrittweite auf `y` oder verkürze den Bereich.
  `width` bestimmt die Druckgröße einschließlich der Zahlen neben dem Gitter.
- Mit `unit: pi` verwendest du auf einer Achse Vielfache von π. Schreibe auf dieser Achse `from`,
  `to`, `step` und Koordinaten als Faktoren von π. Gilt die Einheit nur auf `x`, bedeutet `[0.5, 2]`
  also (π/2, 2). Auch `slope` und `intercept` einer Geraden verwenden die Achseneinheiten.
- Jeder Schritt bekommt eine Gitterlinie oder Punkte. Je nach [Design](themes.md#koordinatensysteme)
  stehen die Zahlen außerhalb des Gitters oder an den Achsen. Wo sie sich berühren würden, entfallen
  einzelne Zahlen. Bei einer π-Skala bevorzugt Sheetsmith Vielfache von π/2, sofern Schrittweite und
  Platz das erlauben. An den Achsen bleibt zusätzlicher Platz zum Schreiben. Am Schnittpunkt und an
  den Enden stehen dort keine Zahlen.
- Die Achsen schneiden sich bei 0. Liegt 0 außerhalb des Bereichs, etwa bei Jahreszahlen, verläuft
  die Achse am linken oder unteren Rand.

Schreibe Zahlen in jeder Sprache mit Dezimalpunkt, etwa `[2.5, 0]`. Im Druck gilt das Dezimalzeichen
der Dokumentsprache, auf Deutsch also `2,5`. Setze Beschriftungen mit geschweiften Klammern, Kommas
oder `: ` innerhalb von `{ … }` in Anführungszeichen, etwa `label: '$\frac{F}{s}$ in N/m'`.

## Linien

`lines` enthält bis zu sechs Einträge. Jeder hat eine der folgenden Formen und optional ein `label`.

| Form | Zeichnet |
| --- | --- |
| `{ slope: 0.5, intercept: -1 }` | Die Gerade y = 0,5x − 1 |
| `{ through: [[-3, 1], [0, 2]] }` | Die Gerade durch zwei Punkte, hier mit der Steigung 1/3 |
| `{ through: [[2, 0], [2, 1]] }` | Eine senkrechte Gerade |
| `{ connect: [[0, 1.2], [1, 1.9], [2, 3.1]] }` | Eine Messreihe aus 2 bis 50 der Reihe nach verbundenen Punkten |
| `{ function: 'x^2/4 - 1' }` | Eine am Rand abgeschnittene Parabel |

Geraden laufen von Rand zu Rand. `connect` beginnt am ersten Punkt und endet am letzten. Mit `points`
kannst du die Punkte zusätzlich markieren. Zahlenfelder akzeptieren nur Zahlen. Verwende für eine
Steigung von einem Drittel `through`.

Das Design vergibt Farbe und Strichart in der Reihenfolge der Linien. Beziehst du dich in der Aufgabe
auf eine Linie, gib ihr mit `label` einen Namen. Auf einer Kopie gehen Farben leicht verloren.

## Funktionen

Ergänze am Ende von `items` im Blatt `line-plot` die folgende Abbildung. Erzeuge das Blatt erneut
und sieh dir die beiden Wellen an. Ein Kästchen entspricht waagerecht π/8 und senkrecht 0,5.
Die durchgezogene Kurve erreicht bei π/2 den Wert 2.

```yaml
- figure:
    plot:
      x: { from: -2, to: 2, step: 0.125, unit: pi, label: $x$ }
      y: { from: -3, to: 3, step: 0.5, label: $y$ }
      lines:
        - { function: '2*sin(x)', label: $g$ }
        - { function: 'cos(x) - 1', label: $h$ }
    width: 1
    alt: Two waves on a grid marked in multiples of pi.
```

Dasselbe `plot` eignet sich für eine [Zeichenfläche](authoring.md#zeichenflächen) zum
Weiterzeichnen. `function` zeichnet die Kurve überall dort, wo sie durch das Gitter verläuft.
Der Funktionsterm selbst bleibt aus der PDF heraus. Deine Angaben in `label` und `alt` stehen darin.

- Schreibe die rechte Seite der Gleichung in Anführungszeichen, etwa `function: 'x^4/32 - 3*x^2 + 3'`.
  Erlaubt sind `x`, Dezimalzahlen, Klammern, `+`, `-`, `*` und `/`. Schreibe das Malzeichen immer mit,
  etwa `2*x`.
- Verwende `^` mit einer ganzen Zahl von 0 bis 8. Potenzen binden stärker als das Minuszeichen.
  `-x^2` bedeutet also `-(x^2)`. Teile nur durch eine Konstante ungleich null.
- `sin(x)` und `cos(x)` rechnen im Bogenmaß. Funktionen verwenden immer die tatsächlichen Werte von
  x und y. Steht wegen `unit: pi` an einem Teilstrich π/2, erhält die Funktion dort den Wert π/2.
- Ein Ausdruck darf höchstens 192 Zeichen und 64 Tokens haben. Jede Zahl, jeder Name, jedes
  Rechenzeichen und jede Klammer zählt als ein Token. Sehr große Zwischenwerte und Kurven mit mehr
  als 2.048 geraden Teilstücken werden abgelehnt. Vereinfache große Terme, die sich gegenseitig
  aufheben, damit keine Genauigkeit verloren geht.
- Prüfe die Zeichnung an den Rändern. Details unter 0,005 Kästchen können flach aussehen oder
  verschwinden. Verkleinere die senkrechte Schrittweite, um sie zu vergrößern.

## Punkte

`points` enthält bis zu 50 Einträge wie `{ at: [2, 0], label: N }`. `label` ist optional.

Beschriftungen von Punkten und Linien sind einzeiliger Text mit Inline-Formatierung. Sheetsmith
platziert sie nahe am jeweiligen Punkt oder an der Linie und hält nach Möglichkeit Abstand zu
anderen Linien und Beschriftungen.

Eine Linienbeschriftung liegt immer deutlich näher an ihrer eigenen Linie als an den anderen.
Laufen Linien dafür zu dicht zusammen, bricht die Ausgabe an der Beschriftung mit `layout/oversize`
ab. Erhöhe `width`, wähle einen Bereich mit mehr Abstand oder kürze die Beschriftung. Du kannst sie
auch weglassen. Bei teilweise deckungsgleichen Linien steht die Beschriftung dort, wo sie sich
trennen. Liegt eine kürzere Linie ganz auf einer längeren, fehlt dieser Platz. Nenne sie dann in der
Bildunterschrift. Zwei vollständig deckungsgleiche Linien dürfen beide eine Beschriftung haben.
Prüfe bei eng benachbarten Punkten die Zuordnung selbst.

## Die Klasse zeichnen lassen

Ohne `lines` und `points` entsteht ein leeres Koordinatensystem mit Zahlen. Füge es als
[Zeichenfläche](authoring.md#zeichenflächen) in `work` der Teilaufgabe ein. Dann steht es
direkt unter der Aufgabenstellung und erscheint nur in `write`. Für ein Gitter ohne Zahlen eignet
sich ein [`graph`-Feld](authoring.md#platz-zum-schreiben-und-seitenumbrüche).

Im vollständigen Beispiel [Wie breit ist der Bogen?](../../../fixtures/content/documents/maths/example-2/document.yaml)
kommen dieselben Achsen zweimal vor. In `write` zeichnet die Klasse auf ein leeres Gitter, in `compact`
auf eigenes Papier. Nur die Musterlösung zeigt die Parabel.
[Übernimm das Beispiel wie eine fertige Unterrichtsstunde](first-lesson.md#die-vorlage-kopieren),
um es selbst zu erzeugen.

## Lösungen aus der Schülerfassung heraushalten

Auf dem Blatt sieht die Klasse das Diagramm und seine Beschriftungen. Die Schüler-PDF enthält
zusätzlich den Alternativtext aus `alt`. Er bleibt auf dem Papier unsichtbar, ein Screenreader
kann ihn vorlesen. Halte in `items` und `canvas` sowohl die Beschriftungen als auch `alt` frei
von Antworten. Ein Graph, der die Lösung zeigt, gehört in `solution` der Teilaufgabe.

## Fehler beheben

| Fehler | Korrektur |
| --- | --- |
| `schema/plot-axis` | Wähle `to` größer als `from` und beide als Vielfache von `step` oder erhöhe `step`. |
| `schema/plot-expression` | Prüfe die [Syntax der Funktion](#funktionen). Verkürze bei schnellen Änderungen den x-Bereich oder erhöhe die y-Schrittweite. |
| `schema/outside-plot` | Korrigiere den Punkt oder die Linie oder erweitere den Achsenbereich mit `from` und `to`. |
| `schema/wrong-type` an einem Punkt | Schreibe zwei Zahlen mit Dezimalpunkt, etwa `[2.5, 0]`. Ein Dezimalkomma wie in `[2,5, 0]` trennt die Werte. |
| `schema/wrong-type` bei `through` oder `connect` | Gib mindestens zwei verschiedene Punkte an. Verwende für einen einzelnen Punkt `points`. |
| `lint/gap-in-plot` | Verschiebe die Lücke in die Bildunterschrift oder die Aufgabenstellung. |
| `layout/oversize` | Erhöhe `width` der Abbildung oder Zeichenfläche oder vergrößere `step`. Kürze die Beschriftung oder lass sie weg. Steht der Fehler bei `width` einer Zeichenfläche, ist sie breiter als ihre Spalte. Wähle einen kleineren Wert oder `width: 1`. |

Das [Design](themes.md) liefert Farben, Strichstärken und Schriftgröße. Dazu gehören
`color.figure-series` für Linien, `color.text` für Achsen und Punkte, `figure.grid` für das Gitter
sowie `figure.stroke`, `stroke.rule`, `stroke.hairline` und `figure.font-size`.
