# CLAUDE.md

Nathan Hong's portfolio, served by GitHub Pages from `main` at https://snoopryees.github.io/. Static files only: no build step, no package manager, no framework. `main` is live, so work on a branch.

## The idea

The first screen is Nathan's bedroom as a theme park for a 6 cm hooded toy, and every project is an attraction built from his things. The rest of the page is a quilt: each project is sewn from its own cloth, with its own sticker logo. Employers told him an earlier version looked generated, so judge a change by whether it could be pasted into someone else's site. If it could, it is wrong here.

Avoid: small labels above headings, numbered sections, pills, gradients, glows, glass, rows of identical cards, coloured side bars, highlighted words, slogans, emoji, em dashes in copy.

## Commands

```
python -m http.server            # preview from the repo root (modules need a server)
node --test room/walk.test.mjs   # movement, and that every sign can be reached on foot
```

## The page

- `index.html`: all the content, readable with JavaScript off. Every project is a `.lot[data-place]` holding a care label (`.facts.label`: role, dates, tools, links), what he did, and something to try.
- `tokens.css` holds every colour, font, size and easing. `base.css` has shared elements (`.button`, `.label`, `.patch`). `style.css` has the quilt.
- `site.js`: small extras (clips, seams, dialogs, the motion switch). It loads each toy when its container comes near, and `room/index.js` for the first screen.
- `toys/`: one small demo per project. Two rules: they show real behaviour (`receipt.js` replays what the model really returned; `race.js` follows the app's fallback rules), and anything made up says so on screen. `scan.js` checks this page only and must stay labelled as not the studio's tool.
- `cloth/`: seamless fabric tiles drawn by `weave.py`, plus the stitch and needle.
- `logos/`: sticker logos drawn by `type/logos.py`, which also writes `standees.json` for the room.
- `type/`: Minoru, the headline font, drawn by `minoru.py`. M PLUS Rounded is for reading and is subset, so a new character may need adding.
- `play/abalone/engine.js` is the rules and evaluation used by the Abalone toy and the room. `play/recoil-ascent/app.js` is TeaVM output: don't edit it. `play/dungeon-crawler/` runs the original Python on Pyodide through `webport.py`.
- `COMP4537/` is coursework, not linked from the page. Leave it alone.

## The room

`room/README.md` explains how it works. What bites:

- **Moving anything solid** changes the mesh, so three things go stale: the baked light (`room/bake/`, two commands at the top of `bake.py`), the still pictures and the walking tests. The page falls back to simpler light if the bake no longer fits.
- **The stills** (`still.webp`, `still-1600.webp`, `still-tall.webp`) are the first screen, and the live room fades in exactly on top. Their cameras are `TITLES` in `room/index.js`, and must match `object-position` on `.still` in `style.css`.
- Nothing may exist only in the room. The cards there are copied from `index.html` (`[data-card]`, `.label`).
- The room never captures scrolling, loads after the page, stays silent until asked, and Escape always leaves.

## Content rules

- The two Dirk Interactive bullets and that job's facts are agreed wording. Don't rephrase, extend or explain them.
- HIIPS360: use only the screens already in `assets/projects/`. Protocol sheet content isn't public.
- Pantry Pilot: show only generated receipts, and say they are generated.
- Shortline's repository is private.
- The room and all lettering are original. No brands, no other companies' characters, no photos of people, and nothing that identifies his address or school papers.
- Check any number against the project's repo or paper before adding it.

## Conventions

- Text contrast is at least 4.5:1, including on the lightest and darkest threads of a cloth. Loud cloths put their text on a `.patch`.
- Movement sits inside `prefers-reduced-motion: no-preference` or `html[data-motion="on"]` (the footer switch). Nathan's own PC asks for reduced motion.
- Images carry `width` and `height`; videos have `preload="none"`, a poster and a pause button.
- Pages caches files for 10 minutes. After changing a stylesheet or script, bump its `?v=` in `index.html`.
- Commit in small steps. No `Co-Authored-By` trailer.
