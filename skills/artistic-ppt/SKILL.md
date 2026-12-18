---
name: artistic-ppt
description: Universal v3.2 artistic presentation compiler skill (100% offline Web Cinema HTML + True Native-Editable 5-Layer Morph PPTX with native Excel charts, movable divider shapes, OMML formulas, competition evidence figures & strict data provenance gate, 2,490 bundled Lucide icons, 12 bespoke styles & 18 negative-space artworks).
---

# Artistic-PPT Portable Agent Skill (v3.2 Master Edition)

> `<repo>` = repo root (the dir with `bin/` and `package.json`); run `npm ci && npm run build` there once. Full compilation needs local Chrome/Edge (or set `CHROME_PATH`). Optional capabilities: `ffmpeg` (auto-extracts `.mp4` video cover if `figure.poster` is omitted), `ppt-master` + Python (`ingest` / `narrate` / `check-pptx` / `export-video`), and Windows PowerPoint COM (`export-video`). The CLI tolerates ```json fences / surrounding prose and auto-fills missing `slides[].id`.

1. **Style Selection (`style_id` & `theme_override`)**: Choose from 12 1-to-1 bespoke styles (`apple-keynote-dark`, `aurora-glass-light`, `linear-precision`, `editorial-vogue`, `swiss-grid-modern`, `oriental-ink-zen`, `config-neo-brutal`, `executive-consulting`, `nature-academic`, `stage-cyber-spotlight`, `warm-humanist`, `bauhaus-industrial`). Run `preview-styles --all` to render a visual comparison gallery. To test an external palette & font pairing (e.g. from UI UX Pro Max), pass `meta.theme_override` or `--theme <theme.json>`.
2. **Playbook & Competition Evidence (`innovation-competition` & `evidence-figure`)**:
   - For Challenge Cup / innovation competitions, set `meta.playbook_id: "innovation-competition"` (auto-enables `strict_data: true` and enforces the competition narrative beats + low text density).
   - Use `archetype: "evidence-figure"` with `figure` to embed external assets natively without re-rendering: KeyShot renders & `.mp4` turntable/exploded videos, Datawrapper `.svg` charts (dual-embedded with `asvg:svgBlip` + 2x PNG fallback so PowerPoint can convert to shapes & recolor/edit text), and Flourish `.gif` / `.mp4` animations.
   - Annotate numbers with `data_source` and `data_status` (`measured` / `cited` / `estimated` / `to-verify`); placeholder numbers or missing sources fail the data gate in strict mode.
3. **Typography, Icons & Restraint Rules**:
   - Do NOT insert ASCII spaces between Chinese characters and `**bold**` markers (write `重建**可触摸的骨相**`).
   - Alternate multiple `art://` visuals across slides within a deck; a single `media.src` MUST NOT be used 3+ times in one deck (enforced by linter `REPEATED_MEDIA_ASSET`).
   - Use `lucide/<slug>` for 2,490 bundled uniform-stroke icons (search via `list-assets --icons <keyword>`), in addition to built-in 32 core icons and external `ppt-master` icon packs.
   - In `chart-spotlight`, `chart.series` must plot every core metric series named in `title` / `callout` (e.g. PV, EV, AC must all be included; enforced by `CHART_SERIES_MISMATCH`), and engineering units/arithmetic must be self-consistent.
   - Use `vertical_title: true` on `oriental-ink-zen` covers for classical vertical scroll layout with vermilion seal.
4. **Compile, Audit & Post-Check**:
   - Author JSON conforming to `references/ir-quick-reference.md` and `schemas/slide-ir.schema.json`.
   - Run `node <repo>/bin/artistic-ppt.mjs compile <deck.ir.json> --out-dir <dir> --name <name>` (use `audit-numbers` for a manual number verification checklist).
   - Verify `collisionsRemaining: 0` & `overflowsRemaining: 0`, inspect `<name>.contact-sheet.png`, and optionally run `polish-pptx <name>.pptx --ir <deck.ir.json> --fix-fonts` and `check-pptx` before delivering.
