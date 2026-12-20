# Lantern Skiff — Lantern Cove

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/mrrrph00/lantern-skiff-lantern-cove/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/mrrrph00/lantern-skiff-lantern-cove/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

An original browser flight game for the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261220-1200).
You pilot a goggled penguin lantern-courier skiff from a dawn archipelago
to a real-map Tokyo built from OpenStreetMap footprints — thousands of
extruded buildings, the real road network with left-hand traffic, parks,
the river and Mount Fuji on the horizon. Light the paper lanterns in
order, watch altitude, speed and heading on the HUD, then land gently on
the lit runway before dawn breaks.

Why it feels alive: a day/night cycle with lit windows after dark, four
seasons (sakura, summer, autumn leaves, snow), weather with storms,
flocks of birds over the islands, a lantern constellation that fills as
you score, and a cinematic sunrise on the twelfth lantern.

## Play

Open `game/index.html` in a desktop browser. No network, no build step
(three.js is vendored beside it).

- Arrow keys / WASD or drag — roll and pitch
- Shift / Ctrl — throttle, B — brake, BOOST/REM buttons on touch
- C — cockpit / chase camera, V — wide view, P — pause, R — restart
- Q — graphics quality (Low/Med/High), F — free roam, M — map

## Screenshots

![Title](screenshots/1-title.jpg)
![Chase view over the archipelago](screenshots/2-chase-rings.jpg)
![Cockpit instruments](screenshots/3-cockpit.jpg)
![Runway approach](screenshots/4-runway.jpg)
![Lantern burst over Tokyo](screenshots/5-ring-burst.jpg)

## Source

`main.ts` (Node 22) copies the game and screenshots and writes the
dossier with the kit's `vendor/makefun-game.ts`, unchanged.

Credits: map data © OpenStreetMap contributors (ODbL). Rendering by
Three.js (MIT), vendored as `game/three.min.js`. MIT licensed; original
idea, art, sounds and names.
