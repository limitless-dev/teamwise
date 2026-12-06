# DGA "Platforms Code" spec answers (Figma file saXxzjixU87EKjooM6mOYa)

Values are as returned by Figma (`get_design_context` reference code / `get_variable_defs`). Token names are Figma variable names; the value after each is the fallback Figma returned. "(inferred)" marks anything not read directly.

## 1. Text input (`30150:130250`; Default/Large `30150:130264`, Focused/Large `30150:130587`)

- Field height: `h-[40px]` (Large). Width of the sample 320px.
- Field box: background `form/field-background-default` white; border 1px solid `form/field-border-default` #9da4ae on all four sides; radius `radius/radius-sm` 4px; `overflow: clip`; own padding `form/input-padding` 0px, gap `form/input-gap` 0px.
- Text container ("Icon-Text-stack") padding: left `form/input-container-padding-left` 8px, right `form/input-container-padding-right` 16px (LTR variant; Focused variant binds the same numbers as `spacing-md` 8px / `spacing-xl` 16px). Gap between leading icon and text `form/icon-enteredtext` 8px. So text starts 8px from the inner edge of the border (9px from the outer edge) when there is no icon; with the 20px leading icon it starts at 8 + 20 + 8 = 36px (inferred arithmetic).
- Text: Text md/Regular 16px / 24px line height, weight 400, IBM Plex Sans Arabic; placeholder colour `form/field-text-placeholder` #6c737f.
- Prefix/Suffix blocks (optional): background `button/button-background-neutral-default` #f3f4f6, padding x `global/spacing-xl` 16px, y `global/spacing-xxs` 2px, text 16/24 `text/text-secondary-paragraph` #6c737f.
- Label: Text sm/Regular 14px / 20px, colour `form/field-text-label` #161616; required asterisk colour `form/field-border-error` #b42318, gap `form/label-gap` 4px.
- Label-to-field gap: `form/field-label-gap` 8px.
- Helper text: gap to icon `form/icon-helpertext` 8px, padding y `global/spacing-xs` 4px, 16px feedback icon, Text sm/Regular 14/20, colour `text/text-primary-paragraph` #384250. It sits in the same column, so it is also 8px below the field.
- Focused state:
  - The 1px border does NOT change: still `form/field-border-default` #9da4ae, background unchanged.
  - A "Thin underline" layer: absolutely positioned `bottom-0 left-0 right-0`, height 2px, fill `form/field-border-pressed` #0d121c, inside the field's rounded (4px) clip, so it covers the bottom border.
  - Shadow: effect style `Shadows/shadow-md` applied to the whole variant = drop shadow #1018280F offset (0,2) blur 4 spread -2 plus drop shadow #1018281A offset (0,4) blur 8 spread -2. (The reference code prints it as `drop-shadow(0 4px 4px rgba(16,24,40,0.1)) drop-shadow(0 2px 2px rgba(16,24,40,0.06))`; the style definition is the authoritative one.)
  - No outline and no ring layer anywhere in the focused variant.
  - Caret: 1px x 24px, `form/field-border-pressed` #0d121c.

## 2. Table (header cell set `5698:40230`, row cell set `5698:40125`; also read Table Header `5698:40539` and Table Row `5698:40845`)

Variables: `vars/table-header-cell.json`, `vars/table-row-cell.json`.

- Header cell (`5698:40231`): `min-h-[48px]`, `min-w-[100px]`, padding x `Table/table-cell-h-padding` 16px, y `Table/table-cell-v-padding` 8px, gap `Table/table-cell-gap` 8px, content vertically centred. Text style **Text xs/Medium**: 12px / 18px, weight 500, IBM Plex Sans Arabic, colour `Table/table-text-head` #384250. No uppercase, letter spacing 0. Optional 20px icon, 20x20 sort/filter buttons (`button/button-background-neutral-default` #f3f4f6, radius 4px, 16px icon).
- Header row (`5698:40539`): background `table/table-background-header` #f3f4f6; border **top and bottom** 1px solid `table/table-cell-border` #d2d6db (`border-t border-b`), no left/right border, `overflow: clip`.
- Body cell (`26486:29943`): `min-h-[64px]` (Compact=False), `min-w-[100px]`, same paddings/gap (16px / 8px / 8px). Text style **Text md/Regular**: 16px / 24px, weight 400, colour `Table/table-text-body` #161616. Optional helper line: 14px / 20px, `text/text-tertiary` #64748b. Link cell text: 16/24 `link/link-primary` #1b8354.
- Borders on cells: the cell itself has no CSS border. Each header and body cell has an optional "Col divider" layer (boolean `columnDivider`, default true on the standalone cell): 1px wide, full height, on the trailing (right in LTR) edge, `table/table-cell-border` #d2d6db. In the assembled Table Row sample the dividers are present only on the checkbox cell; the other body cells were emitted without one, while every header cell keeps it.
- Row (`5698:40845`): "Row divider" layer 1px high at the bottom, full width, `table/table-cell-border` #d2d6db (boolean `rowDivider`, default true). So a body row carries a bottom border only.
- Row state layers (booleans on Table Row, all inset 0 0 1px 0 so the divider stays visible):
  - `altBg`: `table/table-background-row-alt` #f9fafb, `mix-blend-multiply`
  - `hovered`: `table/table-background-row-hovered` #f3f4f6, `mix-blend-multiply`
  - `selected`: `table/table-background-row-selected` #f3fcf6
- Row height: 64px when Compact=False (read: `min-h-[64px]`). Compact=True is 48px from metadata sizes (earlier notes); I did not open a compact variant, so its padding is not confirmed (inferred: same 8px vertical padding with a smaller min-height). Header is 48px in both.
- Fixed columns seen in the samples: checkbox cell 52px wide, actions cell 64px, badge/status cells `min-w-[120px]`. Action button in a cell: 32x32, radius 4px, 20px icon.

## 3. Tags (`421:110968`; Medium Success `421:111173`, Small Neutral `421:110965`)

| | Medium | Small |
|---|---|---|
| Height | 32px | 24px |
| Padding x | `global/spacing-lg` 12px | `global/spacing-md` 8px |
| Padding y | `global/spacing-none` 0 | 0 |
| Gap icon/text | `global/spacing-xs` 4px | 4px |
| Radius (Rounded=False) | `radius-sm` 4px | `radius-sm` 4px |
| Border | 1px solid | 1px solid |
| Text style | Text md/Medium: 16px / 24px, weight 500 | Text xs/Medium: 12px / 18px, weight 500 |
| Icon | 18px | 14px |

- Success (light, Outline=False): background `tag/tag-background-success-light` #ecfdf3, border `tag/tag-border-success-light` #abefc6, text `tag/tag-text-success` #085d3a.
- Neutral (light, Outline=False): background `tag/tag-background-neutral-light` #f9fafb, border `border/border-neutral-secondary` #e5e7eb, text `tag/tag-text-neutral` #1f2a37.
- Note "Outline=False" variants still have a 1px border in the light-tinted colour.
- Status Tag (seen inside the table row, `5698:52967`, Small/Subtle/Neutral): height 24px, padding x 8px, gap 8px, radius `radius-full` 9999px, no border, 10px status dot, text Text sm/Medium 14px / 20px weight 500, `tag/tag-text-neutral` #1f2a37, background `tag/tag-background-neutral-light` #f9fafb.

## 4. Checkbox (page `954:11220`; set `30186:53826`, base `30186:54097`, label set `30186:54105`)

Variables: `vars/checkbox.json`. Axes: Checked, Indeterminate, State (Default, Hovered, Pressed, Focused, Read-only, Disabled), Size (Medium, Small, x Small), Style (Primary, Neutral).

- Box sizes: Medium 24x24, Small 20x20, x Small 16x16 (metadata and `size-[24px]` / `size-[20px]`).
- Radius: `radius-xs` 2px at every size read.
- Unchecked default (`30186:53827`, `30186:53831`): 1px solid border `controls/control-border` #6c737f, no fill (transparent; nothing behind it in the component).
- Checked default, Style=Primary (`30186:53835`): fill `controls/control-primary-checked` #1b8354, no border, check glyph is a vector filling the box (colour not in the code; the set's variables list `Icon/icon-oncolor` #ffffff, so white (inferred from variables)).
- Checked, Style=Neutral (`30186:53986`, Focused): fill `controls/control-neutral-focused` #0d121c; the default-state token is `Controls/control-neutral-checked` #0d121c (from variables, same hex).
- Other state tokens (from variables, not opened one by one): primary hovered `Controls/control-primary-hovered` #14573a, pressed `Controls/control-primary-pressed` #104631, focused `Controls/control-primary-focused` #1b8354; neutral hovered `Controls/control-neutral-hovered` #4d5761, pressed `Controls/control-neutral-pressed` #6c737f; `Controls/control-ripple-effect` #f3f4f6 and `Controls/control-pressed` #d2d6db (hover/press halo, used with `radius-full` 9999; which layer they sit on was not opened); disabled `Global/border-disabled` #9da4ae, `Global/background-disabled` #e5e7eb.
- Focus construction (`30186:53971` unchecked, `30186:53986` checked): a separate "Focus Ring" layer, `inset: -16.67%` of the 24px box = 4px outside on every side, `border: 2px solid` `border/border-black` #161616, radius `radius/2` 2px, `mix-blend-multiply`. Because the 2px border is drawn inside that 4px-outset box, the result is a 2px black ring with a 2px transparent gap between ring and box. The box itself keeps its normal border/fill. The ring does not change the layout size (variant stays 24x24). At Small/x Small the inset is a percentage, so the offset scales (inferred: about 3.3px at 20px, 2.7px at 16px; not opened).

## 5. Switch (page `5403:403539`; set `30150:69895`, label set `30150:69998`)

Variables: `vars/switch.json`. Axes: RTL, State (Default, Hovered, Pressed, Focused, Disabled), On. One size only.

`get_design_context` returned each variant as a single flattened SVG (no layer code), so geometry and colours below are read from those SVGs (saved at `raw/switch-off/off.svg`, `raw/switch-on/on.svg`) and matched to the set's variables by hex (token mapping inferred from identical hex).

- Track: 48 x 24, fully rounded (`Radius/radius-full` 9999, i.e. 12px corners).
- Knob (thumb): 16 x 16 circle, 4px from the track edge on its side and 4px top/bottom (off: x 4..20; on: x 28..44).
- Off, Default (`30150:69896`): track has NO fill, 1px inside stroke #0D121C (`Controls/control-neutral-checked` #0d121c); knob fill #0D121C, no shadow. So off is an outlined dark track with a dark knob, not a grey filled track.
- On, Default (`30150:69900`): track fill #1B8354 (`Controls/control-primary-checked`), no stroke; knob fill white (`neutral/white` / `Background/surface-oncolor` #ffffff) with effect style `Shadows/shadow-sm` = drop shadow #1018280D (0,1) blur 2 spread 0 plus #1018280D (0,1) blur 3 spread 0.
- Other state tokens present in the set (from variables; variants not opened): hovered `Controls/control-neutral-hovered` #4d5761 / `Controls/control-primary-hovered` #14573a, pressed `Controls/control-neutral-pressed` #6c737f / `Controls/control-primary-pressed` #104631, focused `Controls/control-neutral-focused` #0d121c / `Controls/control-primary-focused` #1b8354 with `Border/border-black` #161616 and `Radius/radius-xs` 2 (a black focus ring like the checkbox's (inferred)), ripple `Controls/control-ripple-effect` #f3f4f6, disabled `Controls/Control-boarder-disabled` #9da4ae, `Controls/control-disabled` #d2d6db, `Controls/Control-icon-disabled` #ffffff.

## 6. Textarea (page `954:20490`; set `5462:417368`, scrollbar set `11549:106900`) - variables only

Variables: `vars/textarea.json`. Axes: RTL, State (Default, Hovered, Pressed, Focused, Read-only, Disabled), Filled, Error, Style (Default, Filled darker, Filled lighter). No Size axis.

- Sample variant 320 x 124. With a 20px label line and `Form/Iable-container` 8 gap that leaves a 96px field (inferred arithmetic; no design context was requested).
- Padding: `Form/textarea-container-padding-left&right` 16, `Form/textarea-container-padding-top&bottom` 12 (note: 16px both sides, unlike the text input's 8 / 16). `Form/textarea-padding` 0, `Form/textarea-gap` 0.
- Radius `Radius/radius-sm` 4. Border `Form/field-border-default` #9da4ae; hovered `Form/field-border-hovered` #384250; pressed/focused bar `Form/field-border-pressed` #0d121c; error `Form/field-border-error` #b42318; read-only/disabled `Border/border-neutral-primary` #d2d6db (which state uses it is inferred).
- Backgrounds: `Form/field-background-default` #ffffff, `Form/field-background-darker` #f3f4f6, `Form/field-background-lighter` #fcfcfd.
- Text: Text md/Regular 16/24; label Text sm/Regular 14/20 `Form/field-text-label` #161616; filled `Form/field-text-filled` #161616; placeholder `Form/field-text-placeholder` #6c737f; focused/pressed text `Form/field-text-focused` / `Form/field-text-pressed` #384250; disabled `Global/input-text-disabled` #9da4ae.
- Focus uses the same `Shadows/shadow-md` as the text input (the effect style is in the set).
- Scrollbar thumb `Form/Textarea-scrollbar-bar` #d2d6db, `radius-full`; scrollbar component is 16px wide.

## 7. Modals (page `172:4293`; Modal set `30150:55001`, parts `_Modal Header` `30150:55018`, `_Modal Body` `30150:55083`, `_Modal Actions` `30150:55043`)

Variables: `vars/modal.json`. Read: `30150:55002` (RTL=False, Mobile=False).

- Width: 600px desktop (`w-[600px]`); Mobile=True variant is 320px wide (metadata).
- Padding: `Model/modal-padding` 24px on all sides. Vertical gap between header, body and actions: `Model/modal-gap` 8px. Body has extra bottom padding `Model/modal-content-bottom-padding` 16px (so body text to buttons = 16 + 8 = 24px).
- Radius: `Radius/radius-md` 8px. Background `Background/background-white` #ffffff. No border. `overflow: clip`.
- Shadow: effect style `Shadows/shadow-3xl` = drop shadow #10182824 (rgba(16,24,40,0.14)) offset (0,32) blur 64 spread -12.
- Overlay / scrim: NOT in this component set. The Modal page has only the modal surface and its parts; no overlay colour, opacity or blur token appears in the set's variables. Not read; do not treat any value as specified by this page.
- Header: optional "Featured icon" 40x40 circle, `Background/background-neutral-50` #f9fafb, 20px icon (`Icon/icon-default` #161616), then 8px gap, then title. Close button 32x32, radius 4px, 20px icon, positioned `top: -10px; right: -10px` relative to the header (i.e. 14px from the modal's top and trailing edges with the 24px padding (inferred arithmetic)).
- Title: Text lg/Semibold = 18px / 28px, weight 600, colour `Text/text-display` #1f2a37.
- Body: Text sm/Regular = 14px / 20px, weight 400, colour `Text/text-primary-paragraph` #384250.
- Footer (`_Modal Actions`, Fill Container=False, Stack=False, Center Align=False): `flex; justify-end`, gap `Button/buttons-group-gap` 8px. Tertiary action sits alone on the leading side (its wrapper is `flex: 1`), secondary + primary are grouped on the trailing side with 8px between them, primary last. Buttons are Medium: height 32px, padding x `Button/buttons-md-padding` 12px, gap 4px, radius `Radius/radius-sm` 4px, label Text sm/Medium 14px / 20px weight 500.
  - Primary action is the Neutral (black) button: background `Button/button-background-black-default` #0d121c, text `Text/text-oncolor-primary` #ffffff.
  - Secondary and tertiary are outline buttons: 1px solid `Border/border-neutral-primary` #d2d6db, no fill, text `Text/text-default` #161616.
  - Other footer variants exist: Center Align, Fill Container, Stack (stacked variant is 112px tall = three 32px buttons with 8px gaps (inferred)).

## 8. Inline Alert (page `1730:46041`; set `1730:46048`)

Variables: `vars/inline-alert.json`. Axes: RTL, Type (Neutral, Info, Destructive, Warning, Success), Background Color (White, Color), Mobile. Read: Warning / White `1730:46113` and Neutral / Color `1730:46157`.

- Container: padding x `Notification/notification-h-padding` 24px, y `Notification/notification-padding` 16px; gap between the title row and the actions row `Notification/notification-gap` 16px; radius `Radius/radius-md` 8px; border 1px solid on all four sides; `overflow: clip`; no shadow. Sample width 1024px (343px mobile).
- Coloured bar ("Vertical line"): absolutely positioned on the LEADING edge (left in LTR), `left: -1px; top: -1px; bottom: -1px; width: 8px`, `opacity: 0.7`, square itself but clipped by the container's 8px radius. Because it starts at -1px it covers the leading border. Effective visible width inside the border box is 8px.
  - Warning: `Background/background-warning` #dc6803 at 70% opacity.
  - Neutral: `Background/background-neutral-200` #e5e7eb at 70% opacity.
  - Other statuses (from variables, same layer assumed (inferred)): Info `Background/background-info` #1570ef, Destructive `Background/background-error` #d92d20, Success `Background/background-success` #079455.
- Background and border:
  - Background Color=White (read on Warning): background `Background/background-notification-white` #ffffff, border `Border/border-neutral-primary` #d2d6db regardless of status.
  - Background Color=Color, Neutral (read): background `Background/background-neutral-25` #fcfcfd, border `Border/border-neutral-primary` #d2d6db.
  - Background Color=Color for the other statuses (tokens present in the set; mapping inferred from names, variants not opened): Info `Background/background-info-25` #f5faff + `Border/border-info-light` #b2ddff; Destructive `Background/background-error-25` #fffbfa + `Border/border-error-light` #fecdca; Warning `Background/background-warning-25` #fffcf5 + `Border/border-warning-light` #fedf89; Success `Background/background-success-25` #f6fef9 + `Border/border-success-light` #abefc6. The set also has `Text/text-info` #175cd3, `Text/text-error` #b42318, `Text/text-warning` #b54708, `Text/text-success` #067647, which suggests the title takes the status colour in Color mode (inferred, not read).
- Icon: 20px icon centred in a 40x40 circle ("Featured icon", `radius-full`). Circle fill: Warning `Icon/background-warning-light` #fffaeb; Neutral `Background/background-neutral-50` #f9fafb. Icon colour is not in the code (vector image); the set's tokens are `Icon/icon-warning` #b54708, `Icon/icon-info` #175cd3, `Icon/icon-error` #b42318, `Icon/icon-success` #067647, neutral `Icon/icon-default` #161616 (mapping inferred from names). Circle fills for the others: `Icon/background-info-light` #eff8ff, `Icon/background-error-light` #fef3f2, `Icon/background-success-light` #ecfdf3.
- Gap icon to text: `Global/spacing-lg` 12px. Text block `min-h-[40px]`, vertically centred, gap title/body `Text/text-content-gap` 8px.
- Title: Text md/Semibold = 16px / 24px, weight 600, `Text/text-display` #1f2a37 (same in Warning/White and Neutral/Color).
- Body: Text sm/Regular = 14px / 20px, weight 400, `Text/text-primary-paragraph` #384250.
- Close button: 32x32, radius 4px, 20px icon, at the trailing end of the title row.
- Actions row: indented `Global/spacing-5xl` 40px on both sides (so buttons start at 24 + 40 = 64px, under the text minus the 12px button padding); gap `Button/buttons-group-gap` 8px; buttons are Medium (32px) Subtle style: no border, no fill, label Text sm/Medium 14/20 `Text/text-default` #161616.

## 9. Notification Toast (page `8680:37365`; set `8680:37527`)

Variables: `vars/notification-toast.json`. Axes: RTL, Type (Neutral, Info, Critical/Error, Warning, Success), Mobile. Read: Success desktop `8680:37614`.

- Width: 484px desktop (`w-[484px]`), 343px mobile (metadata).
- Padding: x `Notification/notification-toast-desktop-h-padding` 24px (mobile token `Notification/notification-toast-mobile-h-padding` 16), y `Notification/notification-toast-v-padding` 16px. Gap title row to actions `Notification/notification-gap` 16px.
- Radius: `radius-md` 8px. Background `Background/background-notification-white` #ffffff. NO border (unlike the inline alert). `overflow: clip`.
- Shadow: `Shadows/shadow-3xl` = drop shadow #10182824 (rgba(16,24,40,0.14)) offset (0,32) blur 64 spread -12.
- Bar ("Vertical line"): leading edge, `left: 0; top: 0; bottom: 0; width: 8px`, `opacity: 0.7`, clipped by the 8px radius. Success `Background/background-success` #079455. Others from variables (inferred mapping): Neutral `Background/background-neutral-200` #e5e7eb, Info `Background/background-info` #1570ef, Critical/Error `Background/background-error` #d92d20, Warning `Background/background-warning` #dc6803.
- Icon: 20px in a 40x40 circle, fill `Icon/background-success-light` #ecfdf3 (others: `Icon/background-info-light` #eff8ff, `Icon/background-error-light` #fef3f2, `Icon/background-warning-light` #fffaeb, neutral `Background/background-neutral-50` #f9fafb (inferred mapping)). Icon to text gap `Global/spacing-lg` 12px.
- Title Text md/Semibold 16/24 weight 600 `Text/text-display` #1f2a37; body Text sm/Regular 14/20 `Text/text-primary-paragraph` #384250; gap between them `Global/spacing-xs` 4px (the inline alert uses 8px).
- Close button 32x32 radius 4px; actions row indented `Global/spacing-5xl` 40px, gap `Button/button-menu-gap` 8px, Medium subtle buttons (32px, 14/20 medium, `Text/text-default` #161616).

## 10. Tooltip (page `5286:30929`; set `30150:139266`, Help Icon set `30150:139675`)

Variables: `vars/tooltip.json`. Axes: RTL, Inverted, Beak placement (None, Top, Bottom, Left, Right), Beak Alignment (Start, Center, End). Read: Inverted=True, Beak Top/Start `30150:139299`.

- Inverted=True (dark, read): background `Tooltip/tooltip-background-dark` #1f2a37; title `Tooltip/tooltip-text-heading-dark` #f9fafb; body `Tooltip/tooltip-text-paragraph-dark` #f3f4f6.
- Inverted=False (light; token names from the set's variables, variant not opened): background `Tooltip/tooltip-background-light` #ffffff; title `Tooltip/tooltip-text-heading-light` #1f2a37; body `Tooltip/tooltip-text-paragraph-light` #384250. No border token exists in the set, so the light tooltip is separated from the page by its shadow only (inferred from the absence of any border variable).
- Padding: `Tooltip/tooltip-padding` 8px all sides. Gap icon to text `Tooltip/tooltip-gap` 8px; gap title to body `Text/text-content-gap` 8px.
- Radius: `Radius/radius-sm` 4px.
- Width: `max-w-[240px]`, `min-w-[160px]` (sample 240px; default copy says "Max width of tooltips is 240px - text will wrap automatically").
- Text: title Text xs/Semibold = 12px / 18px weight 600; body Text xs/Regular = 12px / 18px weight 400.
- Shadow: effect style `Shadows/shadow-lg` = drop shadow #10182808 (0,4) blur 6 spread -2 plus #10182814 (0,12) blur 16 spread -4, applied to the whole tooltip including the beak (rendered as `drop-shadow`).
- Beak: 28 x 6 px vector for Top/Bottom (variant grows from 78 to 84px tall), same fill as the body. Optional leading icon 18px.

## 11. Menu (list item set `30195:21865`, menu set `30195:22214`)

Variables: `vars/menu-list-item.json`, `vars/menu.json`. Read: Default `30195:21866`, Hovered `30195:21895`, Selected `30195:21953`, container `30195:22215`.

Item:
- Padding x `Button/button-menu-h-padding` 8px, y `Button/button-menu-v-padding` 8px; gap `Button/button-menu-gap` 8px; radius `Radius/radius-sm` 4px. No fixed height: 8 + 24 (line height / 24px icon) + 8 = 40px (matches the 225x40 metadata size).
- Text: Text md/Regular = 16px / 24px, weight 400, `Text/text-default` #161616. Lead icon 24px (`Icon/icon-default` #161616 from variables).
- Default: no background.
- Hovered: background `Button/button-background-neutral-hovered` #f3f4f6; text unchanged #161616.
- Pressed (token from variables, variant not opened): `Button/button-background-neutral-pressed` #e5e7eb (inferred mapping from name).
- Selected: background `Background/background-primary-50` #f3fcf6; text `Text/text-primary` #1b8354, weight stays Regular 400; icon uses a different asset (`Icon/icon-primary` #1b8354 from variables (inferred)). No indicator bar and no border on the selected item.
- Focused / Disabled (tokens from variables, variants not opened): `Border/border-black` #161616 for the focus ring; disabled `Global/text-default-disabled` #9da4ae, `Global/icon-default-disabled` #9da4ae.
- In the Menu sample a selected option inside a group is ALSO shown a different way: a trailing 24px `tick-02` check icon on an otherwise default-styled item (Trail element=Icon). Items with a trailing Switch use `p-[13px]` (the 225x50 outlier).

Container:
- Background `Background/background-menu` #ffffff; border 1px solid `Border/border-neutral-primary` #d2d6db; radius `radius/8` 8px; `overflow: clip`; width 241px in the sample.
- Shadow: `Shadows/shadow-2xl` = drop shadow #1018282E (rgba(16,24,40,0.18)) offset (0,24) blur 48 spread -12.
- The container itself has no padding. Each "Section" has padding `Global/spacing-md` 8px on all sides, gap `Global/spacing-lg` 12px between the group label and the items, and a bottom border 1px solid `border/border-default` #cbd5e1 as the section separator (also on the last section in the sample). Items inside a section have 0 gap between them.
- Group label: Text xs/Bold = 12px / 18px, weight 700, `Text/text-display` #1f2a37, sample text is typed in capitals ("GROUP LABEL"; no text-transform in the code). Label padding: top 8px, left 8px, right 16px, bottom 0.

## 12. UI Shell - Nav Drawer (page `530:295832`; item set `30150:160274`, drawer set `30150:160799`, header set `30150:161144`)

Variables: `vars/nav-drawer-item.json`, `vars/nav-drawer.json`. Read: item Default `30150:160275`, Hovered `30150:160295`, Selected `30150:160371` (all LTR, Type=Link, On Color=False, Level 1) and drawer `30150:160800` (RTL=False, Background Color=Gray, Overlay=False).

Item (Level 1):
- Padding x `spacing-xl` 16px, y `spacing-md` 8px; gap `spacing-md` 8px; radius `radius-sm` 4px. No fixed height: 8 + 20 + 8 = 36px (matches 224x36 metadata).
- Icon 16x16. Text: Text sm/Semibold = 14px / 20px, weight 600, `Text/text-default` #161616.
- Optional badge: height 20px, padding x 8px, `radius-full`, background `Tag/tag-background-neutral-light` #f9fafb, border 1px `Border/border-neutral-secondary` #e5e7eb, text Text 2xs/SemiBold 10px / 14px weight 600 `Tag/tag-text-neutral` #1f2a37.
- Default: no background, no indicator.
- Hovered: background `Button/button-background-neutral-hovered` #f3f4f6; text unchanged; the indicator bar IS shown, in grey `Background/background-neutral-400` #9da4ae.
- Selected: background `Button/button-background-neutral-selected` #e5e7eb; text colour bound to `Background/background-primary` #1b8354; weight stays Semibold 600; indicator bar `Background/background-primary` #1b8354.
- Pressed (tokens from variables, variant not opened): `Button/button-background-neutral-pressed` #e5e7eb, indicator `Background/background-neutral-800` #1f2a37 (inferred mapping).
- Indicator bar ("Selection indicator" > "Selector"): absolutely positioned at the LEADING edge (`left: 0; top: 0; bottom: 0` in LTR), wrapper padding y `spacing-sm` 6px, bar width 6px, height = item height minus 12px (24px on a 36px item), radius `radius-full` 9999px. It sits flush at the item's leading edge, inside the item's 16px padding.
- Level 2 item (seen in the drawer): padding-left `spacing-5xl` 40px, right 16px, y 8px, no icon, text Text sm/Regular = 14px / 20px weight 400 `Text/text-default` #161616.
- Parent (Sub-menu) item: same as Level 1 plus a trailing 16x16 chevron (down when collapsed, up when expanded).
- Divider item (Type=Divider): 1px line `Border/border-neutral-primary` #d2d6db inside the normal item padding (16px x, 8px y), total 17px tall.
- On Color=True tokens (not opened): `Text/text-oncolor-primary` #ffffff, `Icon/icon-oncolor` #ffffff, hover `Button/button-background-transparent-hovered` #ffffff33, pressed `Button/button-background-transparent-pressed` #ffffff66, selected `Button/button-background-transparent-selected` #ffffff4d, indicator `Border/border-white` / `Background/background-white` #ffffff.
- Focused: `Border/border-black` #161616 (ring construction not opened).

Drawer:
- Width 256px (`w-[256px]`); sample height 903px. Items are 224px wide = 256 - 2 x 16.
- Background, Background Color=Gray (read): the drawer surface is `Alpha/alpha-white-50` rgba(255,255,255,0.5); the sticky header inside it is `Background/background-neutral-50` #f9fafb. Other variants (not opened): White uses `Background/background-white` #ffffff (inferred); Green uses `Background/background-nav header` #14573a with on-colour items (inferred); Overlay=True adds `Shadows/shadow-2xl` (#1018282E, (0,24), blur 48, spread -12) and probably `Background/background-menu` #ffffff (inferred).
- Border: a 1px line on the TRAILING edge (right in LTR), full height, `Border/border-neutral-primary` #d2d6db (boolean `border`, default true). No radius.
- Items container padding: top `spacing-xl` 16px, x 16px, bottom `spacing-8xl` 80px; items stacked with 0 gap.
- Header: height 72px, padding x `spacing-4xl` 32px, sticky top; optional 1px bottom divider #d2d6db (default off).
- Group label: there is NO group label element in the Nav Drawer or Nav Drawer Item sets. Groups are separated only by the Divider item, and hierarchy is shown by Level 1 (semibold, icon) vs Level 2 (regular, 40px indent). The only small text style in the drawer set is Text xs/Medium 12px / 18px `Text/text-secondary-paragraph` #6c737f, used for the logo placeholder caption, not a group label.

## 13. Link, Loading, Skeleton, Divider - variables only

### Link (page `2486:33110`; set `2508:25804`) - `vars/link.json`
Axes: RTL, State (Default, Hovered, Pressed, Focused, Visited, Disabled), Style (Primary, Neutral, On-color), Size (Medium, Small), Inline.
- Medium: Text md/Regular 16px / 24px, gap to icon `Link/link-md-gap` 8. Small: Text sm/Regular 14px / 20px, gap `Link/link-sm-gap` 4. Padding `Global/spacing-none` 0. Variant heights 24 / 20px (metadata).
- "Text md/Regular underlined" and "Text sm/Regular underlined" styles exist in the set (same metrics, underlined); which states/Inline value use them was not opened (inferred: Inline=True and/or hover).
- Primary: default `Link/link-primary` #1b8354, hovered `Link/link-primary-hovered` #54c08a, pressed `Link/link-primary-pressed` #88d8ad, focused `Link/link-primary-focused` #1b8354, visited `Link/link-primary-visited` #14573a.
- Neutral: default `Link/link-neutral` #384250, hovered `Link/link-neutral-hovered` #6c737f, pressed `Link/link-neutral-pressed` #9da4ae, focused `Link/link-neutral-focused` #384250.
- On-color: `Link/link-oncolor` #ffffff, hovered #ffffffcc, pressed #ffffff99, visited #ffffffe5, disabled #ffffff4d, focused #ffffff.
- Disabled `Global/text-default-disabled` #9da4ae. Focus ring colours `Border/border-black` #161616 / `Border/border-white` #ffffff (construction not opened).

### Loading (page `5698:11129`; set `5698:11136`) - `vars/loading.json`
Axes: Size (xx Small 20, x Small 24, Small 28, Medium 32, Large 36, x Large 40, xx Large 44 px, from metadata), Style (Neutral, Primary, On-Color), Indicator (1-4 = animation frames).
- Tokens: `Background/background-neutral-100` #f3f4f6 (track for Neutral/Primary (inferred)), `Background/background-black` #161616 (Neutral arc (inferred)), `Background/background-primary` #1b8354 (Primary arc (inferred)), `Alpha/alpha-white-30` #ffffff4d (On-Color track (inferred)), `Background/surface-oncolor` #ffffff (On-Color arc (inferred)). Stroke thickness not read.

### Skeleton (page `21647:131`) - `vars/skeleton-component.json` (set `23711:197` "Skeleton Component"), `vars/skeleton-rectangle-base.json` (set `26177:5824` "_Skeleton Rectangle")
Sets on the page: Skeleton Line `26177:5977`, Skeleton Rectangle `26177:5878`, Skeleton Circle `26177:5921`, Skeleton Square `26177:5624`, composed examples `23711:197`, and animated bases `_Skeleton Line` `26177:5941`, `_Skeleton Rectangle` `26177:5824`, `_Skeleton Circle` `22440:37888`, `_Skeleton Square` `26157:5677` (each with Animation State=Start/End).
- Colours: `Background/background-neutral-200` #e5e7eb, `Background/background-neutral-300` #d2d6db, `Background/background-neutral-400` #9da4ae, `Background/background-white` #ffffff. Which is the base fill and which are the shimmer stops was not opened (inferred: 200 base, 300/400 shimmer between Start and End states).
- Radii: `Radius/radius-xs` 2, `Radius/radius-sm` 4, `Radius/radius-md` 8, `Radius/radius-lg` 16, `Radius/radius-full` 9999 (circle). The rectangle base uses only radius-sm 4 and radius-md 8.
- Sizes from metadata: Line Large 22px, Small 14px high; Rectangle Large 40, Medium 32, Small 24px high (Short widths 90/75/59, Long 320); Circle and Square 24, 48, 64, 80, 120, 170, 240px.
- Spacing in the composed examples: `Global/spacing-xs` 4, `Global/spacing-lg` 12, `Global/spacing-3xl` 24.

### Divider (set `18697:19412`) - `vars/divider.json`
- Color=Neutral `Border/border-neutral-primary` #d2d6db; Primary `Border/border-primary` #1b8354; Alpha-white `Alpha/alpha-white-30` #ffffff4d; White `Border/border-white` #ffffff (mapping by name (inferred)). Horizontal variant is 1px high (metadata).

## 14. Dropdown list item (set `3262:27949`; Single Select Default `3262:27948`, Hovered `3262:27945`)

There is no "Selected" State value in this set; selection is a boolean property `selected` on the Single Select item (default true in both variants read), so one call showed both the default and the selected rendering.

- Padding: `Global/spacing-md` 8px on all four sides. Gap text to check `Global/spacing-md` 8px. Radius `Radius/radius-sm` 4px. Sample width 320px.
- Height: not fixed. Text box is `h-[21px]` with 20px line height, so 8 + 21 + 8 = 37px (matches the 320x37 metadata size; the odd pixel is the text layer's 21px box).
- Text: Text sm/Regular = 14px / 20px, weight 400, `Text/text-default` #161616 (note: 14px here vs 16px in the Menu list item).
- Selected indication: a trailing 20x20 check icon (`tick-02`), nothing else. No background fill, no colour or weight change on the text. Icon colour is not in the code (vector).
- Hovered: background `form/option-background-hover` #f3f4f6, text unchanged.
- Optional divider (boolean, default off): 1px line `colors/neutral/300` #d2d6db at the bottom of the item, inset 8px on each side, `mix-blend-multiply`.
- Group label variant is 320x28 (metadata; not opened). Multi Select variant not opened (inferred: leading checkbox).

## 15. Buttons (set `407:510376`; Large LTR: Focused Primary `407:510393`, Focused Secondary-Outline `407:511845`, Default Secondary-Outline `407:511734`)

Common (Large): height 40px (`h/min-h/max-h 40px`), padding x `Button/buttons-lg-padding` 16px, y 0, gap `Button/buttons-lg-gap` 4px, radius `Radius/radius-sm` 4px, `overflow: clip`, icon 24px, label Text md/Medium = 16px / 24px weight 500.

- Secondary-Outline, Default: border 1px solid `Border/border-neutral-primary` #d2d6db; no background fill; text `Text/text-default` #161616. (Medium size seen in the modal footer: same border token and width, 32px high, 12px padding, 14/20 label.)
- Secondary-Outline, Focused: the 1px #d2d6db border is replaced by `border: 2px solid` `Border/border-black` #161616 on the button itself. No other layer, no white ring, no background. Text unchanged.
- Primary, Focused: background `Button/button-background-primary-default` #1b8354, text `Text/text-oncolor-primary` #ffffff, plus:
  - `border: 2px solid` `Border/border-black` #161616 on the button itself, and
  - a "Focus outline" child layer: `position: absolute; inset: -2px; border: 3px solid` `Icon/icon-oncolor` #ffffff, radius `radius-sm` 4px (clipped by the button's `overflow: clip`).
- Where the rings land (measured, not inferred): I rendered both focused variants once with the screenshot on and sampled pixels. Both images are exactly 110x40, the same as the Default size, so nothing is drawn outside the layout box.
  - Primary focused, from the outer edge inward: 2px #161616, then 1px #ffffff, then the #1b8354 fill.
  - Secondary-Outline focused: 2px #161616, then the transparent interior.
  - So the focus ring is INSIDE the button box: a 2px black ring flush with the edge (offset 0, no gap), and on filled buttons a 1px white ring immediately inside it. In CSS terms: `box-shadow: inset 0 0 0 2px #161616, inset 0 0 0 3px #ffffff` (or a 2px black border plus a 1px inset white shadow) (the CSS phrasing is mine; the pixel order is measured). An outside `outline` with an offset does not match the Figma drawing.
- Not read: focus of Neutral, Secondary-Solid, Subtle, Transparent, destructive and icon-only variants (inferred: filled styles follow Primary, unfilled styles follow Secondary-Outline).

## Notes on this run

- 61 Figma MCP calls in total (11 `get_metadata`, 18 `get_variable_defs`, 32 `get_design_context`). No call was refused for rate or plan limits.
- Deviations from the brief: (a) the two Skeleton `get_variable_defs` calls were sent in the same step instead of one at a time; (b) two `get_design_context` calls on focused buttons were made with the screenshot included (one of them a repeat of `407:510393`), because the reference code alone could not say whether the ring is inside or outside the box; (c) the Switch variants come back as flattened SVGs, so I downloaded the two temporary Figma asset URLs to read geometry and colours.
- Extra reads beyond the list: Table Header `5698:40539` and Table Row `5698:40845` (to find which element carries the row border and header fill), Checkbox checked Neutral focused `30186:53986`, Nav Drawer `30150:160800`.
- Not available in the file as specified: modal overlay/scrim (no such layer or token on the Modals page); a nav drawer group label (none exists); a dropdown list item "Selected" state (it is a boolean, read).
