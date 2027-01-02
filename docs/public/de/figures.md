# Abbildungen

Eine Abbildung zeigt eine Bilddatei oder ein Koordinatensystem. Wie du Geraden, Funktionsgraphen,
Messwerte und Punkte zeichnest, steht unter [Diagramme](plots.md). Soll die Klasse direkt im Bild
zeichnen, verwende eine [Zeichenfläche](authoring.md#zeichenflächen).

Speichere Bilddateien innerhalb des Inhaltsordners, am besten beim Dokument oder in dessen
Unterordner `figures/`. Lege zum Beispiel die [Pendelzeichnung](../../../fixtures/content/documents/physics/sketches/figures/pendulum.svg)
in `figures/` neben `document.yaml` ab. Ergänze unter `items` diesen Eintrag.

```yaml
- figure:
    src: figures/pendulum.svg
    alt: A bob marked m hangs from a string marked l, pulled a little to the right.
    source: Drawn for the Sheetsmith fixtures
    license: MIT
```

Jedes Bild braucht `src` und `alt`. Gib für `src` einen relativen Pfad zu einer `.svg`-, `.png`- oder
`.jpg`-Datei an. Ergänze `source` und `license`, außer neben dem Bild liegt eine Python-Datei mit
demselben Basisnamen. Sheetsmith führt diese Datei nicht aus.

`source` und `license` halten den Bildnachweis in den Quelldateien fest. Soll er auch unter dem Bild
stehen, trage ihn zusätzlich in `caption` ein. Die Lizenz in der Fußzeile gilt für das Arbeitsblatt.
Da `alt` in der Schüler-PDF steht, beschreibe nur das Sichtbare und verrate keine Lösung. Hier ist
die Ausgangslage vorgegeben. Frage, in welche Richtung sich der Pendelkörper nach dem Loslassen bewegt.
Die Antwort auf die Frage, in welche Richtung er gezogen wurde, steht bereits in `alt`.

`id`, `caption`, `width` und `styled` sind optional. Mit einer ID kannst du auf die Abbildung verweisen.
`width` ist ein Anteil der Spaltenbreite oder eine Länge bis zur vollen Spaltenbreite. Standard ist 0.6,
in einer Bildreihe oder einem Block mit Text daneben 1 (die ganze Spalte). Abbildungen stehen mittig,
Nummer und Beschriftung darunter.

**Prüfe Beschriftungen in Druckgröße.** In schmalen Spalten schrumpft auch die Schrift im Bild.
Vergleiche die kleinste Beschriftung mit dem Text daneben. Ist sie schwer lesbar, schneide leere
Bildränder ab oder wähle eine breitere Spalte. Unterscheide Linien auch durch Stricharten oder
Beschriftungen, damit die Abbildung in Graustufen verständlich bleibt.

## Bildreihen und Text neben Bildern

`figures` nimmt eine Liste mit zwei oder drei Abbildungen auf. Bilder und Diagramme haben dabei
dieselben Schlüssel wie einzeln. Sie teilen sich die Breite gleichmäßig, schließen unten bündig ab
und haben jeweils eine eigene Beschriftung darunter.

`side` enthält `figure` und `items`. Als Einträge sind `text`, `heading` oder `part` möglich.
`ratio` legt den Anteil der Bildspalte zwischen 0.2 und 0.8 fest (Standard 0.35).
Die Abbildung bleibt vor und nach der ersten Teilaufgabe gleich breit. In der Einleitung steht den
Einträgen auch der Platz zur Verfügung, der sonst für die [Kennzeichnung der Teilaufgabe](themes.md#platz-zum-schreiben)
reserviert ist.

`position` ist `right` (Standard) oder `left`. Die Lesereihenfolge beginnt links. Das gilt auch für
die Nummerierung der Teilaufgaben und die Zuordnung der Lücken. Die Bildunterschrift darf keine Lücke
enthalten (`lint/gap-in-side-caption`), weil sich deren Zuordnung mit `position` ändern würde.
Der ganze Block bleibt auf einer Seite.

Lösungen können einzelne Abbildungen und Bildreihen ohne IDs oder Nummern enthalten. `side` ist dort
ausgeschlossen. Die [Beispieldatei mit Skizzen](../../../fixtures/content/documents/physics/sketches/document.yaml)
zeigt verschiedene Anordnungen.

## Fotos und private Daten

Ein Foto vom Handy oder aus einer Kamera enthält oft Aufnahmeort, Zeitpunkt, Gerät und ein kleines
Vorschaubild, auf dem sogar weggeschnittene Bildteile noch sichtbar sein können. Beim Erstellen der PDF
entfernt Sheetsmith diese Daten aus jeder `.jpg`-Datei und jedem in ein SVG eingebetteten JPEG. Das Bild
bleibt verlustfrei samt Farben und Ausrichtung erhalten. Deine Originaldatei enthält weiterhin die
privaten Daten. Gib sie nicht weiter.

**Sheetsmith prüft den Bildinhalt nicht.** Achte vor dem Verteilen auf diese Stellen.

- Prüfe das Foto auf Gesichter, Namen, Adressen, Bildschirme und Nummernschilder.
- Auch durchsichtiger, weißer, verdeckter oder außerhalb der Zeichenfläche platzierter SVG-Text
  lässt sich aus der PDF kopieren. Fotos, die ein SVG beschneidet, abdeckt oder durchsichtig macht,
  stecken vollständig in der PDF. Lösche verborgene Inhalte und schneide Fotos vor dem Einbetten in
  einem Bildbearbeitungsprogramm zu.
- Prüfe `alt` und `caption`. Beide stehen in der Schüler-PDF.

Kann Sheetsmith die privaten Daten nicht sicher entfernen, brechen `check` und `build` mit
`lint/figure-file` ab.

| Ausschnitt aus der Meldung | Was du tun kannst |
| --- | --- |
| JPEG „ends too early“, „has unknown data in it“, „is of a kind that is not supported“ oder „has a broken colour profile“ | Öffne das Bild in einem Bildbearbeitungsprogramm und exportiere es erneut als gewöhnliches JPEG oder PNG. |
| „has Exif data whose orientation cannot be read“ | Exportiere das Foto wie oben und prüfe seine Ausrichtung. |
| Eingebettetes Bild „whose data: URI cannot be read“ | Bette das Bild erneut als Base64-kodierte `data:`-URI ein. |
| Eingebettetes SVG „is compressed, nested too deeply or may hold a photo with private metadata“ | Verschiebe das Foto vom inneren ins äußere SVG oder verwende es als eigene Abbildung. |
| „holds a data: URI in a place that cannot be checked for private metadata“ | Lösche das Bild, falls es in einem Kommentar oder einem ungenutzten Bereich liegt. Speichere die Abbildung sonst erneut als einfaches SVG. |
| „declares an entity that could hide a photo's private metadata“ | Setze den Inhalt der Entität direkt an der Verwendungsstelle ein und entferne `<!ENTITY …>`. |

Eine eigenständige `.jpg`-Abbildung wird gemäß ihrer Ausrichtung gedreht. Innerhalb eines SVG entfällt
dieser Schritt. Drehe das Foto vor dem Einbetten in einem Bildbearbeitungsprogramm.

## SVGs an das Design anpassen

In gestalteten SVGs ersetzt Sheetsmith die folgenden Platzhalter beim Erstellen durch Designwerte.
Groß- und Kleinschreibung spielen dabei keine Rolle.

| Platzhalter | Designwert |
| --- | --- |
| `#ff00f1` | Textfarbe |
| `#ff00f2`, `#ff00f3`, `#ff00f5` | Datenreihen 1, 2 und 3 |
| `#ff00f4` | Gitterfarbe |
| `SS-Body`, `SS-Math` | Schriftfamilien für Fließtext und Mathematik |

Außerdem erlaubt sind `none`, `#ffffff`, `inherit` und `url(#…)` für Verweise auf eigene Farbverläufe
oder Muster des SVG. Die Prüfung umfasst Farb- und Schrifteigenschaften in Attributen, Inline-Stilen
und Stylesheets. Sie prüft `fill`, `stroke`, `stop-color`, `flood-color`, `lighting-color`, `color`,
`font-family` und `font`. Bei anderen Werten erscheint einmal pro Datei `lint/sentinel` an der
betroffenen Stelle. Gestaltete SVGs dürfen keine Entitäten (`<!ENTITY …>`) deklarieren.

Soll ein Bild seine Farben behalten, setze `styled: false`. Dann entfällt die Prüfung der Platzhalter.
Vorhandene Platzhalter werden trotzdem ersetzt. Die Originalbilder bleiben unverändert. Bearbeitete
Kopien landen unter `build/<slug>/figures/`.

SVGs dürfen auf eigene Elemente (`#id`) und eingebettete `data:`-URIs verweisen. Externe Dateien über
`href` oder `url(…)` führen zu `lint/figure-file`. Vor der Ausgabe prüft Sheetsmith die Dateisignaturen
von PNG und JPEG sowie die UTF-8-Kodierung von SVGs. Erkennt Typst ein fehlerhaftes SVG, meldet es
`render/figure-file`. Im SVG genannte Schriften müssen im Design vorhanden sein. Fehlt eine, brechen
`check` und `build` mit `render/missing-font` ab. Text ohne Schriftfamilie nutzt die Fließtextschrift.

Mehr zu Verweisen findest du unter [Arbeitsblätter gestalten](authoring.md). Woher die Designwerte
kommen, steht unter [Designs](themes.md).
