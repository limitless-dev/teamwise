# Content Switcher (page `8330:33094`)

Figma calls: `get_metadata` page; `get_variable_defs` on `8421:70930` (_Content Switcher Item); `get_design_context` on `8654:15119` (Content Switcher, Medium), `8433:87128` (item Mid Hovered Medium), `8433:87293` (item First Focused Medium). No screenshot.

## Variables

`_Content Switcher Item` set `8421:70930` (raw; covers every size, state and OnColor):

```json
{"Text/text-default":"#161616","Size/Text/typo-size-text-md":"16","Font Wieght/font-weight-regular":"Regular","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-md":"16","Line Height/Text/line-heights-text-md":"24","Text md/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-md, weight: 400, lineHeight: Line Height/Text/line-heights-text-md, letterSpacing: 0)","Button/buttons-sm-padding":"8","radius-md":"8","Button/button-background-neutral-default":"#f3f4f6","Border/border-neutral-primary":"#d2d6db","Size/Text/typo-size-text-Ig":"18","Paragraph Spacing/Text/paragraph-spacing-text-Ig":"18","Line Height/Text/line-heights-text-Ig":"28","Text lg/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-Ig, weight: 400, lineHeight: Line Height/Text/line-heights-text-Ig, letterSpacing: 0)","Button/buttons-md-padding":"12","Size/Text/typo-size-text-xl":"20","Paragraph Spacing/Text/paragraph-spacing-text-xl":"20","Line Height/Text/line-heights-text-xl":"30","Text xl/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-xl, weight: 400, lineHeight: Line Height/Text/line-heights-text-xl, letterSpacing: 0)","Button/buttons-lg-padding":"16","Text/text-oncolor-primary":"#ffffff","Button/button-background-transparent-hovered":"#ffffff33","Border/border-transparent-10":"#ffffff1a","Button/button-background-neutral-hovered":"#f3f4f6","Button/button-background-black-default":"#0d121c","radius-none":"0","Border/border-white":"#ffffff","Border/border-black":"#161616","Button/button-background-primary-default":"#1b8354"}
```

## Variants

Content Switcher `8421:71014`: RTL False/True; OnColor False/True; Size Small (304 x 32), Medium (304 x 40), Large (304 x 48). Booleans `2nd Item`, `3rd Item` (so 2 to 4 items). LTR ids: Small `8421:71015`, Medium `8654:15119`, Large `8654:15168`; OnColor Small `8421:71020`, Medium `8654:15124`, Large `8654:15173`.

_Content Switcher Item `8421:70930`: RTL; Item Type First, Mid, Last; State Normal, Hovered, Selected, Focused; OnColor False, True; Size Small, Medium, Large. **There is no Disabled state.**

## Spec

This is a joined segmented control, not a pill container with a sliding thumb:

- **Container**: plain `display:flex; align-items:flex-start`. No background, no padding, no border, no gap, no shadow of its own. Its outer shape comes from the first and last items' corner radii.
- **Item**: `display:flex; align-items:center; justify-content:center`, `min-width: 76px` (set on the instances inside the Medium switcher), text centred, `white-space:nowrap`.

| Size | height | padding-x | text style |
|---|---|---|---|
| Small | 32px | `button/buttons-sm-padding` 8px (inferred from token + size) | Text md/Regular 16px / 24px weight 400 (inferred) |
| Medium | 40px (read) | `button/buttons-md-padding` 12px (read) | Text lg/Regular 18px / 28px weight 400 (read) |
| Large | 48px | `button/buttons-lg-padding` 16px (inferred) | Text xl/Regular 20px / 30px weight 400 (inferred) |

- Radius: `radius-md` 8px on the outer corners only. First item: top-left + bottom-left; Last item: top-right + bottom-right; Mid: `radius-none` 0.
- Dividers: Normal Mid has `border-left: 0.5px` and `border-right: 0.5px` `border/border-neutral-primary` #d2d6db; Normal Last has `border-left: 0.5px` of the same. (Two adjacent 0.5px borders make a 1px line.) No top/bottom border.
- Normal item: `background: button/button-background-neutral-default` #f3f4f6, text `text/text-default` #161616.
- Selected item: `background: button/button-background-black-default` #0d121c, text `text/text-oncolor-primary` #ffffff, no border, no shadow. Font weight stays Regular (400).

## States

OnColor=False:

| State | background | text | border / other |
|---|---|---|---|
| Normal (read) | `button/button-background-neutral-default` #f3f4f6 | `text/text-default` #161616 | 0.5px side dividers #d2d6db |
| Hovered (read) | `button/button-background-neutral-hovered` #f3f4f6 (same hex as normal; the token differs) | #161616 | same dividers; `cursor:pointer` |
| Selected (read) | `button/button-background-black-default` #0d121c | `text/text-oncolor-primary` #ffffff | none |
| Focused (read, First item) | `button/button-background-black-default` #0d121c | #ffffff | `border: 2px solid border/border-black` #161616 plus an inner "Focus outline": 1px `border/border-white` #ffffff, inset 0, inner radius 6px |
| Disabled | not in Figma | | |

OnColor=True (not read in a design context; tokens present in the set, mapping inferred): hover `button/button-background-transparent-hovered` #ffffff33, divider `border/border-transparent-10` #ffffff1a, text `text/text-oncolor-primary` #ffffff; `button/button-background-primary-default` #1b8354 is in the set and is presumably the OnColor backdrop or selected fill.
