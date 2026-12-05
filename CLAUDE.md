# CLAUDE.md

Nathan Hong's portfolio, served by GitHub Pages at https://snoopryees.github.io/. Static files only: no build step, no package manager, no framework.

## Layout

- `index.html` + `style.css`: the portfolio, a single page. `index.html` links `tokens.css` (every colour, font, spacing step, type size, radius, duration and easing as a `:root` custom property) and `base.css` (shared element defaults) before `style.css`. No colour or `font-family` literal goes past `tokens.css`; spacing uses the `--space-*` steps. The Hallmark stamp at the top of `style.css` records the design decisions and any waivers. Every section is a full-width band whose inner `.container` (12 columns, capped at `--container`) holds the content. Order: the ink hero, Play in your browser (ink, straight on from the hero across one hairline), Experience (its lead is the "most recently" summary), Industry project, Recent projects, Skills beside Education, Contact (ink). Recent projects is a feature stack: each `.stack` holds a sticky `.stack-pane` (name, team, dates, tags, links) beside `.stack-captures`, its screenshots with the bullet each one proves; neighbouring stacks swap side and ratio. The two earlier projects are the two playable games, so their class notes sit in a `<details class="notes">` in each game tile. The small inline script at the bottom of `index.html` handles the looping clips (`video[data-inview]` inside a `[data-loop]` box: they play only while on screen, start held under reduced motion, and each has a `.clip-toggle` Pause/Play button), the Pantry Pilot talk's play overlay and the copy-email button. Every piece of content must stay visible when JS is off.
- `hero.js`: turns the whole first screen into an arena. It draws the terminal field (a canvas across the hero) and runs "Dodge the lasers", a small ASCII bullet-hell game, over all of it on the same 10x17 character grid. The "calm" areas (the nav links, the name, the statement, the buttons, the HUD and the overlay) are measured from the DOM: the field fades out around them, and the idle demo neither draws inside them nor walks into them. Pressing Play adds `.is-playing` to the hero, which dims the text and lets the arena take pointer input. The HUD sits top right and the Play overlay bottom right; under 60rem the text moves to the top and both sit along the arena's foot. The demo and the field share one Pause/Animate button, stop off screen, and under reduced motion show a held frame of play. Keys only reach the game while the arena has focus, and losing focus, hiding the tab or scrolling away pauses it. The best time lives in `localStorage` (`dodge-best`). Bump its `?v=` with the stylesheets.
- `assets/projects/`: project screenshots and clips shown in the cards. Always give images `width`/`height` so the layout doesn't shift while they load. `recoil-ascent.{webm,mp4}` (11.5s, the canvas cropped from Nathan's own recording) and `abalone.{webm,mp4}` (30s of the live demo playing AI vs AI at 2s a move) are muted loops with `-poster.webp` stills; keep loops small (WebM first, then MP4) and give each a pause. `pantry-pilot.mp4` is the team's full 3-minute talk (18 MB, captions burned in), so it keeps `preload="none"` and loads only when someone presses play.
- `play/<game>/`: self-contained, browser-playable builds of older projects. Each page copies the site tokens into its own inline `:root`, so a palette change has to be repeated in `play/*/index.html`.
  - `play/recoil-ascent/`: Java/LibGDX game compiled to JS with TeaVM. `app.js` is generated output, so don't hand-edit it.
  - `play/dungeon-crawler/`: the Python game running on Pyodide; `webport.py` adapts the terminal I/O for the browser.
- `COMP4537/`: BCIT coursework (labs, hackathon). It isn't linked from the portfolio; leave it alone unless asked.

## Conventions

- Motion: ease-out (`--ease-out`) for entrances, no bounce, exits shorter than entrances, everything inside `prefers-reduced-motion: no-preference`. One hero settle; the sticky project panes are the page's one scroll pattern, so nothing fades in on scroll.
- The accent (`--color-accent`, sakura pink) is for fills and highlights only; it is too faint on cream for text or small marks. Use `--color-accent-ink` (deep rose) for links, bullets and small accent marks. On the ink bands (the hero, `#play`, `#contact`, the footer) the sakura accent is legible and carries links and the focus ring.
- Check that new text/background pairs reach 4.5:1 contrast.

## Cache busting

GitHub Pages serves files with `max-age=600`, so after changing `style.css`, `tokens.css` or `base.css` bump the `?v=` number on all three stylesheet `<link>`s in `index.html`, or returning visitors can get the new HTML with the old stylesheet for up to 10 minutes.

## Preview

Open `index.html` directly, or run `python -m http.server` from the repo root (the game pages need a server to load their assets).

## Commits

Don't add a `Co-Authored-By` trailer to commit messages.
