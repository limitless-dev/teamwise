# Avatar (page `5699:53513`)

Figma calls: `get_metadata` page; `get_variable_defs` `5699:53529`; `get_design_context` on `5699:53545` (Initials, circle, 40px), `5699:53665` (Initials, square, 24px), `5699:53728` (Avatar Group, Stacked). No screenshot.

## Variables

Raw, `get_variable_defs` on the Avatar set `5699:53529`:

```json
{"radius/round":"9999","Button/button-background-neutral-default":"#f3f4f6","Border/border-white":"#ffffff","Icon/icon-default":"#161616","Global/spacing-none":"0","Text/text-default":"#161616","Size/Text/typo-size-text-xs":"12","Font Wieght/font-weight-semibold":"Semibold","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-xs":"12","Line Height/Text/line-heights-text-xs":"18","Text xs/Semibold":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-semibold, size: Size/Text/typo-size-text-xs, weight: 600, lineHeight: Line Height/Text/line-heights-text-xs, letterSpacing: 0)","Size/Text/typo-size-text-sm":"14","Paragraph Spacing/Text/paragraph-spacing-text-sm":"14","Line Height/Text/line-heights-text-sm":"20","Text sm/Semibold":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-semibold, size: Size/Text/typo-size-text-sm, weight: 600, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","Size/Text/typo-size-text-md":"16","Font Wieght/font-weight-medium":"Medium","Paragraph Spacing/Text/paragraph-spacing-text-md":"16","Line Height/Text/line-heights-text-md":"24","Text md/Medium":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-medium, size: Size/Text/typo-size-text-md, weight: 500, lineHeight: Line Height/Text/line-heights-text-md, letterSpacing: 0)","Size/Text/typo-size-text-xl":"20","Paragraph Spacing/Text/paragraph-spacing-text-xl":"20","Line Height/Text/line-heights-text-xl":"30","Text xl/Medium":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-medium, size: Size/Text/typo-size-text-xl, weight: 500, lineHeight: Line Height/Text/line-heights-text-xl, letterSpacing: 0)","Size/Display/typo-size-display-sm":"30","Font Wieght/font-weight-regular":"Regular","Font Family/font-family-display":"IBM Plex Sans Arabic","Paragraph Spacing/Display/paragraph-spacing-display-sm":"30","Line Height/Display/line-heights-display-sm":"38","Display sm/Regular":"Font(family: \"Font Family/font-family-display\", style: Font Wieght/font-weight-regular, size: Size/Display/typo-size-display-sm, weight: 400, lineHeight: Line Height/Display/line-heights-display-sm, letterSpacing: 0)","Size/Display/typo-size-display-md":"36","Paragraph Spacing/Display/paragraph-spacing-display-md":"36","Line Height/Display/line-heights-display-md":"44","Display md/Regular":"Font(family: \"Font Family/font-family-display\", style: Font Wieght/font-weight-regular, size: Size/Display/typo-size-display-md, weight: 400, lineHeight: Line Height/Display/line-heights-display-md, letterSpacing: -2)","Size/Text/typo-size-text-2xs":"10","Font Wieght/font-weight-bold":"Bold","Paragraph Spacing/Text/paragraph-spacing-text-2xs":"12","Line Height/Text/line-heights-text-2xs":"14","Text 2xs/Bold":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-bold, size: Size/Text/typo-size-text-2xs, weight: 700, lineHeight: Line Height/Text/line-heights-text-2xs, letterSpacing: 0)","radius/4":"4","radius/8":"8","Background/background-white":"#ffffff"}
```

Also seen in a design context (the optional ring; it is hidden by default so it is not in the list above): `alpha/alpha-black-20` rgba(22,22,22,0.2).

## Variants

Avatar `5699:53529` (42 variants, no RTL axis):

| axis | values |
|---|---|
| Type | Initials, Icon, Image |
| Square | False (circle), True (rounded square) |
| Size | 24px, 32px, 40px, 48px, 64px, 80px, 120px |

Boolean prop: `border` (default false) shows the "Ring" layer. Text prop `textEn` default "AB".

Avatar Group `5699:53727`: Stacked=True `5699:53728` (172 x 32), Stacked=False `5699:53735` (212 x 32).

Initials circle ids: 24 `5699:53595`, 32 `5699:53535`, 40 `5699:53545`, 48 `5699:53555`, 64 `5699:53565`, 80 `5699:53575`, 120 `5699:53585`. Initials square: 24 `5699:53665`, 32 `5699:53605`, 40 `5699:53615`, 48 `5699:53625`, 64 `5699:53635`, 80 `5699:53645`, 120 `5699:53655`. Icon circle 40 `5699:53540`; Image circle 40 `5699:53674`.

## Spec

### Sizes and initials text style

| Size | initials text style | source |
|---|---|---|
| 24px | Text 2xs/Bold 10px / 14px weight 700 | read |
| 32px | Text xs/Semibold 12px / 18px weight 600 | read (the "+99" avatar in the group) |
| 40px | Text sm/Semibold 14px / 20px weight 600 | read |
| 48px | Text md/Medium 16px / 24px weight 500 | inferred: the variables list the 7 text styles in the same order as the 7 sizes |
| 64px | Text xl/Medium 20px / 30px weight 500 | inferred, same reasoning |
| 80px | Display sm/Regular 30px / 38px weight 400 | inferred, same reasoning |
| 120px | Display md/Regular 36px / 44px weight 400, letter-spacing -2% | inferred, same reasoning |

### Shape
- Circle (Square=False): `radius/round` 9999px.
- Square=True: `radius/4` 4px at 24px (read). `radius/8` 8px is the only other radius in the set, so the larger sizes use 8px; the size at which it switches was not read (inferred).

### Layers
- "bg": `background: button/button-background-neutral-default` #f3f4f6 with `border: 2px solid border/border-white` #ffffff (always on, inside the box; it is what separates avatars when they overlap). For Type=Image the bg fill is `background/background-white` #ffffff and the image layer also carries the 2px white border, `object-fit: cover`.
- Initials: centred, `text/text-default` #161616, text-align centre. Placeholder inset 10% (40px), 12.5% (32px), 16.67% (24px), i.e. 4px on each side in all three.
- Type=Icon: not read. Icon colour token in the set is `Icon/icon-default` #161616 (inferred it is the placeholder person icon on the same #f3f4f6 fill).
- Optional "Ring" (`border` prop, default off): `border: 1px solid alpha/alpha-black-20` rgba(22,22,22,0.2), inset 0, same radius.
- **No status dot / presence indicator exists** in this component. No hover or focus variants.

### Group
- Row, `align-items:flex-start`, 32px avatars in the sample, last item is an Initials avatar with "+99" (Text xs/Semibold, #f3f4f6 fill).
- Stacked=True: each avatar except the last has `margin-right: -4px` (overlap 4px). Check: 6 x 32 - 5 x 4 = 172px = the frame width.
- Stacked=False: not read. Frame is 212px = 6 x 32 + 5 x 4, so the gap is 4px (inferred by arithmetic).
- Later avatars paint on top of earlier ones (default DOM order; no z-index reversal in the reference code).

## States

None in Figma.
