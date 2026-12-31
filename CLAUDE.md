# Solidus — notes for Claude

Lithuanian Discord bot (`Bot/solidus`) + website and control panel (Vite + React, `src/`).
The user writes in Lithuanian or English; answer in the language of their message.

## Learn from corrections (mandatory)

When the user corrects you, says something is wrong, or has to repeat a request:

1. Fix it.
2. In the same turn, add a one-line lesson to **Lessons** below: what went wrong and the rule
   that prevents it. Generalise the rule so it covers the whole class of mistake, not only this case.
3. Before starting any task, read the lessons and follow them.

Never let the same mistake happen twice.

## Progress tracker (mandatory)

`progress.json` (repo root) is the user's done / to-do list. It is shown live in the
"Solidus progresas" pane (the `solidus-progress` mod, command `/progress`) and at
http://localhost:5173/progress.html. At the end of every task that changes the bot, panel or site,
spawn the Haiku agent `solidus-progress:progress-keeper` (fallback when the mod isn't loaded:
`general-purpose` with `model: "haiku"` and the rules from the mod's `agents/progress-keeper.md`).
Give it the exact list of finished changes and new open items. Don't edit `progress.json` yourself.

## Lessons

### Honesty and verification
- Never say "fixed" for a bug you could not reproduce. Say what you changed, that you could not
  see the bug yourself, and ask the user to confirm. (Wave flicker was reported fixed twice and wasn't.)
- Screenshots in the browser pane can catch CSS animations at frame 0. Before calling something
  broken or fixed, measure with JS (`getBoundingClientRect`, `getAnimations()`) instead of trusting one screenshot.
- When given a reference mockup, never say "matches" after a glance. Compare element by element
  (size, position, cropping, edges, fades, what is cut off at the screen edge) and measure with
  `getBoundingClientRect`. (Said the hero matched; the wave was too small, hard-cut on the left,
  and its tip was off-screen.)
- Decorative images/video must never show a hard cropped edge: use `object-fit: contain`, fade the
  edge with a mask, and keep important ends (like the wave's tip) inside the viewport.
  Same for section backgrounds: no flat full-width colour bands; use a glow/gradient that fades
  into the page (`radial-gradient(... transparent)`).
- Warn before showing a rough intermediate result, and say how far it is from done.
  (The first 3D blockout was shown with no warning and looked like a joke.)

### Token / usage budget
- The user pays for usage: keep each request cheap. Prefer one JS measurement over screenshots;
  take at most one screenshot per change, and only when the look itself is the question.
- Don't re-verify the same thing in many viewport sizes unless the change touches the layout there.
- Use `Edit` for small changes instead of rewriting whole files; don't read big files just to skim.
- In a very long session, suggest starting a new one: the whole history is resent with every message.

### Asking and tools
- When the user names one of their projects as the reference, search the whole disk for every copy, use the
  newest one, and compare the result with it side by side before calling it done. (The giveaway followed an
  outdated `makenbot`; the right one is `Documents/Discordbots/makenbot`.)
- When the user names a skill, tool or library you don't have, don't answer "no" from memory:
  ask for the link or search for it first, then use it.
- "Where is X?" about a planned but missing feature means "build X": do it, don't just explain
  why it isn't there and ask. (Discovery page: explained and asked, user had to repeat.)
- A new flow must be reachable from the page its menu item opens, and must be tested with the settings real
  servers already have, not only the defaults. (Ticket setup sat on a sub-page and was skipped when a
  category was already saved; the user thought it was never built.)
- Build exactly the rule the user described. Don't add a limit of your own ("only once", "only if…");
  if one seems wise, suggest it and wait. (Auto-join on login was limited to once per user; the user
  left, logged in again and wasn't added.)
- For big, slow approaches (multi-hour pipelines), state realistically what the result will look like
  before investing hours, and offer the cheaper alternative.

### Content
- No mock, lorem ipsum, placeholder or invented content: no fake stats, fake pricing ("nemokama"),
  fake reviews. Use only what the bot really does (check `Bot/solidus/src`). Missing facts → ask.
- The updates page (`src/data/updates.ts`) lists only bot and panel changes, not website changes.

### Design
- Redesigns keep the site's signature elements unless told otherwise: the eclipse CTA
  (`aura-blue-purple`), the wave in the hero (`subtle-wave` video), the mascot, the grouped footer.
- Don't add behaviour nobody asked for (e.g. scroll-driven hero effects). The user liked the idle
  animation, not the scroll effects.
- Keep motion subtle: eye tracking moved too much at ±3.5% of image width; ±1.6% is right.
- Panel server cards: compact horizontal rectangles (icon · name · button), not tall cards.
- On phones, feature tabs are icon-only so all six fit in one row.
- Designer's composition rules (Netimera), apply to every page:
  - One clear focal point. A huge headline and a bright mascot must not compete:
    shrink the headline (hero ~84px max, Exo 2 700) and let the mascot lead.
  - Everything aligns to one left edge: logo, kicker, headline, text and buttons share the
    container `max-width: 1440px; padding-inline: clamp(16px, 4vw, 48px)` (same as the header).
  - One button shape: 12px rounded rectangle everywhere (never mix pills and square corners).
  - Two fonts only: `--font-display` (Exo 2) for the logo and headings, `--font-sans` (Inter)
    for everything else: nav, buttons, labels, body. Never use Anta or Open Sans on the public site.
  - Supporting elements stay quiet (e.g. the command strip is dark with muted text, not a bright
    gradient). Only one thing per screen may shout.
- Placeholders like "[X] serverių" become real data (`useUptime()` → `report.guilds`) or are hidden.
  Lithuanian counts need the right noun form (1 serveris, 2 serveriai, 10 serverių).

### Code
- Every bot message is Components V2, never an embed or bare text: build it with `Bot/solidus/src/utils/v2.js`.
- Don't put `mix-blend-mode` or `will-change` on an animated GIF or video next to other animated
  layers: it flickers. Use video (not GIF) and put a black-background video on a page background of
  the same black (`#010103`).
- CSS grid with a `::before` counter: give the text children an explicit `grid-column: 2`,
  or they fall into the narrow number column. (Happened on both the docs and help pages.)
- A grid/flex item that contains a horizontally scrolling row needs `min-width: 0`, or the row
  stretches the item (and the page) past the screen on phones. Check `scrollWidth === clientWidth`.
- Don't centre an element with `translate` if a CSS animation on it also animates `translate`:
  the animation overrides it. Use `margin` or `left`.
- After replacing `robot.png`, run `python scripts/build-images.py` to regenerate the WebP files.
