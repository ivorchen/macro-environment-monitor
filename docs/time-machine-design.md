# DESIGN.md — Macro Environment Monitor & Time Machine

## 1. Aesthetic Direction
- **Archetype**: **Gallery Monochrome Chrome × Blueprint Architectural Shell** (referencing `ivorchen.github.io`), uniting **Macro Environment Monitor (`/`)** and **Macro Time Machine (`/time-machine`)** from a shared CSS variable and shell layer in `app/globals.css`.
- **Mood**: Crisp, architectural, high-signal, tactile.
- **Visual Reference Notes**: Diagonal-hatched blueprint outer gutters frame a centered `1280px` workspace bounded by `1px dashed` vertical rails; sticky floating full-pill topbar chrome with circular `MM` monogram; concentric rounded mats (`24px` stage -> `16px` cards -> `12px` tiles -> `9999px` pills) separate macro data with `1px` hairlines instead of heavy drop shadows; Cobalt and Emerald are earned accents.

## 2. Color System
### Obsidian (Dark Mode — `:root` & `[data-theme="dark"]`)
- **Canvas**: `#08090A` (`--tm-bg`)
- **Recessed Surface / Mat**: `#0F1011` (`--tm-mat` / `--tm-recessed`)
- **Elevated Card Surface**: `#151618` (`--tm-surface` / `--tm-elevated`)
- **Active Segmented Pill**: `#22252B` (`--tm-pill-active`)
- **Borders**: `#23252A` hairline, `#383B3F` hover/strong, `rgba(255, 255, 255, 0.09)` dashed rails
- **Ink Ladder**: `#F7F8F8` primary / `#A0A6B1` secondary / `#686E78` muted / `#494E57` subtle
- **Primary CTA**: `#F7F8F8` pill with `#08090A` ink

### Gallery (Light Mode — `html[data-theme="light"]`)
- **Canvas**: `#FFFFFF` (`--tm-bg`)
- **Recessed Surface / Mat**: `#F4F5F8` (`--tm-mat` / `--tm-recessed`)
- **Elevated Card Surface**: `#FFFFFF` (`--tm-surface` / `--tm-elevated`)
- **Borders**: `rgba(17, 17, 17, 0.08)` hairline, `rgba(17, 17, 17, 0.16)` hover/strong, `rgba(17, 17, 17, 0.11)` dashed rails
- **Ink Ladder**: `#111111` primary / `#4B5563` secondary / `#71717A` muted / `#9CA3AF` subtle
- **Primary CTA**: `#0A0A0A` pill with `#FFFFFF` ink

### Earned & Semantic Regime Accents
- **Accent / Mixed**: `#60A5FA` (dark) / `#2563EB` (light — Cobalt)
- **Live / Supportive**: `#34D399` (dark) / `#059669` (light — Emerald)
- **Cautious / Warning**: `#FBBF24` (dark) / `#D97706` (light)
- **Defensive / Danger**: `#F87171` (dark) / `#DC2626` (light)
- **Euphoric**: `#A3E635` (dark) / `#4D7C0F` (light)

## 3. Typography
- **Display & UI / Body Font**: `Plus Jakarta Sans` (`400`, `500`, `600`, weight cap `<= 600`, OpenType `'cv01' on, 'ss03' on`) — crisp geometric grotesque (`tracking: -0.032em` to `-0.038em` on display titles).
- **Editorial Italic Accent**: `Newsreader` (`italic 400`, optical size `6..72`) reserved selectively for the `.brand-mark` monogram (`MM`) and emphasized editorial phrases.
- **Monospace Font**: `JetBrains Mono` (`ui-monospace`, `SFMono-Regular`, `Menlo`) with `font-variant-numeric: tabular-nums` on every score, date, return, and slider readout.

## 4. Spacing, Layout & Shape
- **Base Unit**: `4px` (`1280px` bounded `.macro-workspace`, `1248px` floating pill topbar).
- **Concentric Radii**: `24px` outer gallery mat -> `16px` cards -> `12px` tiles/controls -> `9999px` pills & switches.
- **Elevation**: Zero drop shadows on static cards; `--tm-shadow-float` reserved exclusively for the floating pill topbar and Regime Card Studio canvas stage.

## 5. Interaction & Motion
- **Key Interaction Verbs**: `Hover`, `Press`, `Drag` (chart playhead), `Slide` (tactile `.tm-slider`), `Select` (pill switches).
- **Theme Switcher**: Circular View Transition (`::view-transition-new(root)`) radiating from the toggle button.
- **Reduced Motion**: Full `@media (prefers-reduced-motion: reduce)` disablement across transitions, pulse animations, and playback speed.
