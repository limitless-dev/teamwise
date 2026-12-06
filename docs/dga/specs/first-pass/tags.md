# Tags (page `12:539`)

**Status: INCOMPLETE. Only `get_metadata` succeeded.** Every later Figma call failed with:

> You've reached the Figma MCP tool call limit on the Starter plan.

`get_variable_defs` on `421:110968` was tried 4 times over several minutes, same error each time. No token names, hex values, paddings, radii, text styles or screenshots were obtained for this page. Nothing below is a colour or token; it is variant structure and pixel sizes only.

## Variables

NOT OBTAINED. `get_variable_defs` failed (rate limit) for:
- `421:110968` (Tag)
- `5698:52957` (Status Tag) - not attempted after the limit was confirmed.

## Variants

Canvas children (from `get_metadata`):

| node id | name | type | size px |
|---|---|---|---|
| `421:110968` | Tag | component set | 1484 x 1458 |
| `5698:52957` | Status Tag | component set | 1056 x 389 |
| `1188:72192` | On-color | plain frame | 1484 x 162 |

`On-color` sits at the bottom 162px of the Tag frame's area (same x, same bottom edge). It is probably the dark backdrop behind the `Style=On-Color` variants (inferred from position only).

### Tag (`421:110968`), 288 variants (144 LTR, every combination present)

| axis | values |
|---|---|
| RTL | False, True |
| Size | x Small, Small, Medium |
| Style | Neutral, Success, Error, Warning, Info, On-Color |
| Outline | False, True |
| Rounded | False, True |
| Icon only | False, True |

### Status Tag (`5698:52957`), 90 variants (45 LTR)

| axis | values |
|---|---|
| RTL | False, True |
| Style | Neutral, Blue, Yellow, Green, Red |
| Status | Subtle, Ghost, Inverted |
| Size | Medium, Small, x Small |

Note the two sets name colours differently: Tag uses semantic names (Success/Error/Warning/Info/Neutral), Status Tag uses hue names (Green/Red/Yellow/Blue/Neutral). The mapping Success=Green, Error=Red, Warning=Yellow, Info=Blue is the obvious one but is (inferred), not read from tokens.

## Geometry

Only outer size is known (from `get_metadata`). Widths are for the sample label and are not a spec; heights are.

### Tag

| Size | height px | sample width px | Icon only (w x h) |
|---|---|---|---|
| x Small | 20 | 56 | 20 x 20 |
| Small | 24 | 64 | 24 x 24 |
| Medium | 32 | 86 | 32 x 32 |

Sizes are identical across Style, Outline and Rounded, so the outline does not add to the box (border is inside, or drawn as an inner stroke) (inferred).

### Status Tag

| Size | height px | Subtle / Inverted sample width | Ghost sample width |
|---|---|---|---|
| x Small | 20 | 64 | 48 |
| Small | 24 | 76 | 60 |
| Medium | 32 | 98 | 66 |

Ghost is narrower by 16px at x Small and Small and by 32px at Medium. That is consistent with Ghost having no horizontal padding and the others having 8px (x Small, Small) and 16px (Medium) per side (inferred from arithmetic, not read from a token).

Padding, gap, radius, border width, icon size, text style: NOT OBTAINED (`get_design_context` not run, rate limit).

## Colours / States

NOT OBTAINED. No `get_variable_defs` or `get_design_context` result exists for this page. There is no State axis on either set (no hover/focus/disabled variants), which is known from the variant names.

## Notes

- Tag has a `Rounded` boolean, so the default tag is not a pill; the pill is opt-in. The actual radius values are unknown.
- Tag has an `Outline` boolean and Status Tag has `Subtle` / `Ghost` / `Inverted`. "Inverted" is probably solid fill with light text and "Ghost" probably has no background; the Status Tag likely carries a leading status dot. All (inferred) from names and widths, not seen.
- No screenshot: `get_screenshot` was not run (rate limit). `shots/tags.png` does not exist.

## Variant node ids for a follow-up run

Suggested `get_design_context` targets once the limit resets: `421:110954` (Medium Neutral), `421:110965` (Small Neutral), `421:110963` (x Small Neutral), `421:111173` (Medium Success), `421:111497` (Medium Error), `421:111659` (Medium Warning), `422:114250` (Medium Info), `422:114682` (Medium On-Color), `421:110951` (Medium Neutral Outline), `421:111179` (Medium Success Outline), `422:115321` (Medium Neutral Rounded), `421:110952` (Medium Neutral Icon only); Status Tag `5698:52958` / `5698:52961` / `5698:52964` (Neutral Subtle / Ghost / Inverted, Medium), `5698:53039` / `5698:53042` / `5698:53045` (Green), `5698:53066` (Red Subtle), `5698:53012` (Yellow Subtle), `5698:52985` (Blue Subtle), `5698:52967` (Small), `5698:52976` (x Small).

### Tag (`421:110968`) LTR variant node ids (from get_metadata)

| node id | Size | Style | Outline | Rounded | Icon only | w x h px |
|---|---|---|---|---|---|---|
| `421:110963` | x Small | Neutral | False | False | False | 56x20 |
| `422:115201` | x Small | Neutral | False | True | False | 56x20 |
| `421:111137` | x Small | Success | False | False | False | 56x20 |
| `422:115205` | x Small | Success | False | True | False | 56x20 |
| `421:111461` | x Small | Error | False | False | False | 56x20 |
| `422:115209` | x Small | Error | False | True | False | 56x20 |
| `421:111623` | x Small | Warning | False | False | False | 56x20 |
| `422:115213` | x Small | Warning | False | True | False | 56x20 |
| `422:114226` | x Small | Info | False | False | False | 56x20 |
| `422:115217` | x Small | Info | False | True | False | 56x20 |
| `421:110961` | x Small | Neutral | False | False | True | 20x20 |
| `422:115221` | x Small | Neutral | False | True | True | 20x20 |
| `421:111141` | x Small | Success | False | False | True | 20x20 |
| `422:115223` | x Small | Success | False | True | True | 20x20 |
| `421:111465` | x Small | Error | False | False | True | 20x20 |
| `422:115225` | x Small | Error | False | True | True | 20x20 |
| `421:111627` | x Small | Warning | False | False | True | 20x20 |
| `422:115227` | x Small | Warning | False | True | True | 20x20 |
| `422:114230` | x Small | Info | False | False | True | 20x20 |
| `422:115229` | x Small | Info | False | True | True | 20x20 |
| `421:110958` | x Small | Neutral | True | False | False | 56x20 |
| `422:115231` | x Small | Neutral | True | True | False | 56x20 |
| `421:111143` | x Small | Success | True | False | False | 56x20 |
| `422:115235` | x Small | Success | True | True | False | 56x20 |
| `421:111467` | x Small | Error | True | False | False | 56x20 |
| `422:115239` | x Small | Error | True | True | False | 56x20 |
| `421:111629` | x Small | Warning | True | False | False | 56x20 |
| `422:115243` | x Small | Warning | True | True | False | 56x20 |
| `422:114232` | x Small | Info | True | False | False | 56x20 |
| `422:115247` | x Small | Info | True | True | False | 56x20 |
| `421:110966` | x Small | Neutral | True | False | True | 20x20 |
| `422:115251` | x Small | Neutral | True | True | True | 20x20 |
| `421:111147` | x Small | Success | True | False | True | 20x20 |
| `422:115253` | x Small | Success | True | True | True | 20x20 |
| `421:111471` | x Small | Error | True | False | True | 20x20 |
| `422:115255` | x Small | Error | True | True | True | 20x20 |
| `421:111633` | x Small | Warning | True | False | True | 20x20 |
| `422:115257` | x Small | Warning | True | True | True | 20x20 |
| `422:114236` | x Small | Info | True | False | True | 20x20 |
| `422:115259` | x Small | Info | True | True | True | 20x20 |
| `421:110965` | Small | Neutral | False | False | False | 64x24 |
| `422:115261` | Small | Neutral | False | True | False | 64x24 |
| `421:111155` | Small | Success | False | False | False | 64x24 |
| `422:115265` | Small | Success | False | True | False | 64x24 |
| `421:111479` | Small | Error | False | False | False | 64x24 |
| `422:115269` | Small | Error | False | True | False | 64x24 |
| `421:111641` | Small | Warning | False | False | False | 64x24 |
| `422:115273` | Small | Warning | False | True | False | 64x24 |
| `422:114238` | Small | Info | False | False | False | 64x24 |
| `422:115277` | Small | Info | False | True | False | 64x24 |
| `421:110956` | Small | Neutral | False | False | True | 24x24 |
| `422:115281` | Small | Neutral | False | True | True | 24x24 |
| `421:111159` | Small | Success | False | False | True | 24x24 |
| `422:115283` | Small | Success | False | True | True | 24x24 |
| `421:111483` | Small | Error | False | False | True | 24x24 |
| `422:115285` | Small | Error | False | True | True | 24x24 |
| `421:111645` | Small | Warning | False | False | True | 24x24 |
| `422:115287` | Small | Warning | False | True | True | 24x24 |
| `422:114242` | Small | Info | False | False | True | 24x24 |
| `422:115289` | Small | Info | False | True | True | 24x24 |
| `421:110962` | Small | Neutral | True | False | False | 64x24 |
| `422:115291` | Small | Neutral | True | True | False | 64x24 |
| `421:111161` | Small | Success | True | False | False | 64x24 |
| `422:115295` | Small | Success | True | True | False | 64x24 |
| `421:111485` | Small | Error | True | False | False | 64x24 |
| `422:115299` | Small | Error | True | True | False | 64x24 |
| `421:111647` | Small | Warning | True | False | False | 64x24 |
| `422:115303` | Small | Warning | True | True | False | 64x24 |
| `422:114244` | Small | Info | True | False | False | 64x24 |
| `422:115307` | Small | Info | True | True | False | 64x24 |
| `421:110955` | Small | Neutral | True | False | True | 24x24 |
| `422:115311` | Small | Neutral | True | True | True | 24x24 |
| `421:111165` | Small | Success | True | False | True | 24x24 |
| `422:115313` | Small | Success | True | True | True | 24x24 |
| `421:111489` | Small | Error | True | False | True | 24x24 |
| `422:115315` | Small | Error | True | True | True | 24x24 |
| `421:111651` | Small | Warning | True | False | True | 24x24 |
| `422:115317` | Small | Warning | True | True | True | 24x24 |
| `422:114248` | Small | Info | True | False | True | 24x24 |
| `422:115319` | Small | Info | True | True | True | 24x24 |
| `421:110954` | Medium | Neutral | False | False | False | 86x32 |
| `422:115321` | Medium | Neutral | False | True | False | 86x32 |
| `421:111173` | Medium | Success | False | False | False | 86x32 |
| `422:115325` | Medium | Success | False | True | False | 86x32 |
| `421:111497` | Medium | Error | False | False | False | 86x32 |
| `422:115329` | Medium | Error | False | True | False | 86x32 |
| `421:111659` | Medium | Warning | False | False | False | 86x32 |
| `422:115333` | Medium | Warning | False | True | False | 86x32 |
| `422:114250` | Medium | Info | False | False | False | 86x32 |
| `422:115337` | Medium | Info | False | True | False | 86x32 |
| `421:110952` | Medium | Neutral | False | False | True | 32x32 |
| `422:115341` | Medium | Neutral | False | True | True | 32x32 |
| `421:111177` | Medium | Success | False | False | True | 32x32 |
| `422:115343` | Medium | Success | False | True | True | 32x32 |
| `421:111501` | Medium | Error | False | False | True | 32x32 |
| `422:115345` | Medium | Error | False | True | True | 32x32 |
| `421:111663` | Medium | Warning | False | False | True | 32x32 |
| `422:115347` | Medium | Warning | False | True | True | 32x32 |
| `422:114254` | Medium | Info | False | False | True | 32x32 |
| `422:115349` | Medium | Info | False | True | True | 32x32 |
| `421:110951` | Medium | Neutral | True | False | False | 86x32 |
| `422:115351` | Medium | Neutral | True | True | False | 86x32 |
| `421:111179` | Medium | Success | True | False | False | 86x32 |
| `422:115355` | Medium | Success | True | True | False | 86x32 |
| `421:111503` | Medium | Error | True | False | False | 86x32 |
| `422:115359` | Medium | Error | True | True | False | 86x32 |
| `421:111665` | Medium | Warning | True | False | False | 86x32 |
| `422:115363` | Medium | Warning | True | True | False | 86x32 |
| `422:114256` | Medium | Info | True | False | False | 86x32 |
| `422:115367` | Medium | Info | True | True | False | 86x32 |
| `421:110950` | Medium | Neutral | True | False | True | 32x32 |
| `422:115371` | Medium | Neutral | True | True | True | 32x32 |
| `421:111183` | Medium | Success | True | False | True | 32x32 |
| `422:115373` | Medium | Success | True | True | True | 32x32 |
| `421:111507` | Medium | Error | True | False | True | 32x32 |
| `422:115375` | Medium | Error | True | True | True | 32x32 |
| `421:111669` | Medium | Warning | True | False | True | 32x32 |
| `422:115377` | Medium | Warning | True | True | True | 32x32 |
| `422:114260` | Medium | Info | True | False | True | 32x32 |
| `422:115379` | Medium | Info | True | True | True | 32x32 |
| `422:114658` | x Small | On-Color | False | False | False | 56x20 |
| `422:115393` | x Small | On-Color | False | True | False | 56x20 |
| `422:114662` | x Small | On-Color | False | False | True | 20x20 |
| `422:115403` | x Small | On-Color | False | True | True | 20x20 |
| `422:114664` | x Small | On-Color | True | False | False | 56x20 |
| `422:115417` | x Small | On-Color | True | True | False | 56x20 |
| `422:114668` | x Small | On-Color | True | False | True | 20x20 |
| `422:115427` | x Small | On-Color | True | True | True | 20x20 |
| `422:114670` | Small | On-Color | False | False | False | 64x24 |
| `422:115441` | Small | On-Color | False | True | False | 64x24 |
| `422:114674` | Small | On-Color | False | False | True | 24x24 |
| `422:115451` | Small | On-Color | False | True | True | 24x24 |
| `422:114676` | Small | On-Color | True | False | False | 64x24 |
| `422:115465` | Small | On-Color | True | True | False | 64x24 |
| `422:114680` | Small | On-Color | True | False | True | 24x24 |
| `422:115475` | Small | On-Color | True | True | True | 24x24 |
| `422:114682` | Medium | On-Color | False | False | False | 86x32 |
| `422:115489` | Medium | On-Color | False | True | False | 86x32 |
| `422:114686` | Medium | On-Color | False | False | True | 32x32 |
| `422:115499` | Medium | On-Color | False | True | True | 32x32 |
| `422:114688` | Medium | On-Color | True | False | False | 86x32 |
| `422:115513` | Medium | On-Color | True | True | False | 86x32 |
| `422:114692` | Medium | On-Color | True | False | True | 32x32 |
| `422:115523` | Medium | On-Color | True | True | True | 32x32 |

### Status Tag (`5698:52957`) LTR variant node ids (from get_metadata)

| node id | Style | Status | Size | w x h px |
|---|---|---|---|---|
| `5698:52958` | Neutral | Subtle | Medium | 98x32 |
| `5698:52961` | Neutral | Ghost | Medium | 66x32 |
| `5698:52964` | Neutral | Inverted | Medium | 98x32 |
| `5698:52967` | Neutral | Subtle | Small | 76x24 |
| `5698:52970` | Neutral | Ghost | Small | 60x24 |
| `5698:52973` | Neutral | Inverted | Small | 76x24 |
| `5698:52976` | Neutral | Subtle | x Small | 64x20 |
| `5698:52979` | Neutral | Ghost | x Small | 48x20 |
| `5698:52982` | Neutral | Inverted | x Small | 64x20 |
| `5698:52985` | Blue | Subtle | Medium | 98x32 |
| `5698:52988` | Blue | Ghost | Medium | 66x32 |
| `5698:52991` | Blue | Inverted | Medium | 98x32 |
| `5698:52994` | Blue | Subtle | Small | 76x24 |
| `5698:52997` | Blue | Ghost | Small | 60x24 |
| `5698:53000` | Blue | Inverted | Small | 76x24 |
| `5698:53003` | Blue | Subtle | x Small | 64x20 |
| `5698:53006` | Blue | Ghost | x Small | 48x20 |
| `5698:53009` | Blue | Inverted | x Small | 64x20 |
| `5698:53012` | Yellow | Subtle | Medium | 98x32 |
| `5698:53015` | Yellow | Ghost | Medium | 66x32 |
| `5698:53018` | Yellow | Inverted | Medium | 98x32 |
| `5698:53021` | Yellow | Subtle | Small | 76x24 |
| `5698:53024` | Yellow | Ghost | Small | 60x24 |
| `5698:53027` | Yellow | Inverted | Small | 76x24 |
| `5698:53030` | Yellow | Subtle | x Small | 64x20 |
| `5698:53033` | Yellow | Ghost | x Small | 48x20 |
| `5698:53036` | Yellow | Inverted | x Small | 64x20 |
| `5698:53039` | Green | Subtle | Medium | 98x32 |
| `5698:53042` | Green | Ghost | Medium | 66x32 |
| `5698:53045` | Green | Inverted | Medium | 98x32 |
| `5698:53048` | Green | Subtle | Small | 76x24 |
| `5698:53051` | Green | Ghost | Small | 60x24 |
| `5698:53054` | Green | Inverted | Small | 76x24 |
| `5698:53057` | Green | Subtle | x Small | 64x20 |
| `5698:53060` | Green | Ghost | x Small | 48x20 |
| `5698:53063` | Green | Inverted | x Small | 64x20 |
| `5698:53066` | Red | Subtle | Medium | 98x32 |
| `5698:53069` | Red | Ghost | Medium | 66x32 |
| `5698:53072` | Red | Inverted | Medium | 98x32 |
| `5698:53075` | Red | Subtle | Small | 76x24 |
| `5698:53078` | Red | Ghost | Small | 60x24 |
| `5698:53081` | Red | Inverted | Small | 76x24 |
| `5698:53084` | Red | Subtle | x Small | 64x20 |
| `5698:53087` | Red | Ghost | x Small | 48x20 |
| `5698:53090` | Red | Inverted | x Small | 64x20 |
