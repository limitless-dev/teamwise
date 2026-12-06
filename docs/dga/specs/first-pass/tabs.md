# Tabs (page `43:0`)

**Status: INCOMPLETE. Only `get_metadata` succeeded.** Every later Figma call failed with:

> You've reached the Figma MCP tool call limit on the Starter plan.

No token names, hex values, underline/indicator specs, paddings, text styles or screenshots were obtained for this page.

## Variables

NOT OBTAINED. `get_variable_defs` was not run on any of the frames below (rate limit hit before it).

## Variants

Four component sets (from `get_metadata`):

| node id | name | frame size px |
|---|---|---|
| `30150:125017` | Horizontal Tab | 1648 x 508 |
| `30150:125364` | Horizontal Tab List | 726 x 746 |
| `418:99793` | Vertical Tab | 1045 x 391 |
| `418:100259` | Vertical Tab List | 682 x 578 |

### Horizontal Tab (`30150:125017`)

| axis | values |
|---|---|
| RTL | False, True |
| State | Default, Hovered, Pressed, Focused, Disabled (plus Closed, Open only when More Tab=Yes) |
| Size | Large, Medium, Small |
| Selected | True, False |
| More Tab | No, Yes |

`More Tab=Yes` exists only at Size=Medium: `State=Closed, Selected=False` and `State=Open, Selected=True`.

### Horizontal Tab List (`30150:125364`)

| axis | values |
|---|---|
| RTL | False, True |
| Size | Large, Medium, Small |
| Tab Icons | True, False |
| Flush | False, True |

Only these LTR combinations exist: Large/Icons/not Flush; Medium/Icons/not Flush; Medium/Icons/Flush; Small/no Icons/not Flush; Small/no Icons/Flush.

### Vertical Tab (`418:99793`)

| axis | values |
|---|---|
| RTL | False, True |
| State | Default, Hovered, Pressed, Focused, Disabled |
| Size | Large, Medium, Small |
| Selected | True, False |

### Vertical Tab List (`418:100259`)

| axis | values |
|---|---|
| RTL | False, True |
| Size | Large, Medium, Small |
| Tab Icons | True, False |

## Geometry

From `get_metadata` outer sizes. Widths are for the sample label.

| Size | Horizontal Tab height | Vertical Tab height |
|---|---|---|
| Large | 52 px | 40 px |
| Medium | 44 px | 32 px |
| Small | 36 px | 24 px |

Horizontal is exactly 12px taller than vertical at every size (room for a bottom indicator plus spacing, inferred).

Sample widths:

| Size | Horizontal selected / unselected | Vertical selected / unselected |
|---|---|---|
| Large | 81 / 80 | 72 / 71 |
| Medium | 81 / 80 | 72 / 71 |
| Small | 73 / 72 | 60 / 59 |

The selected tab is 1px wider than the unselected one at every size in both orientations. That is what a heavier font weight on the selected label would do (inferred); it means the label changes weight on selection and neighbouring tabs shift by 1px unless width is reserved. Large and Medium have the same width, so they share horizontal padding and probably text size; only height differs (inferred).

More Tab: 64 x 44 px.

Lists:

| list | size px |
|---|---|
| Horizontal Tab List, Large | 650 x 52 |
| Horizontal Tab List, Medium (Flush or not) | 634 x 44 |
| Horizontal Tab List, Small (Flush or not) | 634 x 44 (reported; see Notes) |
| Vertical Tab List, Large | 150 x 200 |
| Vertical Tab List, Medium | 150 x 160 |
| Vertical Tab List, Small | 150 x 120 |

Vertical lists are 5 tabs with no gap: 200 = 5 x 40, 160 = 5 x 32, 120 = 5 x 24 (inferred from arithmetic).

Padding, gap, radius, indicator thickness, icon size, text style: NOT OBTAINED (`get_design_context` not run).

## Colours / States

NOT OBTAINED. Underline thickness and colour, selected text colour, hover/pressed fills and the focus ring are all unknown.

## Notes

- The tab item heights (52/44/36) and the `Flush` boolean on the list point to a line/underline tab strip, not a pill-in-a-muted-container. This is (inferred) from names and sizes; the indicator itself was not seen.
- The Small Horizontal Tab List is reported as 44px tall although the Small tab is 36px. Either the list component was not resized for Small, or it has padding. Do not derive the Small list height from this number.
- Selected + Pressed exists; there is no Pressed-specific Open/Closed outside the More tab.
- No screenshot: `shots/tabs.png` does not exist.

## Variant node ids for a follow-up run (LTR)

| variant | node id |
|---|---|
| Horizontal / Large / Selected / Default | `30150:125024` |
| Horizontal / Medium / Selected / Default | `30150:125018` |
| Horizontal / Small / Selected / Default | `30150:125042` |
| Horizontal / Medium / Unselected / Default | `30150:125054` |
| Horizontal / Medium / Unselected / Hovered | `30150:125246` |
| Horizontal / Medium / Unselected / Pressed | `30150:125282` |
| Horizontal / Medium / Unselected / Focused | `30150:125180` |
| Horizontal / Medium / Unselected / Disabled | `30150:125114` |
| Horizontal / Medium / Selected / Hovered | `30150:125210` |
| Horizontal / Medium / Selected / Focused | `30150:125138` |
| Horizontal / Medium / Selected / Disabled | `30150:125078` |
| Horizontal / More tab Closed, Open | `30150:125354`, `30150:125358` |
| Horizontal Tab List / Medium / not Flush | `30150:125365` |
| Horizontal Tab List / Medium / Flush | `30150:125383` |
| Horizontal Tab List / Large | `30150:125374` |
| Horizontal Tab List / Small | `30150:125392` |
| Vertical / Large, Medium, Small / Selected / Default | `13136:28810`, `418:99794`, `418:99806` |
| Vertical / Medium / Unselected / Default, Hovered, Pressed, Focused, Disabled | `418:99818`, `418:99946`, `418:99970`, `418:99902`, `418:99858` |
| Vertical Tab List / Medium / Icons | `418:100209` |
