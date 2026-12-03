# Am I Still Me?

A haunted mirror that replaces your face piece by piece, then makes you face the Ship of Theseus paradox.

Built for **Kiroween 2026** (Costume Contest) with [Kiro](https://kiro.dev).

## Live

https://kimne0309-hue.github.io/am-i-still-me/

## Features

- Offer a photo (upload or drag-and-drop) or look into the mirror with your webcam.
- Frame it with pan and zoom, then pick 4×4, 6×6 or 8×8 pieces.
- Pieces flip one by one into ghost pieces, using five ghost effects. Replace them by hand or let auto mode speed up like a heartbeat.
- Two questions: "Are you still you?" and "Which one is you?". The second ship is rebuilt from the original pieces.
- 8 endings.
- A downloadable 1080×1350 Certificate of Identity.
- "Restore me" flips every piece back. "Begin again" starts over.
- Sound is synthesized in code with Web Audio (no audio files). It has a mute toggle and the M key.
- Keyboard shortcuts: R replace, A auto, M mute, Escape leave.
- Reduced-motion support.
- `?seed=` makes a run reproducible.

## Run locally

Node 24 is what CI uses (`.github/workflows/deploy.yml`). Node 20+ should work.

```bash
npm install
npm run dev
```

- `npm run ship` runs lint, the unit and property tests, and the build.
- `npm run test:e2e` runs the Playwright tests. The first time, run `npx playwright install chromium webkit`.
- For test or demo runs, open the app with `?test=1&seed=42&speed=4&sound=0`. It loads a test portrait drawn in code (no upload needed), fixes the seed, runs 4× faster and mutes sound.

## How I used Kiro

- **Spec** in `.kiro/specs/am-i-still-me/`: requirements, design and tasks. 18 requirements, 79 acceptance criteria, 42 tasks (plus 2 stretch tasks).
- **Steering** in `.kiro/steering/`, six docs:
  - `product.md`: the pitch, the ritual and the tone of voice.
  - `tech.md`: stack, hard constraints, performance budget and browser quirks.
  - `structure.md`: folder layout and naming.
  - `design-system.md`: colors, type, spacing, layers and components.
  - `motion.md`: springs, easings, transitions and the reduced-motion mapping.
  - `qa.md`: the correctness properties (P1–P15) and the end-to-end test plan.
- **Agent hook** "Ship check" in `.kiro/hooks/ship-check.json`. It runs `npm run ship` after each task (trigger `PostTaskExec`).
- **Property-based tests** with [fast-check](https://fast-check.dev), P1–P15 from `qa.md`, in `tests/core` and `tests/motion`. The full Vitest run has 30 test files and 258 tests. Examples: springs settle exactly on target, grid pieces tile the image with no gaps, the reassembly map is valid, and ghost effects preserve dark pixels.
- **Playwright e2e** in `tests/e2e`: 14 spec files, with console and network guards (zero outside requests). One test (E4a) is marked `test.fixme` because it is flaky on low-memory machines in the full suite.

## Privacy

Your photo is processed only in your browser. It never leaves your device and is never uploaded, stored or logged. There is no backend and no analytics, and the app makes zero network requests after the first load. The only thing saved is your mute choice, in `localStorage` under the key `asm.muted`.

## Credits

- Demo portrait: Edgar Degas, *Self-Portrait*, The Metropolitan Museum of Art, Open Access (public domain).
- App icon made with ChatGPT image generation.
- Fonts: Cormorant Garamond and Inter via [Fontsource](https://fontsource.org) (SIL Open Font License).

## License

MIT. See [LICENSE](LICENSE).
