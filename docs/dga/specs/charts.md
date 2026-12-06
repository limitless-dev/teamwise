# Charts (page `19850:4603`)

Variables only, as briefed. Figma calls: `get_metadata` page; `get_variable_defs` on `20449:2499` (Pie, Series 6, Style Color=Color), `20335:716` (Pie, Series 6, Style Color=Brand), `20470:1259` (Line Chart set), `20470:1382` (Bar Chart set), `20302:3916` (_Y-axis line set). No design context, no screenshot.

Important caveat: `get_variable_defs` lists tokens in the order it meets them while walking the layers. The series orders below are that listing order. It is the most likely series order, but no layer was read to confirm which slice or line uses which colour, so treat the ORDER as (inferred) and the SET of colours as read.

## Variables

Pie Chart, 6 series, Style Color=Color (`20449:2499`), raw:

```json
{"Background/background-white":"#ffffff","Charts/Charts-Yellow":"#fdb022","Charts/Charts-Blue":"#53b1fd","Charts/Charts-Green":"#88d8ad","Charts/Charts-Red":"#f97066","Charts/Charts-Gold":"#f7d54d","Charts/Charts-Lavendar":"#80519f","Text/text-primary-paragraph":"#384250","Size/Text/typo-size-text-sm":"14","Font Wieght/font-weight-regular":"Regular","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-sm":"14","Line Height/Text/line-heights-text-sm":"20","Text sm/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-sm, weight: 400, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","spacing-md":"8","Global/spacing-lg":"12","Global/spacing-3xl":"24"}
```

Pie Chart, 6 series, Style Color=Brand (`20335:716`), raw:

```json
{"Background/background-primary":"#1b8354","Background/background-success":"#079455","Background/background-nav header":"#14573a","Background/background-SA-Flag":"#074d31","Background/background-primary-400":"#54c08a","Charts/Charts-Green-Primary 200":"#b8eacb","Text/text-primary-paragraph":"#384250","Size/Text/typo-size-text-sm":"14","Font Wieght/font-weight-regular":"Regular","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-sm":"14","Line Height/Text/line-heights-text-sm":"20","Text sm/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-sm, weight: 400, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","spacing-md":"8","Global/spacing-lg":"12","Global/spacing-3xl":"24"}
```

Line Chart set (`20470:1259`), raw:

```json
{"Background/background-primary":"#1b8354","Text/text-primary-paragraph":"#384250","Size/Text/typo-size-text-sm":"14","Font Wieght/font-weight-regular":"Regular","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-sm":"14","Line Height/Text/line-heights-text-sm":"20","Text sm/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-sm, weight: 400, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","spacing-md":"8","spacing-lg":"12","Font Wieght/font-weight-medium":"Medium","Text sm/Medium":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-medium, size: Size/Text/typo-size-text-sm, weight: 500, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","Global/spacing-md":"8","Global/spacing-none":"0","Border/border-background-white":"#f3f4f6","Global/spacing-3xl":"24","Global/spacing-4xl":"32","Background/background-black":"#161616","Alpha/alpha-black-0":"#16161600","Background/background-SA-Flag":"#074d31","Border/border-primary":"#1b8354","Border/border-primary-light":"#b8eacb"}
```

Bar Chart set (`20470:1382`), raw:

```json
{"Text/text-primary-paragraph":"#384250","Size/Text/typo-size-text-sm":"14","Font Wieght/font-weight-regular":"Regular","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-sm":"14","Line Height/Text/line-heights-text-sm":"20","Text sm/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-sm, weight: 400, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","Background/background-neutral-200":"#e5e7eb","spacing-md":"8","Background/background-primary-400":"#54c08a","Background/background-primary":"#1b8354","spacing-lg":"12","Border/border-background-white":"#f3f4f6","Global/spacing-md":"8","Global/spacing-8xl":"80","Global/spacing-none":"0","Global/spacing-10xl":"128","Global/spacing-9xl":"96","Global/spacing-3xl":"24","Global/spacing-6xl":"48","Global/spacing-5xl":"40","Font Wieght/font-weight-medium":"Medium","Text sm/Medium":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-medium, size: Size/Text/typo-size-text-sm, weight: 500, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","Radius/radius-none":"0"}
```

_Y-axis line set (`20302:3916`, one horizontal grid line with an optional label), raw:

```json
{"Text/text-primary-paragraph":"#384250","Size/Text/typo-size-text-sm":"14","Font Wieght/font-weight-regular":"Regular","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-sm":"14","Line Height/Text/line-heights-text-sm":"20","Text sm/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-sm, weight: 400, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","Border/border-background-white":"#f3f4f6","Global/spacing-md":"8","Background/background-white":"#ffffff"}
```

## Variants

| frame | id | axes |
|---|---|---|
| Pie Chart | `20335:723` | RTL; Pie Chart = Series 1 to Series 6; Hole True/False (donut or pie); Style Color = Brand, Color. 500 x 284 |
| Line Chart | `20470:1259` | RTL (512 x 277) |
| Bar Chart | `20470:1382` | RTL (515 x 239) |
| _Line Chart | `20368:860` | Style = Line Wavy, Line Gradual (438 x 180) |
| _Bar Chart | `20466:5037` | RTL (392 x 256) |
| _Y-axis line | `20302:3916` | RTL; Label True/False (1216 x 22) |
| _Y-axis | `20302:3972` | RTL; Label (1216 x 173) |
| _X-axis | `20473:6563` | RTL (404 x 20) |
| _X-axis label | `20451:4912` | RTL (374 x 28) |
| _Y-axis label | `20451:4915` | RTL (28 x 240, rotated axis title) |
| _Legend | `20374:1893` | RTL (462 x 20) |
| _Mark | `20375:2298` | Square Yes/No (8 x 8 legend swatch: square or dot) |

## Spec

### Data-series colours

Categorical ("Style Color=Color"), in listing order:

| # | token | hex |
|---|---|---|
| 1 | `Charts/Charts-Yellow` | #fdb022 |
| 2 | `Charts/Charts-Blue` | #53b1fd |
| 3 | `Charts/Charts-Green` | #88d8ad |
| 4 | `Charts/Charts-Red` | #f97066 |
| 5 | `Charts/Charts-Gold` | #f7d54d |
| 6 | `Charts/Charts-Lavendar` | #80519f |

Brand / single-hue greens ("Style Color=Brand"), in listing order:

| # | token | hex |
|---|---|---|
| 1 | `Background/background-primary` | #1b8354 |
| 2 | `Background/background-success` | #079455 |
| 3 | `Background/background-nav header` | #14573a |
| 4 | `Background/background-SA-Flag` | #074d31 |
| 5 | `Background/background-primary-400` | #54c08a |
| 6 | `Charts/Charts-Green-Primary 200` | #b8eacb |

`Background/background-white` #ffffff appears in the pie sets (slice separator stroke and/or the donut hole, inferred).

Line chart: `Border/border-primary` #1b8354 and `Border/border-primary-light` #b8eacb (two line colours, primary and secondary series, inferred), `Background/background-primary` #1b8354 and `Background/background-SA-Flag` #074d31 (points / legend marks, inferred), `Background/background-black` #161616 with `Alpha/alpha-black-0` #16161600 (a dark-to-transparent gradient, e.g. the hover guide or tooltip, inferred).

Bar chart: bars `Background/background-primary` #1b8354 and `Background/background-primary-400` #54c08a (two series); `Background/background-neutral-200` #e5e7eb (bar track or baseline, inferred); `Radius/radius-none` 0, so bars have square corners.

### Axis and grid
- Grid line colour: `Border/border-background-white` #f3f4f6 (the only line colour in the `_Y-axis line` set, and present in both Line and Bar charts). Width was not read (inferred 1px).
- There is no separate darker axis-line colour in the Line or Bar chart sets: the axis baseline uses the same #f3f4f6, except the Bar chart also carries #e5e7eb.
- Axis tick labels: Text sm/Regular 14px / 20px weight 400, IBM Plex Sans Arabic, `Text/text-primary-paragraph` #384250.
- Axis titles / emphasised labels: Text sm/Medium 14px / 20px weight 500 (present in the Line and Bar chart sets), same #384250 (colour pairing inferred).
- Label to line gap `Global/spacing-md` 8px.

### Legend
- Text sm/Regular 14px / 20px #384250; mark 8 x 8px (square or round); gaps `spacing-md` 8px (mark to label) and `Global/spacing-lg` 12px or `Global/spacing-3xl` 24px between items (which is which was not read).

## States

Not read.
