# Familienbaum

Eine installierbare Web-App, in der die ganze Familie gemeinsam den Stammbaum aufbaut, auf der Vaterseite und auf der Mutterseite.

- **Beitreten:** Einladungslink öffnen (oder den Code eingeben) und den eigenen Namen angeben. Ein Konto oder eine E-Mail braucht man nicht.
- **Eintragen:** Eltern, Geschwister, Partner und Kinder hinzufügen, auf Wunsch mit Foto. Alle sehen die Änderungen.
- **Einladen:** Über „Einladen“ per WhatsApp oder als Link weitergeben. Wer eingeladen wurde, kann selbst weitere Verwandte einladen.
- **Installieren:**
  - iPhone: in Safari auf „Teilen“ tippen, dann „Zum Home-Bildschirm“ wählen.
  - Android: im Chrome-Menü „App installieren“ wählen.

## Technik

- Statische Seite (HTML, CSS und JavaScript, ohne Build-Schritt), dazu Manifest und Service Worker für die Installation.
- Daten in Supabase (Postgres). Die App ruft nur Datenbankfunktionen (`fb_*`) auf. Die Tabellen selbst sind für den öffentlichen Schlüssel gesperrt.
- `config.js` enthält die Projektadresse und den *öffentlichen* Schlüssel. Er darf in der Seite stehen, denn alle Rechte prüfen die Datenbankfunktionen anhand des persönlichen Zugangs.
