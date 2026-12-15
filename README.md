# FORTRUSH – Battle Royale im Browser (Three.js)

Ein Fortnite-inspiriertes Battle Royale, das komplett im Browser läuft – ohne Server, ohne Build-Schritt. Gehostet als statische Seite über **GitHub Pages**.

## Features

- **Multiplayer (Peer-to-Peer)** über WebRTC ([Trystero](https://github.com/dmotz/trystero), Signalisierung über öffentliche Nostr-Relays) – funktioniert auf GitHub Pages ohne eigenen Server.
- **Bot-Auffüllung:** Jede Lobby hat 40 Plätze. Nach 12 Sekunden Matchmaking werden alle freien Plätze mit Bots gefüllt. Die Bots werden vom Host (Spieler mit der kleinsten ID) simuliert; verlässt der Host das Spiel, übernimmt automatisch der nächste.
- **Custom Matchmaking:** Gleichen Schlüssel eingeben → private Lobby mit Freunden.
- **Lobby im Fortnite-Stil:** Tabs (Lobby, Battle Pass, Challenges, Locker, Item Shop, Profil …), Level/XP, Daily Challenges, leuchtendes Podest, Spielmodus-Box mit gelbem PLAY-Button, Skin-Auswahl im Locker, Namen per Klick ändern. Die Lobby zeigt „SEASON 1“.
- **Inventar (Tab):** Equipment-Slots per Drag & Drop verschieben/tauschen (gleiche Consumables werden zusammengelegt, die ausgerüstete Waffe bleibt ausgerüstet). „Sort“ (Taste C) sortiert den Rucksack und wechselt bei jedem Klick den Modus: Type → Rarity → Name.
- **Mehr Loot:** Deutlich mehr Truhen (auch im Freien) und Bodenloot, gleichmäßig über die Insel verteilt.
- **Schneegebiet „Frosty Peak“:** Verschneite Berglandschaft im Nordosten mit Schnee-Kiefern, Hütten, Schneefall, eigenem Schritt-Sound und Anzeige auf der Karte.
- **Weihnachts-Lobby:** Im ganzen Dezember (automatisch nach Systemdatum) wechselt die Lobby in ein Winter-Theme mit Schnee, Tannenbäumen, Geschenken, Lichterkette, rot/grüner UI und Weihnachtsmütze. In allen anderen Monaten bleibt das Standard-Theme. Zum Testen: `?xmas=1` bzw. `?xmas=0` an die URL hängen.
- **Ingame-HUD wie im Original:** Kompass mit Gradzahlen, Minimap mit POI-Namen und Sturmkreis, Sturm-Timer / Spieler übrig / Kills, Killfeed, Schild- und HP-Leisten, Material-Anzeige (Holz/Stein/Metall), Bau-Leiste (Q X C V Y), Waffen-Hotbar (F, 1–5) mit Seltenheitsfarben, Loot-Karten („Legendary | Ranged Weapon“), „Backpack full!“, Schadenszahlen, Hitmarker, Victory-Royale-Banner, große Karte (A–J / 1–10).
- **Gameplay:** Battle Bus, Absprung + Gleiter, 18 POIs (Tilted Towers, Loot Lake, Retail Row …), Kisten und Boden-Loot, 11 Waffen (AR, SCAR, AK-47, FAMAS, Pump, SMG, Pistole, Flint-Knock, Sniper, Zapotron, Spitzhacke), Heilung/Schild, Abbauen von Bäumen/Steinen/Autos, Bauen von Wänden/Böden/Treppen/Dächern in Holz/Stein/Metall, sich verkleinernder Sturm.
- Echte Sound-Aufnahmen mit 3D-Positionierung (Web Audio), automatische Grafikqualität (bzw. `?low` an die URL hängen).

## Edit-Modus

Wie in Fortnite lassen sich eigene Bauteile bearbeiten: auf das Bauteil zielen (Hinweis „G Edit“), **G** drücken, Kacheln mit der linken Maustaste markieren und mit **G** bestätigen.
Wände und Böden haben ein 3×3-Raster (Fenster, Türen, Bögen, Halbwände, Löcher im Boden), Treppen und Dächer ein 2×2-Raster.
Entfernte Kacheln sind wirklich offen – man kann hindurchlaufen, -fallen und -schießen. Edits werden im Multiplayer synchronisiert.

## Grafik & Animationen

- Post-Processing: Bloom, Farb-Grading (Sättigung/Kontrast) und Vignette für den knalligen Fortnite-Look.
- Bäume, Büsche und Gras wiegen sich im Wind (Vertex-Shader); runde, „fluffige“ Baumkronen mit Farbverlauf.
- Animiertes Wasser mit prozeduraler Wellen-Normalmap, Himmel mit Sonnenschein und Dunst am Horizont.
- Neue Charaktere mit Gesicht (blinzelnde Augen), Frisuren/Helmen und Rücken-Accessoires (Rucksack, Flügel, Umhang).
- Animationen: Laufen, Idle, Ducken, Springen, Lande-Federung, Fallschirmsprung, Gleiten, Bauen, Spitzhacken-Schwung, Nachladen.
- Neuer Gleiter: gewölbter, gestreifter Schirm mit Leinen.
- Flacker-Fix: Einige Modelle hatten kaputte (Null-)Normalen, die im Shader ungültige Pixel (NaN) erzeugten; der Bloom-Effekt hat diese beim Umschauen zu schwarzem Flackern verschmiert. Die Normalen werden jetzt beim Laden repariert, zusätzlich filtert ein Sanitize-Pass vor dem Bloom ungültige Pixel heraus.

## Bewegung: Sliding & Mantling

- Sliding: Beim Laufen Shift drücken. Man rutscht mit Tempo-Schub über den Boden, bergab wird man schneller, bergauf oder an Wänden bremst man ab. Leicht lenkbar; loslassen beendet den Slide.
- Slide-Jump: Während des Slides springen, der Schwung bleibt in der Luft erhalten.
- Mantling: Springt oder fällt man vorwärts gegen eine Kante (Autos, Kisten, Mauern, Dächer, Bauteile bis ca. 2 m über den Füßen), zieht sich die Figur automatisch hoch. Funktioniert nur, wenn oben genug Platz ist.
- Eigene Animationen und Sounds für beide, synchronisiert im Multiplayer.

## Maus am Bildschirmrand

Im Browser ohne Maus-Lock (z. B. in eingebetteten Vorschauen) bleibt der Cursor sonst am Fensterrand hängen. Deshalb dreht sich die Kamera automatisch weiter, solange die Maus am Rand steht oder das Fenster seitlich verlassen hat, bis sie zurückkommt. Beim Halten einer Maustaste kommen die Bewegungen auch außerhalb des Fensters weiter an. In der GitHub-Version wird die Maus beim Klick ins Spiel gefangen, dann ist das Drehen am Rand aus.

## Emotes

**Inventar:** Tab öffnet ein Inventar im Stil von Fortnite (Info-Karte links mit DPS und Werten, rechts „Traps & Resources“, „Ammo“ und „Equipment“). Maus über ein Item zeigt die Werte, Doppelklick oder Enter rüstet aus, X wirft das Item weg, Z halbiert Stapel (Munition, Material, Heilitems). ESC oder Tab schließt. Die Taste ist unter Einstellungen → Tastatur änderbar. Das Dach liegt jetzt nur noch auf V.

B gedrückt halten öffnet das Emote-Rad. Maus in Richtung des Emotes bewegen und loslassen (oder 1–6 drücken). Es gibt Dance, Floss, Wave, Take the L, Clap und Salute, jeweils mit eigener Musik. Emotes werden im Multiplayer synchronisiert, und Bots tanzen nach einem Kill. In der Lobby kannst du über „Emotes“ oder mit B ebenfalls tanzen.

## Einstellungen

Erreichbar über das Burger-Menü bzw. „Settings“ in der Lobby oder über „Settings“ im Pausemenü (Esc). Im Menü wechselst du mit Q/E die Tabs, R setzt den Tab zurück und Esc geht zurück.

- **Video:** Qualitätsstufe (Auto/Low/Medium/High/Epic), 3D-Auflösung, Sichtweite, Sichtfeld (FOV), Schatten, Bloom, kräftige Farben, FPS-Anzeige.
- **Spiel:** Maus- und Ziel-Empfindlichkeit, Y-Achse invertieren, „Edit beim Loslassen bestätigen“, Schadenszahlen, Fadenkreuz-Farbe.
- **Audio:** Gesamt- und Musiklautstärke.
- **Tastenbelegung:** Alle Tasten sind frei belegbar; bereits belegte Tasten werden getauscht.

Die Einstellungen werden im Browser gespeichert (localStorage).

## Sound

- Realistische Aufnahmen (CC0) für alle Waffen, Nachladen, Schritte (Gras/Holz/Stein), Bauen und Spitzhacke.
- Eigene Fortnite-inspirierte Sounds für UI, Loot-Pickup, Kisten (Harfen-Glitzern), Hitmarker/Headshot, Schild-Break (Glas), Elimination, Heilen, Bus-Hupe und die Victory-Royale-Fanfare, dazu ein 38-Sekunden-Lobby-Loop (100 BPM, Chill-Funk mit Pad, Bass, Arp und Melodie). Quelle: `tools/synth_sounds.py`.
- Jeder Sound hat eine Position in der Welt: Lautstärke sinkt mit der Entfernung, Richtung (links/rechts) wird hörbar, ferne Schüsse klingen dumpfer (Luftdämpfung) und kommen mit Schallverzögerung an.
- Reichweiten: Schritte ca. 38 m, Bauen ca. 60 m, SMG/Pistole 150–170 m, AR/SCAR 260 m, Sniper 520 m – nicht mehr über die ganze Map.
- Ab ca. 45 m werden eigene Fern-Aufnahmen („Echo-Knall") genutzt, dazu ein leichter Hall.
- Fallback: Wenn die Dateien nicht laden, wird automatisch der prozedurale Sound verwendet.

## Bauen (vereinfacht)

- Treppen, Böden und Wände landen automatisch auf deiner Fußhöhe im Feld vor dir – du musst nicht mehr nach oben schauen.
- Stehst du auf einer Treppe, setzt die nächste Treppe sie automatisch eine Etage höher fort. Einfach **W gedrückt halten und klicken**, um hochzubauen.
- Ist das Zielfeld schon belegt, wird automatisch das nächste freie Feld davor genommen.
- Deutlich nach oben schauen (ca. 25°) setzt das Bauteil eine Etage höher, steil nach unten schauen baut unter dir.

## Props

- 3D-Modelle aus den Kenney-Kits (CC0): 8 Automodelle (Limousine, SUV, Van, Polizei, Taxi, Lieferwagen …), Fässer, Kisten, Zelte, Lagerfeuer, Zäune, Pylonen, Baumstämme, Werkbänke und Wegweiser an allen POIs.
- Alle Props haben Kollision, man kann darauf stehen und sie mit der Spitzhacke abbauen (Holz/Stein/Metall).

## Gebäude

- Echte Häuser statt Kisten: farbige Holz-Fassaden (Siding), Fenster mit Rahmen, Sprossen, Glas und Fensterläden, Türen mit Vordach und Lampe.
- Läden mit Schaufenstern, gestreiften Markisen und Schildern (PIZZA, BURGER, MARKET, TOOLS, CAFE, SPORTS, MOTEL, GAS).
- Satteldächer aus echten Bauteilen (Rampen mit Schindeln) inkl. Giebel und Schornstein – man kann darauf laufen und sie zerstören.
- Hochhäuser und Industriehallen mit Flachdach, Brüstung und Klimaanlagen; Villen, Scheunen und Spukhäuser mit eigenen Farben.
- Möbel innen (Kenney Furniture Kit): Sofas, Betten, Kühlschrank, Herd, Küchenzeile, Regale, TV, Tische, Waschmaschine, Pflanzen, Kartons – alle mit Kollision und abbaubar.
- Wände mit Fenster/Tür haben echte Öffnungen: Man kann durch Türen gehen und durch Fenster schießen.

## Battle Bus

- Komplett neu modelliert: blauer Bus mit abgerundeter Karosserie, Fensterreihe, Chrom-Kühlergrill, Scheinwerfern, Spiegeln, „BATTLE BUS“-Schild und Rücklichtern.
- Zwei seitliche Turbinen mit drehenden Rotoren und Flammen, darüber ein blau-weißer Heißluftballon mit Brenner und Seilen.
- Animiert: Ballon schwankt, der Bus neigt sich leicht, Rotoren und Flammen laufen.

## Credits

Alle externen Assets sind **CC0 (Public Domain)**, Details in [`assets/CREDITS.md`](assets/CREDITS.md):
- Waffen-Sounds: [The Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library)
- Nachlade-Sounds: [Gun Reload Sounds (OpenGameArt)](https://opengameart.org/content/gun-reload-sounds)
- Schritte, Bauen, Treffer, UI: [Kenney](https://kenney.nl/assets) (Impact Sounds, RPG Audio, Interface Sounds, Foley Sounds)
- 3D-Props: [Kenney Car Kit](https://kenney.nl/assets/car-kit), [Kenney Survival Kit](https://kenney.nl/assets/survival-kit), [Kenney Furniture Kit](https://kenney.nl/assets/furniture-kit)

## Steuerung

| Taste | Aktion |
|---|---|
| W A S D | Bewegen |
| Maus | Umsehen (ins Spiel klicken für Maus-Lock) |
| Leertaste | Springen / Aus dem Bus springen / Gleiter |
| Shift | Ducken · beim Laufen: Sliding (Shift halten) |
| Leertaste gegen Kante | Mantling – an Kanten hochziehen |
| Linke Maustaste | Schießen / Bauen / Abbauen |
| Rechte Maustaste | Zielen · im Baumodus: Material wechseln |
| R | Nachladen |
| E | Aufheben / Kiste öffnen |
| 1–5 / F | Waffen-Slots / Spitzhacke |
| Q / X / C / Tab (oder V) | Wand / Boden / Treppe / Dach |
| G | Edit-Modus für eigene Bauteile (G erneut = bestätigen) |
| Linke Maustaste (im Edit) | Kacheln auswählen – gedrückt halten und ziehen |
| Rechte Maustaste (im Edit) | Bauteil zurücksetzen |
| B | Emote-Rad (halten) |
| M | Karte |
| Tab | Inventar (Waffen, Ressourcen, Munition; Z teilen, X wegwerfen, Doppelklick/Enter ausrüsten) |
| Esc | Menü |

## Auf GitHub hosten

```bash
cd fortrush
git remote add origin https://github.com/<DEIN-NAME>/fortrush.git
git branch -M main
git push -u origin main
```

Dann im Repository: **Settings → Pages → Source: „GitHub Actions“** wählen. Der Workflow `.github/workflows/pages.yml` veröffentlicht das Spiel automatisch bei jedem Push unter
`https://<DEIN-NAME>.github.io/fortrush/`.

Lokal testen: `npx serve .` oder `python3 -m http.server` im Projektordner starten und `http://localhost:8000` öffnen (ES-Module funktionieren nicht über `file://`).

## Technik

- Three.js 0.170 über CDN (Import-Map), reine ES-Module, kein Bundler.
- `js/net.js` – P2P-Netzwerk, `js/lobby.js` – Lobby + Matchmaking, `js/game.js` – Match-Logik, Bots, Schaden, Loot, `js/hud.js` – Ingame-UI, `js/world.js` – Insel, POIs, Vegetation, `js/building.js` – Bausystem, `js/storm.js` – Sturm.
- Die Insel ist für alle gleich (fester Seed), Loot/Sturm/Bus-Route werden pro Match aus einem gemeinsamen Seed deterministisch erzeugt.

## Hinweise

- P2P hängt von öffentlichen Relays ab. Falls keine Verbindung zustande kommt, startet das Spiel automatisch mit 39 Bots.
- Fan-Projekt ohne Verbindung zu Epic Games. „Fortnite“ ist eine Marke von Epic Games; es werden keine Original-Assets verwendet.
