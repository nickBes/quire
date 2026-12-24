---
name: Quire
description: Phone photos of paper into a clean PDF, on the device, with campus-sign wayfinding through four stops.
colors:
  background: "#f6f4ef"
  foreground: "#1d2626"
  card: "#ffffff"
  primary: "#2f5d62"
  primary-foreground: "#ffffff"
  secondary: "#e7e4dc"
  muted: "#ece9e1"
  muted-foreground: "#56615f"
  accent: "#dbe7e6"
  accent-foreground: "#1f3b3f"
  destructive: "#b3261e"
  border: "#dcd8cd"
  input: "#cfcabd"
  ring: "#2f5d62"
  sign: "#1f3b3f"
  sign-foreground: "#ffffff"
  sign-muted: "#c3d3d4"
  sign-line: "#5d7c80"
  signal: "#ffd23f"
  signal-foreground: "#1f3b3f"
  background-dark: "#111b1d"
  foreground-dark: "#e8eeed"
  card-dark: "#192729"
  popover-dark: "#1d2d30"
  primary-dark: "#8fc3c0"
  primary-foreground-dark: "#0f2224"
  secondary-dark: "#243538"
  muted-dark: "#1f2f31"
  muted-foreground-dark: "#a3b4b3"
  accent-dark: "#243c3f"
  destructive-dark: "#f2867e"
  border-dark: "#2c3f42"
  input-dark: "#3a4f52"
  sign-dark: "#1a3336"
  sign-foreground-dark: "#f2f5f4"
  sign-muted-dark: "#a8bcbd"
  sign-line-dark: "#47666a"
typography:
  sign-headline:
    fontFamily: "Assistant Variable, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: 1.25
  headline:
    fontFamily: "Assistant Variable, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.25
  title:
    fontFamily: "Assistant Variable, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.375
  stop-label:
    fontFamily: "Assistant Variable, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.25
  body:
    fontFamily: "Assistant Variable, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Assistant Variable, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.45
  meta:
    fontFamily: "Assistant Variable, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "\"tnum\" 1"
  caption:
    fontFamily: "Assistant Variable, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  base: "12px"
  sm: "7.2px"
  md: "9.6px"
  lg: "12px"
  xl: "16.8px"
  2xl: "21.6px"
  full: "9999px"
spacing:
  gutter: "16px"
  gap: "12px"
  section: "20px"
  band-height: "56px"
  touch: "44px"
  cta: "52px"
  stop: "72px"
  content-max: "768px"
components:
  button-cta:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    padding: "0 20px"
    height: "{spacing.cta}"
  button-cta-secondary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "{spacing.cta}"
  button-touch:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "{spacing.touch}"
  button-icon-touch:
    rounded: "{rounded.xl}"
    size: "{spacing.touch}"
  sign-band:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.sign-foreground}"
    typography: "{typography.title}"
    height: "{spacing.band-height}"
  stop-current:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.signal}"
    rounded: "{rounded.full}"
    size: "32px"
  stop-done:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.sign-foreground}"
    rounded: "{rounded.full}"
    size: "20px"
  stop-todo:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.sign-muted}"
    rounded: "{rounded.full}"
    size: "20px"
  action-bar:
    backgroundColor: "{colors.background}"
    padding: "12px 16px 16px"
  toast:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.sign-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.base}"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.2xl}"
    padding: "12px"
  input:
    backgroundColor: "transparent"
    textColor: "{colors.foreground}"
    rounded: "{rounded.lg}"
    padding: "4px 10px"
    height: "{spacing.touch}"
  choice-selected:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.label}"
    height: "{spacing.touch}"
---

# Design System: Quire

## Overview

**Creative North Star: "Campus Signs"**

The scan flow is a building the student walks through, and Quire is its signage. Every step screen opens under a dark teal enamel band that carries a fixed line of four stops (Scan, Adjust, Filter, Export) with a large signal-yellow "you are here", a plain sentence naming the current stop, and one line saying what to do there. Below the band is an off-white work area; at the bottom, a sticky bar holds the single next action. The student never has to wonder where they are or what to tap.

The world is wayfinding enamel, not app chrome: flat painted plates, filled discs on a thick rounded line, a humanist signage sans set large and plain. Colour does the pointing: yellow means "here" and "already walked", Quire teal means "do this", everything else steps back. It refuses the category default of a thin anonymous progress bar and a stack of unlabeled icon buttons, and it carries no branding, ads or third-party marks.

The same sign language reaches past the band: the first-run Library card draws the line vertically, page numbers in the Filter grid are small enamel discs, the Adjust backdrop and corner loupe are deepened enamel with yellow outlines, and toasts are little enamel plates.

**Key Characteristics:**
- One enamel band per screen, sticky at the top, with the line map pinned inside it.
- Signal yellow is reserved for the current stop, the travelled line, the crop outline and selection.
- One full-width primary action in the bottom bar; at most one secondary, on the start side.
- Large, plain type (16px body floor for interactive text, 26px "You are here").
- Phone-first touch sizes (44px minimum, 52px call to action, 72px stops).
- Mirrors fully in Hebrew: the line runs right to left and direction icons flip.

## Colors

A two-plate palette: dark teal enamel for orientation, warm off-white paper for work, with one teal action colour and one signal yellow.

### Primary
- **Quire Teal** (#2f5d62; dark mode #8fc3c0 with #0f2224 text): every primary action (the bar's "Next" and Download, the Take-photo tile, selected segmented choices, the filter-preview selection frame and check), the ready dot on Library rows, focus rings. Matches the manifest theme.

### Secondary
- **Signal Yellow** (#ffd23f, both modes, text on it #1f3b3f): the current stop's ring and label, the travelled line, done stops, the corner-editor outline, handles and loupe rim, text selection. Never a button fill, never body text on paper.

### Neutral
- **Enamel Teal** (#1f3b3f; dark #1a3336): the sign band, the step header, toasts, page-number discs, the first-run line card. The Adjust backdrop is this plate mixed 40% toward black.
- **Enamel White** (#ffffff; dark #f2f5f4): text and labels on the plate.
- **Enamel Mist** (#c3d3d4; dark #a8bcbd): secondary text on the plate (instruction line, meta, tagline, future stops) and the next stop's ring.
- **Enamel Rule** (#5d7c80; dark #47666a): the untravelled line, future-stop rings, toast borders.
- **Paper** (#f6f4ef; dark #111b1d): the work-area ground and the action bar (at 95% with a light blur).
- **Ink** (#1d2626; dark #e8eeed): body text. **Slate** (#56615f; dark #a3b4b3) for muted text.
- **Card White** (#ffffff; dark #192729), **Linen** secondary (#e7e4dc; dark #243538), **Muted** (#ece9e1; dark #1f2f31), **Seaglass** accent (#dbe7e6 with #1f3b3f text; dark #243c3f with #dbe7e6) for pressed tools and selected filter tiles.
- **Border** (#dcd8cd; dark #2c3f42) and **Input** (#cfcabd; dark #3a4f52).
- **Brick** destructive (#b3261e; dark #f2867e): delete actions, invalid crop outline (dashed), errors.

### Named Rules
**The Yellow Means Here Rule.** Signal yellow marks position and progress only: the current stop, the travelled line, done stops, the crop outline. If a yellow element is not saying "you are here" or "you have been here", it is wrong.

**The Two Plates Rule.** Orientation lives on enamel (the band and its descendants); work lives on paper. Do not put work controls on the band beyond back, title and a single trailing menu.

**The Device Decides Rule.** Dark mode follows `prefers-color-scheme`; there is no in-app theme switch. Signal yellow and its foreground are identical in both modes.

## Typography

**Font:** Assistant Variable (self-hosted via `@fontsource-variable/assistant`, Latin and Hebrew, so it works offline), falling back to `system-ui, sans-serif`. One family for everything, headings included. A humanist signage sans: open, plain, readable at arm's length in both scripts.

### Hierarchy
- **Sign headline** (700, 26px, leading tight, balanced): "You are here: <step>" in the step header.
- **Headline** (600, 22px): first-run title, the Export done message.
- **Big choice** (600, 20px): titles in the Scan start tiles.
- **Title** (600, 17px): document name in the band, document names in Library rows.
- **Stop label** (16px, leading tight): bold signal yellow for the current stop, semibold white for the next stop, medium white for done stops, regular mist for later stops.
- **Body** (400, 16px, line-height 1.45): the body default; also every button label (touch and cta sizes) and inputs, which stops iOS zoom.
- **Label** (500, 15px): field labels, section labels, the band's instruction line (400, mist), the Library back link, toasts.
- **Meta** (400, 14px, tabular numerals): page count and size, row status lines.
- **Caption** (400, 13px): hints, relative dates, thumbnail captions.

### Named Rules
**The Sign Size Rule.** Interactive text is never under 15px and tap labels sit at 16px; the step header always states the stop in words at 26px. The stock 14px shadcn button text (`text-sm`) is not used for Quire's own sizes.

**The Tabular Count Rule.** Any number that changes in place (page counts, sizes, "Page 2 of 5") uses the `.tabular` class.

## Layout

Single column, phone first, from 360px. Content is centred at a 768px maximum (`max-w-3xl`) with 16px side gutters; the band row uses 8px. Vertical rhythm is 20px around work areas and 12px between sibling controls; paired tools sit in a two-column grid with a 12px gap.

Every step screen is the same three parts: the enamel band (sticky; safe-area top inset; 56px title row, then the line map in four equal columns), a step header on the same enamel that scrolls away (sign headline plus instruction and end-aligned meta), the work area (`flex-1`), and the sticky action bar (12px top, `max(env(safe-area-inset-bottom), 16px)` bottom). The Library uses the band without the line map, with a centred tagline.

### Named Rules
**The One Primary Rule.** The action bar holds exactly one primary button, full width (`flex-1`), at the end; at most one secondary (secondary or outline, `shrink-0`) sits on the start side. Labels say where you go ("Next: Filter"), and the primary carries a trailing arrow that flips in RTL. When the flow is complete, the bar's Download drops to outline so the done screen's own primary is the only one.

**The Logical Sides Rule.** Layout uses logical properties only (`ms-`/`me-`, `ps-`/`pe-`, `start-`/`end-`, `text-start`/`text-end`, `insetInlineStart`/`insetInlineEnd`), so `dir="rtl"` on `<html>` mirrors everything, including the line map's travelled width. The corner editor alone is forced `dir="ltr"` because it works in photo coordinates.

## Elevation & Depth

Mostly flat: paper, cards with 1px borders, and tonal enamel. Shadows exist only where a layer genuinely sits above another.

**Shadow Vocabulary**
- `0 2px 12px rgb(0 0 0 / 0.18)`: the sign band and step header, a soft drop where enamel meets paper.
- `0 0 0 6px rgb(255 210 63 / 0.22)`: the halo around the current stop (4px on the first-run vertical line).
- `0 12px 28px rgb(0 0 0 / 0.25)`: a page tile while it is being dragged to reorder.
- `0 6px 20px rgb(0 0 0 / 0.45)`: the corner-editor loupe.
- `0 2px 8px rgb(0 0 0 / 0.16)`: paper previews (export preview, page sheet image).
- `0 0 0 8px var(--accent)`: the halo around the Export done check.
- The action bar has no shadow: a top border and `backdrop-blur-sm` over 95% paper.

## Shapes

Rounded but sturdy, from a 12px base radius (`--radius: 0.75rem`) with derived steps (sm 7.2px, md 9.6px, lg 12px, xl 16.8px, 2xl 21.6px). Quire's touch and cta buttons and filter tiles use xl; cards, Library rows, Scan tiles and the Adjust work area use 2xl; inputs, thumbnails and segmented items use lg. Stops, the line, handles, status dots and page-number discs are full circles or pills. Paper previews keep a near-square 3px corner so they read as paper.

The line is 6px thick, fully rounded, running from the centre of the first column to the centre of the last (12.5% inset each side).

## Components

### Buttons
Phone-first sizes added to shadcn's Button (Base UI): **touch** 44px high, 16px padding, 16px text, 20px icons; **cta** 52px, 20px padding, 16px semibold; **icon-touch** 44px square. All xl radius. Variants are shadcn's: default (Quire teal; hover at 80%), secondary (linen; hover mixes 5% ink), outline (paper with border), ghost, destructive (brick tint at 10%; solid brick in the confirm dialog), link. Focus: ring border plus 3px ring at 50%; global `:focus-visible` is a 3px ring-colour outline offset 2px. Active presses down 1px; disabled is 50% opacity. Ghost buttons on the band use white text with a `white/10` hover. A busy primary swaps its arrow for a 16px spinner and disables.

### Sign Band and Line Map (signature)
The enamel band: back link (chevron that flips in RTL plus "Library"), centred truncated title, a trailing slot of at least 44px. The line map underneath: four columns, each a button at least 72px tall holding a fixed 32px disc row and a label.
- **Current stop:** 32px disc, enamel fill, 6px signal ring, 6px translucent yellow halo, bold yellow label, `aria-current="step"`.
- **Done stop:** 20px solid signal disc, medium white label, scales 125% on hover; tappable to go back.
- **Next stop:** 20px enamel disc with a 3px mist ring and a semibold white label, so band and "Next" button point at the same place.
- **Later stops:** 20px enamel disc with a 3px rule-colour ring, mist label; aria-disabled when unreachable.
- **Travelled line:** a yellow overlay on the rule-colour line whose width animates from the previous stop to the current one (`width` over 300ms, `cubic-bezier(0.22, 1, 0.36, 1)`), the shell's one motion moment. Discs transition transform, colour and shadow over 200ms. Reduced motion collapses all of it to near zero.
- When the flow is complete the current stop is drawn as done.

### Action Bar
Sticky bottom bar on 95% paper with blur and a top border, content capped at 768px, 12px gap. Follows the One Primary Rule.

### Toasts
Sonner, bottom-centre, offset `calc(env(safe-area-inset-bottom) + 96px)` so they sit just above the action bar and never cover the band. Enamel plate (sign fill, sign-line border, 12px radius), white 15px text, mist descriptions, 16px lucide status icons. Direction follows the language. Errors stay 5 seconds.

### Cards and Rows
White card, 1px border, 2xl radius. Library rows: 54×72px thumbnail (lg radius), 17px semibold name with `dir="auto"`, a 10px status dot (teal when ready), 14px status line, 13px relative date, and a 44px overflow menu at the end. Menu items are at least 44px with 16px text and 20px icons.

### Segmented Choices
Export's kind switch is Tabs at 48px in an xl track. Page size and quality are outline ToggleGroups with no spacing: 44px items, 15px text, the selected item filled teal with semibold white text.

### Inputs
44px high, lg radius, input-colour border, transparent fill, 16px text; focus shows the ring.

### Filter Picker
Four equal tiles in a grid; each a 3:4 preview (square in the compact row) with a 2px frame that turns teal when selected, a 20px teal check disc at the top end, and a 14px (or 13px) label; the selected tile takes the seaglass accent.

### Corner Editor
Deepened enamel backdrop (sign mixed 40% toward black, 2xl radius; 2px brick ring when the shape is invalid). The cut-away area is dimmed with sign at 70%; the outline is 2.5px signal over a 5px dark under-stroke (dashed brick when not convex). Handles: 44px hit area, 28px visible ring of 3px signal over a translucent enamel fill; keyboard focus adds a sign-then-signal double halo. A 120px circular loupe with a signal rim appears while dragging.

## Do's and Don'ts

### Do:
- **Do** start every step screen with `StepShell`: the enamel band, the line map, "You are here: <step>" and a one-line instruction.
- **Do** keep exactly one primary in the action bar, full width at the end, with at most one secondary (secondary or outline) on the start side.
- **Do** use the touch (44px), cta (52px) and icon-touch (44px) button sizes for anything a thumb taps.
- **Do** reserve signal yellow (#ffd23f) for "you are here", the travelled line, done stops and the crop outline.
- **Do** use logical properties (`ms-`, `pe-`, `start-`, `end-`, `text-start`, `insetInlineStart`) and add `rtl:rotate-180` to every directional lucide icon (arrows, chevrons).
- **Do** wrap sizes and other Latin-number fragments shown inside Hebrew text in first-strong isolates (U+2068 … U+2069), as `formatSize` does.
- **Do** pass `className`, not `class`, to shadcn components and lucide icons; those components read and merge only `className` through `cn()`, so a `class` prop under Preact bypasses the merge and drops or clobbers their own classes. Native elements and Quire's own components (`SignBand`, `ActionBar`, `NextButton`, `FilterPicker`) take `class`.
- **Do** put toasts on the enamel palette, bottom-centre, 96px above the safe-area bottom.
- **Do** use the `.tabular` class for counts and sizes that update in place.

### Don't:
- **Don't** use a thin anonymous progress bar or unlabeled icon-only buttons for navigation; stops are labelled discs.
- **Don't** put a second filled primary button in the action bar, or move the primary to the start side.
- **Don't** use yellow as a button fill or for body text on paper.
- **Don't** use physical sides (`ml-`, `pr-`, `left-`, `text-left`) for layout outside the corner editor.
- **Don't** set interactive text below 15px or use shadcn's default `h-8` and `text-sm` buttons on Quire screens.
- **Don't** load fonts from a CDN; Assistant is self-hosted so the PWA works offline.
- **Don't** add logos, third-party marks, ads or upsell banners anywhere in the UI.
- **Don't** add motion beyond the travelled line, disc transitions and small fades, and never without the reduced-motion collapse.
