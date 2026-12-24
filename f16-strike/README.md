# Viper Strike

A browser F-16 combat simulator. Open `index.html`, or play it at
https://xreedev.github.io/HtmlCssTraining/f16-strike/

You fly an F-16C over an island at war: win the air fight, destroy a SAM radar, stop an armoured column and land back at base. The landscape is real satellite imagery and elevation data. The war, the sides and the units are fictional.

## Controls

| Input | Action |
| --- | --- |
| Mouse or arrow keys | Steer |
| W / S | Throttle up / down (the last fifth is afterburner) |
| Shift | Full afterburner |
| A / D, Q / E | Roll, rudder |
| Left click | Gun |
| Space or right click | Fire the selected weapon |
| 1 to 5, or R | Choose weapon |
| Tab | Next target |
| F | Flares and chaff |
| B | Air brake in flight, wheel brakes on the ground |
| G | Landing gear |
| V | Cockpit or outside view |
| Hold C / hold X | Look at target / look behind |
| M, P, N, H | Map, pause, sound, hide HUD |

Phones get on-screen buttons; drag anywhere to steer.

**Assisted** mode flies the jet toward the point you aim at, avoids the ground by itself and takes less damage. **Stick** mode maps the mouse straight to pitch and roll.

## What is simulated

Lift, drag, thrust and fuel by speed and altitude; G and angle-of-attack limits; missiles that burn out, lose energy and can be out-turned or decoyed; radar line of sight, so hills hide you; enemy pilots, SAMs and guns that follow the same rules.

## Build

```
npm install
npm run build
```

`src/sim.js` is the simulation and has no graphics code. The others are `env.js` (terrain, sky, clouds), `models.js`, `fx.js`, `hud.js`, `audio.js` and `main.js`. Credits are in `THIRD-PARTY.txt`.
