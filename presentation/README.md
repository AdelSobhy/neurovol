# NeuroVol presentation

- `NeuroVol_Presentation.pptx`: 15-slide deck with speaker notes (idea, related work, what we built, demo video plan, evaluation plan).
- `assets/`: real NeuroVol screenshots used in the slides.
- `build/build_deck.js`: generates the deck with pptxgenjs (`npm install` then `node build_deck.js` inside `build/`).
- `build/capture.js`: re-captures the screenshots from the running dev server with headless Chrome (puppeteer-core).

The committed `.pptx` is the final version. Rebuilding without the optional `apply_theme.js` helper keeps the layout but uses Office's default theme colors for scheme-colored elements.
