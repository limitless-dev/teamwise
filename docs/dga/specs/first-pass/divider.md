# Divider (page `18691:8221`)

**Status: INCOMPLETE. Only `get_metadata` succeeded.** Every later Figma call failed with:

> You've reached the Figma MCP tool call limit on the Starter plan.

No token names, hex values or screenshots were obtained for this page.

## Variables

NOT OBTAINED. `get_variable_defs` was not run on `18697:19412` (rate limit hit before it).

## Variants

One component set: **Divider** `18697:19412` (426 x 456), 8 variants. No RTL axis.

| axis | values |
|---|---|
| Color | Neutral, Primary, Alpha-white, White |
| Line Type | Horizontal, Vertical |

## Geometry

From `get_metadata`:

| Line Type | reported w x h px |
|---|---|
| Horizontal | 192 x 1 |
| Vertical | 0 x 192 |

Horizontal is a 1px-tall box. Vertical is reported with zero width, so it is drawn as a stroke on a zero-width line; its thickness is not in the metadata. 1px is the likely value (inferred from the horizontal variant).

## Colours / States

NOT OBTAINED. The four `Color` values have no token name or hex here.

## Notes

- Two plain `Background` rounded rectangles (`18697:19413` and `18697:19409`, 426 x 228 each) sit behind the top and bottom halves of the frame. Neutral and Primary variants are placed over the top one; Alpha-white and White over the bottom one. So Alpha-white and White are dividers for dark/coloured surfaces and the bottom background is dark (inferred from positions and names).
- No screenshot: `shots/divider.png` does not exist.

## Variant node ids for a follow-up run

| variant | node id |
|---|---|
| Neutral / Horizontal | `18697:19411` |
| Primary / Horizontal | `18697:19416` |
| Alpha-white / Horizontal | `18697:19410` |
| White / Horizontal | `18697:19414` |
| Neutral / Vertical | `22372:124` |
| Primary / Vertical | `22372:126` |
| Alpha-white / Vertical | `22372:131` |
| White / Vertical | `22372:135` |
