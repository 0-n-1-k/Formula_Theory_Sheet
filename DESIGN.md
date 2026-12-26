# DESIGN.md — Formula_Theory_Sheet

## Aesthetic Direction
Engineering datasheet and laboratory instrument UI. Matte dark surfaces, crisp 1px hairline dividers, restrained semantic color accents, and high information density for exam-speed scanning. Every visual element must earn its space; zero decorative clutter.

## Typography
- **Technical UI, badges, codes, exam tags, metadata:** `IBM Plex Mono`
- **Prose, parameters, strategies, derivation steps:** `Inter`
- **Mathematics & chemical equations:** KaTeX (`rawLatex` display blocks + inline `$...$`)
- Preserve tight typographic hierarchy; avoid oversized marketing headings or loose SaaS padding.

## Color & Accent System
- **Base:** Matte dark surfaces with neutral low-glare contrast and 1px hairline borders (no stark `#000`/`#fff` harshness).
- **Course Signals:** Strictly scoped per course via `[data-c="..."]` CSS variables (`--course-signal`, `--course-signal-soft`, `--course-signal-border`) in `src/styles/responsive-drawer.css`.
  - L1-T2 course codes: `EEE105`, `MATH257`, `PHY165`, `CHEM101`, `HUM277`, plus `GEN`.
- **Interactive Surface:** Keep the restrained dot-matrix / electric-field pointer diffusion (`DashboardElectricField`, `dashboard-diffusion.css`, `pointer-glow.css`) flat and matte—never turn it into neon glow rims.

## Layout & Component Invariants
- **CSS Architecture:** Vanilla per-feature stylesheets under `src/styles/`. Do **not** introduce Tailwind utility classes or CSS-in-JS.
- **Topic Ledger:** Flat hairline collapsible accordions (`TopicSectionAccordion`) displaying `1/5`–`5/5` exam frequency badges. Only the first `fm` section opens by default.
- **Card Grid:** Strict 2-column maximum on desktop; single column on mobile.
- **Formula Cards (`FormulaCardView`):** Display KaTeX block, parameters (`bodyText`), usage/strategy (`useText`), and collapsible `steps[]`. Personal notes stay **hidden by default** with a subtle lit LED indicator when populated.
- **Icon-Only Controls:** `#sbBtn`, `#sidebarCloseBtn`, `#totop`, modal close buttons, and PDF fullscreen HUD close buttons must remain strictly **SVG icon-only** (no visible text labels).
- **Tooltips:** Use `data-tip="..."` wired to `GlobalTooltip`. Never use native HTML `title="..."` attributes.
- **Navigation Hygiene:** Keep the mobile course selector **removed** from `#sidebar`.
- **Empty States:** Render clean, matte datasheet placeholders for unpopulated courses/sections (never parser error banners or `NaN%` mastery readouts).
- **Scrollbars:** Unified matte dark hairline scrollbars live in `src/styles/scrollbars.css` (`6px` vertical / `5px` horizontal, transparent track, `2px` radius inset thumb, `--course-signal` active accent, hidden arrows). Keep standard `scrollbar-width`/`scrollbar-color` guarded inside `@supports not selector(::-webkit-scrollbar)` for Chromium 121+ compatibility, never set `scrollbar-gutter: stable` globally on `*`, and only override locally to hide horizontal pill strips (`scrollbar-width: none`).

## Strictly Forbidden (Anti-Slop Rules)
- **Zero emojis** anywhere in UI labels, empty states, tooltips, badges, or code.
- **No neon glow rims**, outer bloom `box-shadow`s, heavy glassmorphism (`backdrop-filter` blur cards), or multi-stop SaaS hero gradients.
- **No generic motivational copy** or filler badges (e.g., "Supercharge your study", "Pro Tip!", celebratory confetti/animations).
- **No unsolicited refactors** to existing L1-T1 HTML corpora (`src/content-*.html`), `card-embeddings.json`, or `src/data/l1t2/*.json` card data.
