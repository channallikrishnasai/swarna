# SWARNA homepage prototype

Design prototypes only. Not wired to the app in `frontend/` or `backend/`.

- `flat-html/index.html`: flat HTML version of the homepage, all sections from the brief. Values are demo data labelled DEMO.
- `three-scroll/`: three.js scroll experience. Passport, scale, chain and trust network, driven by `window.__setProgress(p)` or scroll.
  - `vendor/` expects `three.module.js` (r160+). It is not committed; copy it from `node_modules/three/build/`.
  - `tools/capture.py` renders the scroll to MP4 with Playwright + ffmpeg. Run it from anywhere; output goes to `design/homepage-prototype/render/`.

Open either page through a local static server, for example `python3 -m http.server` in the folder, so ES modules load.
