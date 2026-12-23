# CLAUDE.md

Nathan Hong's portfolio, served by GitHub Pages from `main` at https://snoopryees.github.io/. Static files only: no build step, no package manager, no framework. `main` is live, so work on a branch.

## The idea

The first screen is Nathan's bedroom as a theme park for a 6 cm hooded toy, and every project is an attraction built from his things. The rest of the page is a quilt: each project is sewn from its own cloth, with its own sticker logo. Lime is his colour: his name, the toy's cloak and the contact heading. The introduction is bone-coloured felt. Employers told him an earlier version looked generated, so judge a change by whether it could be pasted into someone else's site. If it could, it is wrong here.

Avoid: small labels above headings, numbered sections, pills, gradients, glows, glass, rows of identical cards, coloured side bars, highlighted words, slogans, emoji, em dashes in copy.

## Commands

```
python -m http.server            # preview from the repo root (modules need a server)
node --test "room/*.test.mjs"    # movement, the camera, every sign reachable on foot, sharpness
```

## The page

- `index.html`: all the content, readable with JavaScript off. Every project is a `.lot[data-place]` holding a care label (`.facts.label`: role, dates, tools, links), what he did, and something to try.
- `tokens.css` holds every colour, font, size and easing. `base.css` has shared elements (`.button`, `.label`, `.patch`). `style.css` has the quilt.
- `site.js`: small extras (the bar, clips, seams, dialogs, the motion switch). It loads each toy when its container comes near, and `room/index.js` for the first screen.
- The bar follows the page. `site.js` turns its Projects link into a button that lets down a copy of the introduction's stickers (`.flap > .sheet`), so change stickers in `index.html` only.
- Only a clicked link glides. Don't put `scroll-behavior` in a stylesheet: wheels and middle clicks are the browser's.
- `toys/`: one small demo per project. Two rules: they show real behaviour (`receipt.js` replays what the model really returned; `race.js` follows the app's fallback rules), and anything made up says so on screen. `scan.js` checks this page only and must stay labelled as not the studio's tool.
- `cloth/`: seamless fabric tiles drawn by `weave.py`, plus the stitch and needle.
- `logos/`: sticker logos drawn by `type/logos.py`, which also writes `standees.json` for the room.
- `type/`: Minoru, the headline font, drawn by `minoru.py`. The stitched version's colours are inside the font. Don't recolour it with `@font-palette-values`: Chrome's tab crashes after about a dozen refreshes. M PLUS Rounded is for reading and is subset, so a new character may need adding.
- `play/abalone/engine.js` is the rules and evaluation used by the Abalone toy and the room. `play/recoil-ascent/app.js` is TeaVM output: don't edit it. `play/dungeon-crawler/` runs the original Python on Pyodide through `webport.py`.
- `COMP4537/` is coursework, not linked from the page. Leave it alone.

## The room

`room/README.md` explains how it works. What bites:

- **Changing how anything looks** makes the first screen's pictures stale, and the difference shows as a flash when the live room takes over: run `node room/render/stills.mjs` (seconds). After moving anything solid, run the walking tests too. The picture behind the contact section is path traced (two commands at the top of `room/render/shoot.py`, minutes) and only needs redoing if it would show there.
- **The stills** (`still.webp`, `still-1600.webp`, `still-tall.webp`) use `TITLES`, `MOMENT` and `DUSK` from `room/index.js`. `TITLES` must match `object-position` on `.still` in `style.css`. The room opens at dusk with every sign on; pressing Play puts them out.
- **The camera** stays inside `EDGE.lens` in `bedroom.js`. If you move a wall, move that too, or the camera ends up outside looking in.
- **Slow computers**: `pace.js` gives up sharpness before smoothness. With no graphics card, `slow.js` says where the browser's switch is before the room opens. Its addresses and labels were checked in December 2026 (Brave's only against forum posts) and browsers move them, so check again before editing.
- **The cloak** is lime and takes a place's colours while you are there (`DYES` in `hero.js`). Lime turns olive under the violet light, so the name and the cloak have some light of their own (`wire()` in `build.js`, and `name` and `nap` in `shoot.py`).
- Nothing may exist only in the room. The cards there are copied from `index.html` (`[data-card]`, `.label`).
- The room never captures scrolling, loads after the page and stays silent until asked. While you play it holds the mouse: Alt or Escape frees the cursor, and Escape with a free cursor leaves.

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
