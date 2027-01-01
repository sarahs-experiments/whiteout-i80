# Whiteout on I-80

A 3D arcade driving game set on Interstate 80 in a blizzard. Pick a vehicle in Auburn, climb over Donner Summit and reach Truckee before the clock runs out, while Officer Bird tries to spin you out.

## Play

Open `index.html` in Chrome, Edge, Firefox or Safari. You need an internet connection, because the page loads the three.js graphics library and a font from the web. There is nothing to install or build.

To play from a web link, turn on GitHub Pages: **Settings > Pages > Deploy from a branch > main > Save**.

Officer Bird can be switched off on the run setup screen. With him on, the last stretch into Truckee is a final chase: spin out, wreck or stop near him and he walks you to his car.

## Going the wrong way

The two directions of I-80 are split by a ridge of plowed snow instead of a wall. Plow through it to drive against oncoming traffic for extra points and boost. The deeper the snow, the more it slows you down.

## The weather

Each run starts with ten seconds of rain on wet pavement around Auburn, then turns to snow.

## Truckee and the drones

Past the Truckee sign, the highway runs into a small railroad town. Reach the finish line, then use the bonus time to smash up fences, lamps, awnings, snowmen and shop windows. Officer Bird sends drones after the flying car while it is in the air. They dive at the propellers, which smoke and lose power for a few seconds.

## Scoreboard

Players can save a name, city and score after a run. Scores stay on their own device until you connect a Google Sheet: see [scoreboard/SETUP.md](scoreboard/SETUP.md). Once connected, the game guesses the player's city from their internet address using [GeoJS](https://www.geojs.io), and they can change or clear it before saving.

## Controls

| Action | Keyboard | Xbox controller |
|---|---|---|
| Accelerate, brake | W, S or arrows | Right, left trigger |
| Steer | A, D or arrows | Left stick |
| Handbrake | Space | B |
| Boost | Shift | A |
| Chains (when stopped) | C | X |
| Take off (flying car) | F | D-pad up |
| Fly up, down | E, Q | RB, LB |
| Camera | V | Y |
| Reset, pause | R, P | View, Menu |
| Sound | M | |

## Files

| File | What it does |
|---|---|
| `index.html` | Page, menus and on-screen display |
| `route.js` | I-80 alignment, towns, elevations and bridges |
| `world.js` | Road, terrain, signs, snow and visual effects |
| `forest.js` | Trees |
| `cars.js` | Vehicles and their specs |
| `crew.js` | Chain crew, angry locals, CHP cruiser and flares |
| `events.js` | Rotary snow blower and Officer Bird's perp walk |
| `board.js`, `config.js` | Scoreboard, and the address of the sheet it saves to |
| `share.js` | The picture you can download at the end |
| `scoreboard/` | Google Sheet script and setup steps |
| `town.js` | Truckee, breakable props and the collision lookup |
| `drones.js` | Officer Bird's drones |
| `pad.js` | Controller support |
| `game.js` | Physics, traffic, Officer Bird, camera, scoring and sound |

## Visitor count

The page uses [GoatCounter](https://www.goatcounter.com) to count visits. It sets no cookies.

## Credits

Interchange coordinates come from [TravelMapping HighwayData](https://github.com/TravelMapping/HighwayData). Graphics use [three.js](https://threejs.org). The road is condensed and some elevations are estimates. This is a game: for real road conditions, call 511.

## Also in this repository

[Wild Ice](wild-ice/), a figure skating game.
