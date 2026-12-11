<div align="center">
  <img src="docs/hero.jpg" alt="PolarPDF — A Traction Product" width="100%" />

  # PolarPDF

  <p>
    <img src="https://img.shields.io/badge/Python-3.11+-3776AB?style=flat&logo=python&logoColor=white" alt="Python" />
    <img src="https://img.shields.io/badge/FastAPI-0.110+-009688?style=flat&logo=fastapi&logoColor=white" alt="FastAPI" />
    <img src="https://img.shields.io/badge/PyMuPDF-1.24+-2D3748?style=flat&logo=python&logoColor=white" alt="PyMuPDF" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat&logo=react&logoColor=black" alt="React" />
    <img src="https://img.shields.io/badge/TypeScript-6-3178C6?style=flat&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-8-646CFF?style=flat&logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Storage-IndexedDB-orange?style=flat&logo=html5&logoColor=white" alt="IndexedDB" />
    <img src="https://img.shields.io/badge/License-Apache_2.0-blue.svg?style=flat" alt="License" />
  </p>
</div>

---

> **PolarPDF** is a deterministic, offline-first **PDF question-bank extractor** and study studio. A FastAPI + **PyMuPDF** backend turns table-formatted exam PDFs into structured questions, options, answer keys, units and diagrams (no AI, no API tokens). A small React 19 PWA stores everything in the browser (IndexedDB), lets you quiz yourself, edit inline, search across banks, and copy questions plus a rendered image card straight into ChatGPT or Claude.

## Features

| Module | What it does |
|--------|---------------|
| **Deterministic extraction** | the row and column grid is rebuilt from the ruled lines actually drawn on each page (so a missing border, a missing rule between two rows, or options set side by side in one cell cannot make a column vanish or a question leak into the next); question type, marks, options, answer and unit are read from the row. Exponents and subscripts are recovered from the PDF's raised/lowered text and stored as `n^{2}` / `log_{b}`, then drawn as real superscripts and subscripts. Diagrams are cropped into the question whose row contains them. PDFs are parsed in memory and never written to disk. |
| **Four export formats** | Structured JSON, flat JSON, Markdown and CSV. Previews are capped for speed; Copy and Download always carry the full text. |
| **Offline PWA** | Banks live in IndexedDB; the service worker is network-first with a cache fallback, so the app opens offline after one visit. |
| **Quiz and answer shield** | Click an option for green/red feedback (attempts are stored per bank); answers are hidden until revealed per card or globally. |
| **Inline editing** | `Ctrl+E`, then edit stems, options or answers in place. Counts recompute and the change is saved immediately. |
| **Copy for AI** | Select cards, pick a prompt preset, and copy text plus a high-DPI PNG card (diagrams included) in one clipboard write. |
| **Search and shortcuts** | `Ctrl+K` searches every bank; `Ctrl+B` sidebar; `Ctrl+A` select visible; `Shift+Arrows` range-select; `Ctrl+C` copy for AI (only when no text is highlighted). |
| **Responsive** | Sidebar becomes a slide-over drawer under 768px; 44px touch targets on touch devices; tested from 320px to 1920px. The original design is unchanged: Polar, Forest and Parchment themes (light and dark), Inter / Outfit fonts (self-hosted, so they work offline), and the Appearance panel with sidebar style (inset / sidebar / floating) and layout mode (expanded / icon rail / hidden). |

## Quick start

Needs Node 20+ and Python 3.11+.

```bash
git clone https://github.com/ahmadsurti/PolarPDF-FastAPI-PyMuPDF-Based-PDF-Question-Bank-Extractor.git
cd PolarPDF-FastAPI-PyMuPDF-Based-PDF-Question-Bank-Extractor
npm install
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt     # Windows; on Linux/macOS: .venv/bin/pip
```

**Development**, two processes:

```bash
python server/server.py     # API on :5000  (use .venv/Scripts/python on Windows)
npm run dev                 # Vite on :5173, /api is proxied to :5000
```

**Production**, one process:

```bash
npm run build
python server/server.py     # serves dist/ and /api on :5000
```

Other scripts: `npm run lint` (oxlint), `npm test` (extractor and HTTP tests; needs `pip install httpx`).

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | `5000` | Port for `server/server.py` (Render sets `10000`). |

## Project structure

```
api/index.py            Vercel entrypoint (re-exports the FastAPI app)
server/extractor.py     PyMuPDF extraction: parse_pdf(bytes, name) -> dict
server/server.py        /api/health, /api/extract, SPA static fallback
server/test_extractor.py  builds a ruled-table PDF, checks parsing and HTTP errors
src/store.ts            single Zustand store: projects, selection, quiz, dialogs
src/format.ts           filtering, search, Markdown/CSV export, AI prompt presets
src/clipboard.ts        canvas card renderer and multi-type clipboard write
src/Stream.tsx          virtualised-by-batch card stream and question card
src/Toolbar.tsx         tabs, filters, search box, code/export view
src/Sidebar.tsx  Dialogs.tsx  SelectionBar.tsx  App.tsx  ui.tsx  hooks.ts  db.ts  types.ts
src/styles.css          the only stylesheet (tokens, themes, layout, responsive)
src/seed.json           sample banks, loaded on demand
public/sw.js            offline service worker
```

## Deployment

- **Render** (single service): `render.yaml` runs `npm ci && npm run build && pip install -r requirements.txt`, then `python server/server.py`.
- **Vercel**: `vercel.json` builds the Vite app and rewrites `/api/*` to `api/index.py`. Request bodies are capped by Vercel (about 4.5 MB), so use Render for large PDFs.

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `Could not read PDF` (422) | The file is not a valid PDF. Scanned PDFs without a text layer are not supported. |
| `Only PDF files are supported` (400) | Upload a `.pdf` for extraction, or a `.json` export to re-import. |
| `PDF is larger than 50 MB` (413) | Split the PDF. |
| Extracted diagrams missing | Only embedded raster images are captured, not vector drawings. |
| Stale UI after a deploy | The service worker is network-first; reload once. It only registers in production builds. |

## What I learned

1. **Geometry beats LLMs for structured PDFs.** Table rows give question, options, answer and marks directly; matching an image's centre to a row's bounding box attaches diagrams to the right question with no hallucinated options and no token cost.
2. **Per-item subscriptions keep big lists fast.** Each card selects only its own slice of the store, so clicking an option re-renders one card, not the stream. Search is deferred with `useDeferredValue`, and cards mount in batches.
3. **One clipboard write, two payloads.** A `ClipboardItem` with `text/plain` and `image/png` gives vision models the rendered card while text-only tools get the prompt.
4. **Zero-cloud is a feature.** IndexedDB plus a network-first service worker gives offline use and keeps proprietary question banks on the user's machine.
5. **Less code is a design tool.** The rewrite replaced a Tailwind/Radix/router stack with native `<dialog>`, `<select>` and one stylesheet, cutting source from roughly 9,000 lines to under 1,900 while fixing path-traversal, id-collision and offline bugs.

## License

This project is licensed under the Apache License 2.0. See the [LICENSE](LICENSE) file for details.

```
Copyright 2026 Ahmad

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0
```
