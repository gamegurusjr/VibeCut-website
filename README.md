# VibeCut Website

A static multi-page website for VibeCut — plus the web app itself. Everything lives in this one folder, so you can upload the whole thing as-is.

## Structure

| Path | What it is |
|------|-----------|
| `index.html` | Home — hero, animated stats, feature cards, screenshot showcase with tabs, 3-step guide, CTA |
| `features.html` | Feature deep-dive with alternating screenshot rows + full feature grid |
| `download.html` | Download page — installer, portable exe, web app, install steps, requirements |
| `faq.html` | FAQ accordion |
| `style.css` | Shared design system (light, flat, one accent color, system-spaced type scale) |
| `script.js` | Mobile nav, scroll reveals, animated counters, showcase tabs, FAQ |
| `assets/shots/` | Real screenshots of the editor (1600×900) |
| `downloads/` | `VibeCut-Setup-1.0.0.exe` (78 MB) and `VibeCut-Portable-1.0.0.exe` (71 MB) |
| `app/` | The full VibeCut web editor — the site's "Try it in your browser" button points here |
| `.nojekyll` | Disables Jekyll processing on GitHub Pages |

## Regenerating the screenshots

The shots in `assets/shots/` are real editor captures (demo project, Text/Effects/Transitions panels). To retake them after an app update, load `app/index.html` in Chrome, run the demo, open each panel, and screenshot at 1600×900 — drop the PNGs over the existing files with the same names.

## Local preview

Open `index.html` in a browser (double-click works), or serve the folder with any static server, e.g. `npx serve .`.
