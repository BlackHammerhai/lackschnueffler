# Lackschnüffler · Schulshop

Statische Shop-Demo für ein Schulprojekt. Die Lackschnüffler UG (haftungsbeschränkt) ist ein fiktives Unternehmen. Der Shop zeigt Graffiti-Zubehör, Zeichenbedarf und Wunschleinwände und bildet den Einkauf nur als Demo ab: Es werden keine Kundendaten oder Zahlungen abgefragt und nichts versendet.

**Shop öffnen:** <https://blackhammerhai.github.io/lackschnueffler/#>

## Zugang

Der Shop startet mit einer Zugangsseite. Mit einem Einladungscode aus dem Projektteam wird der Katalog im Browser entschlüsselt. Der Katalog liegt in `katalog.json` verschlüsselt (AES-GCM) und wird erst nach Eingabe eines gültigen Codes sichtbar. Ohne JavaScript ist der Shop nicht nutzbar. In eingebetteten Fenstern ist der Shop gesperrt.

## Funktionen

- **Sortiment:** 65 Produkte aus den Bereichen Sprühdosen, Marker, Leinwände, Skizzenbücher, Papier und Sets.
- **Suche und Filter:** Suche mit Tippfehler-Vorschlägen, Filter nach Marke, Preis, Produktdetails und Farben, Sortierung nach Kategorie, Name, Marke oder Preis.
- **Farbauswahl:** Farbfelder filtern das Sortiment; eine eigene Farbe findet die ähnlichsten Produkte.
- **Produktseiten:** Bildergalerien, Preis pro Liter, Produktdetails, passende Produkte und Produktvergleich mit bis zu drei Artikeln.
- **Meine Palette:** Farben und Produkte sammeln und gesammelt in den Warenkorb legen.
- **Dosenset:** Eigenes Set mit 3, 6 oder 12 Dosen und optionalem Sprühkopf bauen.
- **Strichlabor:** Sprühköpfe auf einer Zeichenfläche testen und die Strichformen vergleichen.
- **Leinwand gestalten:** Motiv im Browser entwerfen (Text, Formen, eigenes Bild) und als PNG speichern.
- **Warenkorb und Testbestellung:** Demo-Warenkorb mit Mengen, Favoriten, zuletzt angesehenen Artikeln und Testbestellung ohne Kosten.
- **Bedienung:** Sprachen Deutsch, Englisch und Französisch, helles und dunkles Design, mobile Optimierung und Bewegungen mit reduziertem Effekt bei entsprechender Systemeinstellung.

Beim Neuladen oder Abmelden werden Warenkorb, Favoriten, Palette, Verlauf und Entwürfe gelöscht. Nur Sprache und Design bleiben im Browser gespeichert.

## Technik

Der Shop ist eine fertig gebaute statische Website ohne Build-Schritt und ohne Abhängigkeiten. Alle Funktionen stecken in wenigen Dateien:

| Datei | Inhalt |
| --- | --- |
| `index.html` | Seitenaufbau, Dialoge und Vorlagen |
| `app.0d4935010aa7f17b.js` | Logik, Entschlüsselung, Übersetzungen und Leinwand-Editor |
| `style.b1f6ec5ddb7aae97.css` | Gestaltung und responsive Layouts |
| `katalog.json` | Verschlüsselter Katalog und Einladungen |
| `*.webp`, `favicon.png` | Fotos, Monogramm und Favicon |
| `barlow-700.woff2`, `barlow-800.woff2` | Schrift Barlow (SIL Open Font License, siehe `OFL-Barlow.txt`) |

Die Seite nutzt eine strenge Content-Security-Policy, Integritäts-Hashes für Skript und Stylesheet sowie `noindex` für Suchmaschinen. Die Verschlüsselung läuft über die Web Crypto API des Browsers.

## Lokal starten

Die Dateien werden unverändert ausgeliefert. Zum Testen genügt ein lokaler Webserver im Projektordner, zum Beispiel:

```sh
python3 -m http.server 8000
```

Danach <http://localhost:8000> im Browser öffnen. Die Entschlüsselung braucht einen sicheren Kontext, also `localhost` oder HTTPS.

## Veröffentlichung

Der Shop läuft über GitHub Pages. Veröffentlicht wird der Inhalt des Branches direkt; die Datei `.nojekyll` verhindert die Verarbeitung durch Jekyll.

## Bildnachweise

Das Sprühdosenfoto im Kopfbereich stammt von cmophoto.net auf Unsplash und steht unter der Unsplash-Lizenz. Weitere Bildnachweise stehen im Shop unter „Über diese Demo“.
