---
name: "Calm Paper, Bold Numbers"
description: "An India-first bill, warranty, and home admin design system built on warm paper surfaces, crisp tabular numerals, and high-contrast white ink on pure green gradient brand accents."
---

## Overview

Sambhal's design language—**Calm paper, bold numbers**—brings quiet clarity to household admin, bills, warranties, and renewals across Indian homes. It supports both a **Light Theme (default)** built on warm paper-grey surfaces and flat pure-white cards, and a **Dark Theme** built on deep charcoal surfaces with tonal elevation—paired with oversized tabular figures, **Inter** (English) + **Noto Sans Devanagari** (Hindi) typography, and clear status pills.

The aesthetic is **Minimalist & Modern**: flat elevation without drop shadows on cards, generous 24px card corners, crisp 1.75px Lucide outline icons, and a floating pill navigation dock.

## Colors

Light is the **default** theme; Dark is its tonal counterpart. The **brand gradient** (`#23854A` → `#0F6B3A` at 135deg) is **shared** across both themes and **always** carries solid 100% white text and icons (`#FFFFFF`)—never reduced-opacity white or dark ink (show hierarchy with font size and weight instead; only decorative empty meter bars may stay at low opacity).

### Light vs. Dark Palette (Side by Side)

| Role | Light Theme (Default) | Dark Theme |
| :--- | :--- | :--- |
| **Canvas** | `#F3F3F1` | `#0F1011` |
| **Surface (Cards)** | `#FFFFFF` | `#1A1B1D` |
| **Surface-2 (Tiles / Inputs)** | `#F7F7F5` | `#232427` |
| **Line / Divider** | `#E6E6E3` (`line-strong` `#8C9097`) | `#2E3033` |
| **Primary Text** | `ink-900` `#111214` | `#F2F2F0` |
| **Secondary Text** | `ink-600` `#5B5F66` (`ink-400` `#686C74`) | `#A3A6AB` |
| **Brand Accent / Links** | `brand-50` `#E3F4EF` · `brand-600` `#0E7C6B` · `brand-700` `#0A6457` | `#3DD6AE` |
| **Primary Button** | `#111214` fill · `#FFFFFF` text | `#F2F2F0` fill · `#111214` text |
| **Tab Bar / Dock** | `#111214` | `#000000` (white active pill `#FFFFFF` / `#111214`) |
| **Covered** | `#E3F5E8` bg · `#1F7A43` text · `#2E9D57` dot | `#5CCB7E` text/dot · `#24352C` (15% tint) bg |
| **Expiring** | `#FFF1DA` bg · `#8A5300` text · `#B87500` dot | `#F2B24C` text/dot · `#3A3224` (15% tint) bg |
| **Expired** | `#FDE7E5` bg · `#B3261E` text · `#E5483B` dot | `#FF7A6E` text/dot · `#3C2929` (15% tint) bg |
| **Highlight / Family Badge** | `#F5B400` | `#F5B400` |
| **Shared Brand Gradient** | `#23854A` → `#0F6B3A` · `#FFFFFF` text | `#23854A` → `#0F6B3A` · `#FFFFFF` text |

```yaml
colors:
  brand-start: "#23854A"
  brand-end: "#0F6B3A"
  on-brand: "#FFFFFF"
  plus-badge: "#F5B400"
  on-plus-badge: "#111214"
  light:
    surface: "#F3F3F1"
    on-surface: "#111214"
    on-surface-variant: "#5B5F66"
    ink-400: "#686C74"
    card: "#FFFFFF"
    on-card: "#111214"
    tile: "#F7F7F5"
    on-tile: "#111214"
    primary: "#111214"
    on-primary: "#FFFFFF"
    brand-text: "#0E7C6B"
    brand-strong: "#0A6457"
    brand-tint: "#E3F4EF"
    on-brand-tint: "#0E7B6B"
    covered-bg: "#E3F5E8"
    on-covered-bg: "#1F7A43"
    covered-dot: "#2E9D57"
    expiring-bg: "#FFF1DA"
    on-expiring-bg: "#8A5300"
    expiring-dot: "#B87500"
    expired-bg: "#FDE7E5"
    on-expired-bg: "#B3261E"
    expired-dot: "#E5483B"
    outline: "#E6E6E3"
    outline-strong: "#8C9097"
  dark:
    surface: "#0F1011"
    on-surface: "#F2F2F0"
    on-surface-variant: "#A3A6AB"
    card: "#1A1B1D"
    on-card: "#F2F2F0"
    tile: "#232427"
    on-tile: "#F2F2F0"
    primary: "#F2F2F0"
    on-primary: "#111214"
    brand-text: "#3DD6AE"
    covered-bg: "#24352C"
    on-covered-bg: "#5CCB7E"
    covered-dot: "#5CCB7E"
    expiring-bg: "#3A3224"
    on-expiring-bg: "#F2B24C"
    expiring-dot: "#F2B24C"
    expired-bg: "#3C2929"
    on-expired-bg: "#FF7A6E"
    expired-dot: "#FF7A6E"
    outline: "#2E3033"
    dock: "#000000"
    on-dock: "#FFFFFF"
    dock-active: "#FFFFFF"
    on-dock-active: "#111214"
```

## Typography

Shared across both Light and Dark themes: **Inter** (English) for clean geometric proportions, tight display tracking, and crisp `tabular-nums` alignment on Indian Rupee figures (`₹4,82,300`) and dates (`27 Nov 2028`), paired with **Noto Sans Devanagari** (Hindi) with `+4px` line height and `0px` letter spacing.

Icons: Lucide

```yaml
typography:
  display-lg:
    fontFamily: "Inter"
    fontSize: 44px
    fontWeight: 600
    lineHeight: 48px
    letterSpacing: -1.2px
  display-lg-mobile:
    fontFamily: "Inter"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.8px
  headline-lg:
    fontFamily: "Inter"
    fontSize: 34px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: -0.8px
  headline-lg-mobile:
    fontFamily: "Inter"
    fontSize: 30px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.6px
  headline-sm:
    fontFamily: "Inter"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.4px
  title-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.2px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.1px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
  hi-display-lg:
    fontFamily: "Noto Sans Devanagari"
    fontSize: 44px
    fontWeight: 600
    lineHeight: 52px
    letterSpacing: 0px
  hi-display-lg-mobile:
    fontFamily: "Noto Sans Devanagari"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: 0px
  hi-headline-lg:
    fontFamily: "Noto Sans Devanagari"
    fontSize: 34px
    fontWeight: 600
    lineHeight: 44px
    letterSpacing: 0px
  hi-headline-lg-mobile:
    fontFamily: "Noto Sans Devanagari"
    fontSize: 30px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: 0px
  hi-headline-sm:
    fontFamily: "Noto Sans Devanagari"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: 0px
  hi-title-md:
    fontFamily: "Noto Sans Devanagari"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  hi-body-md:
    fontFamily: "Noto Sans Devanagari"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  hi-body-sm:
    fontFamily: "Noto Sans Devanagari"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 22px
    letterSpacing: 0px
  hi-label-md:
    fontFamily: "Noto Sans Devanagari"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
```

## Layout & Spacing

Designed mobile-first for a `390x844` iPhone viewport with `20px` horizontal page gutters (`page-margin`) and `16px` vertical rhythm between major sections. Cards use `20px` internal padding and `12px`–`16px` internal gaps. Bottom content reserves `112px` of clearance for the floating black pill tab bar (`16px` from edges, `72px` height).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  card-pad: 20px
  page-margin: 20px
  section: 24px
```

## Elevation & Depth

Cards and tiles are **completely flat** (zero drop shadows, zero borders on primary white cards) and rely on tonal contrast against the `#F3F3F1` paper canvas. The only floating element with elevation is the bottom navigation dock and its companion `+` action button, which use a soft ambient shadow to float above scrolling content.

## Shapes

Generous, friendly corner radii unify the system: `24px` (`xl`) for outer cards, `16px` (`lg`) for inner tiles and day-strip chips, `32px` (`dock`) for the floating bottom navigation pill, and `9999px` (`full`) for status pills, icon buttons, and primary CTA buttons.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  lg: 16px
  xl: 24px
  dock: 32px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are crisp and understated (`120ms`–`200ms`), animating only `transform`, `opacity`, and `color`. Interactive cards and pills compress subtly (`scale(0.98)`) on tap.

```yaml
motion:
  tap:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone:** Warm, reassuring, and concise—like a trusted family organizer.
- **Formatting:** Indian Rupee grouping (`₹4,82,300`), dates in `DD MMM YYYY` format (`27 Nov 2028`), and `tabular-nums` on all counts, money, and dates.
- **Copy:** Short scannable titles paired with a single-line source/provider subtitle (e.g., `boAt Airdopes · Amazon`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
