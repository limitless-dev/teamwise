# Metric (page `19007:6084`, set `19332:693`)

Figma calls: `get_metadata` page, `get_variable_defs` `19332:693`, `get_design_context` `19332:692` (Small Chart), `19332:677` (Large Chart), `19007:6192` (_Change Type=02 Negative). No screenshot.

## Variables

Raw, from `get_variable_defs` on `19332:693` (the LTR+RTL Metric set; contains positive-trend tokens only, the defaults):

```json
{"Icon/icon-success":"#067647","radius-full":"9999","Icon/background-brand-light":"#f3fcf6","Text/text-primary-paragraph":"#384250","Size/Text/typo-size-text-sm":"14","Font Wieght/font-weight-medium":"Medium","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-sm":"14","Line Height/Text/line-heights-text-sm":"20","Text sm/Medium":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-medium, size: Size/Text/typo-size-text-sm, weight: 500, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","Global/spacing-md":"8","Icon/icon-default":"#161616","Button/buttons-md-gap":"4","Button/buttons-md-padding":"12","Global/spacing-none":"0","Radius/radius-sm":"4","Text/text-display":"#1f2a37","Size/Display/typo-size-display-md":"36","Font Wieght/font-weight-bold":"Bold","Font Family/font-family-display":"IBM Plex Sans Arabic","Paragraph Spacing/Display/paragraph-spacing-display-md":"36","Line Height/Display/line-heights-display-md":"44","Display md/Bold":"Font(family: \"Font Family/font-family-display\", style: Font Wieght/font-weight-bold, size: Size/Display/typo-size-display-md, weight: 700, lineHeight: Line Height/Display/line-heights-display-md, letterSpacing: -2)","Text/text-success":"#067647","spacing-xxs":"2","Text/text-secondary-paragraph":"#6c737f","Font Wieght/font-weight-regular":"Regular","Text sm/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-sm, weight: 400, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","Global/spacing-lg":"12","Background/background-success":"#079455","Border/border-success":"#067647","Background/background-white":"#ffffff","Border/border-neutral-primary":"#d2d6db","Text/text-default":"#161616","Global/spacing-xl":"16","Card/card-lg-gap":"24","radius-lg":"16","Background/background-card":"#ffffff","Shadows/shadow-md":"Effect(type: DROP_SHADOW, color: #1018280F, offset: (0, 2), radius: 4, spread: -2); Effect(type: DROP_SHADOW, color: #1018281A, offset: (0, 4), radius: 8, spread: -2)","Global/spacing-3xl":"24"}
```

Extra tokens seen only in the `_Change` Negative design context: `text/text-error` #b42318, `spacing-xs` 4px.

## Variants

| set | id | axes |
|---|---|---|
| Metric | `19332:693` | RTL: False, True; Style: Small Chart (360 x 241), Large Chart (360 x 293) |
| _Change | `19007:6182` | Type: 01, 02; Trend: Positive, Negative (65 x 24 / 67 x 24) |
| _Small Chart | `19007:6117` | Type: Wavy, Realistic, Straight, Layers; Trend: Positive, Negative (128 x 64) |
| _Large Chart | `23257:4729` | same axes (328 x 64) |

Variant ids: Metric Small Chart LTR `19332:692`, Large Chart LTR `19332:677`. _Change: 01 Positive `19007:6183`, 02 Positive `19007:6186`, 01 Negative `19007:6189`, 02 Negative `19007:6192`.

Boolean props on Metric: `showFeaturedIcon`, `showMoreButton`, `showInfo`, `showChange`, `showText`, `showChart`, `showActions`, `showSecondaryAction`; text props `labelEn` ("24h Views"), `percentage` ("50%"), `textEn` ("vs last month"); `swapFeaturedIcon`.

## Spec

### Card (both styles)
- width 360px (sample), `background/background-card` #ffffff, radius `radius-lg` 16px, padding `global/spacing-xl` 16px all sides, column, gap `card/card-lg-gap` 24px.
- No border. Shadow `Shadows/shadow-md`: `0 2px 4px -2px #1018280F, 0 4px 8px -2px #1018281A`. (The reference code rendered it as `drop-shadow(0 4px 4px rgba(16,24,40,0.1)) drop-shadow(0 2px 2px rgba(16,24,40,0.06))`; the style definition above is the source value.)

### Upper Section (row, items centre)
- Left: row gap `global/spacing-md` 8px: Featured icon (32 x 32 circle, `icon/background-brand-light` #f3fcf6, `radius-full`; 16px icon centred, fill #067647 = `Icon/icon-success`) then label.
- Label: Text sm/Medium 14px / 20px weight 500, `text/text-primary-paragraph` #384250.
- Right: "more" icon button 32 x 32, radius `radius/radius-sm` 4px, no fill, 20px icon `more-vertical` fill #161616 (`Icon/icon-default`).

### Value and trend
- Value: Display md/Bold 36px / 44px weight 700, letter-spacing -2% (rendered `-0.72px`), `text/text-display` #1f2a37, font `font-family-display` IBM Plex Sans Arabic.
- Info row: gap `global/spacing-md` 8px, items end: `_Change` then helper text.
- Helper text ("vs last month"): Text sm/Regular 14px / 20px weight 400, `text/text-secondary-paragraph` #6c737f.

### Layouts
- **Small Chart**: Body is a row (`gap 24px`, items end): left column (value, then Info row, gap `global/spacing-lg` 12px) takes the remaining width; the 128 x 64 chart sits at the right.
- **Large Chart**: Content row (`gap global/spacing-3xl` 24px, items centre): value at the left, Info row pushed to the right end (`justify-end`, items end); the 328 x 64 chart is a separate full-width row below.

### Trend (`_Change`)
| | Type 01 | Type 02 |
|---|---|---|
| icon | `arrow-up-02`, 24 x 24 box (the Negative icon was not read; presumably arrow-down, inferred) | `trade-down` / `trade-up`, 24 x 24 box |
| gap icon to text | `spacing-xxs` 2px | `spacing-xs` 4px |
| text | Text sm/Medium 14px / 20px weight 500 | same |
| Positive colour | text `text/text-success` #067647, icon fill #067647 | (inferred same) |
| Negative colour | (inferred same as Type 02) | text `text/text-error` #b42318, icon fill #B42318 |

Trend icon size: 24px box in `_Change`.

### Chart (sparkline)
- 64px tall; 128px (small) or 328px (large) wide.
- Line: stroke #067647 (`Border/border-success`), `stroke-width 2`, round caps. Area under it: linear gradient from #079455 (`Background/background-success`) to transparent, at `opacity 0.2`.
- Marker (optional, `showMarker`): 22px ring, border 2px #067647 at 20% opacity (1.571px in the large chart), with an inner dot inset 22.73% (12px): `background/background-white`, border 2px `border/border-success` #067647.
- Negative-trend chart colours were not read (inferred: the error equivalents, `border-error` / `background-error`).

### Actions Section (optional)
- Column gap `global/spacing-xl` 16px: a 1px Divider `border/border-neutral-primary` #d2d6db that spans the full 360px card width (it ignores the card padding), then a 32px-high row.
- Row: a 32 x 32 icon button (20px `settings-01` icon, #161616) at the start; a secondary outline button at the end: height 32px, padding-x `button/buttons-md-padding` 12px, radius `radius/radius-sm` 4px, border 1px `border/border-neutral-primary` #d2d6db, text Text sm/Medium 14px / 20px `text/text-default` #161616 ("View Report").

## States

None. The Metric set has no State axis; interactive parts are instances of Button.
