# Table (page `5698:36892`)

**Status: INCOMPLETE. Only `get_metadata` succeeded.** Every later Figma call failed with:

> You've reached the Figma MCP tool call limit on the Starter plan.

No token names, hex values, paddings, border specs, text styles or screenshots were obtained for this page.

## Variables

NOT OBTAINED. `get_variable_defs` was not run on any of the frames below (rate limit hit before it).

## Variants

Seven component sets plus one helper symbol (from `get_metadata`):

| node id | name | frame size px |
|---|---|---|
| `5698:40875` | Table | 2820 x 7744 |
| `5898:27389` | Table Header | 1032 x 144 |
| `5698:40844` | Table Row | 1032 x 280 |
| `5698:40230` | Table Header Cell | 260 x 696 |
| `5698:40125` | Table Row Cell | 260 x 2840 |
| `5698:40813` | Table Header Cell - Sort | 167 x 108 |
| `5894:21746` | Table Header Cell - Filter | 167 x 80 |
| `5698:40274` | _Cell swap (single symbol) | 67 x 32 |

### Table (`5698:40875`)

| axis | values |
|---|---|
| RTL | False, True |
| Alternating rows | False, True |
| Compact | False, True |
| Contained | False, True |

### Table Header (`5898:27389`)

RTL = False, True. Nothing else.

### Table Row (`5698:40844`)

| axis | values |
|---|---|
| RTL | False, True |
| Compact | False, True |

There is **no State axis** on the row: no hover, selected or disabled row variant exists as a component variant.

### Table Header Cell (`5698:40230`)

| axis | values |
|---|---|
| RTL | False, True |
| Type | Default, Actions, Checkbox, Icon, Custom, Filter |

### Table Row Cell (`5698:40125`)

| axis | values |
|---|---|
| RTL | False, True |
| Type | Default, Link, Input field, Badge, Status, Switch, Feedback icon, Actions, Avatar/Image, Checkbox, Custom |
| Compact | False, True |

### Table Header Cell - Sort (`5698:40813`)

| axis | values |
|---|---|
| State | Default, Hovered, Pressed, Focused, Disabled |
| Sort | Off, Down, Up |

### Table Header Cell - Filter (`5894:21746`)

| axis | values |
|---|---|
| State | Default, Hovered, Pressed, Focused, Disabled |
| Active | False, True |

## Geometry

All from `get_metadata` outer sizes.

| part | Compact=False | Compact=True |
|---|---|---|
| Body row height (Table Row, Table Row Cell) | 64 px | 48 px |
| Header row height (Table Header, Table Header Cell) | 48 px | 48 px (no Compact axis on the header) |
| Table sample (1330 wide) | 1008 px tall | 768 px tall |

Arithmetic check: 1008 = 48 + 15 x 64 and 768 = 48 + 15 x 48. So the Table sample is one 48px header plus 15 body rows with nothing else in it (no caption, toolbar or pagination inside the component), and the header stays 48px in the compact table (inferred from arithmetic).

Sample cell widths (not a spec, but they show the fixed-width utility columns):

| cell Type | width px |
|---|---|
| Default, Link, Input field, Custom (row and header) | 228 |
| Badge, Status | 120 |
| Actions (row) | 144 |
| Switch, Feedback icon | 80 |
| Avatar/Image (row), Actions (header) | 64 |
| Checkbox (row and header), Icon (header), Filter (header) | 52 |

Sort and Filter controls in the header are 20 x 20 px.

A 52px checkbox column with a (probably) 20px control suggests 16px horizontal cell padding (inferred, not read).

Cell padding, gap, border widths/sides, text styles: NOT OBTAINED (`get_design_context` not run).

## Colours / States

NOT OBTAINED. Header fill, row border colour, zebra fill and the `Contained` outline are all unknown.

## Notes

- Density is a boolean `Compact`, not a size scale: 64px rows by default, 48px compact.
- Zebra striping exists as `Alternating rows=True`; `Contained` is a separate boolean (probably an outer border and/or radius around the whole table) (meaning inferred from the name).
- Row hover/selected are not modelled as variants, so the Figma library gives no hover colour for rows via variants; check `get_variable_defs` on `5698:40875` for a row-hover token before inventing one.
- No screenshot: `shots/table.png` does not exist.

## Variant node ids for a follow-up run (LTR)

| variant | node id |
|---|---|
| Table / plain | `5698:40903` |
| Table / Contained | `5699:73788` |
| Table / Alternating rows | `5698:40957` |
| Table / Alternating rows + Contained | `5699:73805` |
| Table / Compact | `5698:40876` |
| Table / Compact + Alternating rows + Contained | `5699:73839` |
| Table Header | `5698:40539` |
| Table Row / default | `5698:40845` |
| Table Row / Compact | `5698:40860` |
| Header Cell / Default | `5698:40231` |
| Header Cell / Checkbox | `5698:40248` |
| Header Cell / Filter | `5698:40260` |
| Row Cell / Default | `26486:29943` |
| Row Cell / Default Compact | `5698:40133` |
| Row Cell / Link | `5698:40140` |
| Row Cell / Badge | `5698:40160` |
| Row Cell / Status | `5698:40168` |
| Row Cell / Actions | `5698:40192` |
| Sort / Default Off, Hovered Off, Default Down, Default Up | `5698:40814`, `5698:40816`, `5698:40824`, `5698:40834` |
| Filter / Default inactive, Default active | `5894:21747`, `5894:21757` |
