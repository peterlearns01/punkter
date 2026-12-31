# Punkter• – Änderungsprotokoll

## Version 0.7.0
- Optionaler Konto-Bereich direkt in der App: Registrierung, Login, Passwortwiederherstellung und Abmeldung über Netlify Identity.
- Stand-alone-Betrieb ohne Konto bleibt erhalten.
- Persönlicher, vollständig getrennter Cloud-Datenbestand je Benutzerkonto; keine Freigaben oder gemeinsamen Datenbestände.
- Netlify Function mit Netlify Blobs für den authentifizierten Abruf und das Speichern der persönlichen Cloud-Datei.
- Ende-zu-Ende-Verschlüsselung im Browser mit AES-GCM; Schlüsselableitung über PBKDF2.
- Separates Cloud-Verschlüsselungspasswort (mindestens 12 Zeichen), das nicht an Netlify übertragen oder dort gespeichert wird.
- Bestehende lokale Daten können beim ersten Verbinden in die Cloud übertragen werden; alternativ können Cloud-Daten geladen werden.
- Automatischer Synchronisierungsversuch nach lokalen Änderungen sowie manuelle Synchronisierung.
- Statusanzeige für lokale Nutzung, Upload, synchronisiert, offline, Fehler und Konflikt.
- Versionsprüfung: Bei verändertem Cloud-Datenstand wird nicht still überschrieben; eine bewusste Auswahl ist erforderlich.

## Hinweis
Das Cloud-Verschlüsselungspasswort ist unabhängig vom Login-Passwort. Die E-Mail-Passwortwiederherstellung setzt nur das Netlify-Identity-Login-Passwort zurück und kann ein vergessenes Cloud-Verschlüsselungspasswort nicht wiederherstellen. Dieses muss sicher aufbewahrt werden.


## Version 0.8.0
- Login verwendet das von Netlify GoTrue erwartete Feld `username` (E-Mail-Adresse).
- Bestätigungs- und Wiederherstellungsfehler werden mit HTTP-Status und API-Meldung im Dialog angezeigt.
- Login-Fehler erscheinen direkt im geöffneten Login-Dialog statt hinter dem Dialog.
- Navigation zwischen Schülern unterscheidet frisch eingegebene Werte von aus der Tabelle geladenen Werten. Nur frisch eingegebene vollständige Rechnungen werden beim Wechsel in eine leere Schülerzeile übertragen; aus dem Speicher geladene Werte werden bei einer leeren Zielzeile verworfen und die Anzeige auf 0 gesetzt.
- Beim Ändern von Aufgaben und Namenslisten werden vorhandene Einträge besser zugeordnet; potenziell nicht zuordenbare bewertete Einträge werden angekündigt und bleiben erhalten.

## Version 0.8.0
- Cloud-Konto und Synchronisierung entfernt; lokale Daten bleiben in derselben IndexedDB erhalten.
- Lokale Backups, automatisches Backup vor Import/Wiederherstellung, Backup-Verwaltung.
- Export/Import mit browserseitig gemerktem Dateidialog-Ordner (sofern unterstützt).


## Version 0.8.1
- Neue Punkteingaben lassen sich über beliebig viele aufeinanderfolgende leere Schülerzeilen weitertragen. Beim Laden eines Schülers mit gespeicherten Punkten endet die Übertragung; eine danach leere Zeile startet bei 0.
- Namenslisten können nur beim Anlegen einer Korrekturliste zugeordnet werden. Die Zuordnung ist danach gesperrt, damit bereits erfasste Schülerdaten nicht durch einen Wechsel verschwinden.
- Aufgabenänderungen gleichen gespeicherte Punkte anhand stabiler Aufgaben-IDs mit dem unveränderten Ausgangsstand ab. Neue Aufgaben erhalten leere Felder; vorhandene Punkte bleiben erhalten. Entfernte Aufgaben mit gespeicherten Werten erfordern eine konkrete Warnung und Bestätigung.
- Das nachträgliche Auswählen oder Wechseln einer Notentabelle lässt alle Schülerpunkte unverändert.
- Exportierte JSON-Sicherungsdateien sind verpflichtend mit AES-256-GCM verschlüsselt; der Schlüssel wird mit PBKDF2-SHA-256 (310.000 Iterationen) abgeleitet. Ein einheitliches Passwort wird auf jedem Gerät über einen lokalen Prüfwert abgesichert, ohne das Passwort selbst zu speichern.
- Hilfe um Hinweise zu Namenslisten, Übertragungslogik und Backup-Passwortschutz ergänzt.


## Version 0.8.3
- Untere Hauptnavigation neu gestaltet: drei gleichmäßig verteilte, zentrierte Symbole mit größeren Touch-Flächen.
- Aktiver Bereich in Punkter-Blau mit dezenter Markierung; inaktive Bereiche bleiben zurückhaltend grau.
- iOS-Safe-Area, Tastaturfokus und Touch-Rückmeldung der Navigation verbessert.
- Navigationsschaltflächen mit zugänglichen Bezeichnungen ergänzt.
