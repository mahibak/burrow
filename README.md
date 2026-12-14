# Burrow

An idle looting PWA. Turbo and friends dig forever; you open the pack.

- `DESIGN.md`: the full game design
- `src/game/`: the game model (engine, items, biomes, saves), no DOM
- `src/ui/`: the Lantern-look interface (dig scene, toasts, pack, gear, den)
- `tools/sim.py`: pacing simulator (`npm run sim`); re-run it after any balance change
- `tools/vectorize_portrait.py`: turns character drawings into shaded SVG portraits
- `tools/make-icons.cjs`: renders the app icons
- `art/source/`: original character drawings; `art/portraits/`: processed portraits

## Run it

```sh
npm install
npm run dev        # local dev server
npm test           # engine tests
npm run build      # production build in dist/
```

Add `?debug=1` to the URL to get time-skip buttons in the Den (they act as if the app was closed for that long).

## Install on Android

The build is a static site; any HTTPS host works. Open it in Chrome on the phone, then menu → **Add to Home screen** / **Install app**. After the first load it works offline.

`.github/workflows/pages.yml` deploys `main` to GitHub Pages. Pages has to be turned on (Settings → Pages → Source: GitHub Actions), and for a private repository that needs a paid GitHub plan; otherwise make the repo public or use another static host.

## What's in v0.1

Digging with the margin model, offline catch-up, camp and training, loot with 6 rarities, the Stream pack reveal, Card toasts, Turbo's gear, the first 12 biomes plus endless Strata, saves with export/import, wake lock, offline install. Next: Codex, Modules, Workshop.
