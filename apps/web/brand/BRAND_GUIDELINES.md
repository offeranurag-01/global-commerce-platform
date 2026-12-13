# BuySense brand kit

Domain: buysense.online · Status: v1 final (Lens direction, chosen by owner 2026-12-13) · Created 2026-12-13

## The idea
The mark is two overlapping circles: two products or offers being compared. The bright lens where they overlap is the insight BuySense adds, the smart pick. It also reads as an eye ("sense"). It is original geometry, not based on any existing platform's logo.

Tagline (suggested): **Compare smarter. Buy with confidence.**

## Files
| Folder | What | Use |
|---|---|---|
| `logo/` | Horizontal + stacked lockups, SVG, in `light`, `dark`, `mono-black`, `mono-white` | Site header (horizontal), footer/splash (stacked) |
| `icon/` | Mark only (4 variants), app icon tile, maskable tile | Avatars, social profile, app |
| `favicon/` | `favicon.ico` (16/32/48), `favicon.svg`, `apple-touch-icon.png` (180), `icon-16…1024.png`, `maskable-192/512.png`, `site.webmanifest` | Copy into Next.js `public/` |
| `png/` | Raster logos (600/1200 px wide), 512 px marks, `og-image-1200x630.png` | Email, marketplaces, social share |
| `tokens/` | `brand.css` (CSS variables, light + dark), `tailwind.preset.js`, `tokens.json` | Build thread |

All lettering is converted to outlines, so SVGs render identically without the font installed.

## Logo use
- **Light backgrounds:** `light` variant. **Dark / photo backgrounds:** `dark` variant. **One-colour print, stamps, embossing:** `mono-*`.
- **Clear space:** keep space equal to half the mark's height on all sides.
- **Minimum size:** horizontal logo 96 px wide (24 mm print); mark alone 16 px.
- **Don't:** recolour outside the palette, stretch, rotate, add shadows/gradients/outlines, put the colour logo on busy photos, re-type the wordmark, or separate "buy" and "sense" colours differently from the files.
- The wordmark is always lowercase **buysense** in the logo. In running text write **BuySense**.

## Colour
| Role | Name | Hex | Notes |
|---|---|---|---|
| Primary dark | Ink 900 | `#0B2033` | Text, dark backgrounds, app tile |
| Brand | Teal 500 | `#12B3A3` | Mark lens, accents, illustrations (not body text on white: 2.6:1) |
| Brand text / CTA | Teal 700 | `#0B7D72` | Links, buttons with white text (5.0:1 AA) |
| On dark | Teal 400 | `#2DD4BF` | Brand colour on Ink (8.9:1) |
| Deal accent | Amber 500 | `#F5A524` | Price drops, badges, "best deal" with Ink text (8.1:1). Use sparingly |
| Muted text | Ink 500 | `#5B6B7A` | Secondary text (5.5:1 on white) |
| Surface | Ink 50 | `#F4F7F8` | Page sections, cards |
Semantic: success `#1F9D55`, warning `#F5A524`, danger `#E5484D`, info `#3B82F6`. Full 50–950 scales are in `tokens/`.

Ratio guide: ~70% white/Ink 50, ~20% Ink, ~8% Teal, ~2% Amber.

## Typography (all free, SIL Open Font License, on Google Fonts)
- **Display / headings:** Sora SemiBold 600 (H1–H3), tight tracking (-0.02em). Also the wordmark font.
- **Body / UI:** Inter 400/500/600. Use `font-variant-numeric: tabular-nums` for prices and comparison tables.
- **Code / IDs (optional):** JetBrains Mono.
Next.js: load with `next/font/google` as `--font-sora`, `--font-inter`, `--font-jetbrains` (the Tailwind preset reads those variables).

## Voice
Clear, honest, helpful. Show the facts, say why something is recommended, disclose affiliate links plainly. No hype, fake urgency or fake scarcity.

## Next.js head snippet
```html
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#0B2033">
<meta property="og:image" content="/og-image-1200x630.png">
```
