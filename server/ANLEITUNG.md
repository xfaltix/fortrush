# Rebirth-Rangliste auf einem Server

Ohne Server funktioniert Rebirth trotzdem: Die Punkte liegen dann im Browser, und Spieler in derselben Lobby tauschen ihre Ergebnisse direkt aus.
Für eine gemeinsame Rangliste, die alle sehen und an der man nicht einfach im Browser drehen kann, brauchst du diesen kleinen Server. Er läuft bei Cloudflare (Workers + D1). Für kleine Projekte gibt es dort einen kostenlosen Tarif.

## Einrichten

1. Konto auf cloudflare.com anlegen und das Dashboard öffnen.
2. Im Bereich für Speicher und Datenbanken eine **D1-Datenbank** anlegen, Name zum Beispiel `fortrush`.
3. Im Bereich **Workers** einen neuen Worker anlegen, zum Beispiel `fortrush`. Den Beispielcode löschen, den ganzen Inhalt von `worker.js` einfügen und veröffentlichen.
4. In den Einstellungen des Workers unter **Bindings** die D1-Datenbank verbinden. Der Variablenname muss genau `DB` sein.
5. Die Adresse des Workers im Browser öffnen. Es muss `{"ok":true,...}` erscheinen. Die Tabellen legt er selbst an.
6. In `js/config.js` die Adresse eintragen:
   `export const RANKED_API = 'https://fortrush.deinname.workers.dev';`
7. `js/config.js` zu GitHub hochladen.

Ab dann zählen nur noch Ergebnisse, die der Server geprüft hat. Bisherige Punkte aus dem Browser werden nicht übernommen.

## Was der Server prüft

- Jedes Match zählt pro Spieler genau einmal, und pro Match gewinnt nur ein Spieler oder ein Trio.
- Höchstens 2 Respawns, jeweils frühestens nach 20 Sekunden und nur bis 5:30.
- Eliminierungen von echten Spielern zählen nur, wenn der Gegner im selben Match angemeldet war. Hat er sein Ergebnis schon gemeldet, muss es dazu passen.
- Punkte, Rang und K/D rechnet nur der Server.

## Grenze

Das Match selbst läuft direkt zwischen den Browsern. Der Server sieht es nicht mit an, sondern prüft die gemeldeten Ergebnisse. Einfache Tricks fängt er ab, einen geübten Cheater nicht vollständig. Dafür müsste das ganze Spiel auf einem Spielserver laufen.

## Werte ändern

Respawns, Wartezeit, Phase, Punkte und Ränge stehen in `js/rebirthrules.js`. Dieselben Werte stehen oben in `worker.js` und müssen dort genauso geändert werden.
