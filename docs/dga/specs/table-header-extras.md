# Table header extras (page `5698:36892`): Header Cell - Sort `5698:40813`, Header Cell - Filter `5894:21746`

Figma calls: `get_metadata` `5698:40813`; `get_design_context` on the set frame `5698:40813` (returned all 15 variants); `get_variable_defs` `5698:40813`; `get_design_context` on the set frame `5894:21746` (returned all 10 variants). No screenshot. `get_variable_defs` was not run on the Filter set: its design context uses exactly the same tokens as Sort.

## Variables

Sort set `5698:40813` (raw):

```json
{"Icon/icon-default":"#161616","Global/spacing-md":"8","radius/4":"4","Button/button-background-neutral-default":"#f3f4f6","Button/button-background-neutral-hovered":"#f3f4f6","Button/button-background-neutral-pressed":"#e5e7eb","Border/border-black":"#161616","Icon/icon-oncolor":"#ffffff","Button/button-background-black-default":"#0d121c","Button/button-background-black-hovered":"#1f2a37","Button/button-background-black-pressed":"#4d5761","radius-sm":"4","Border/border-white":"#ffffff","Button/button-background-black-focused":"#0d121c","Background/background-white":"#ffffff"}
```

Filter set `5894:21746`: not fetched; tokens seen in its design context are the same names and fallbacks as above.

## Variants

| set | axes | ids |
|---|---|---|
| Table Header Cell - Sort | State: Default, Hovered, Pressed, Focused, Disabled; Sort: Off, Down, Up | Off: `5698:40814` / `40816` / `40818` / `40820` / `40822`; Down: `5698:40824` / `40826` / `40828` / `40830` / `40832`; Up: `5698:40834` / `40836` / `40838` / `40840` / `40842` |
| Table Header Cell - Filter | State: same five; Active: False, True | False: `5894:21747` / `21749` / `21751` / `21753` / `21755`; True: `5894:21757` / `21759` / `21761` / `21763` / `21766` |

Both are a stand-alone 20 x 20 icon button, not a whole header cell. No RTL axis, no size axis.

## Spec

- Box: `width: 20px; height: 20px; border-radius: radius/4` 4px; flex centre.
- Icon: 16 x 16px box (the glyph fills about 81% of it, 13px).
- Icons (stroke-rounded set): Sort Off = `sorting-05` (two opposed arrows), Sort Down = `sort-by-down-02`, Sort Up = `sort-by-up-02`; Filter = `filter` (funnel).
- Which of Down / Up means ascending is not stated in Figma. (inferred: Up = ascending.)
- Position inside the header cell: not part of these sets. They are placed by the Table Header Cell component (see the earlier table notes); nothing was read about that here.

## States

Same table for both sets. "Sorted" = Sort Down or Up; for Filter read "Active=True".

| State | Off / inactive: background | Off: icon | Sorted / active: background | Sorted: icon |
|---|---|---|---|---|
| Default | `button/button-background-neutral-default` #f3f4f6 | #161616 (`Icon/icon-default`) | `button/button-background-black-default` #0d121c | white (`Icon/icon-oncolor` #ffffff) |
| Hovered | `button/button-background-neutral-hovered` #f3f4f6 (same hex as default), `cursor:pointer` | #161616 | `button/button-background-black-hovered` #1f2a37 | white |
| Pressed | `button/button-background-neutral-pressed` #e5e7eb | #161616 | `button/button-background-black-pressed` #4d5761 | white |
| Focused | no fill, `border: 2px solid border/border-black` #161616 | #161616 | `button/button-background-black-focused` #0d121c + `border: 2px solid border/border-black` #161616 + inner "Focus outline" `1px solid border/border-white` #ffffff, 20 x 20, radius `radius-sm` 4px | white |
| Disabled | no fill | #161616 in the exported SVG: the icon is NOT greyed, only the background is removed | no fill (the dark fill is dropped; the direction icon stays) | #161616 |

Notes:
- Icon colours are the fills of the exported SVGs; the token names are matched by hex from the variables list.
- There is no brand-green state: the sorted/active state is the black button fill with a white icon.
- "Hover fill" in the default state is the same hex as the resting fill (#f3f4f6); only Pressed is visibly darker.
