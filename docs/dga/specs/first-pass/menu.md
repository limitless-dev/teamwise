# Menu (page `5822:20153`)

**STATUS: PARTIAL. Only `get_metadata` succeeded.** Every later Figma call failed with
`You've reached the Figma MCP tool call limit on the Starter plan`. There are no token names,
no hex values, no focus-ring construction and no screenshot in this file. Nothing below is a
colour or token spec; it is structure and pixel sizes from metadata only.

## Variables

NOT RETRIEVED. `get_variable_defs` was not possible for `30195:21865` (Menu list item) or
`30195:22214` (Menu) after the tool call limit was reached.

## Variants

Two component sets on the page (source: `get_metadata`).

### `30195:21865` "Menu list item" (72 variants, frame 1462x698)

| Axis | Values |
|---|---|
| RTL | False, True |
| Trail element | None, Text, Icon, Button, Tag, Switch |
| State | Default, Hovered, Pressed, Selected, Focused, Disabled |

No Size axis: the menu item has one size.

### `30195:22214` "Menu" (2 variants, frame 554x680)

| Axis | Values |
|---|---|
| RTL | False, True |

## Geometry

From metadata bounding boxes only. Padding, gap, radius, border width, icon size, shadow and
text styles were NOT retrieved.

| Thing | Size |
|---|---|
| Menu list item, every Trail element and State | 225 x 40 |
| Menu list item, Trail element=Switch, State=Default, RTL=False only | 225 x 50 |
| Menu container, RTL=False | 241 x 632 |
| Menu container, RTL=True | 241 x 602 |

- Item height is **40 px**.
- Menu is 16 px wider than its items, so horizontal padding is probably 8 px per side
  (inferred from 241 - 225; could also be 7 + 1 px border, unverified).
- The single 225 x 50 variant (`30195:21890`) is an outlier: the same Trail element=Switch is
  40 high in every other state and in RTL. Treat 40 as the intended height (inferred: an
  authoring inconsistency in the library).
- The RTL=False and RTL=True Menu variants differ in height (632 vs 602); the same 30 px
  difference, so the two example menus do not have identical content (inferred).

## States

NOT RETRIEVED. No `get_design_context` call was possible. No background/border/text/icon
tokens are known for any state, including how Selected differs from Hovered.

## Focus

NOT RETRIEVED.

## Notes

- No screenshot: `shots/menu.png` does not exist.
- Whether the Menu container has a border, a shadow or a radius, and whether it has group
  labels or dividers, is unknown (the Menu symbol's children were not returned by a page-level
  `get_metadata`).

## Node ids to resume with (LTR)

Component-set frames for `get_variable_defs` / `get_screenshot`: `30195:21865`, `30195:22214`.

| State | Trail=None | Trail=Text | Trail=Icon |
|---|---|---|---|
| Default | `30195:21866` | `30195:21870` | `30195:21875` |
| Hovered | `30195:21895` | `30195:21899` | `30195:21904` |
| Pressed | `30195:21924` | `30195:21928` | `30195:21933` |
| Selected | `30195:21953` | `30195:21957` | `30195:21962` |
| Focused | `30195:21982` | `30195:21986` | `30195:21991` |
| Disabled | `30195:22011` | `30195:22015` | `30195:22020` |

Menu container, RTL=False: `30195:22215`.
