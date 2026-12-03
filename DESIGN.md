---
name: FastCaption
description: Studio Dark Standard UI system for Thai and global short-form video creators
colors:
  canvas: "#111315"
  canvas-alt: "#0d0f11"
  surface: "#171a1e"
  surface-raised: "#1f2329"
  surface-active: "#272c34"
  ink-primary: "#f2f1ec"
  ink-secondary: "#b2b6be"
  ink-muted: "#828894"
  accent-vermilion: "#ea580c"
  accent-hover: "#f26b24"
  accent-light: "#f68b50"
  success: "#34c77b"
  error: "#f06464"
  warning: "#e5a93b"
typography:
  display:
    fontFamily: "Anuphan, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "2.75rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Anuphan, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.18
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Anuphan, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "1.1rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0em"
  body:
    fontFamily: "Anuphan, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "0.008em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.55
    letterSpacing: "0em"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.accent-vermilion}"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "10px 18px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
    textColor: "#ffffff"
  button-secondary:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "10px 18px"
  card-default:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "24px"
  input-default:
    backgroundColor: "{colors.canvas-alt}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
  nav-bar:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink-primary}"
    height: "56px"
    padding: "0 20px"
---

# Design System: FastCaption

## Overview

**Creative North Star: "The Matte Editing Desk"**

FastCaption is designed like a quiet, calibrated color-grading and subtitle workstation rather than a loud AI SaaS landing page. Surfaces sit on neutral matte graphite (`#111315`, `#171a1e`, `#1f2329`) with warm bone ink (`#f2f1ec`) so captions, video previews, waveforms, and timecodes hold full visual priority without eye strain during late-night edits.

The system deliberately rejects common AI template clutter: zero decorative emojis, zero gradient headlines, zero neon glow halos, zero frosted-glass blur layers, and zero ALL-CAPS eyebrow kickers above section titles. Interaction cues rely on crisp 1px hairlines, tonal surface steps, and calibrated vermilion-orange (`#ea580c`) reserved exclusively for primary actions and active timeline focus.

**Key Characteristics:**
- Neutral matte graphite canvas (`#111315`) paired with stepped dark panels (`#171a1e` -> `#1f2329` -> `#272c34`).
- Unified bilingual Thai + Latin voice using `Anuphan` for UI copy and `JetBrains Mono` with `tabular-nums` for timecodes, prices, and code samples.
- Single-stroke `24x24` SVG iconography (`strokeWidth={1.75}`, `app/components/Icons.tsx`) replacing all Unicode emoji symbols across navigation, alerts, and empty states.
- Scannable two-column asymmetric landing workspace (`.hero-split`) and hairline-divided capability index (`.capability-list`) instead of uniform 3-card grids.

## Colors

A restrained, non-blue neutral graphite ramp anchored by warm bone text and one calibrated vermilion accent.

### Primary
- **Studio Vermilion** (`#ea580c`, `--accent`): Primary CTA fills (`.btn-primary`), active step indicators, highlighted pricing borders, and upload drop-zone focus states.
- **Vermilion Hover** (`#f26b24`, `--accent-hover`): Hover state on primary buttons.
- **Warm Amber Light** (`#f68b50`, `--accent-light`): Dark-surface links, focus outlines (`:focus-visible`), `caret-color`, active capability icons, and secondary accent figures (`>= 4.5:1` contrast against `#111315` and `#171a1e`).

### Semantic Status
- **Emerald Confirm** (`#34c77b`, `--success`): Completed job badges, verified credit additions, and positive comparison states (`10%` tinted alert background).
- **Signal Coral** (`#f06464`, `--error`): Failed job badges, validation errors, and destructive confirmations.
- **Studio Ochre** (`#e5a93b`, `--warning`): In-progress job states and balance warnings.

### Neutral
- **Matte Canvas** (`#111315`, `--bg`): Root document background, sticky `<nav>`, and global `<footer>`.
- **Recessed Well** (`#0d0f11`, `--bg-alt`): Text inputs, `<select>` fields, code blocks, and timeline tracks nested inside cards.
- **Panel Surface** (`#171a1e`, `--surface`): Cards, FAQ items, upload zones, tables, and CTA bands.
- **Raised Control** (`#1f2329`, `--surface-2`): Secondary buttons, table headers (`<thead>`), toolbar strips, and hover states on table rows.
- **Active Hover Surface** (`#272c34`, `--surface-3`): Hover state on secondary buttons and interactive controls.
- **Warm Bone Ink** (`#f2f1ec`, `--text-primary`): Headlines, primary body copy, active nav links, and form values.
- **Slate Secondary Ink** (`#b2b6be`, `--text-secondary`): Descriptions, form labels, nav links at rest, and subtitles.
- **Muted Technical Ink** (`#828894`, `--text-muted`): Timestamps, metadata captions, table units, and placeholder text.
- **Hairline Borders** (`rgba(242, 241, 236, 0.09)` rest / `0.18` hover): Structural dividers and container edges.

### Named Rules
**The Accent Rarity Rule.** `#ea580c` and `#f68b50` occupy under 10% of any viewport so the user's eye lands directly on the primary export/transcribe action and active playhead.
**The Neutral Matte Rule.** Never tint the base canvas toward midnight navy or add colored box-shadow blooms behind dark cards.

## Typography

**Display & UI Font:** `Anuphan` (`400`, `500`, `600`, `700`) with `-apple-system, BlinkMacSystemFont, sans-serif` fallback.
**Body Font:** `Anuphan` (`400`, `500`, `600`).
**Mono / Timecode Font:** `JetBrains Mono` (`400`, `500`, `600`) with `ui-monospace, SFMono-Regular, Menlo, monospace` fallback.

**Character:** `Anuphan` gives balanced Thai loop clarity and crisp neo-grotesque Latin proportions on dark backgrounds, while `JetBrains Mono` enforces fixed column alignment for `.ASS` / `.SRT` timestamps and credit balances.

### Hierarchy
- **Display** (`700`, `clamp(1.8rem, 3.8vw, 2.75rem)`, `line-height: 1.15`, `letter-spacing: -0.025em`): Landing and tool hero `<h1>` headlines (`text-wrap: balance`).
- **Headline** (`700`, `2rem` base / `clamp(1.65rem, 3vw, 2.3rem)` sections, `line-height: 1.18–1.25`, `letter-spacing: -0.02em`): App route headers and section headings.
- **Title** (`600`, `1.05rem–1.1rem`, `line-height: 1.35`): Card titles, step headings, and capability titles.
- **Body** (`400`, `1rem`, `line-height: 1.65`, `letter-spacing: 0.008em`): Standard UI prose (`text-wrap: pretty`, prose articles capped at `68ch`).
- **Mono / Numeric** (`500`, `0.85rem–0.9rem`, `font-variant-numeric: tabular-nums`): `.ASS`/`.SRT`/`.JSON` code buffers, timecodes, job durations, and pricing tables.

### Named Rules
**The Tabular Timecode Rule.** Every numeric counter, price, balance, duration, and subtitle timestamp sets `font-variant-numeric: tabular-nums` so numbers never jitter horizontally as jobs update.

## Layout

- **Main Container:** `.container` (`max-width: 1120px; margin: 0 auto`) inside `.page` (`padding: 40px 16px` desktop, `24px 12px` below `700px`).
- **Hero Split (`.hero-split`):** Two-column asymmetric grid (`minmax(0, 1fr) minmax(0, 1.05fr)`, `gap: 48px`) pairing headline, direct actions (`/login`, `/editor`, `/pricing`), and factual hairline-separated specs on the left with the interactive `OutputCarousel` format inspector on the right. Collapses to `1fr` below `960px`.
- **Capability Index (`.capability-list`):** Two-column hairline-divided list (`repeat(2, minmax(0, 1fr))`) separated by `1px solid var(--border)` rules rather than boxed card borders; collapses to `1fr` below `720px`.
- **Dashboard & Editor:** `.stats-grid` (4 columns -> 2 below `900px` -> 1 below `600px`), `.dashboard-panels` (2 columns -> 1 below `800px`), and full-bleed `/editor` canvas + timeline + inspector workspace.
- **Pricing & FAQ:** `.pricing-grid` (3 columns desktop -> horizontal scroll-snap carousel below `800px`) and `.faq-grid` (2 columns -> 1 below `720px`).

## Elevation & Depth

Depth uses **flat tonal layering + 1px borders**, with only one restrained structural shadow reserved for elevated floating or primary `.card` surfaces.

### Shadow & Surface Vocabulary
- **Base Matte (`--bg: #111315`) -> Panel (`--surface: #171a1e`) -> Control (`--surface-2: #1f2329`):** Primary depth hierarchy; relies on `#171a1e` against `#111315` plus `1px solid rgba(242, 241, 236, 0.09)` borders rather than heavy drop shadows.
- **Card Elevation (`--shadow`):** `0 8px 24px rgba(0, 0, 0, 0.36)` on `.card`.
- **Focus Ring (`:focus-visible`):** `2px solid var(--accent-light)` with `outline-offset: 2px`.

### Named Rules
**The Flat-Chrome Rule.** Sticky navigation (`Navbar.tsx`) and footer (`Footer.tsx`) use solid matte `#111315` with a bottom/top hairline border — never translucent `backdrop-filter` glassmorphism.

## Shapes

- **Sharp-Calibrated Corners:** `--radius: 8px` for buttons, inputs, job rows, nav items, and alerts; `--radius-lg: 12px` for cards, FAQ accordions, pricing cards, tables, upload zones, and CTA bands; `--radius-sm: 6px` (or `5px`) for compact inline toggles and format tabs; `99px` pill reserved strictly for compact `.status-badge` and `.popular-badge` tags.
- **Consistent Stroke Weight:** All system UI icons (`app/components/Icons.tsx`) render on a strict `24x24` viewBox with `1.75px` round-capped strokes (`fill="none"`, `aria-hidden="true"`).

## Components

Controls feel responsive, high-contrast, and tactile without spring bounce or decorative clutter.

### Buttons
- **Shape:** `8px` (`--radius`) default (`12px` on `.btn-lg` and `.btn-xl`).
- **Primary (`.btn-primary`):** `#ea580c` background, `#ffffff` text, `padding: 10px 18px`, `font-weight: 600`; hover shifts to `#f26b24`.
- **Secondary (`.btn-secondary`):** `#1f2329` background, `#f2f1ec` text, `1px solid rgba(242, 241, 236, 0.09)` border; hover shifts to `#272c34` and `rgba(242, 241, 236, 0.18)` border.

### Status Badges & Alerts
- **Status Badges (`.status-badge`):** Pill (`border-radius: 99px`, `padding: 3px 10px`, `font-size: 0.76rem`, `font-weight: 600`) paired with text/SVG icons in `done`, `processing`, `failed`, and `pending` states.
- **Alerts (`.alert`):** `8px` radius, `12px 16px` padding, `10%` semantic tint fill with `30%` semantic border.

### Cards / Containers
- **Corner Style:** `12px` (`--radius-lg`).
- **Background:** `#171a1e` (`#1b1f25` for `.pricing-card.popular`).
- **Border:** `1px solid rgba(242, 241, 236, 0.09)` (shifts to `0.18` on interactive hover).
- **Internal Padding:** `24px` standard cards, `16px` compact `.job-card` rows, `28px 24px` pricing/step cards.

### Inputs / Fields
- **Style:** Recessed `#0d0f11` background (`--bg-alt`), `1px solid rgba(242, 241, 236, 0.09)` stroke, `8px` radius, `10px 14px` padding, `#f2f1ec` value, `#828894` placeholder.
- **Focus:** `border-color: #f68b50` with `:focus-visible` `2px solid #f68b50` outline.

### Navigation
- **Top Bar (`Navbar.tsx`):** `56px` height, sticky `top: 0`, matte `#111315`, `1px solid var(--border)` bottom divider. Brand lockup pairs `24x24` `/favicon-32x32.png` with solid `#f2f1ec` `FastCaption` wordmark. Active route receives `rgba(234, 88, 12, 0.14)` fill and `#f2f1ec` weight `600`. Below `860px`, links collapse into a mobile drawer triggered by `MenuIcon`.

### Signature Component: Output Format Inspector (`OutputCarousel.tsx`)
- Replaces decorative mockup frames with an interactive format switcher (`output.ass`, `output.srt`, `output.json`, `output.txt`) displaying line-numbered `JetBrains Mono` output, a one-click `Copy` control, and a live bottom subtitle preview bar comparing Thai & English word highlight styles.

## Do's and Don'ts

### Do:
- **Do** import icons exclusively from `app/components/Icons.tsx` (`strokeWidth={1.75}`, `aria-hidden="true"`).
- **Do** use `--bg` / `--surface` / `--surface-2` neutral graphite steps for hierarchy before reaching for borders or shadows.
- **Do** apply `font-variant-numeric: tabular-nums` and `var(--font-mono)` to every timecode, duration, credit count, and price.
- **Do** respect `@media (prefers-reduced-motion: reduce)` across all animations and transitions.

### Don't:
- **Don't** place Unicode emojis (`🚀`, `✨`, `🔥`, `⚡`, `🎉`, etc.) anywhere in JSX, SVG replacements, buttons, headings, or `app/lib/i18n.ts` copy.
- **Don't** use `linear-gradient` on display text (`background-clip: text`), button fills, or card top accent bars.
- **Don't** add neon radial glows, `backdrop-filter: blur()` bars, macOS traffic-light dots on code blocks, or ALL-CAPS eyebrow kickers above section titles.
- **Don't** fabricate user counts, star ratings, or unverified customer testimonials.
