# Punkter• 0.8.1

Punkter• ist ein schlanker, lokal arbeitender Punkterechner für die Korrektur von Klassenarbeiten. Es gibt keine Benutzerkonten und keine Cloud-Synchronisierung. Jeder Browser bzw. jedes Gerät besitzt seinen eigenen lokalen Datenbestand.

## Funktionen
- Korrekturlisten mit Aufgaben und Zusatzaufgaben
- Namenslisten und Notentabellen
- Rechner mit direkter Ergebnisübertragung
- Ergebnistabelle und CSV-Export
- Dunkelmodus
- Lokale Datensicherung mit manuellen und automatischen Backups
- Verschlüsselter JSON-Export und -Import zum Übertragen zwischen Geräten
- Passwortschutz der exportierten Sicherungsdateien mit AES-256-GCM und PBKDF2-SHA-256

## Datensicherung
- „Jetzt Backup anlegen“ speichert eine lokale Momentaufnahme.
- Beim Import und bei der Wiederherstellung wird der aktuelle Datenbestand vorher automatisch gesichert.
- Ein Backup antippen, um es wiederherzustellen.
- Das Drei-Punkte-Menü eines Backups bietet Umbenennen und Löschen.
- Es bleiben die letzten fünf automatischen Backups erhalten; manuelle Backups bleiben bis zum Löschen bestehen.
- Export und Import verwenden denselben Dateidialog-Identifier, damit unterstützte Browser den zuletzt verwendeten Ordner wieder anbieten können. Auf iOS gelten die Möglichkeiten des iOS-Dateidialogs.
- Alle externen Sicherungsdateien verwenden dasselbe Backup-Passwort. Das Passwort wird nicht gespeichert; lokal wird nur ein Prüfwert hinterlegt, damit auf diesem Gerät nicht versehentlich ein anderes Passwort verwendet wird. Auf einem weiteren Gerät wird der Prüfwert nach dem erfolgreichen Import angelegt.
- Das Passwort muss mindestens 8 Zeichen lang sein. Ohne das Passwort können exportierte Sicherungsdateien nicht wiederhergestellt werden.

## Entwicklung und Tests
Die App benötigt keine Build-Schritte und keine Serverfunktionen. Die Core-Tests lassen sich mit `npm test` ausführen.

## Veröffentlichung
Siehe `NETLIFY-ANLEITUNG.txt`. Es genügt ein statischer Netlify-Deploy; Netlify Identity und Netlify Functions werden nicht benötigt.

## Datenmigration
Beim Anlegen einer Korrekturliste wird endgültig festgelegt, ob eine Namensliste verwendet wird; diese Zuordnung kann später nicht mehr geändert werden. Aufgabenpunkte werden beim Bearbeiten anhand ihrer Aufgaben-IDs erhalten. Nur das Entfernen einer Aufgabe mit bereits gespeicherten Punkten erfordert eine ausdrückliche Bestätigung.

Die Datenbank behält den Namen `punkter-db` und die bisherigen Stores. Bereits lokal gespeicherte Korrekturlisten, Notentabellen und Namenslisten aus 0.7.1 bleiben deshalb auf dem jeweiligen Gerät erhalten. Die alten lokalen Daten werden nicht automatisch gelöscht. PC und iPhone haben getrennte lokale Datenbestände; zum Übertragen bitte auf dem Quellgerät exportieren und auf dem Zielgerät importieren.
