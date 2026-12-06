# Structured List (page `8818:451`)

Figma calls: `get_metadata` page; `get_design_context` on the set frame `9192:5705` (Structured List Row Cell, all variants); `get_design_context` `9192:5431` (Header Cell, LTR); `get_variable_defs` `9261:7435` (Structured List main set). No screenshot. The assembled list (`9261:7435` variants) was not read in a design context.

## Variables

Structured List main set `9261:7435` (raw; default states only, because the list instances are all in their default state):

```json
{"Table/table-cell-border":"#d2d6db","Table/table-text-head":"#384250","Size/Text/typo-size-text-xs":"12","Font Wieght/font-weight-medium":"Medium","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-xs":"12","Line Height/Text/line-heights-text-xs":"18","Text xs/Medium":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-medium, size: Size/Text/typo-size-text-xs, weight: 500, lineHeight: Line Height/Text/line-heights-text-xs, letterSpacing: 0)","size/8":"8","Global/spacing-none":"0","Global/spacing-md":"8","Global/spacing-xl":"16","Table/table-text-body":"#161616","Size/Text/typo-size-text-md":"16","Font Wieght/font-weight-regular":"Regular","Paragraph Spacing/Text/paragraph-spacing-text-md":"16","Line Height/Text/line-heights-text-md":"24","Text md/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-md, weight: 400, lineHeight: Line Height/Text/line-heights-text-md, letterSpacing: 0)","Table/table-cell-gap":"8","Table/table-cell-h-padding":"16","Table/table-cell-v-padding":"8","radius-xs":"2","Controls/control-border":"#6c737f","radius-md":"8","Radius/radius-md":"8"}
```

Extra tokens seen only in the Row Cell design context (interactive states): `table/table-background-hover-selected` #f9fafb, `table/table-background-disabled` #e5e7eb, `table/table-cell-border-inverse` #161616, `global/table-text-disabled` #9da4ae, `controls/control-primary-checked` #1b8354, `global/background-disabled` #e5e7eb, `global/border-disabled` #9da4ae.

## Variants

| set | id | axes |
|---|---|---|
| Structured List | `9261:7435` | RTL No/Yes; Compact No (684 x 304) / Yes (684 x 240); Contained No/Yes; Row divider Yes/No; Col divider Yes/No; Selectable No/Yes |
| Structured List Header | `9261:6628` | RTL (684 x 48) |
| Structured List Row | `9261:6903` | RTL; Compact No (64px) / Yes (48px) |
| Structured List Header Cell | `9192:5451` frame | RTL (228 x 48); booleans `icon`, `helpIcon`, `columnDivider`, `rowDivider` |
| Structured List Row Cell | `9192:5705` | RTL; State Default, Default (Selectable), Hovered (Selectable), Focused (Selectable), Disabled (Selectable); Compact; Selectable; Selected; booleans `columnDivider`, `rowDivider` |

The list is 1 header row (48px) + 4 body rows (64px, or 48px compact) x 3 columns of 228px in the samples. LTR list ids: default `9261:7296`; Selectable `9309:33875`; Contained `9261:8144`; Compact `9261:7436`; no dividers `9271:8231`.

## Spec

### Header cell
- `min-height: 48px; min-width: 100px; padding: 0 global/spacing-xl` 16px; row, `gap: 8px`, items centre.
- Text: Text xs/Medium 12px / 18px weight 500, `table/table-text-head` #384250, start-aligned.
- **No background fill** on the header cell (none in the code and no background token in the set).
- Optional leading icon 20px; optional help icon 24px at the end.
- Same dividers as the body cells (below).

### Body cell (row cell)
- `padding: table/table-cell-v-padding 8px table/table-cell-h-padding 16px`; `gap: table/table-cell-gap` 8px; items centre; `min-width: 100px`.
- `min-height: 64px` default, `48px` when Compact=Yes.
- Text: Text md/Regular 16px / 24px weight 400, `table/table-text-body` #161616, start-aligned, full cell width.
- Selectable=Yes: a Small checkbox (20 x 20, radius `radius-xs` 2px, border 1px `controls/control-border` #6c737f; checked fill `controls/control-primary-checked` #1b8354) sits before the text with the 8px gap, and the cell gets `cursor:pointer`.

### Dividers
- Row divider: 1px line along the cell's bottom edge, stroke #D2D6DB (`table/table-cell-border`), full width. Toggle: `Row divider`.
- Column divider: 1px x full height at the cell's end edge (right in LTR), `table/table-cell-border` #d2d6db. Toggle: `Col divider`. In the reference code every cell including the last column draws it.
- Dividers are drawn inside the cells as absolutely positioned layers, so they take no layout space.

### Contained
Not read. The only relevant token in the set is `radius-md` 8px, and there is no background or shadow token, so Contained=Yes is presumably an 8px-radius outline in `table/table-cell-border` #d2d6db around the list (inferred).

## States

Row cell, Selectable=Yes:

| State | background | text | other |
|---|---|---|---|
| Default (not selectable) | none | #161616 | no pointer |
| Default (Selectable) | none | #161616 | `cursor:pointer`; checkbox unchecked or checked |
| Hovered (Selectable) | `table/table-background-hover-selected` #f9fafb | #161616 | same fill whether Selected is Yes or No |
| Focused (Selectable) | none | #161616 | `border: 2px solid table/table-cell-border-inverse` #161616 on the cell; the cell's own dividers are hidden in this state |
| Disabled (Selectable) | `table/table-background-disabled` #e5e7eb | `global/table-text-disabled` #9da4ae | checkbox disabled: unchecked = 1px `global/border-disabled` #9da4ae outline; checked = `global/background-disabled` #e5e7eb fill |
| Selected=Yes | no background change at rest; the only difference is the checked checkbox | #161616 | hover uses the same #f9fafb |

There is no selected-row tint and no brand colour on rows; selection is shown by the checkbox only.
