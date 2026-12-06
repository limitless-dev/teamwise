# Search Box (page `19297:16294`, set `30150:90990`)

Figma calls: `get_metadata` page; `get_variable_defs` `30150:90990`; `get_design_context` `30150:91143` (Focused, Filled=True, Medium, Default style; the response also carried the Default state `30150:90991`). No screenshot.

## Variables

Raw, `get_variable_defs` on `30150:90990`:

```json
{"Form/field-text-label":"#161616","Size/Text/typo-size-text-sm":"14","Font Wieght/font-weight-regular":"Regular","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-sm":"14","Line Height/Text/line-heights-text-sm":"20","Text sm/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-sm, weight: 400, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","Form/label-gap":"4","Icon/icon-default":"#161616","Form/field-text-focused":"#384250","Size/Text/typo-size-text-md":"16","Paragraph Spacing/Text/paragraph-spacing-text-md":"16","Line Height/Text/line-heights-text-md":"24","Text md/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-md, weight: 400, lineHeight: Line Height/Text/line-heights-text-md, letterSpacing: 0)","Tooltip/tooltip-gap":"8","Global/spacing-md":"8","Form/Input-container-padding-left":"8","Form/input-gap":"0","Form/input-padding":"0","Radius/radius-sm":"4","Form/field-background-default":"#ffffff","Form/field-border-default":"#9da4ae","Icon/icon-neutral":"#384250","Text/text-primary-paragraph":"#384250","Form/icon-helpertext":"8","Global/spacing-none":"0","Global/spacing-xs":"4","Form/field-label-gap":"8","Form/field-text-placeholder":"#6c737f","Form/field-text-hovered":"#161616","Form/field-border-hovered":"#384250","Form/field-text-pressed":"#384250","Form/field-background-darker":"#f3f4f6","Form/field-border-pressed":"#0d121c","Border/border-neutral-primary":"#d2d6db","Shadows/shadow-md":"Effect(type: DROP_SHADOW, color: #1018280F, offset: (0, 2), radius: 4, spread: -2); Effect(type: DROP_SHADOW, color: #1018281A, offset: (0, 4), radius: 8, spread: -2)","Form/field-text-readonly":"#161616","Global/icon-default-disabled":"#9da4ae","Global/text-default-disabled":"#9da4ae","Border/border-disabled":"#d2d6db","Form/field-text-filled":"#161616","Form/field-background-pressed":"#f3f4f6","Form/field-background-lighter":"#fcfcfd"}
```

## Variants

Search Box `30150:90990` (144 variants):

| axis | values |
|---|---|
| RTL | False, True |
| State | Default, Hovered, Pressed, Focused, Read-only, Disabled |
| Filled | True, False |
| Size | Medium (320 x 104 with label and helper text), Large (320 x 112) |
| Style | Default, Filled darker, Filled lighter |

There is no Error axis and no Small size. Booleans: `icon` (leading search icon), `showTrailingIcon`, `showLabel`, `showHelperText`; `swapHelperIcon`.

Trailing Icon `30150:92875`: Open=False `30150:92876`, Open=True `30150:92881` (20 x 20).

LTR ids, Style=Default, Filled=True: Medium Default `30150:90991`, Hovered `30150:91039`, Pressed `30150:91087`, Focused `30150:91143`, Read-only `30150:91210`, Disabled `30150:91258`; Large Default `30150:91306`, Focused `30150:91458`. Filled=False (placeholder) Medium Default `30150:91003`. Filled darker Medium Default `30150:91620`; Filled lighter `30150:92247`.

## Spec

### Wrapper
Column, gap `form/field-label-gap` 8px, sample width 320px: Label, Input Field, Helper text.
- Label: Text sm/Regular 14px / 20px, `form/field-text-label` #161616; required `*` in `form/field-border-error` #b42318 before the text, gap `form/label-gap` 4px.
- Helper text: row gap `form/icon-helpertext` 8px, padding-y `global/spacing-xs` 4px, 16px icon (stroke #384250, 1.5px), Text sm/Regular 14px / 20px `text/text-primary-paragraph` #384250.

### Input field
- **Height: Medium = 40px (read).** Large = 48px (inferred from the 8px taller frame, 112 vs 104).
- `background: form/field-background-default` #ffffff; `border: 1px solid form/field-border-default` #9da4ae; `border-radius: radius/radius-sm` 4px; padding 0 on the field itself.
- Inner row ("Icon-Text-stack"): padding-x `form/input-container-padding-left` 8px, gap `global/spacing-md` 8px, items centre, full height.
- Leading icon: `search-01`, 20 x 20px, fill #161616 (`Icon/icon-default`).
- Text: Text md/Regular 16px / 24px weight 400, start-aligned. Colour `form/field-text-focused` #384250 in the Filled=True variants read. Placeholder token in the set: `form/field-text-placeholder` #6c737f (Filled=False variant not read).
- Trailing icon (optional, `showTrailingIcon`): `mic-01`, 20 x 20px, fill #161616.
- **Clear button**: `cancel-01` (an X), 20 x 20px, fill #161616, `cursor:pointer`. It appears in the Focused + Filled variant, after the text and before the trailing group; it is absent from the Default state. No background or border of its own.
- When the clear button is shown and there is a trailing icon, a vertical Divider separates them: 1px wide x 25px tall, `border/border-neutral-primary` #d2d6db, with 8px gap to the mic icon.

Order (LTR): search icon, text, [clear X], [divider, mic].

## States

| State | border | background | other | source |
|---|---|---|---|---|
| Default | 1px `form/field-border-default` #9da4ae | #ffffff | | read |
| Hovered | `form/field-border-hovered` #384250 | | text `form/field-text-hovered` #161616 | inferred from tokens |
| Pressed | `form/field-border-pressed` #0d121c | `form/field-background-pressed` #f3f4f6 | text `form/field-text-pressed` #384250 | inferred from tokens |
| Focused | stays 1px #9da4ae | #ffffff | 2px underline pinned to the bottom of the field (`top: 38px` of 40, about 319px wide, i.e. inset about 0.5px each side); the exported SVG fill is black, and the Number Input uses `form/field-border-pressed` #0d121c for the same layer; `Shadows/shadow-md` (`0 2px 4px -2px #1018280F, 0 4px 8px -2px #1018281A`) on the whole component; caret 1 x 24px #0d121c; clear X appears | read |
| Read-only | `border/border-neutral-primary` #d2d6db | | text `form/field-text-readonly` #161616 | inferred from tokens |
| Disabled | `border/border-disabled` #d2d6db | | text `global/text-default-disabled` #9da4ae, icons `global/icon-default-disabled` #9da4ae | inferred from tokens |
| Style=Filled darker | | `form/field-background-darker` #f3f4f6 | | inferred from tokens |
| Style=Filled lighter | | `form/field-background-lighter` #fcfcfd | | inferred from tokens |

The field is the same construction as the Text Input / Number Input field (same `Form/*` tokens).
