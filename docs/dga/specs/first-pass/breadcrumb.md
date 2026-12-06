# Breadcrumb (page `820:20369`)

**Status: INCOMPLETE. Only `get_metadata` succeeded.** Every later Figma call failed with:

> You've reached the Figma MCP tool call limit on the Starter plan.

No token names, hex values, text styles, separator glyph or screenshots were obtained for this page.

## Variables

NOT OBTAINED. `get_variable_defs` was not run on `5698:2597` or `5698:2585` (rate limit hit before it).

## Variants

| node id | name | frame size px |
|---|---|---|
| `5698:2597` | Breadcrumb | 676 x 204 |
| `5698:2585` | _Breadcrumb Item | 400 x 400 |

### Breadcrumb (`5698:2597`)

| axis | values |
|---|---|
| RTL | False, True |
| Levels | 2, 3, 4, 5, >5 |

### _Breadcrumb Item (`5698:2585`)

| axis | values |
|---|---|
| RTL | False, True |
| Type | Root, Middle, Middle-overflow, Middle-overflow open, Current |

There is no State axis: no hover/focus/disabled variants for a breadcrumb link.

## Geometry

From `get_metadata` outer sizes (LTR). Everything is 20px tall.

| item Type | w x h px |
|---|---|
| Root | 30 x 20 |
| Middle | 50 x 20 |
| Middle-overflow | 36 x 20 |
| Middle-overflow open | 36 x 20 |
| Current | 50 x 20 |

| Levels | w x h px | composition (inferred from arithmetic) |
|---|---|---|
| 2 | 80 x 20 | Root 30 + Current 50 |
| 3 | 130 x 20 | Root 30 + Middle 50 + Current 50 |
| 4 | 180 x 20 | + one Middle |
| 5 | 230 x 20 | + one Middle |
| >5 | 166 x 20 | Root 30 + Middle-overflow 36 + Middle 50 + Current 50 |

The widths add up with **zero gap between items**, so the separator and its spacing live inside each item, not between items (inferred). Beyond five levels the middle collapses to one overflow item (an ellipsis that opens a menu, given the `Middle-overflow open` variant) (inferred).

A 20px height matches a 14px/20px text line (inferred, not read).

Gap inside an item, separator icon size, text style: NOT OBTAINED (`get_design_context` not run).

## Colours / States

NOT OBTAINED. Link colour, current-page colour and separator colour are unknown.

## Notes

- RTL item widths differ from LTR (Root 26, Middle/Current 46), because the sample label is Arabic; not a spec difference.
- No screenshot: `shots/breadcrumb.png` does not exist.

## Variant node ids for a follow-up run (LTR)

| variant | node id |
|---|---|
| Breadcrumb / Levels=3 | `5698:2601` |
| Breadcrumb / Levels=>5 | `5698:2616` |
| Item / Root | `5698:2586` |
| Item / Middle | `5698:2588` |
| Item / Middle-overflow | `5698:2591` |
| Item / Middle-overflow open | `8106:35163` |
| Item / Current | `5698:2594` |
