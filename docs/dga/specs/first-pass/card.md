# Card (page `8940:22264`)

**Status: INCOMPLETE. Only `get_metadata` succeeded.** Every later Figma call failed with:

> You've reached the Figma MCP tool call limit on the Starter plan.

No token names, hex values, shadow values, paddings, radii, text styles or screenshots were obtained for this page.

## Variables

NOT OBTAINED. `get_variable_defs` on `30195:10358` was not run (rate limit hit before it).

## Variants

One component set: **Card** `30195:10358` (2650 x 7090), 108 variants (54 LTR).

| axis | values (exact spelling) |
|---|---|
| RTL | no, yes |
| Type | Default, Expandable, Selectable |
| State | Default, Hover, Focused, Disabled |
| Effect | With Sahdow, No Shadow, Stroke |
| Expanded | False, True |
| Selected | False, True |

`With Sahdow` is Figma's own spelling. Which combinations exist:

- Type=Default: State=Default only, all three Effects. No hover/focus/disabled card.
- Type=Expandable: all four States x three Effects x Expanded False/True. Selected is always False.
- Type=Selectable: all four States x three Effects x Selected False/True. Expanded is always False.

## Geometry

From `get_metadata` (outer size of the sample card only):

| Type | w x h px |
|---|---|
| Default | 360 x 228 |
| Expandable (Expanded=False and Expanded=True both reported as) | 360 x 228 |
| Selectable | 360 x 164 |

Size is the same for all three Effects, so the `Stroke` border does not grow the box (inferred).

Padding, gap, radius, border width, text styles: NOT OBTAINED (`get_design_context` not run).

## Colours / States

NOT OBTAINED.

## Notes

- Elevation is a three-way choice, `With Sahdow` / `No Shadow` / `Stroke`. That reads as shadow OR border, not both together. Exact shadow values and stroke colour/width are unknown.
- Expanded=True variants are spaced much further apart on the canvas than their reported 228px height, so the expanded content probably overflows the symbol's box (inferred from positions).
- No screenshot: `shots/card.png` does not exist.

## Variant node ids for a follow-up run (LTR, `RTL=no`)

| variant | node id |
|---|---|
| Default / With Sahdow | `30195:10359` |
| Default / No Shadow | `30195:10376` |
| Default / Stroke | `30195:10393` |
| Expandable / Default / With Sahdow / collapsed | `30195:10461` |
| Expandable / Default / With Sahdow / Expanded=True | `30195:10557` |
| Expandable / Hover / With Sahdow | `30195:11037` |
| Expandable / Hover / Stroke | `30195:11069` |
| Expandable / Focused / With Sahdow | `30195:10653` |
| Expandable / Disabled / With Sahdow | `30195:10845` |
| Selectable / Default / With Sahdow | `30195:11229` |
| Selectable / Default / With Sahdow / Selected=True | `30195:11319` |
| Selectable / Default / Stroke / Selected=True | `30195:11349` |
| Selectable / Hover / With Sahdow | `30195:11409` |
| Selectable / Focused / With Sahdow | `30195:11589` |
| Selectable / Disabled / With Sahdow | `30195:11769` |
