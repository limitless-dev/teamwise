# Radio (page `22542:145`)

Figma calls: `get_metadata` page; `get_design_context` on the set frame `30195:23385` (Radio, all 24 variants); `get_variable_defs` `30195:23385`; `get_design_context` `30195:23491` (Radio Label, LTR). No screenshot. Selected-state colours were read from the exported SVGs of each variant.

## Variables

Radio set `30195:23385` (raw):

```json
{"Radius/radius-full":"9999","Controls/control-border":"#6c737f","Global/spacing-xl":"16","Global/spacing-none":"0","Controls/control-ripple-effect":"#f3f4f6","Controls/control-pressed":"#d2d6db","Border/border-black":"#161616","Global/border-disabled":"#9da4ae","Controls/control-neutral-checked":"#0d121c","Controls/control-neutral-hovered":"#4d5761","Controls/control-neutral-pressed":"#6c737f","Controls/control-neutral-focused":"#0d121c","Global/control-disabled":"#9da4ae","Controls/control-primary-checked":"#1b8354","Controls/control-primary-hovered":"#14573a","Controls/control-primary-pressed":"#104631","Controls/control-primary-focused":"#1b8354"}
```

Radio Label extra tokens (from its design context): `global/spacing-md` 8px, `global/spacing-xs` 4px, `control/control-radio-description-padding` 48px, `control/control-title-error-gap` 16px, `control/control-vertical-gap` 4px, `radius-sm` 4px, `text/text-display` #1f2a37, `text/text-primary-paragraph` #384250, `text/text-error` #b42318, `border/border-black` #161616.

## Variants

| set | id | axes |
|---|---|---|
| Radio | `30195:23385` | State: Default, Hovered, Pressed, Focused, Read-only, Disabled; Style: Primary, Neutral; Selected: False, True |
| _RadioBase | `30195:23381` | Selected False `30195:23382`, True `30195:23383` (16 x 16 master, scaled to 24 in Radio) |
| Radio Label | `30195:23490` | RTL False `30195:23491`, True `30195:23505`; booleans `helperText`, `alertMessage`, `hitboxFocusRing` |

**There is no Size axis: one size only.**

## Spec

### Radio
- Hit box 32 x 32px; the visible radio is a 24 x 24px circle centred in it (`radius/radius-full`).
- Unselected: `border: 1px solid controls/control-border` #6c737f, no fill.
- Selected: 1px ring and an inner dot of the same colour. Dot diameter 15px (SVG `r=7.5` in the 24px circle), so there is a 3.5px gap between ring and dot. The ring is 1px, not thicker when selected.
- Brand (Style=Primary) selected colour `controls/control-primary-checked` #1b8354; Neutral selected `controls/control-neutral-checked` #0d121c.
- Unselected looks identical in Primary and Neutral.

### Radio Label
- Row: Radio (32px box) then label, `gap: global/spacing-md` 8px, `align-items:center`. Sample width 382px.
- Label: Text md/Medium 16px / 24px weight 500, `text/text-display` #1f2a37.
- Helper text (optional): `padding-left: control/control-radio-description-padding` 48px, `padding-top: global/spacing-xs` 4px; Text sm/Regular 14px / 20px `text/text-primary-paragraph` #384250.
- Alert message (optional): row `gap: control/control-title-error-gap` 16px, `padding-block: control/control-vertical-gap` 4px; a 16px error icon in a 24px-high spacer, then Text sm/Medium 14px / 20px `text/text-error` #b42318.
- Whole-row focus ring (optional `hitboxFocusRing`): `border: 2px solid border/border-black` #161616, `inset: -4px`, radius `radius-sm` 4px, `mix-blend-mode: multiply`.

## States

Unselected (same for Primary and Neutral):

| State | radio circle | extra |
|---|---|---|
| Default | 1px `controls/control-border` #6c737f, no fill | |
| Hovered | 1px #6c737f, fill `controls/control-ripple-effect` #f3f4f6 | "Interaction Circle": 48 x 48px circle `controls/control-ripple-effect` #f3f4f6 centred behind the radio (it overflows the 32px box by 8px each side); `cursor:pointer` |
| Pressed | 1px #6c737f, fill `controls/control-pressed` #d2d6db | same 48px #f3f4f6 circle |
| Focused | 1px #6c737f, no fill | `border: 2px solid border/border-black` #161616 on the 32 x 32 box, **square corners** (no radius on the box) |
| Read-only | 1px `global/border-disabled` #9da4ae | |
| Disabled | 1px `global/border-disabled` #9da4ae | |

Selected (ring and dot colour, from the exported SVGs; token matched by hex):

| State | Primary | Neutral | extra |
|---|---|---|---|
| Default | #1B8354 `controls/control-primary-checked` | #0D121C `controls/control-neutral-checked` | |
| Hovered | #14573A `controls/control-primary-hovered` | #4D5761 `controls/control-neutral-hovered` | 48px #f3f4f6 interaction circle |
| Pressed | #104631 `controls/control-primary-pressed` | #6C737F `controls/control-neutral-pressed` | 48px #f3f4f6 interaction circle |
| Focused | #1B8354 `controls/control-primary-focused` | #0D121C `controls/control-neutral-focused` | 2px #161616 square border on the 32px box |
| Read-only | ring #9DA4AE, dot #1B8354 | ring #9DA4AE, dot #9DA4AE | |
| Disabled | ring and dot #9DA4AE `global/control-disabled` | ring and dot #9DA4AE | |

The disabled label colour was not read (the Radio Label set has no disabled variant).
