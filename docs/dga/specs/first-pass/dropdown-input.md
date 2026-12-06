# Dropdown Input (page `18:0`)

**STATUS: PARTIAL. Only `get_metadata` succeeded.** Every later Figma call failed with
`You've reached the Figma MCP tool call limit on the Starter plan`. There are no token names,
no hex values, no focus-ring construction and no screenshot in this file. Nothing below is a
colour or token spec; it is structure and pixel sizes from metadata only.

## Variables

NOT RETRIEVED. `get_variable_defs` was not possible for `3534:49934` (Dropdown Input) or
`3262:27949` (Dropdown List Item) after the tool call limit was reached.

## Variants

Two component sets on the page (source: `get_metadata`). The two other top-level frames named
"Dropdown" (`3582:14421`, `15186:130710`) only hold a "Design system header" instance.

### `3534:49934` "Dropdown Input" (288 variants, frame 4370x4698)

| Axis | Values |
|---|---|
| RTL | False, True |
| Size | Large, Medium |
| Filled | False, True |
| State | Focused, Default, Hovered, Pressed, Read-only, Disabled |
| Error | False, True |
| Style | Default, Filled lighter, Filled darker |

Same axes as Text Input. There is no separate "Open" state: see Geometry, the Focused
variants are the ones drawn with the list open.

### `3262:27949` "Dropdown List Item" (22 variants)

| Axis | Values |
|---|---|
| RTL | False, True |
| State | Default, Hovered, Pressed, Focused, Disabled |
| Type | Single Select, Group label, Multi Select |

Type=Group label exists only in State=Default. There is no Selected state on the list item
(inferred: selection is shown by the Multi Select checkbox or by a nested property, not by a
State value; unverified).

## Geometry

From metadata bounding boxes only. Padding, gap, radius, border width, icon size, list shadow
and text styles were NOT retrieved.

| Thing | Large | Medium |
|---|---|---|
| Whole variant (label + trigger), all states except Focused | 320 x 68 | 320 x 60 |
| Whole variant, State=Focused | 320 x 388 | 320 x 380 |

- Trigger height is very probably **40 px Large / 32 px Medium** (inferred: identical 68 / 60
  totals to Text Input, whose prefix/suffix parts are 40 / 32 high).
- Focused variants are exactly 320 px taller than the others at both sizes, in all three
  Styles and with Error True or False. So the open list (plus its offset from the trigger)
  occupies 320 px below the trigger (inferred), and the list is the same width as the trigger
  (320).
- List item: 320 x 37 for Single Select and Multi Select in every state; Group label 320 x 28.
  37 is an odd height (inferred: something like 36 of content plus a 1 px divider, or
  line-height plus uneven padding; unverified).

## States

NOT RETRIEVED. No `get_design_context` call was possible. No background/border/text/icon
tokens are known for the trigger or for list items in any state.

## Focus

NOT RETRIEVED.

## Notes

- No screenshot: `shots/dropdown-input.png` does not exist.
- Whether the open list has a border, a shadow, a radius, or a gap from the trigger is unknown.

## Node ids to resume with (LTR, Style=Default)

Component-set frames for `get_variable_defs` / `get_screenshot`: `3534:49934`, `3262:27949`.

| State | Filled | Error | Large | Medium |
|---|---|---|---|---|
| Default | False | False | `3534:50135` | `3534:50137` |
| Default | True | False | `3534:50415` | `3534:50417` |
| Default | False | True | `3534:50155` | `3534:50157` |
| Hovered | False | False | `3534:50139` | `3534:50141` |
| Pressed | False | False | `3534:50143` | `3534:50145` |
| Focused (list open) | False | False | `3534:49935` | `3534:49960` |
| Focused (list open) | True | True | `3534:50265` | `3534:50290` |
| Read-only | True | False | `3534:50427` | `3534:50429` |
| Disabled | False | False | `3534:50151` | `3534:50153` |

Other styles, Focused/Large/unfilled: Filled lighter `3534:54583`, Filled darker `3534:56247`.

List item: Single/Default `3262:27948`, Single/Hovered `3262:27945`, Single/Pressed `3262:27933`,
Single/Focused `3262:27943`, Single/Disabled `3262:27937`, Multi/Default `3262:27941`,
Multi/Focused `3262:27929`, Group label `3262:27946`.
