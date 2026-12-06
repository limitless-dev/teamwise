# Pagination (page `225:7288`)

Figma calls: `get_metadata` page; `get_design_context` on the set frame `7936:16660` (_PaginationItem, all 24 variants); `get_variable_defs` `7936:8133` (Pagination); `get_design_context` `8115:43415` (Pagination, Meduim, LTR). No screenshot.

## Variables

Pagination set `7936:8133` (raw):

```json
{"Icon/icon-default":"#161616","Button/buttons-lg-gap":"4","Button/buttons-lg-padding":"16","Global/spacing-none":"0","Radius/radius-sm":"4","Text/text-default":"#161616","Size/Text/typo-size-text-md":"16","Font Wieght/font-weight-regular":"Regular","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-md":"16","Line Height/Text/line-heights-text-md":"24","Text md/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-md, weight: 400, lineHeight: Line Height/Text/line-heights-text-md, letterSpacing: 0)","radius-full":"9999","Background/background-primary":"#1b8354","Pagination/pagination-Item-lg-padding":"8","Border/border-black":"#161616","Pagination/pagination-Items-padding":"8","Button/buttons-sm-gap":"4","Button/buttons-sm-padding":"8","Size/Text/typo-size-text-sm":"14","Paragraph Spacing/Text/paragraph-spacing-text-sm":"14","Line Height/Text/line-heights-text-sm":"20","Text sm/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-sm, weight: 400, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","Pagination/pagination-Item-sm-padding":"4","Button/buttons-md-gap":"4","Button/buttons-md-padding":"12","Pagination/pagination-Item-md-padding":"6","pagination-Item-md-radius":"4","Background/background-white":"#ffffff"}
```

Extra tokens seen only in the _PaginationItem design context (hover / focus / opened states): `background/background-neutral-100` #f3f4f6, `border/border-neutral-primary` #d2d6db, `global/spacing-md` 8px.

## Variants

| set | axes |
|---|---|
| Pagination `7936:8133` | RTL False/True; Size Small (226 x 24) `8115:35715`, Meduim [sic] (272 x 32) `8115:43415`, Large (291 x 40) `7931:8130` |
| _PaginationItem `7936:16660` | State: Default, Hovered, Focsed [sic], Current Page (Overflow=No only), Opened (Overflow=Yes only); Size: Small, Meduim, Large; Overflow: No, Yes |

**No Disabled state** on the item, and the Pagination set has no variant with a disabled prev/next button.

## Spec

### Container
`display:flex; align-items:flex-start; gap: pagination/pagination-items-padding` 8px (same at every size, one token); padding 0. Order in the sample: Prev button, `1` (current), `2`, `3`, `...` (overflow), `999`, Next button.

### Page item

| Size | box | padding | text style |
|---|---|---|---|
| Small | 24px high, `min-width: 24px` | `pagination/pagination-item-sm-padding` 4px | Text sm/Regular 14px / 20px weight 400 |
| Meduim | 32 x 32 (`min-width: 32px`) | `pagination/pagination-item-md-padding` 6px | Text md/Regular 16px / 24px weight 400 |
| Large | 40 x 40 (`min-width: 40px`) | `pagination/pagination-item-lg-padding` 8px | Text md/Regular 16px / 24px weight 400 |

- Radius `radius/radius-sm` 4px (Meduim overflow uses `pagination-item-md-radius` 4px).
- Text `text/text-default` #161616, centred, `white-space:nowrap`. The weight stays Regular for the current page.

### Current page
Not a filled box. The item keeps no background and the same #161616 Regular text; a "Selector" bar sits at the bottom edge: `height: 3px; border-radius: radius-full; background: background/background-primary` #1b8354, horizontally centred.

| Size | bar width | bar top offset |
|---|---|---|
| Small | 16px | 22px (bottom of bar at 25px, 1px below the 24px box) |
| Meduim | 24px (left 4px) | 26.5px |
| Large | 24px | 37px |

### Ellipsis (Overflow=Yes)
A bordered item with the text `...` (three full stops, same text style): `border: 1px solid border/border-black` #161616, radius 4px, same box size as a page item. It is a control, not static text: its "Opened" state shows a page-jump menu.

- Opened: `background/background-neutral-100` #f3f4f6 + `border: 2px solid border/border-black` #161616, and a dropdown: positioned `left: -2px`, `top` 38px (Large) / 28px (Meduim) / 20px (Small) from the item's top; `background/background-white`, `border: 1px solid border/border-neutral-primary` #d2d6db, radius 4px, padding 4px, shadow `0 20px 24px -4px rgba(16,24,40,0.08), 0 8px 8px -4px rgba(16,24,40,0.03)`; rows are Dropdown List Items 60px wide, padding 8px, gap 8px, radius 4px, Text sm/Regular 14px / 20px #161616, the selected row has a 20px check icon.

### Prev / Next
Instances of Button (icon only, no border, no fill at rest): Meduim is 32 x 32 (`min/max` 32px), radius `radius/radius-sm` 4px, 20px icon box, icons `arrow-left-01` (prev) and `arrow-right-01` (next), icon colour `Icon/icon-default` #161616 (from the variables). Small and Large were not read: by the tokens in the set they are the Small (24px, `button/buttons-sm-padding` 8) and Large (40px, `button/buttons-lg-padding` 16) icon buttons (inferred).

## States

| State | page item (Overflow=No) | ellipsis item (Overflow=Yes) |
|---|---|---|
| Default | no background, no border | `border: 1px solid` #161616 |
| Hovered | `background/background-neutral-100` #f3f4f6, `cursor:pointer` | #f3f4f6 + 1px #161616 border |
| Focsed (focused) | `border: 2px solid border/border-black` #161616, no fill | #f3f4f6 + 2px #161616 border |
| Current Page | 3px #1b8354 bar under the number, no fill | n/a |
| Opened | n/a | #f3f4f6 + 2px #161616 border + dropdown |
| Disabled | not in Figma | not in Figma |
