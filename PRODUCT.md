# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are Thai and global short-form video creators (TikTok, Instagram Reels, YouTube Shorts) who need fast, accurate word-timed subtitles and burned-in vertical video exports without manual Thai word-break cleanup. Secondary users include developers and editing teams using the REST API (`/api/v1`) and `.ASS` / `.SRT` exports for Premiere Pro and CapCut.

## Product Purpose

Convert audio and video into accurate word-timed subtitles (`.ASS`, `.SRT`, `.VTT`, `.JSON`, `.TXT`) and burned-in videos in one browser workflow — combining WhisperX transcription, Gemini Thai/CJK word segmentation and spelling cleanup, and an in-browser Subtitle & Video Studio (`/editor`). Success means a creator uploads media, checks or styles captions on the timeline, and exports ready-to-post subtitles or video in minutes.

## Positioning

Built specifically for Thai and multilingual short-form creators where generic auto-caption tools split Thai syllables awkwardly; pairs word-level `.ASS` karaoke/highlight generation with a browser-based burned-in video studio (WebM/MP4 with audio) and transparent pay-as-you-go credits (THB PromptPay/Omise, Stripe, Crypto) with no forced monthly subscription.

## Operating Context

Creators working on desktop or mobile browsers (editing vertical 9:16 videos quickly between shoots or late at night), switching between Thai and English UI (`TH`/`EN`), managing transcription jobs in `/dashboard`, editing timelines in `/editor`, topping up credits on `/pricing`, or calling `/api/v1` from automation scripts.

## Capabilities and Constraints

- Confirmed routes: `/`, `/transcribe`, `/editor`, `/dashboard`, `/dashboard/api-keys`, `/pricing`, `/api-docs`, `/affiliate`, `/blog`, `/blog/[slug]`, `/tools/*` (5 tool landing pages), `/login`, `/privacy`, `/terms`, `/admin`.
- Bilingual UI (`th` and `en`) via `LocaleProvider` and `app/lib/i18n.ts`.
- Pay-as-you-go credits (5,000 starter credits for verified new accounts; THB & USD pricing; Stripe, Omise/PromptPay/TrueMoney, NOWPayments Crypto).
- Browser-local FFmpeg/Canvas video export in `/editor`; AI transcription via Replicate Whisper + Gemini segmentation and text correction.
- Zero decorative emojis, zero AI slop clichés, and zero invented testimonials or metrics.

## Brand Commitments

- Preserve the product name **FastCaption** and existing icon assets (`/favicon-32x32.png`, `/android-chrome-192x192.png`).
- Preserve all factual copy, features, pricing, and working workflows.
- Standing visual preference confirmed by the user: **Studio Dark Standard** — neutral graphite surfaces (`#111315`, `#171A1E`, `#1F2329`), warm bone ink (`#F2F1EC`), calibrated vermilion-orange accent (`#EA580C`), `Anuphan` + `JetBrains Mono` typography, zero decorative emojis, zero gradient text, and zero neon glow halos.

## Evidence on Hand

- Real brand assets: `public/favicon-32x32.png`, `public/android-chrome-192x192.png`, `public/og-image.png`.
- Interactive subtitle format/style showcase (`app/components/OutputCarousel.tsx`) and in-browser `/editor` Studio.
- Real pricing packages (`app/lib/stripe.ts`), API docs (`app/api-docs/page.tsx`), and FAQ items (`app/lib/i18n.ts`).
- Absences (must never fabricate): no customer testimonials, no partner logo wall, no invented user count or rating claims.

## Product Principles

- Clarity over decoration: every visual element helps the creator read timecodes, verify Thai word breaks, or complete an export faster.
- Honest, direct language: plain Thai and English microcopy with zero buzzwords, zero emoji clutter, and clear recovery steps on errors.
- Studio-grade precision on Operate surfaces (`/editor`, `/transcribe`, `/dashboard`, `/admin`) paired with a clear visual identity on Persuade surfaces (`/`, `/pricing`, `/tools/*`).
- Bilingual parity: Thai and English typography, spacing, and labels read naturally without awkward line breaks or overflow.

## Accessibility & Inclusion

- WCAG AA contrast (`>= 4.5:1` body and placeholder text, `>= 3:1` UI controls), visible keyboard focus rings, responsive layouts down to `360px` mobile width, and `prefers-reduced-motion` support.
