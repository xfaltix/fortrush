# Credits / Lizenzen

Alle hier verwendeten externen Assets stehen unter **CC0 1.0 (Public Domain)** – keine Namensnennung erforderlich, sie wird aber gerne gegeben.

## Sounds (`assets/sfx/`)

Die Dateien wurden in Mono-MP3 (96 kbit/s) konvertiert, gekürzt und normalisiert.

| Dateien | Quelle |
|---|---|
| `ar`, `scar`, `smg`, `pistol`, `pump`, `sniper`, `far_*` | [The Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library) (AR-15, Carl Gustav M45, Walther PPQ, Winchester Model 12, Tikka T3 – Nah- und Fern-Mikrofonierung), über [petroulacl/fps-asset-kit](https://github.com/petroulacl/fps-asset-kit) |
| `reload_ar`, `reload_pistol`, `pump_cock` | [Gun Reload Sounds – OpenGameArt](https://opengameart.org/content/gun-reload-sounds) |
| `step_*`, `build_*`, `axe_*`, `bullet_soft*`, `hurt*`, `swing*` | [Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds), [Kenney RPG Audio](https://kenney.nl/assets/rpg-audio), [Kenney Foley Sounds](https://kenney.nl/assets/foley-sounds) |
| `ui_click`, `ui_hover`, `ui_confirm`, `pickup*`, `chest_open`, `hitmarker`, `headshot`, `shield_break`, `equip`, `build_snap`, `elim`, `heal`, `bus_horn`, `victory`, `lobby_music` | Eigene Synthese (Fortnite-inspirierter Stil, komplett selbst komponiert, keine Epic-Games-Aufnahmen). Skript: `tools/synth_sounds.py` – Sounds anpassen und mit `python tools/synth_sounds.py` neu erzeugen (benötigt numpy, scipy, ffmpeg). |

Kenney-Audio über [eturner58/game-assets](https://github.com/eturner58/game-assets).

## 3D-Modelle (`assets/models/`)

| Ordner | Quelle |
|---|---|
| `people/` (alle Figuren: Körper, Haut, Augen, Haare, Kleidung) | [MakeHuman](http://www.makehumancommunity.org) (CC0), Dateien über [makehuman](https://github.com/makehumancommunity/makehuman) und [humanforge](https://github.com/abdulrehman043/humanforge). Haare „Straight with bangs“ von Cortu, „Short side part“ von culturalibre (beide CC0). Neu geformt, eingefärbt und angepasst. |
| `car/` (sedan, suv, hatchback-sports, van, police, taxi, delivery, truck, cone) | eigene Modelle für Fortrush |
| `survival/` (barrel, box-large, tent-canvas, campfire-pit, fence, tree-log, workbench, signpost) | eigene Modelle für Fortrush |
| `furniture/` (bedDouble, bedSingle, bookcaseClosedWide, cabinetTelevision, cardboardBoxClosed, kitchenCabinet, kitchenFridge, kitchenStove, loungeChair, loungeSofa, pottedPlant, tableCoffee, tableRound, washer) | eigene Modelle für Fortrush |

FORTRUSH ist ein Fan-Projekt und steht in keiner Verbindung zu Epic Games. „Fortnite" ist eine Marke von Epic Games, Inc.
