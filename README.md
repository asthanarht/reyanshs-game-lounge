# 🕹️⭐ Reyansh's Game Lounge

Welcome to **Reyansh's Game Lounge** — an interactive 3D browser arcade and game library hosted on GitHub Pages!

👉 **Visit Reyansh's Game Lounge:** https://asthanarht.github.io/reyanshs-game-lounge/

---

## 🎮 Games in the Lounge

1. **🐰⭐ [Bunny Star Hop 3D](https://asthanarht.github.io/bunny-star-hop-3d/)** ([Repo](https://github.com/asthanarht/bunny-star-hop-3d))
   - Hop across a sunny 3D meadow island, bounce on giant mushrooms, fly through sky hoops, stomp goofy slimes, unlock silly hats, and race the clock in 60s Star Rush!
2. **☀️🚀 [Helios Fall 3D: The Last Archivist of Aethelgard](https://asthanarht.github.io/helios-fall-3d/)** ([Repo](https://github.com/asthanarht/helios-fall-3d))
   - A 4-stage 3D WebGL sci-fi story adventure: Zero-G EVA salvage, harmonic laser relay puzzles, 360° drone defense, and a high-speed slipstream boss battle against Warden Prime!
3. **🌱🦉 [Seed to Forest — Science Adventure](https://asthanarht.github.io/seed-to-forest/)** ([Repo](https://github.com/asthanarht/seed-to-forest))
   - A 3-stage interactive plant & ecosystem science adventure: match mystery seeds to soil & sunlight, balance water/sun/compost to grow saplings, and guide pollinators to build a thriving forest!

4. **[Magnet Racer](https://asthanarht.github.io/reyanshs-game-lounge/games/magnet-racer/)** ([Source](./games/magnet-racer/))
   - A 3D hovercar time trial with magnetic wall rides, an inverted skyway, boost pads, and a gap jump. Keyboard, touch, and gamepad controls are supported; races and personal bests save on your device.
5. **[Farshore](https://asthanarht.github.io/reyanshs-game-lounge/?play=farshore)** ([Source](./games/farshore/))
   - Explore five planets, solve each escape mission and return to the lander. Move with WASD or arrows, drag to look, use Space to jet-jump and E to interact. Touch controls and local saves are built in. Serve the repository over HTTP to play locally; Three.js 0.180.0 is included with its MIT license.
6. **[Whisker Wharf](https://asthanarht.github.io/reyanshs-game-lounge/?play=whisker-wharf)** ([Source](./games/whisker-wharf/))
   - Fish as a tabby cat in three 3D lakeside challenges, from your first catch to the legendary Golden Koi. Use Left / Right to aim, then tap Space to cast and hook, and hold or release Space to manage line tension. Touch and gamepad controls also work.

Magnet Racer is hosted directly in `games/magnet-racer/`. Its bundled client and
relative asset URLs work on GitHub Pages without a backend, external runtime CDN,
or account. Source files are in `games/magnet-racer/src/`; after editing them,
rebuild the committed `games/magnet-racer/client.js` bundle with Bun and Three.js
0.180.0 (`bun install` then `bun run build` from the game directory). The Three.js
license is included alongside the game.

---

## 🚀 How Reyansh Can Add a New Game

1. Create a new GitHub repository for your game (or upload your game's `index.html`) and turn on **GitHub Pages** (`Settings → Pages → Branch: main`).
2. Open [`games.js`](./games.js) in this repository (or use the **"+ Add Game to Lounge"** button right on the Lounge website to generate the code snippet) and paste your new game entry into `window.REYANSH_GAMES`.
3. Commit and push — your new game appears automatically in **Reyansh's Game Lounge**!
