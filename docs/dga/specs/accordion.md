# Accordion (page `816:699`, set `1147:60874`)

Figma calls: `get_metadata` page; `get_variable_defs` `1147:60874`; `get_design_context` on `1147:60871` (Medium, Trailing, Default, Expanded, Flush=False), `1147:61066` (Large, Trailing, Hovered, collapsed, Flush=True; the response also carried the Default flush variant `1147:61048`), `1147:62011` (Small, Leading, Focused, collapsed, Flush=False). No screenshot.

## Variables

Raw, `get_variable_defs` on `1147:60874`:

```json
{"Text/text-default":"#161616","Size/Text/typo-size-text-md":"16","Font Wieght/font-weight-semibold":"Semibold","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-md":"16","Line Height/Text/line-heights-text-md":"24","Text md/Semibold":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-semibold, size: Size/Text/typo-size-text-md, weight: 600, lineHeight: Line Height/Text/line-heights-text-md, letterSpacing: 0)","Icon/icon-default":"#161616","Global/spacing-xl":"16","Border/border-neutral-primary":"#d2d6db","Global/spacing-lg":"12","Global/spacing-md":"8","Button/button-background-neutral-hovered":"#f3f4f6","Button/button-background-neutral-pressed":"#e5e7eb","Border/border-black":"#161616","Global/text-default-disabled":"#9da4ae","Global/icon-default-disabled":"#9da4ae","Text/text-primary-paragraph":"#384250","Font Wieght/font-weight-regular":"Regular","Text md/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-md, weight: 400, lineHeight: Line Height/Text/line-heights-text-md, letterSpacing: 0)","Global/spacing-6xl":"48","Global/spacing-3xl":"24","Global/spacing-none":"0","Global/spacing-4xl":"32","Background/background-white":"#ffffff"}
```

## Variants

Accordion `1147:60874` (one accordion item; 360 variants):

| axis | values |
|---|---|
| RTL | False, True |
| Size | Large (header 56px), Medium (48px), Small (40px) |
| Icon alignment | Trailing, Leading |
| State | Default, Hovered, Pressed, Focused, Disabled |
| Expanded | False, True |
| Flush | False, True |

Accordion list `1188:65307`: RTL False `1188:65306` (378 x 280), True `1188:65305`. Not read.

LTR ids, Trailing, Flush=False, collapsed: Large Default `1147:60973`, Hovered `1147:60991`, Pressed `1147:62358`, Focused `1147:61012`, Disabled `1147:61030`; Medium Default `1147:60979`; Small Default `1147:60985`. Expanded Default: Large `1147:60867`, Medium `1147:60871`, Small `1147:60868`. Flush=True collapsed Default: Large `1147:61048`, Medium `1147:61054`, Small `1147:61060`; Flush expanded Large `1147:60882`. Leading collapsed Default: Large `1147:61960`, Medium `1147:61966`, Small `1147:61972`.

## Spec

### Item
- Column, width 366px in the samples. `border-top: 1px solid border/border-neutral-primary` #d2d6db on every item (read on all three variants, flush or not). No bottom border on the item itself, no radius, no background (the set has `background/background-white` available; not seen applied), no shadow.
- There is no "contained" (boxed/card) variant. The only style axis is Flush.

### Header
- Row, `align-items:center`, `gap: global/spacing-xl` 16px.
- Title: **Text md/Semibold 16px / 24px weight 600 at every size** (the set contains no other heading size), `text/text-default` #161616, flex 1.
- Padding-y sets the size; padding-x depends on Flush:

| Size | header height | padding-y | padding-x Flush=False | padding-x Flush=True |
|---|---|---|---|---|
| Large | 56px | `global/spacing-xl` 16px (read) | 16px (inferred) | `global/spacing-none` 0 (read) |
| Medium | 48px | `global/spacing-lg` 12px (read) | `global/spacing-xl` 16px (read) | 0 (inferred) |
| Small | 40px | `global/spacing-md` 8px (read) | `global/spacing-xl` 16px (read) | 0 (inferred) |

### Chevron
- 16 x 16px at every size read (Small, Medium, Large), icon fill `Icon/icon-default` #161616.
- Trailing: after the title (end of the row). Leading: before the title (start of the row), same 16px gap.
- Collapsed = `arrow-down-01`; Expanded = `arrow-up-01`. Figma swaps the icon; in code that is a 180deg rotation of one chevron (rotation itself is inferred, there is no motion spec).

### Expanded body ("Accordion content")
- Read on Medium / Trailing / Flush=False: `padding: 8px 48px 24px 16px` = top `global/spacing-md` 8, right `global/spacing-6xl` 48, bottom `global/spacing-3xl` 24, left `global/spacing-xl` 16.
- Text: Text md/Regular 16px / 24px weight 400, `text/text-primary-paragraph` #384250.
- No divider between header and body.
- Flush=True body padding was not read. Expanded flush samples are 24px shorter than non-flush at each size, and `global/spacing-none` 0 and `global/spacing-4xl` 32 are in the set, so the left padding is presumably 0 (inferred). Leading-icon body indent also not read.

## States

| State | what changes (Flush=False unless noted) |
|---|---|
| Default (read) | no header background; title #161616; chevron #161616 |
| Hovered (read, Flush=True Large) | a "Background" layer `button/button-background-neutral-hovered` #f3f4f6 with `mix-blend-mode: multiply` behind the header; in Flush it is `inset: 0 -16px`, i.e. it bleeds 16px past each side of the zero-padded header. `cursor:pointer`. Non-flush: same fill over the header box (inferred). |
| Pressed (inferred from tokens) | same layer with `button/button-background-neutral-pressed` #e5e7eb |
| Focused (read, Small Leading) | header gets `border: 2px solid border/border-black` #161616 (square corners, drawn on the header only, not the body); item keeps its 1px top border |
| Disabled (inferred from tokens) | title `global/text-default-disabled` #9da4ae, chevron `global/icon-default-disabled` #9da4ae |
