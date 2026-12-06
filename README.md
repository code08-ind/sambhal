# Sambhal

An India-first app for bills, warranties and home admin (renewals, reminders, warranty claims), in English and Hindi. Android first, then iOS and a web dashboard.

App development has not started yet. This repository holds the product docs and designs; the code will follow the layout in `docs/05_TECH_STACK.md`.

## Where things are

| Folder | What it holds |
| --- | --- |
| `docs/` | PRD, database, API, system design, tech stack, design doc, `Progress.md` (status and delivery plan), `Project Notes.md` |
| `Designs/` | Screenshots of every screen: one folder per screen with `English.png`, `Hindi.png`, `Dark.png` (read its README) |
| `Design Code/` | HTML/Tailwind exported from Google Stitch, one folder per screen, plus the design system notes |
| `prototype/` | Clickable prototype of the three key flows (read its README) |

## Start here

1. `docs/Progress.md`: current status and the build, develop, test and deploy phases.
2. `docs/01_PRD.md`: what the app does and why.
3. `docs/06_DESIGN_DOC.md`: design tokens and rules.

Open the prototype:

```bash
python3 -m http.server 8765 --directory prototype
```

Then go to http://localhost:8765.
