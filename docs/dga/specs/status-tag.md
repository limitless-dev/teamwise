# Status Tag (set `5698:52957`, page `12:539`)

Figma calls in this run: 5 `get_design_context` (`5698:52958`, `5698:52961`, `5698:53045`, `5698:53066`, `5698:52976`). No screenshot.

## Variables

`get_variable_defs` was NOT run in this run (the brief said the set's variables were already captured by the caller). The tokens below are the ones that appeared, with their fallback values, in the five design contexts read here. It is not the full set.

```json
{
  "tag/tag-background-neutral-light": "#f9fafb",
  "tag/tag-background-error-light": "#fef3f2",
  "tag/tag-background-success": "#067647",
  "tag/tag-text-neutral": "#1f2a37",
  "tag/tag-text-error": "#912018",
  "text/text-oncolor-primary": "white",
  "global/spacing-none": "0px",
  "global/spacing-md": "8px",
  "global/spacing-xl": "16px",
  "radius-full": "9999px",
  "font-family/font-family-text": "IBM Plex Sans Arabic",
  "font-wieght/font-weight-medium": "500 (Medium)",
  "size/text/typo-size-text-md": "16px",
  "line-height/text/line-heights-text-md": "24px",
  "size/text/typo-size-text-2xs": "10px",
  "line-height/text/line-heights-text-2xs": "14px"
}
```

## Variants

| axis | values |
|---|---|
| RTL | False, True |
| Style | Neutral, Blue, Yellow, Green, Red |
| Status | Subtle, Ghost, Inverted |
| Size | Medium, Small, x Small |

No State axis (no hover / focus / disabled variants). Props exposed: `labelEn` (text, default "Status").

## Spec

Layout (all variants): `display:flex; align-items:center; gap: global/spacing-md 8px; border-radius: radius-full 9999px; padding-y: global/spacing-none 0`. No border, no shadow. Children: a 10 x 10 px circle named "Status indicator", then the label (`text-align:center; white-space:nowrap`).

| Size | height | padding-x Subtle / Inverted | padding-x Ghost | dot | gap | text style |
|---|---|---|---|---|---|---|
| Medium | 32px | `global/spacing-xl` 16px | 0 (`global/spacing-none`) | 10px | 8px | Text md/Medium: 16px / 24px, weight 500 |
| Small | 24px | `global/spacing-md` 8px (read in the earlier run from `5698:52967`) | 0 (inferred: Ghost sample is 16px narrower) | 10px (earlier run) | 8px | Text sm/Medium: 14px / 20px, weight 500 (earlier run) |
| x Small | 20px | `global/spacing-md` 8px | 0 (inferred: Ghost sample is 16px narrower) | 10px | 8px | Text 2xs/Medium: 10px / 14px, weight 500 |

The dot is 10px at every size, including x Small (read at Medium and x Small in this run, Small in the earlier run).

Font family token `font-family/font-family-text` = IBM Plex Sans Arabic. Letter spacing 0.

### Colour per Status (what was read)

| Variant read | background | text | dot (hex from the exported SVG fill; token name not exposed by the tool) |
|---|---|---|---|
| Neutral / Subtle | `tag/tag-background-neutral-light` #f9fafb | `tag/tag-text-neutral` #1f2a37 | #4D5761 |
| Neutral / Ghost | none (transparent, no padding) | `tag/tag-text-neutral` #1f2a37 | #4D5761 |
| Red / Subtle | `tag/tag-background-error-light` #fef3f2 | `tag/tag-text-error` #912018 | #912018 (same hex as `tag/tag-text-error`) |
| Green / Inverted | `tag/tag-background-success` #067647 | `text/text-oncolor-primary` white | white at 60% opacity (`fill="white" fill-opacity="0.6"`) |

### Pattern for the colours not read (inferred from the four above; confirm names against the captured variables)

- Subtle: bg `tag/tag-background-<x>-light`, text `tag/tag-text-<x>`, dot = the text colour for coloured styles (Red read; Green/Yellow/Blue inferred). Neutral is the exception: the dot is #4D5761, lighter than the text #1f2a37.
- Ghost: no background, zero horizontal padding, same text and dot as Subtle (read for Neutral only; coloured ones inferred).
- Inverted: bg `tag/tag-background-<x>` (solid), text `text/text-oncolor-primary` white, dot white 60% (read for Green only; others inferred).
- Style name to token name: Green = `success`, Red = `error` (both read). Yellow = `warning`, Blue = `info` (inferred).

## States

None in Figma. The component is not interactive.
