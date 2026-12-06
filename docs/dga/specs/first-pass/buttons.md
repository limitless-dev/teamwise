# Buttons (page `1:1183`) — PARTIAL: metadata only

**Status: incomplete.** Every Figma MCP call made for this file failed with
`You've reached the Figma MCP tool call limit on the Starter plan` (tried `get_metadata` x9 on other pages and
`get_variable_defs` x1 on `407:510376`, 2026-12-03 ~01:49 +03). No `get_design_context`, `get_variable_defs` or
`get_screenshot` result exists for Buttons from this run.

Everything below comes from the page metadata that an earlier call in this session had already saved
(`.../tool-results/mcp-plugin_figma_figma-get_metadata-1796251674405-u1uz0z.txt`). Metadata carries only node ids,
names, positions and outer sizes: it has no colours, tokens, padding, radius, strokes or effects. The symbols are
returned flat (no child layers), so the focus-ring layers cannot be read from it.

## Variables

Not fetched in this run (`get_variable_defs` on `407:510376` failed: tool call limit). The caller stated the Buttons
variables were captured earlier; they are not reproduced here.

## Variants

Component sets on the page (direct `frame` children of the canvas):

| Frame id | Name | Frame size | Symbols |
|---|---|---|---|
| `407:510376` | Button | 2487 x 3697 | 1344 |
| `411:4377` | Button-menu | 3017 x 880 | 432 |
| `2763:420129` | Button-Close | 200 x 464 | 32 |

### Button `407:510376`
- `RTL`: False, True
- `Size`: Large, Medium, Small
- `State`: Default, Hovered, Pressed, Selected, Focused, Disabled
- `Style`: Primary, Neutral, Secondary-Solid, Secondary-Outline, Subtle, Transparent
- `Destructive`: no, yes
- `Icon only`: False, True
- `On-color`: False, True

Combinations that exist:
- `Destructive=no`: all 6 styles x all 6 states (864 symbols, half `On-color=True`).
- `Destructive=yes`: styles Primary, Secondary-Solid, Secondary-Outline, Subtle, Transparent only (**no Neutral**);
  states Default, Hovered, Pressed, Focused only (**no Selected, no Disabled**) (480 symbols).

### Button-menu `411:4377`
- `RTL`: False, True; `Size`: Large, Medium, Small; `State`: Default, Hovered, Pressed, Selected, Focused, Disabled;
  `Style`: Primary, Neutral, Secondary-Solid, Secondary-Outline, Subtle, Transparent; `Icon only`: False, True.
- No `Destructive` and no `On-color` axis.

### Button-Close `2763:420129`
- `Size`: x Small, Small, Medium, Large; `State`: Default, Hovered, Pressed, Focused (no Disabled); `On-color`: False, True.

## Geometry

Outer symbol sizes from metadata (px). Width of the text variants is for the sample label, so only height is a spec.

| Component | Size | Text variant (w x h) | Icon-only (w x h) |
|---|---|---|---|
| Button | Large | 110 x 40 | 40 x 40 |
| Button | Medium | 92 x 32 | 32 x 32 |
| Button | Small | 74 x 24 | 24 x 24 |
| Button-menu | Large | 106 x 40 | 80 x 40 |
| Button-menu | Medium | 88 x 32 | 64 x 32 |
| Button-menu | Small | 70 x 24 | 48 x 24 |
| Button-Close | Large / Medium / Small / x Small | — | 40 x 40 / 32 x 32 / 24 x 24 / 20 x 20 |

- Icon-only buttons are square at the size's height: 40 / 32 / 24.
- Hidden instances `Leading Icon` and `Trailing icon` at the page level are 24 x 24 at x=16, y=8 inside a 40-high
  button, i.e. a 24px icon with 16px inline inset and 8px block inset at Large (inferred from metadata positions,
  not from a token).
- `State=Focused` symbols have exactly the same outer size as `State=Default` at every size (110x40, 92x32, 74x24;
  40/32/24 icon-only; Button-Close too). So the focus ring does not enlarge the layout box: it is drawn inside the
  bounds or as a stroke/effect outside them (inferred; which one is unknown).
- Padding, gap, radius, border width, text style tokens: **not available** (need `get_design_context`).

## Colours / States

**Not available.** No colour data was returned by Figma in this run. Nothing is filled in rather than guessed.

## Notes

Node ids to query once tool calls are available again (all `RTL=False, Size=Large, On-color=False`):

| Style | Destructive | Icon only | Default | Hovered | Pressed | Selected | Focused | Disabled |
|---|---|---|---|---|---|---|---|---|
| Primary | no | False | `407:510377` | `407:510381` | `407:510385` | `407:510389` | `407:510393` | `407:510398` |
| Primary | no | True | `407:510445` | `407:510449` | `407:510453` | `407:510457` | `407:510461` | `407:510466` |
| Neutral | no | False | `411:3897` | `411:3939` | `411:3981` | `411:4023` | `411:4065` | `411:4119` |
| Secondary-Solid | no | False | `407:511320` | `407:511347` | `407:511374` | `407:511401` | `407:511431` | `407:511464` |
| Secondary-Outline | no | False | `407:511734` | `407:511761` | `407:511788` | `407:511815` | `407:511845` | `407:511878` |
| Secondary-Outline | no | True | `407:511746` | `407:511773` | `407:511800` | `407:511827` | `407:511860` | `407:511890` |
| Subtle | no | False | `407:512148` | `407:512175` | `407:512202` | `407:512229` | `407:512259` | `407:512292` |
| Subtle | no | True | `407:512160` | `407:512187` | `407:512214` | `407:512241` | `407:512274` | `407:512304` |
| Transparent | no | False | `407:512562` | `407:512589` | `407:512616` | `407:512643` | `407:512673` | `407:512706` |
| Transparent | no | True | `407:512574` | `407:512601` | `407:512628` | `407:512655` | `407:512688` | `407:512718` |
| Primary | yes | False | `13337:185120` | `13337:185330` | `13337:185540` | — | `13337:185750` | — |
| Primary | yes | True | `13337:185270` | `13337:185480` | `13337:185690` | — | `13337:185906` | — |
| Secondary-Solid | yes | False | `13337:185130` | `13337:185340` | `13337:185550` | — | `13337:185762` | — |
| Secondary-Outline | yes | False | `13337:185140` | `13337:185350` | `13337:185560` | — | `13337:185772` | — |
| Subtle | yes | False | `13337:185150` | `13337:185360` | `13337:185570` | — | `13337:185782` | — |
| Transparent | yes | False | `13337:185160` | `13337:185370` | `13337:185580` | — | `13337:185792` | — |

Other sizes, Primary / non-destructive / LTR / `On-color=False`:
Medium Default `407:510548`, Medium Focused `407:510585`, Medium icon-only Default `407:510552`, Medium icon-only Focused `407:510590`;
Small Default `407:510617`, Small Focused `407:510654`, Small icon-only Default `407:510621`, Small icon-only Focused `407:510659`.

Button-Close (`On-color=False`): Large Default `2763:420142`, Hovered `2763:420174`, Pressed `1235:81019`, Focused `2763:420158`;
Medium Default `2763:420384`, Focused `2763:420392`; Small Default `2763:420456`, Focused `2763:420464`; x Small Default `5698:35674`, Focused `5698:35680`.

Button-menu Large LTR: Primary Default `411:4378`, Primary Focused `411:5386`, Secondary-Outline Default `411:4408`,
Secondary-Outline Focused `411:5420`; icon-only Primary Default `411:4558`, Focused `411:5578`.

Smallest set of calls that answers the open Button questions (7 calls): `get_design_context` on `407:510393`
(focus ring construction), `407:511734` + `407:511761` (Secondary-Outline default/hover), `407:512175` (Subtle hover),
`407:512589` (Transparent hover), `13337:185140` (destructive outline), `407:510461` (icon-only focused).

No screenshot was saved for Buttons (`get_screenshot` not attempted after the limit was confirmed).
