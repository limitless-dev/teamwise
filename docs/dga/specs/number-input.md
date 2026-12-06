# Number Input (page `21073:6160`)

Figma calls: `get_metadata` page; `get_variable_defs` on `30150:61013` (Number Input) and `30150:60916` (Input Prefix-Suffix); `get_design_context` on `30150:61014` (Default, Large), `30150:61310` (Focused, Large), `30150:61527` (Disabled, Large). No screenshot.

## Variables

Number Input set `30150:61013` (raw):

```json
{"Form/field-text-label":"#161616","Size/Text/typo-size-text-sm":"14","Font Wieght/font-weight-regular":"Regular","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-sm":"14","Line Height/Text/line-heights-text-sm":"20","Text sm/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-sm, weight: 400, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","Form/label-gap":"4","Icon/icon-default":"#161616","Global/spacing-xs":"4","Global/spacing-xl":"16","Global/spacing-xxs":"2","radius-none":"0","Button/button-background-neutral-default":"#f3f4f6","Form/field-text-focused":"#384250","Size/Text/typo-size-text-md":"16","Paragraph Spacing/Text/paragraph-spacing-text-md":"16","Line Height/Text/line-heights-text-md":"24","Text md/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-md, weight: 400, lineHeight: Line Height/Text/line-heights-text-md, letterSpacing: 0)","Form/icon-enteredtext":"8","Form/Input-container-padding-left":"8","Form/input-gap":"0","Form/input-padding":"0","Radius/radius-sm":"4","Form/field-background-default":"#ffffff","Form/field-border-default":"#9da4ae","Form/field-label-gap":"8","Form/field-text-placeholder":"#6c737f","Form/field-border-error":"#b42318","Form/field-text-hovered":"#161616","Form/field-border-hovered":"#384250","Radius/radius-none":"0","Form/field-text-pressed":"#384250","Form/field-border-pressed":"#0d121c","Global/spacing-none":"0","Form/field-background-darker":"#f3f4f6","spacing-md":"8","Shadows/shadow-md":"Effect(type: DROP_SHADOW, color: #1018280F, offset: (0, 2), radius: 4, spread: -2); Effect(type: DROP_SHADOW, color: #1018281A, offset: (0, 4), radius: 8, spread: -2)","Form/field-text-readonly":"#161616","Border/border-neutral-primary":"#d2d6db","Global/input-text-disabled":"#9da4ae","Global/icon-default-disabled":"#9da4ae","Global/background-disabled":"#e5e7eb","Global/text-default-disabled":"#9da4ae","Border/border-disabled":"#d2d6db","Form/field-text-filled":"#161616","Form/field-background-pressed":"#f3f4f6","Form/field-background-lighter":"#fcfcfd","Background/background-white":"#ffffff"}
```

Input Prefix-Suffix set `30150:60916` (the stepper buttons) (raw):

```json
{"Icon/icon-default":"#161616","Global/spacing-xs":"4","Global/spacing-xl":"16","Global/spacing-xxs":"2","radius-none":"0","Button/button-background-neutral-default":"#f3f4f6","Global/spacing-lg":"12","Button/button-background-neutral-hovered":"#f3f4f6","Button/button-background-neutral-pressed":"#e5e7eb","Icon/icon-oncolor":"#ffffff","Button/button-background-black-selected":"#384250","Button/button-background-neutral-focused":"#f3f4f6","Border/border-black":"#161616","Global/icon-default-disabled":"#9da4ae","Global/background-disabled":"#e5e7eb","Background/background-white":"#ffffff"}
```

## Variants

Number Input `30150:61013` (288 variants):

| axis | values |
|---|---|
| RTL | False, True |
| State | Default, Hovered, Pressed, Focused, Read-only, Disabled |
| Filled | True, False |
| Error | False, True |
| Size | Large (183 x 68 with label), Medium (183 x 60 with label) |
| Style | Default, Filled darker, Filled lighter |

Booleans: `prefix`, `suffix`, `showLabel`, `showHelperText`; `swapHelperIcon`.

Input Prefix-Suffix `30150:60916` (48 variants): Type: Plus, Minus; State: Default, Hovered, Pressed, Selected, Focused, Disabled; Style: Solid, Subtle; Size: Large (56 x 40), Medium (44 x 32).

Useful ids: Number Input Default/Large/Default `30150:61014`, Error `30150:61050`, Hovered `30150:61110`, Pressed `30150:61206`, Focused `30150:61310`, Read-only `30150:61431`, Disabled `30150:61527`, Medium Default `30150:61623`, Filled darker `30150:62230`, Filled lighter `30150:63446`. Stepper Plus/Large: Solid Default `30150:60917`, Subtle Default `30150:60921`, Solid Hovered `30150:60933`, Pressed `30150:60949`, Selected `30150:60965`, Focused `30150:60981`, Disabled `30150:60997`.

## Spec

### Wrapper
Column, gap `form/field-label-gap` 8px: Label, Input Field, optional Helper text. Sample width 183px.

- Label: Text sm/Regular 14px / 20px weight 400, `form/field-text-label` #161616; required asterisk `form/field-border-error` #b42318 placed before the text with `form/label-gap` 4px.
- Helper text (optional): row gap 8px (`form/icon-helpertext`), padding-y `global/spacing-xs` 4px, 16px feedback icon, Text sm/Regular 14px / 20px `text/text-primary-paragraph` #384250.

### Input Field
- Height: Large 40px (read). Medium 32px (inferred: 60 total - 20 label - 8 gap, and the Medium stepper symbol is 32px high).
- `background: form/field-background-default` #ffffff; `border: 1px solid form/field-border-default` #9da4ae; `border-radius: radius/radius-sm` 4px; `overflow: hidden`; padding 0 (`form/input-padding`), gap 0 (`form/input-gap`). Row, items centre.
- Order in LTR: **Prefix = plus button (start)**, text area (flex 1), **Suffix = minus button (end)**. The two stepper buttons sit at opposite ends of the field, full height, inside the border.
- Text area: padding-x `form/input-container-padding-left` 8px, gap `form/icon-enteredtext` 8px. Value text: Text md/Regular 16px / 24px weight 400, **start-aligned** (not centred), colour `form/field-text-focused` #384250 in both the Default and Focused Filled=True variants read. (The set also defines `form/field-text-filled` #161616 and `form/field-text-placeholder` #6c737f; which variants use them was not read.)

### Stepper buttons (Prefix / Suffix)
- Large: 56 x 40: padding-x `global/spacing-xl` 16px, padding-y `global/spacing-xxs` 2px, 24px icon box (glyph 17.5px), height 100% of the field.
- Medium: 44 x 32 (read from metadata): padding-x `global/spacing-lg` 12px and 20px icon (inferred from 44 - 20 = 24 and the token being in the set).
- Background `button/button-background-neutral-default` #f3f4f6, icon fill `Icon/icon-default` #161616, radius `radius-none` 0 (the field clips the corners).
- **No separator line** between the buttons and the text area; the grey fill is the only division.
- Icons: `plus-sign` and `minus-sign` (stroke-rounded set).
- Style axis: Solid (grey fill, as used in the field) and Subtle (not read; presumably `background/background-white`, inferred from the token list).

## States

Field (Style=Default, Large). "read" = seen in a design context; otherwise inferred from the token names in the variables.

| State | border | background | text | other |
|---|---|---|---|---|
| Default (read) | 1px `form/field-border-default` #9da4ae | `form/field-background-default` #ffffff | #384250 | |
| Hovered (inferred) | `form/field-border-hovered` #384250 | #ffffff | `form/field-text-hovered` #161616 | |
| Pressed (inferred) | `form/field-border-pressed` #0d121c | `form/field-background-pressed` #f3f4f6 | `form/field-text-pressed` #384250 | |
| Focused (read) | stays 1px `form/field-border-default` #9da4ae | #ffffff | `form/field-text-focused` #384250 | 2px bar `form/field-border-pressed` #0d121c pinned to the bottom edge, full width ("Thin underline"); `Shadows/shadow-md` on the component; caret 1 x 24px #0d121c |
| Read-only (inferred) | `border/border-neutral-primary` #d2d6db | | `form/field-text-readonly` #161616 | |
| Disabled (read) | 1px `border/border-disabled` #d2d6db | none on the field | `global/text-default-disabled` #9da4ae | label `global/input-text-disabled` #9da4ae; stepper bg `global/background-disabled` #e5e7eb; stepper icon #9DA4AE (`global/icon-default-disabled`); helper text #9da4ae |
| Error=True (inferred) | `form/field-border-error` #b42318 | | | |
| Style=Filled darker (inferred) | | `form/field-background-darker` #f3f4f6 | | |
| Style=Filled lighter (inferred) | | `form/field-background-lighter` #fcfcfd | | |

Stepper button states (from the Prefix-Suffix variables; mapping by token name, none read in a design context):

| State | background | icon |
|---|---|---|
| Default | `button/button-background-neutral-default` #f3f4f6 | `Icon/icon-default` #161616 |
| Hovered | `button/button-background-neutral-hovered` #f3f4f6 (same hex as default) | #161616 |
| Pressed | `button/button-background-neutral-pressed` #e5e7eb | #161616 |
| Selected | `button/button-background-black-selected` #384250 | `Icon/icon-oncolor` #ffffff |
| Focused | `button/button-background-neutral-focused` #f3f4f6 with `border/border-black` #161616 (width not read) | #161616 |
| Disabled | `global/background-disabled` #e5e7eb | `global/icon-default-disabled` #9da4ae |
