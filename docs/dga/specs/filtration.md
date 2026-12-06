# Filtration (page `23075:1094`)

Read 2026-12-03 from the components file `saXxzjixU87EKjooM6mOYa`.

Figma calls: `get_metadata` on the page; `get_design_context` on `30150:36732` (RTL=No, Open=Yes, Result=Yes, Placement=Right: it returns the trigger, the result chips and the whole open panel in one call, with a screenshot); `get_variable_defs` on the `_Filtration list` frame `30150:36417`. The table's own filter control was read earlier: see `table-header-extras.md`.

Built as `packages/ui/src/components/filtration.tsx`, `chip.tsx`, and `TableFilterButton` / `TableFilterHead` in `table.tsx`.

## What is on the page

| frame                           | id            | variants                                                                                                                                |
| ------------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Filtration (the set)            | `30150:36683` | RTL: No, Yes; Open: No, Yes; Result: No, Yes; Placement: Left, Center, Right. 123 x 40 each (the button; the panel overflows the frame) |
| `_Filtration list` (the panel)  | `30150:36417` | RTL: False, True; Overlay: False, True. 320 wide. LTR ids: Overlay=False `30150:36589`, Overlay=True `30150:36532`                      |
| `_Multi Select Checkbox Filter` | `30150:36646` | RTL; more options: True (`30150:36647`), False (`30150:36673`)                                                                          |
| `_Text Range`                   | `30150:36844` | RTL only (`30150:36849` LTR)                                                                                                            |
| Date Picker (instance)          | `30150:36416` | not read                                                                                                                                |

Closed button, no result: `30150:36804`. Closed with results: `30150:36780` (Right), `30150:36788` (Center), `30150:36796` (Left).

## Variables

Raw, `get_variable_defs` on `30150:36417`:

```json
{
  "Form/field-text-label": "#161616",
  "Size/Text/typo-size-text-sm": "14",
  "Font Wieght/font-weight-semibold": "Semibold",
  "Line Height/Text/line-heights-text-sm": "20",
  "Text/text-secondary-paragraph": "#6c737f",
  "Form/label-gap": "4",
  "Form/field-text-placeholder": "#6c737f",
  "Size/Text/typo-size-text-md": "16",
  "Line Height/Text/line-heights-text-md": "24",
  "Icon/icon-default": "#161616",
  "Global/spacing-md": "8",
  "Form/Input-container-padding-left": "8",
  "Radius/radius-sm": "4",
  "Form/field-background-default": "#ffffff",
  "Form/field-border-default": "#9da4ae",
  "Form/field-label-gap": "8",
  "Text/text-default": "#161616",
  "radius-xs": "2",
  "Controls/control-border": "#6c737f",
  "Icon/icon-oncolor": "#ffffff",
  "Controls/control-neutral-checked": "#0d121c",
  "Global/spacing-lg": "12",
  "Button/buttons-md-gap": "4",
  "Button/buttons-md-padding": "12",
  "Global/spacing-2xl": "20",
  "Global/spacing-xl": "16",
  "Border/border-neutral-primary": "#d2d6db",
  "Text/text-display": "#1f2a37",
  "Controls/control-primary-checked": "#1b8354",
  "Radius/radius-full": "9999",
  "Text/text-primary-sa-flag": "#14573a",
  "Size/Text/typo-size-text-xs": "12",
  "Line Height/Text/line-heights-text-xs": "18",
  "Global/spacing-xs": "4",
  "Background/background-primary-50": "#f3fcf6",
  "Text/text-primary-paragraph": "#384250",
  "Background/background-primary": "#1b8354",
  "Background/background-neutral-100": "#f3f4f6",
  "Global/spacing-sm": "6",
  "Global/spacing-xxs": "2",
  "Button/button-background-neutral-default": "#f3f4f6",
  "Form/field-text-filled": "#161616",
  "Form/Input-container-padding-right": "16",
  "Button/buttons-lg-gap": "4",
  "Button/buttons-lg-padding": "16",
  "Text/text-oncolor-primary": "#ffffff",
  "Button/button-background-primary-default": "#1b8354",
  "Background/background-white": "#ffffff",
  "Shadows/shadow-xl": "Effect(type: DROP_SHADOW, color: #10182808, offset: (0, 8), radius: 8, spread: -4); Effect(type: DROP_SHADOW, color: #10182814, offset: (0, 20), radius: 24, spread: -4)",
  "Width/width-xxs": "320"
}
```

The trigger also uses `button/button-background-black-default` #0d121c (hovered #1f2a37, pressed #4d5761: those two from the table header set, same token family).

## Spec

All values read from the design context of `30150:36732` unless marked.

**Stack.** A column, `gap` 16px, aligned to the Placement side: the button, then the result chips, then the panel. So in Figma the chips sit between the button and the open panel.

**Trigger** ("Button-menu", the Neutral button, Large): height 40px, `padding: 0 16px`, gap 4px, radius 4px, fill #0d121c. A `filter` (funnel) icon in a 24px box, the label "Filter" in Text md/Medium (16 / 24, weight 500) white, then `arrow-down-01` in a 20px box. The Open variant draws the same button; a flipped chevron is not drawn.

**Result chips** ("Results"): a row, gap 8px, of the Chip component, Large, Primary, Selected: height 32px, `padding: 0 12px`, gap 4px, radius 4px, fill `background/background-primary` #1b8354, text 16 / 24 Medium white, and an 18px `cancel-01` (X) as the trail icon. The whole row has `cursor: pointer`.

**Panel** (`_Filtration list`): width 320px (`Width/width-xxs`), white, `border: 1px solid border/border-neutral-primary` #d2d6db, radius 4px, a column with `gap` 8px, `overflow-y: auto` (a 16px "Scroll bar" lane is drawn at the trailing edge). Overlay=True adds `Shadows/shadow-xl` (inferred: the token is in the set and Overlay is the only axis that could use it; the Overlay=True variant itself was not read).

**Groups.** Each is a column with `padding: 16px 8px`. Between two groups a Divider: 304px wide (8px short of each edge), 1px, #d2d6db. The label is Text sm/Semibold (14 / 20, weight 600) #161616, with the count in the same string: "Variant (2 selections)". Gap from the label to the controls: 16px in the multi select group, 20px in the others.

| group                        | what it holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Multi Select Checkbox Filter | A Search Box 40px high (placeholder "Search", 20px search icon), then options with 12px between them. Each option is a Dropdown List Item: `padding: 8px`, gap 8px, radius 4px; a Checkbox, size x Small (16px, radius 2px), style Neutral (unchecked: 1px border `controls/control-border` #6c737f; checked: fill `controls/control-neutral-checked` #0d121c, white tick); the text Text sm/Regular 14 / 20 #161616 with the count after it in `text/text-secondary-paragraph` #6c737f: "Option (22)". Under the options, with "more options=True", a subtle button 32px high, `padding: 0 12px`: "Show 19 more" in Text sm/Medium plus a 20px `arrow-down-01`. |
| Single select Filter         | The same list items without a checkbox; the chosen one has a 20px `tick-02` at the trailing end.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Radio Button Filter          | Radio Label rows: a 24px radio in a 32px box, gap 8px, label Text sm/Regular in `text/text-display` #1f2a37. 12px between rows.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Chips Multi select filter    | Chips, Medium, Rounded, Primary (fill #f3fcf6, text #14573a 12 / 18 Medium), wrapping with 16px gaps; the trail icon is a plus (`add-01`) on one that is off and an X on one that is on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Slider Filter                | A two-handle range slider: 8px track `background/background-neutral-100`, the values at each end in Text xs/Regular.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Input Range Filter           | `_Text Range`: two fields 32px high, labelled "Min" and "Max" (Text sm/Regular), each with a suffix block ("SAR", fill #f3f4f6, text #6c737f), a 24px `remove-01` (dash) between them, 16px gaps.                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Date Filter                  | A Date Picker field, 40px, placeholder "DD/MM/YY", label "Date" semibold.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Rating text based Filter     | Single select list items: "Highest (22)", "Lowest (22)".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Swap placeholder             | A slot for any other content.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

**Actions** ("Apply Filters"): the last row of the panel, `border-top: 1px solid` #d2d6db, height 56px, `padding: 8px`, the two buttons pushed to opposite ends. Primary button, Large (40px, `padding: 0 16px`): "Apply Filters (9)", the number being the selections waiting to be applied. Neutral secondary button, Large (fill `button/button-background-neutral-default` #f3f4f6, text #161616): "Clear Filter".

## Behaviour

Figma draws states, not behaviour. These come from the published web component (`@platformscode/core`, `dist/collection/components/dga-filtration-v2/`), whose property docs describe it:

- The panel holds a draft. Apply commits it; `close-on-apply` closes the panel. An `auto-apply` mode commits on every change and drops the Apply button.
- Clear drops every selection and commits at once.
- A group is `searchable`, shows its selection count, and folds what is past `collapse-after` behind "Show {n} more" / "Show less".
- Closing the panel discards a draft that was not applied.

## What teamwise built, and where it differs

Built: the trigger, the panel, groups with dividers, the multi select checkbox group (search, counts, fold), the single select group, the actions, the result chips, the Chip component, and the table heading's filter button.

Not built: the radio, chip, slider, input range, date and rating groups. Teamwise has no Radio, Slider or Date Picker component yet, and no data that calls for them.

Differences, all deliberate:

- **The panel is a popover on the button**, so it lies over the result chips while it is open instead of pushing them down as the Figma stack does.
- **The list scrolls and the actions stay put.** In Figma the actions are the last item inside the scrolling list.
- **The chevron flips** while the panel is open (as the web component does); Figma's Open variant draws it unflipped.
- **Dark theme** is not in Figma. The black button and the black checkbox invert (near-white fill, dark text) through the `--neutral-solid*` tokens, because DGA's own dark values (neutral-950 button, neutral-600 checkbox) nearly vanish on teamwise's dark surfaces.
- **A column heading's filter button opens the same panel with one group.** Figma has the button (`5894:21746`) but does not say what it opens.
- **On the Merge Requests screen the trigger is the 32px button**, to sit in a row of 32px controls. Figma's is 40px; the web component offers both.
