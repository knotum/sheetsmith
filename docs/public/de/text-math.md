# Text, Formeln und Lücken

Sheetsmith versteht eine kleine eigene Textsyntax. Allgemeines Markdown und Typst-Quelltext gehören
nicht dazu. Nutze für Absätze, Listen und Formeln in YAML einen wörtlichen Block mit `|`.

## YAML und Text

Sheetsmith liest YAML 1.2. Anker, Aliasse und Tags sind ausgeschlossen. Als Steuerzeichen sind nur
Zeilenumbrüche erlaubt, in Blockskalaren zusätzlich Tabulatoren. Vermeide Rückstriche und `$` in
doppelten Anführungszeichen sowie Kommentare nach Text ohne Anführungszeichen. Schreibe Text mit
Doppelpunkten, `#`, Anführungszeichen oder LaTeX in einen wörtlichen Block.

Diese Formen kannst du im Text verwenden.

- Absätze mit einer Leerzeile dazwischen.
- Einfache Listen, die mit `- ` oder `1. ` beginnen.
- `**fett**`, `*kursiv*` und Code in Backticks.
- Formeln im Text mit `$math$` und abgesetzte Formeln auf einer Zeile mit `$$ … $$` oder zwischen
  zwei Zeilen, die jeweils nur `$$` enthalten.
- Textlücken, Verweise wie `[@period]` und Links wie `[Text](https://…)`.

Außerhalb von Inline-Code hebt ein Rückstrich die Sonderbedeutung eines ASCII-Satzzeichens auf.
So erhältst du mit `\$`, `\*`, `\{` und `\\` die jeweiligen Zeichen im Druck. Ein einzelnes `$` begrenzt
eine Formel. Markdown-Überschriften, HTML, Tabellen, Bilder, Typst-Code und `_kursiv_` führen zu
`text/*`-Fehlern mit Zeilen- und Spaltenangabe.

Inline-Code erscheint genau wie eingegeben. Schreibe Lücken außerhalb der Backticks, damit die
Klasse eine freie Stelle sieht. In der Aufgabenstellung geht das mit `` `total` = {{6}} `` oder einer
Formel wie `$x = \gap{6}$`. Innerhalb von Backticks führen `{{`, `\gap{` und `\gap[` zu `text/gap-in-code`,
auch mit Leerraum nach `\gap`. Für zwei öffnende geschweifte Klammern kannst du `{ {` schreiben,
wenn die Sprache ein Leerzeichen zulässt.

`result`, Überschriften, Bildunterschriften, Feldbeschriftungen und vorgegebene Werte erlauben nur
einen Absatz mit Inline-Formatierung, ohne Listen oder abgesetzte Formeln. Gefaltete (`>`), einfache
und in Anführungszeichen gesetzte Skalare verbinden Zeilen. Ginge dabei Bedeutung verloren, meldet
Sheetsmith `text/folded-scalar`. Verwende dann `|`.

## Formeln

Formeln schreibst du in LaTeX. KaTeX prüft sie im strengen Modus. Eine weitere Prüfung begrenzt
den Umfang auf die Befehle, die der mitgelieferte mitex-Renderer unterstützt. Unbekannte Befehle
und unausgeglichene geschweifte Klammern führen zu `math/katex`.

`\unit{m/s}` setzt einen schmalen Abstand und danach eine aufrechte Einheit. Auch Formen wie
`\unit{\sqrt{m}}` sind möglich. Schreibe eine Dezimalzahl als `\num{2.50}`. In der Eingabe steht immer
ein Punkt, im Druck das Dezimalzeichen der Dokumentsprache. Ungültige Zahlen führen zu `math/num`.
Bei Sprachen mit Dezimalkomma brauchst du ebenfalls `\num{2.50}`. Für `2,50` und `2{,}50` erhältst du
`math/decimal-comma`. Lass in Aufzählungen nach dem Komma ein Leerzeichen wie in `x_{1, 2}`.
In Formeln werden `µ` und `μ` zu `\mu`.

In Formeln darfst du keine Makros definieren (`math/macro-definition`) oder Kommentare schreiben
(`math/comment`). Für ein Prozentzeichen gibt es `\%`. Farben und Schriftgrößen legt das Design fest.
Farbbefehle, Farbmakros und Größenbefehle von `\tiny` bis `\Huge` führen zu `math/style`.

Textbefehle wie `\text`, `\textrm`, `\textbf` und `\textit` erlauben Buchstaben, Ziffern, Leerzeichen
und `. , ; : ! ? ( ) ' / + - =`. Ein Überschriften- oder Listenzeichen wie `== `, `- `, `+ ` oder `1. `
am Anfang verändert den Druck. Beginne mit einem Wort wie in `\text{wenn } x > 0`. Befehle, geschweifte
Klammern, `<`, `>`, `µ` und `\num` gehören außerhalb des Textbefehls (`math/text`).

Kann der Druckrenderer Befehle, Umgebungen oder Klammern nicht wie eingegeben setzen, erscheint
`math/unsupported`, auch wenn sie in KaTeX funktionieren. Hier findest du häufige Fälle.

| Abgelehnt | Unterstützte Schreibweise |
| --- | --- |
| `\not` | Das negierte Symbol wie `\neq` oder `\notin` |
| `\kern`, `\mkern`, `\hskip`, `\mskip` | `\,`, `\quad` oder `\hspace{1em}` |
| `\fbox`, `\hbox`, `\raisebox` | `\text{…}` für Wörter, `\boxed{…}` für einen Rahmen um eine Formel |
| `{a \atop b}` | `\substack{a \\ b}` |
| `\emph`, `\bold`, `\frak` | `\textit`, `\mathbf`, `\mathfrak` |
| `\xcancel`, `\overgroup` | `\cancel`, `\widehat` |
| `\bigl\lfloor x \bigr\rfloor` | `\left\lfloor x \right\rfloor` |
| `\left\lvert`, `\bigl\lvert` | Senkrechte Striche wie unten gezeigt |
| `dcases` | `cases` |
| `align`, `gather`, `equation` | `align*`, `gather*`, `equation*`. Im Druck gibt es keine Gleichungsnummern |
| `\hline` oder senkrechte Linien zwischen den Spalten von `array` | Spalten ohne Linien, etwa `{cc}` |
| `{rcl}` für die Spalten von `array` | `aligned` für Gleichungen oder je ein Array pro Spalte mit `\quad` dazwischen |
| `\xrightarrow[below]{above}` | `\underset{below}{\xrightarrow{above}}` |
| `\\[1em]` | `\\` |

Schreibe den Betrag von `x` als `\left|x\right|`. Für einige Relationen und Formen wie `\Cup`,
`\subseteqq` und `\bigstar` fehlt der mathematischen Standardschrift das Zeichen. Diese Befehle
sind ausgeschlossen. Alle Ergebnisse stehen in [support.json](../../../src/math/support.json).

Auf Schalter wie `\bf` und `\over` muss in derselben Gruppe noch etwas folgen. Verwende für die Länge
in `\hspace` die Einheit pt, mm, cm, in oder em. Gültig sind `2mm` oder `2.5mm`. Bei `2.mm` fehlt eine
Nachkommastelle. `\mathscr` akzeptiert nur Buchstaben.

Schließe eine einzelne Zeile mit mehreren Zellen durch `\\` ab, wie in
`\begin{array}{cc}1 & 2\\\end{array}`. Sonst würde der Renderer die Zellen untereinander setzen und
`check` meldet `math/unsupported`. Beim schriftlichen Addieren kannst du eine Zeile mit
`\underline{+\;45}` unterstreichen.

Für eine Matrix mit Trennstrich setze zwei Arrays nebeneinander.

```latex
\left(\begin{array}{cc} 1 & 2 \\ 3 & 4 \end{array}\middle|\begin{array}{c} 5 \\ 6 \end{array}\right)
```

## Lücken und Antworten

Textlücken schreibst du als `{{Antwort}}` oder `{{Antwort | width=l}}`. Mögliche Breiten sind `s`,
`m` (Standard), `l`, `line` oder eine Länge wie `35mm`. In einer Formel verwendest du `\gap{Antwort}`
oder `\gap[Breite]{Antwort}` mit LaTeX in den geschweiften Klammern. Hier sind `s`, `m`, `l` oder eine
Länge erlaubt. `line` entfällt. Fehlerhafte Antworten oder Breiten in Formeln führen zu
`math/gap-answer` oder `math/gap-width`. Verwende in Formeln niemals `{{…}}`.

Lücken bleiben in `write` und `compact` leer. In `solution` sind sie ausgefüllt und hervorgehoben,
in `key` aufgelistet. Eine Lücke gehört zur letzten vorhergehenden Teilaufgabe derselben Aufgabe.
Vor der ersten Teilaufgabe gehört sie zur Aufgabe selbst. Bei Blöcken mit zwei Spalten zählt zuerst
die linke. `given` einer Aufgabe darf Lücken enthalten. Auf Dokumentebene führen Lücken in `given`
und `lead` zu `lint/gap-outside-problem`. Auch in Lösungen, Ergebnissen, Hinweisen und typischen
Fehlern sind Lücken ausgeschlossen (`lint/gap-in-solution`). Dasselbe gilt für Bildunterschriften
[neben Text](figures.md#bildreihen-und-text-neben-bildern) (`lint/gap-in-side-caption`),
[Auswahlmöglichkeiten und Aussagen](authoring.md#auswahl-und-richtig-falsch-aussagen) (`lint/gap-in-choice`),
[Zuordnungspaare](authoring.md#zuordnungen) (`lint/gap-in-matching`) und Einträge einer
[Wortliste](authoring.md#wortliste) (`lint/gap-in-wordbank`).

In einer Schüler-PDF mit Tags steht an jeder Lücke der Alternativtext `[Lücke]`, bei englischen
Dokumenten `[blank]`. Die Formel `$A(t) = \gap{2t + 4}$` hat auf Deutsch den Alternativtext
`A(t) = [Lücke]`. Er entsteht automatisch und erscheint nicht auf dem Papier. In `solution` lautet
er `A(t) = {2t + 4}`, mit der Antwort in einfachen geschweiften Klammern. Geprüft wurde das in den
PDF-Tags. Ein Test mit einem Screenreader steht aus. Freiraum ohne festgelegte Antwort, etwa eine
Tabellenzelle `''` oder Schreiblinien, hat keine solche Kennzeichnung. Die
[Spezifikation (englisch)](../../specs/blanks.md) erklärt die Grenzen.

Einfache Textfelder wie Titel, Themen, Schlagwörter, Namen der Verfassenden, Alternativtexte und
Quellenangaben erscheinen wie eingegeben. Lückensyntax führt dort zu `lint/gap-in-string`. Halte
Antworten aus diesen Feldern heraus. Gerade Alternativtexte und Metadaten stehen in der Schüler-PDF.

Für Textlücken verwendet das Design `field.gap-s`, `field.gap-m` und `field.gap-l`. `line` füllt
den Rest der Zeile, mindestens `field.gap-s`, und verschiebt den Folgetext in die nächste Zeile.
Bei einem vorgegebenen Wert nutzt `line` die Breite `field.gap-s`. Formellücken sind auch in Brüchen
und Exponenten mindestens `field.gap-math-min` groß (im Standarddesign 12 × 8 mm). Absätze und Listen
mit Lücken verwenden mindestens den Zeilenabstand `space.gap-line-pitch` (standardmäßig 8 mm).
Lücken brechen nie um. Ist eine Lücke breiter als ihre Spalte, erscheint `layout/oversize`.

Über die Varianten liest du mehr unter [Befehle und Ausgabe](commands.md). Wie Sheetsmith Antworten
entfernt, erklärt die [Architektur (englisch)](../../dev/architecture.md#student-output).
