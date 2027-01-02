# Sheetsmith installieren, aktualisieren und entfernen

Kopiere diese Zeile in ein Terminal, um Sheetsmith auf macOS oder Linux zu installieren.

```sh
curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh
```

Wenn du zum ersten Mal ein Terminal verwendest, führt dich [dein erstes Arbeitsblatt](index.md#sheetsmith-installieren)
Schritt für Schritt durch die Installation. Hier findest du auch die Einzelheiten für die Schul-IT.

## Systemvoraussetzungen

| System | Version |
| --- | --- |
| macOS mit Apple- oder Intel-Prozessor | macOS 13.5 oder neuer |
| Linux mit 64-Bit-Prozessor von Intel, AMD oder ARM | glibc 2.28 oder neuer, z. B. Ubuntu 20.04 oder Debian 10 |

- Plane etwa 350 MB freien Speicher für die Installation und 240 MB für jede Version ein, die du behältst.
- Linux benötigt außerdem `libstdc++`, `libgcc_s` und [`libatomic`](#eine-bibliothek-fehlt). Alpine Linux ist ungeeignet.
- Du brauchst weder Node noch andere Entwicklungswerkzeuge zu installieren.

**Windows wird noch nicht unterstützt.**

Auf einem verwalteten Schul- oder Firmenrechner kann die Ausführung des Skripts oder Programms gesperrt sein.
Wende dich in diesem Fall an die zuständige IT.

## Was der Befehl macht

| Schritt | Einzelheiten |
| --- | --- |
| Zwei Dateien von den [GitHub-Releases](https://github.com/knotum/sheetsmith/releases) laden | Ein Archiv mit etwa 73 bis 82 MB für dein System und die Prüfsummenliste `SHA256SUMS`, beide über HTTPS |
| Archiv prüfen | Das Skript verwirft beschädigte oder unvollständige Downloads. Da beide Dateien aus derselben Quelle stammen, sagt die Prüfung nichts über die Vertrauenswürdigkeit des Releases selbst aus |
| Versionsordner anlegen | `~/.local/share/sheetsmith/<version>/` enthält alles Nötige, auch eigene Kopien von Node und Typst, die für andere Programme unsichtbar bleiben |
| Befehl `sheetsmith` anlegen | `~/.local/bin/sheetsmith` verweist auf das Programm im Versionsordner. Das Skript überschreibt dort keine fremde Datei |
| Bei Bedarf eine Zeile in den Shell-Einstellungen ergänzen | Dadurch finden neu geöffnete Terminals den Befehl. Das Skript nennt dir die geänderte Datei |

`~` steht für deinen persönlichen Ordner. Jedes Benutzerkonto braucht eine eigene Installation. Der Befehl
benötigt keine Administratorrechte und verweigert den Start mit `sudo`.

Bei zsh, der üblichen Shell auf dem Mac, landet die Zeile am Ende von `.zshrc`, bei bash unter Linux in `.bashrc`.
Bei bash auf dem Mac nutzt das Skript `.bash_profile` oder eine stattdessen vorhandene `.bash_login` bzw. `.profile`.

```text
export PATH="$HOME/.local/bin:$PATH" # added by the Sheetsmith installer
```

Bei einer anderen Shell wie fish zeigt das Skript die Zeile zum Einfügen an und lässt die Dateien unverändert.

**Du kannst deine Arbeitsblätter offline erstellen.** Nach der Installation benötigt nur
[`sheetsmith update`](#aktualisieren) einschließlich `--check` eine Internetverbindung.
Du brauchst kein Konto. Sheetsmith verschickt keine Arbeitsblätter.

## Das Skript vorher lesen

Der erste Befehl auf dieser Seite führt das Skript sofort aus. Zum Prüfen kannst du es zuerst speichern.

```sh
curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh -o install.sh
less install.sh
```

Verlasse `less` mit `q`. Wenn du mit dem Skript einverstanden bist, starte es.

```sh
sh install.sh
```

## Optionen

Schreibe die Option hinter den Dateinamen, etwa `sh install.sh --no-modify-path`. Wenn du das Skript direkt
herunterlädst und ausführst, folgt die Option auf `sh -s --`.

```sh
curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh -s -- --no-modify-path
```

| Option | Wirkung |
| --- | --- |
| `--from <folder>` | Liest Archiv und `SHA256SUMS` aus diesem Ordner und lädt nichts herunter |
| `--no-modify-path` | Lässt deine Shell-Einstellungen unverändert und zeigt die Zeile zum Einfügen an |
| `--uninstall` | [Entfernt Sheetsmith](#deinstallieren). Deine Arbeitsblätter bleiben erhalten |
| `--help` | Zeigt die Optionen an |

Ist `XDG_DATA_HOME` gesetzt, liegen die Versionen im Unterordner `sheetsmith` dieses Verzeichnisses
statt unter `~/.local/share`.

## Offline installieren

Für einen Rechner ohne Internet oder für mehrere Rechner lädst du einmal drei Dateien auf einem anderen Gerät herunter.

1. Lege einen Ordner an und lade das Skript und die Liste der Archive herunter.

   ```sh
   mkdir sheetsmith-files
   cd sheetsmith-files
   curl -fLO https://github.com/knotum/sheetsmith/releases/latest/download/install.sh
   curl -fLO https://github.com/knotum/sheetsmith/releases/latest/download/SHA256SUMS
   cat SHA256SUMS
   ```

2. Suche in der Liste das Archiv für den Zielrechner. `darwin-arm64` steht für Macs mit Apple-Prozessor,
   `darwin-x64` für Macs mit Intel-Prozessor. Unter Linux wählst du `linux-x64` für Intel oder AMD und
   `linux-arm64` für ARM. Ersetze `<archive>` durch den Dateinamen.

   ```text
   curl -fLO https://github.com/knotum/sheetsmith/releases/latest/download/<archive>
   ```

3. Kopiere den Ordner zum Beispiel mit einem USB-Stick auf den Zielrechner. Öffne dort ein Terminal,
   wechsle in den Ordner und starte die Installation.

   ```sh
   sh install.sh --from .
   ```

Lade das Archiv auf einem Mac wie oben mit `curl` herunter. macOS markiert Dateien aus dem Browser
und kann das Programm dann blockieren.

## Probleme bei der Installation

Schlägt die Installation fehl, bleibt eine frühere Version erhalten. Die letzte Zeile der Meldung gibt an,
welche Version jetzt installiert ist.

| Meldung | Was du tun kannst |
| --- | --- |
| `curl: command not found` oder `curl: not found` | Verwende [`wget`](#ohne-curl) |
| `curl: (22)` mit 404 | Kurz nach einem Release können die Dateien noch fehlen. Versuch es in einer halben Stunde erneut |
| Andere Meldung von `curl` oder `The download did not work` | Öffne [github.com](https://github.com) im Browser. Falls das Schulnetz Downloads blockiert, versuche es in einem anderen Netz |
| `Sheetsmith does not run on …` | [Prüfe die Systemvoraussetzungen](#systemvoraussetzungen) |
| `Sheetsmith … does not start on this computer` | Das [System ist zu alt](#systemvoraussetzungen), [eine Bibliothek fehlt](#eine-bibliothek-fehlt) oder der Rechner blockiert neue Programme |
| `This runs with administrator rights (sudo)` | Führe die Zeile ohne `sudo` aus |
| `This file is in the way` | Eine andere Datei heißt bereits `sheetsmith`. Benenne sie um oder lösche sie, falls du sie nicht mehr brauchst. Starte die Installation erneut |

### Ohne curl

Auf manchen Linux-Systemen ist `wget` anstelle von `curl` installiert. Das Skript unterstützt beides.

```sh
wget -nv -O- https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh
```

### Eine Bibliothek fehlt

Meldet Linux, dass `libatomic.so.1` fehlt, bitte die IT, unter Debian oder Ubuntu `libatomic1` bzw. unter Fedora
`libatomic` zu installieren. Starte die Installation von Sheetsmith anschließend wieder ohne `sudo`.

### Der Befehl wird nicht gefunden

Ein Terminal, das während der Installation geöffnet war, kennt `sheetsmith` noch nicht. Öffne ein neues.
Falls das nicht hilft, gib den vollständigen Pfad ein.

```sh
~/.local/bin/sheetsmith --version
```

- **Du siehst eine Versionsnummer.** Sheetsmith funktioniert. Dein Terminal sucht allerdings nicht in
  `~/.local/bin`. Du kannst den vollständigen Pfad verwenden oder die Installation wiederholen.
  Die letzten Zeilen nennen die geänderte Datei oder zeigen dir die nötige Zeile an. Findet auch ein
  neues Terminal den Befehl nicht, liest es eine andere Datei. Ergänze dort [die Zeile](#was-der-befehl-macht).
- **Die Datei fehlt.** Die Installation wurde nicht abgeschlossen. Wiederhole sie und lies die letzten Zeilen.

## Aktualisieren

Du kannst in jedem Ordner prüfen, ob eine neuere stabile Version vorliegt.

```sh
sheetsmith update --check
```

Der Befehl fragt die Version bei GitHub ab und lässt deine Installation unverändert. Es gibt keine automatische
Suche nach Updates. Für die neueste stabile Version führst du `update` ohne `--check` aus.

```sh
sheetsmith update
```

Sheetsmith prüft den Download und startet die neue Kopie zur Versionskontrolle, bevor sie zum Standard wird.
Du siehst die bisherige und die neue Version. Die alte Kopie und deine Shell-Einstellungen bleiben erhalten.
Schlägt das Update fehl, kannst du mit der bisherigen Version weiterarbeiten.

**Kennt deine Version `update` noch nicht**, etwa bei 0.1.0, führe einmal den
[Installationsbefehl](index.md#sheetsmith-installieren) aus, um eine neuere Version zu erhalten.

Jeder Arbeitsblattordner bleibt bei seiner eigenen Version. Der installierte Befehl
[wählt sie automatisch](commands.md#programmversion-prüfen). Um einen Ordner umzustellen, führe darin
[`sheetsmith upgrade`](commands.md#ein-projekt-aktualisieren) aus.

Sobald alle Ordner die neueste Version nutzen, kannst du den Speicherplatz älterer Versionen freigeben.
[Deinstalliere Sheetsmith](#deinstallieren) und installiere es erneut. Dann bleibt nur die neueste Version.

## Reparieren

Falls Sheetsmith eine fehlende oder beschädigte Programmdatei meldet, kopiere die Zeile unter der Meldung ins
Terminal. Sie ersetzt die defekte Kopie durch dieselbe Version. Deine Arbeitsblätter bleiben erhalten.
Fehlt die Zeile, wiederhole den [Installationsbefehl](index.md#sheetsmith-installieren). Wiederhole ihn auch nach
der Reparatur einer älteren Version, weil `sheetsmith` sonst diese startet.

Mit diesem Befehl vergleichst du alle Dateien deiner Installation mit der mitgelieferten Liste.

```sh
sheetsmith setup
```

## Deinstallieren

```sh
curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh -s -- --uninstall
```

Damit entfernst du alle installierten Versionen und den Befehl `sheetsmith`. Nur das Skript wird heruntergeladen.
Hast du `install.sh` noch, funktioniert `sh install.sh --uninstall` auch offline.

| Was bleibt | Warum |
| --- | --- |
| Deine Arbeitsblätter, PDFs und Schülerausgaben | Das Skript fasst deine Dateien nicht an |
| Die Zeile in den Shell-Einstellungen | Andere Programme könnten `~/.local/bin` verwenden. Das Skript nennt dir die Datei, damit du die Zeile selbst löschen kannst |
| Versionsordner mit zusätzlichen Dateien | Die Dateien könnten dir gehören. Das Skript nennt den Ordner und den Befehl zum Löschen |
