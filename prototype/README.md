# Sambhal: clickable prototype (local copy)

A copy of the clickable prototype, saved from https://claude.ai/artifact/27AyikLhF2GMDZku96NCTp on 6 Dec 2026. It needs no Claude account and works offline.

It links 22 English, light-theme screens (still images from Google Stitch) into the three key flows: Add a bill, Claim a warranty, Invite family.

On 13 Dec 2026 the Item Detail and Saved - LG images were replaced with renders from the corrected code (723 days left), and the Saved - LG image comes from Stitch's own code (same size as before, so its tap areas are unchanged).

## Open it

Run a small web server from the project root, then open http://localhost:8765:

```bash
python3 -m http.server 8765 --directory prototype
```

Opening `index.html` straight from Finder also works in most browsers. If the screens don't show, use the server.

In Claude Code, the `prototype` entry in `.claude/launch.json` starts the same server.

## Use it

- Pick a flow, then tap the yellow spot on the phone to go to the next step.
- **Show all tap areas** marks every link on a screen.
- Jump to a screen by adding its id to the address, e.g. `http://localhost:8765/#items` or `#claim1`.
- Screen ids, their tap areas and the flows are in the `S` and `F` objects in `index.html`. Each tap area is `[x1, y1, x2, y2, target]` in image pixels.

## Files

- `index.html`: the whole prototype (HTML, CSS and JavaScript in one file). It loads the Inter font from Google Fonts and falls back to the system font offline.
- `img/<screen id>.jpg`: one image per screen.

## Keep it in sync

This is a snapshot. If a screen changes in Stitch, re-save its image in `Designs/`, copy it here as `img/<screen id>.jpg` (JPEG), and adjust that screen's `w`, `h` and tap areas in `index.html` if its size or layout changed. Update the online prototype too, or note that the two differ.

For building screens, use `Designs/` (how each screen looks in English, Hindi and Dark) and `docs/06_DESIGN_DOC.md` (tokens). This prototype only shows the flows.
