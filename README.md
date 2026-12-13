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

## Deploy to GitHub Pages

1. Create a GitHub repository.
2. Push everything in this folder to the repo root (or into a `docs/` folder).
3. **Settings → Pages**: Source = "Deploy from a branch", Branch = `main`, folder = `/ (root)` (or `/docs`).
4. Your site is live at `https://<username>.github.io/<repo>/`.

All paths are relative (`features.html`, `app/index.html`, `downloads/...`), so the site works at a domain root **and** under a project subpath. No build step, no npm, no server code.

> The two EXEs total ~150 MB — GitHub Pages allows 100 MB per file and 1 GB per site (soft limits), so they fit. If you update the app often, you can instead host the EXEs as **GitHub Releases** and just change the `href`s in `download.html` / footers.

## Regenerating the screenshots

The shots in `assets/shots/` are real editor captures (demo project, Text/Effects/Transitions panels). To retake them after an app update, load `app/index.html` in Chrome, run the demo, open each panel, and screenshot at 1600×900 — drop the PNGs over the existing files with the same names.

## Local preview

Open `index.html` in a browser (double-click works), or serve the folder with any static server, e.g. `npx serve .`.
