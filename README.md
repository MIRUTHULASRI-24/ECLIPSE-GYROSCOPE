# ECLIPSE GYROSCOPE

A responsive 2D HTML5 Canvas cosmic observatory arcade game built with `index.html`, `style.css`, and `game.js`.

## Features
- **Cosmic Observatory**: Starry purple space, curved observatory dome, tiered balconies, glowing golden gyroscopes with visual precession, crystal beam, and creeping solar penumbras.
- **Physics-Based Balancing**: Tilting balance beams with gravity, friction, and gyroscopic counter-torque, plus periodic cosmic jolts.
- **Two Playable Levels & Victory Screen**:
  - **Sector I — Dawn Orbit (Tutorial, 15s)**: Single beam, single crystal, single gyroscope, staged introduction to balancing, controlled jolts, and penumbras.
  - **Sector II — Twilight Convergence (45s)**: Split observatory balconies, two independently controlled gyroscopes, two tilting beams, and a shared fragile crystal challenge.
  - **Victory & Failure Screens**: Displays final score, best score, completion message, **Next Level** unlock progression, and **Replay / Retry** buttons.
- **Procedural Web Audio**: Arcade synth background music, gyro rotation feedback, crystal edge warnings, jolt rumbles, and victory chimes with mute toggle.

## Controls
- **Mouse / Touch**: Aim Cyan Shield & control Right Gyroscope (Sector II)
- **`A` / `D` or `←` / `→`**: Rotate Left Gyroscope
- **`Space` or Click**: Trigger **Eclipse Pulse** when Crystal Stability is `100%`
- **`P` or `Esc`**: Pause / Resume
- **`R`**: Instant Restart

## How to Play
1. Open `index.html` in any modern web browser.
2. Click **PLAY** to start **Sector I — Dawn Orbit**.
3. Keep the glowing fragile crystal balanced on the beam while deflecting pink **Void Shards** and collecting gold **Solar Motes**.
4. Survive `35s` in Sector I to unlock **Sector II — Twilight Convergence**, where both beams must be stabilized simultaneously for `45s` to win.
