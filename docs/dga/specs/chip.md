# Chip (page `17196:1419`, set `17276:24471`)

Figma calls: `get_metadata` page; `get_variable_defs` `17276:24471`; `get_design_context` on `17276:24462` (Primary, Default, Medium), `17276:24410` (Primary, Selected, Large, Rounded; also returned Default Large Rounded `17276:24437`), `17276:24415` (Neutral, Hovered, Small; also returned Default `17276:24461`), `17276:24441` (Primary, Hovered, Medium), `17276:24450` (Primary, Focused, Medium). No screenshot.

## Variables

Raw, `get_variable_defs` on `17276:24471`:

```json
{"Text/text-primary-sa-flag":"#14573a","Size/Text/typo-size-text-2xs":"10","Font Wieght/font-weight-semibold":"Semibold","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-2xs":"12","Line Height/Text/line-heights-text-2xs":"14","Text 2xs/SemiBold":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-semibold, size: Size/Text/typo-size-text-2xs, weight: 600, lineHeight: Line Height/Text/line-heights-text-2xs, letterSpacing: 0)","Global/spacing-xs":"4","Global/spacing-lg":"12","Global/spacing-none":"0","Background/background-primary-50":"#f3fcf6","Radius/radius-sm":"4","Icon/icon-default":"#161616","Text/text-default":"#161616","Chip/chip-background-neutral-default":"#f3f4f6","Chip/chip-background-neutral-hovered":"#e5e7eb","Background/background-primary-200":"#b8eacb","Background/background-neutral-300":"#d2d6db","Button/button-background-primary-pressed":"#104631","Background/background-primary-400":"#54c08a","Text/text-oncolor-primary":"#ffffff","Chip/chip-background-neutral-selected":"#384250","Background/background-primary":"#1b8354","Chip/chip-background-neutral-focused":"#f3f4f6","radius-full":"9999","Radius/radius-full":"9999","Size/Text/typo-size-text-xs":"12","Font Wieght/font-weight-medium":"Medium","Paragraph Spacing/Text/paragraph-spacing-text-xs":"12","Line Height/Text/line-heights-text-xs":"18","Text xs/Medium":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-medium, size: Size/Text/typo-size-text-xs, weight: 500, lineHeight: Line Height/Text/line-heights-text-xs, letterSpacing: 0)","Size/Text/typo-size-text-md":"16","Paragraph Spacing/Text/paragraph-spacing-text-md":"16","Line Height/Text/line-heights-text-md":"24","Text md/Medium":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-medium, size: Size/Text/typo-size-text-md, weight: 500, lineHeight: Line Height/Text/line-heights-text-md, letterSpacing: 0)","Global/text-default-disabled":"#9da4ae","Global/background-disabled":"#e5e7eb","Chip/chip-background-on-color-default":"#ffffff","Chip/chip-background-on-color-hovered":"#ffffffcc","Chip/chip-background-on-color-pressed":"#ffffff99","Chip/chip-background-on-color-selected":"#ffffffb2","Global/text-default-oncolor-disabled":"#ffffff66","Chip/chip-background-on-color-diabled":"#ffffff33","Chip/chip-background-on-color-focused":"#ffffff"}
```

## Variants

| axis | values |
|---|---|
| RTL | False, True |
| State | Default, Hovered, Pressed, Selected, Focused, Disabled |
| Style | Primary, Neutral |
| Size | Small (h 20), Medium (h 24), Large (h 32) |
| Rounded | False, True |
| On-color | False, True |

Booleans: `showLeadIcon`, `showTrailIcon` (both off by default); `swapLeadIcon`, `swapTrailIcon`. There is no dedicated "close" variant: a removable chip is the trail icon slot swapped for an X.

LTR, Rounded=False, On-color=False ids. Primary: Small Default `17276:24457`, Medium Default `17276:24462`, Large Default `17276:24380`; Medium Hovered `17276:24441`, Pressed `17276:24449`, Selected `17276:24416`, Focused `17276:24450`, Disabled `17276:24399`. Neutral: Medium Default `17276:24392`, Hovered `17276:24401`, Pressed `17276:24385`, Selected `17276:24463`, Focused `17276:24436`, Disabled `17276:24417`. On-color Primary Medium Default `17276:24379`.

## Spec

Layout: `display:flex; align-items:center; justify-content:center; gap: global/spacing-xs` 4px; `padding: 0 global/spacing-lg` 12px at **every** size (read at Small, Medium and Large); no border.

| Size | height | text style | icon (lead / trail, incl. a close icon) |
|---|---|---|---|
| Small | 20px | Text 2xs/SemiBold 10px / 14px weight 600 | 10 x 10px |
| Medium | 24px | Text xs/Medium 12px / 18px weight 500 | 14 x 14px |
| Large | 32px | Text md/Medium 16px / 24px weight 500 | 18 x 18px |

Radius: Rounded=False `4px` (hard-coded in the layer; equals `radius/radius-sm`); Rounded=True `radius-full` 9999px.

Text is centred, `white-space:nowrap`.

## States

On-color=False. "read" = seen in a design context; others are matched from the token list by name.

| State | Primary background | Primary text | Neutral background | Neutral text |
|---|---|---|---|---|
| Default | `background/background-primary-50` #f3fcf6 (read) | `text/text-primary-sa-flag` #14573a (read) | `chip/chip-background-neutral-default` #f3f4f6 (read) | `text/text-default` #161616 (read) |
| Hovered | `background/background-primary-200` #b8eacb (read), `cursor:pointer` | #14573a (read) | `chip/chip-background-neutral-hovered` #e5e7eb (read) | #161616 (read) |
| Pressed | `background/background-primary-400` #54c08a (inferred) | not read | `background/background-neutral-300` #d2d6db (inferred) | #161616 (inferred) |
| Selected | `background/background-primary` #1b8354 (read) | `text/text-oncolor-primary` #ffffff (read) | `chip/chip-background-neutral-selected` #384250 (inferred) | #ffffff (inferred) |
| Focused | default background #f3fcf6 plus a "Focus outline": `border: 3px solid icon/icon-default` #161616, `inset: -4px`, radius `radius/radius-sm` 4px (read) | #14573a (read) | `chip/chip-background-neutral-focused` #f3f4f6 + the same outline (inferred) | #161616 |
| Disabled | `global/background-disabled` #e5e7eb (inferred) | `global/text-default-disabled` #9da4ae (inferred) | same (inferred) | same (inferred) |

`button/button-background-primary-pressed` #104631 is also in the set; where it is used was not read (possibly the Primary Pressed text or the selected-pressed fill).

On-color=True (none read; tokens by name): default `chip/chip-background-on-color-default` #ffffff, hovered #ffffffcc, pressed #ffffff99, selected #ffffffb2, focused #ffffff, disabled `chip/chip-background-on-color-diabled` [sic] #ffffff33 with text `global/text-default-oncolor-disabled` #ffffff66.
