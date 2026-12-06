# Progress Bar (page `17620:3282`)

**Status: INCOMPLETE. Only `get_metadata` succeeded.** Every later Figma call failed with:

> You've reached the Figma MCP tool call limit on the Starter plan.

No token names, hex values, track thickness, radii, text styles or screenshots were obtained for this page.

## Variables

NOT OBTAINED. `get_variable_defs` was not run on `17686:3283` or `17732:3370` (rate limit hit before it).

## Variants

| node id | name | frame size px |
|---|---|---|
| `17686:3283` | Progress Bar | 3175 x 865 |
| `17732:3370` | Circular Progress Bar | 1880 x 972 |

### Progress Bar (`17686:3283`), linear

| axis | values |
|---|---|
| RTL | No, Yes |
| Size | Small, Medium, Large |
| Style | Primary, Neutral |
| Percentage | 20%, 50%, 100% - Success, 0% - Error |
| Error | No, Yes |
| Success | No, Yes |

`Error=Yes` occurs only with `Percentage=0% - Error`; `Success=Yes` only with `Percentage=100% - Success`. So there are effectively four states per Size x Style: 20%, 50%, success, error.

### Circular Progress Bar (`17732:3370`)

| axis | values |
|---|---|
| RTL | No, Yes |
| Size | 64px, 80px, 120px, 160px, 200px |
| Style | Primary, Neutral, Success, Error |

## Geometry

From `get_metadata`. Linear sizes are the whole component (label and/or helper text plus the track), all 320px wide; the **track thickness is not known**.

| Size | Style | 20% / 50% | 100% - Success | 0% - Error |
|---|---|---|---|---|
| Small | Primary | 320 x 50 | 320 x 50 | 320 x 50 |
| Small | Neutral | 320 x 50 | 320 x 50 | 320 x 50 |
| Medium | Primary | 320 x 60 | 320 x 56 | 320 x 56 |
| Medium | Neutral | 320 x 68 | 320 x 56 | 320 x 56 |
| Large | Primary | 320 x 68 | 320 x 68 | 320 x 68 |
| Large | Neutral | 320 x 68 | 320 x 68 | 320 x 68 |

The Medium rows are inconsistent in the Figma file itself (60, 68 and 56 for the same Size). Treat Medium's overall height as unreliable until `get_design_context` is read.

Circular: square, diameter = the Size value (64, 80, 120, 160, 200 px). Stroke thickness unknown.

Track height, radius, label text style, gap between label and track: NOT OBTAINED (`get_design_context` not run).

## Colours / States

NOT OBTAINED. Fill colour for Primary / Neutral / success / error and the track colour are unknown.

## Notes

- The linear bar has two fill styles (Primary, Neutral) and separate success and error end states; the circular one makes Success and Error full `Style` values instead.
- This page spells the RTL axis `No` / `Yes`; Card uses `no` / `yes`; most other pages use `False` / `True`.
- No screenshot: `shots/progress-bar.png` does not exist.

## Variant node ids for a follow-up run (LTR, `RTL=No`)

| variant | node id |
|---|---|
| Small / Primary / 20% | `17686:3262` |
| Medium / Primary / 20% | `17686:3242` |
| Medium / Primary / 50% | `17731:3273` |
| Large / Primary / 20% | `17686:3239` |
| Medium / Neutral / 50% | `17732:3273` |
| Medium / Primary / 100% - Success | `17686:3258` |
| Medium / Primary / 0% - Error | `17733:3355` |
| Circular / 64px / Primary | `17732:3362` |
| Circular / 80px / Primary | `17732:3369` |
| Circular / 120px / Neutral | `17732:3357` |
| Circular / 120px / Success | `17733:3294` |
| Circular / 120px / Error | `23373:274` |
