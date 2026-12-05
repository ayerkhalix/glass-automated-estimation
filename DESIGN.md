---
name: "Manalo Glass and Aluminum Trading · Fabrication Studio"
description: "The visual system for opening schedules, estimates, stock cutting plans, and quotations."
colors:
  brand-blue: "oklch(62% .19 250)"
  brand-sky: "oklch(72% .17 240)"
  brand-ink: "oklch(17% .045 258)"
  brand-ink-panel: "oklch(23% .06 258)"
  accent: "#0d5fa6"
  accent-strong: "#084b86"
  accent-soft: "#e7f2fd"
  accent-ink: "#fff"
  bg: "oklch(97.5% .008 245)"
  surface: "#fff"
  soft: "#f5f8fc"
  canvas: "#edf3f8"
  text: "oklch(20% .04 255)"
  muted: "oklch(50% .03 255)"
  border: "oklch(88% .015 245)"
  line: "#e2e9f1"
  draft-selected: "#c8e1f4"
  draft-ink: "#285377"
  danger: "#a7352d"
  danger-soft: "#fff0ee"
  dark-bg: "#101b2b"
  dark-surface: "#16253a"
  dark-soft: "#1b2d45"
  dark-canvas: "#1b3048"
  dark-text: "#edf4fc"
  dark-muted: "#b6c8df"
  dark-border: "#38516a"
  dark-line: "#2b4057"
  dark-rail: "#0a1323"
  dark-accent: "#8dd0ff"
  dark-accent-strong: "#b4e0ff"
  dark-accent-soft: "#243f5a"
  dark-accent-ink: "#0b243e"
  dark-danger: "#ffb5ab"
  dark-danger-soft: "#492a29"
  paper-ink: "#162538"
  paper-muted: "#4f6175"
  paper-line: "#d6e0ea"
  paper-wash: "#edf5fc"
typography:
  display:
    fontFamily: '"Montserrat Variable", "Manrope Variable", sans-serif'
    fontSize: "25px"
    fontWeight: 750
    lineHeight: 1.22
    letterSpacing: "-.033em"
  headline:
    fontFamily: '"Montserrat Variable", "Manrope Variable", sans-serif'
    fontSize: "17px"
    fontWeight: 750
    lineHeight: 1.35
    letterSpacing: "-.024em"
  body:
    fontFamily: '"Manrope Variable", "Segoe UI", Arial, sans-serif'
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.48
    fontFeature: '"tnum"'
  label:
    fontFamily: '"Manrope Variable", "Segoe UI", Arial, sans-serif'
    fontSize: "12px"
    fontWeight: 750
  button:
    fontFamily: '"Manrope Variable", "Segoe UI", Arial, sans-serif'
    fontSize: "13px"
    fontWeight: 750
  letterhead-script:
    fontFamily: '"Allura", cursive'
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1
rounded:
  status: "5px"
  navigation: "6px"
  control: "7px"
  panel: "8px"
  dialog: "11px"
  sheet: "12px"
spacing:
  field-gap: "5px"
  control-gap: "7px"
  action-gap: "8px"
  form-grid-gap: "13px"
  report-gap: "16px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "7px 12px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.accent-strong}"
    textColor: "{colors.accent-ink}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "7px 12px"
    height: "36px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "7px 12px"
    height: "36px"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "8px 10px"
    height: "37px"
  status:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.muted}"
    rounded: "{rounded.status}"
    padding: "3px 8px"
  status-draft:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.accent}"
    rounded: "{rounded.status}"
    padding: "3px 8px"
  navigation:
    backgroundColor: "{colors.brand-ink}"
    textColor: "{colors.dark-text}"
    rounded: "{rounded.navigation}"
    padding: "0 10px"
    height: "41px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.panel}"
  drawing-stage:
    backgroundColor: "{colors.canvas}"
  quotation:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.paper-ink}"
    rounded: "{rounded.panel}"
    padding: "27px 28px"
---

# Manalo Glass and Aluminum Trading Design System

## Overview

**Creative North Star: "An architectural drafting desk"**

The opening elevation anchors the work. A navy project rail, indexed openings, a dimensioned drawing, and a contextual inspector give estimators stable places to look as they move from drafting to material lists and quotations. Aligned technical labels and light dividers carry the same order across the workspace and customer documents.

The studio carries the official Manalo Glass identity through its logo, favicon, colors, and type families. The logo appears in the desktop rail, mobile header, shop entry, and the quotation’s default letterhead. Source assets are stored at `public/brand/manalo-glass-logo.png` and `src/app/icon.png`. [Official Manalo Glass website](https://manaloglasspalawan.com/)

**Key Characteristics:**

- Navy navigation and cool, neutral work surfaces.
- Blue actions and selection states.
- Dimension lines and tabular figures for opening sizes, quantities, and prices.
- A white quotation with a compact Manalo Glass letterhead.

## Colors

### Primary

- **Brand Ink** and **Brand Ink Panel** establish the navy rail and its hover state.
- **Brand Blue** outlines a selected glass pane and **Brand Sky** identifies the live workspace.
- **Action Blue** uses the studio’s deeper blue for primary buttons, selected tabs, links, and keyboard focus in light mode. The matching wash marks selected items and draft status. In dark mode, lighter action blues pair with dark button text and a deeper selection wash.

### Neutral

- Light blue-gray surrounds white panels, and the separate drawing canvas establishes a quiet field for the elevation. Use the main ink for values, muted ink for metadata, and fine rules between rows.
- Dark mode uses navy panels, a distinct canvas, and pale text. The rail uses the deepest navy in this theme.
- Customer quotations use a white sheet in either theme. The paper palette pairs dark ink, gray-blue rules, and a light blue table header with Action Blue for the letterhead rule and total.

**The Status Color Rule.** Use the error color with a readable message for invalid inputs and save failures. Use text and shape to reinforce active tabs, the selected opening, and the current navigation entry.

## Typography

- **Montserrat** carries the company name and workspace headings. Main headings use 25 px, with 22 px at narrow widths. Section headings typically use 17 px.
- **Manrope** carries interface copy, data tables, labels, and quote details. The base is 14 px, controls are commonly 12–13 px, and table headings use 11 px.
- **Allura** carries the 18 px “Fabrication Studio” descriptor under the company name on the quotation.

**The Numeric Alignment Rule.** Use tabular figures for measurements and currency. Align comparable prices and amounts to the right.

## Layout

The desktop shell uses a 216 px project rail with a separate main column. The header retains the project name above the workflow tabs. The rail collapses to 69 px at intermediate widths and opens as a drawer at 900 px and below.

The designer puts the opening index, elevation, and inspector in a three-column layout. At 1030 px and below, the drawing stays in view while a chooser reveals an auxiliary pane. At 640 px and below, the auxiliary pane opens as a bottom sheet. The grid behind the drawing uses 21 px minor intervals and 84 px major intervals.

The quotation preview pairs the paper with pricing controls on wide screens and stacks the controls below the paper on narrower screens. A4 print styles remove the app shell and pricing controls and repeat table headers when necessary.

## Elevation & Depth

Tonal changes and one-pixel borders separate the rail, work surface, canvas, and tables. The modal and toast use shadows because they overlay the workspace. The quotation uses a flat white surface and a two-pixel blue rule across its letterhead.

## Shapes

Use 7 px corners for buttons and inputs, 8 px for workspace panels, and 5 px for compact status labels. Dialogs use 11 px corners. The mobile bottom sheet uses 12 px corners along its top edge. The opening elevation follows the actual frame geometry.

## Components

### Buttons and fields

Primary buttons use Action Blue and its hover shade. Secondary buttons use a bordered surface. Ghost buttons use a transparent resting state and a tinted hover state. Buttons use a 36 px minimum height and fields use a 37 px minimum height on the desktop. A 2 px focus outline sits 3 px clear of the control.

### Navigation and status

The rail combines an icon with a short label. The selected entry uses a filled navy tile and pale-blue icon. A blue underline identifies the active project tab. Compact labels keep draft and plan status readable beside the project name or calculation.

### Elevation and quotation

The drawing shows the opening tag, dimensions, and pane divisions. The selected pane uses a blue fill against the gridded canvas. The quotation combines the saved business identity, numbered revision, opening thumbnails, quantities, and right-aligned amounts. A saved shop logo takes the place of the default Manalo Glass artwork when present.

## Do's and Don'ts

- Do preserve the proportions and colors of the official artwork.
- Do use the action-blue token and theme-specific focus treatment for controls.
- Do keep the quotation legible on white paper in either workspace theme.
- Do reserve Allura for the quotation’s “Fabrication Studio” descriptor.
