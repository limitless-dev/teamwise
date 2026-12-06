# Progress indicator / stepper (page `5515:23355`)

Figma calls: `get_metadata` page; `get_variable_defs` `30150:68350`; `get_design_context` on `30150:68439` (Horizontal, Current), `30150:68498` (Vertical, Completed), `30150:68411` (Horizontal, Upcomming). No screenshot.

## Variables

Progress Indicator set `30150:68350` (raw):

```json
{"Icon/icon-default":"#161616","Border/border-white":"#ffffff","Stepper/stepper-button-completed":"#1b8354","Stepper/stepper-line-completed":"#1b8354","Stepper/stepper-text-primary":"#1f2a37","Size/Text/typo-size-text-md":"16","Font Wieght/font-weight-regular":"Regular","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-md":"16","Line Height/Text/line-heights-text-md":"24","Text md/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-md, weight: 400, lineHeight: Line Height/Text/line-heights-text-md, letterSpacing: 0)","Stepper/stepper-text-secondary":"#384250","Size/Text/typo-size-text-sm":"14","Paragraph Spacing/Text/paragraph-spacing-text-sm":"14","Line Height/Text/line-heights-text-sm":"20","Text sm/Regular":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-regular, size: Size/Text/typo-size-text-sm, weight: 400, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","Spacing/Progress Indicator/progress-text-content-gap":"4","Progress Indicator/progress-text-content-side-padding":"16","Progress Indicator/progress-indicator-gap":"8","Icon/icon-oncolor":"#ffffff","Border/border-black":"#161616","Global/spacing-xs":"4","Stepper/stepper-button-completed-hovered":"#166a45","Stepper/stepper-line-completed-hovered":"#166a45","Stepper/stepper-button-upcomming":"#d2d6db","Font Wieght/font-weight-medium":"Medium","Text md/Medium":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-medium, size: Size/Text/typo-size-text-md, weight: 500, lineHeight: Line Height/Text/line-heights-text-md, letterSpacing: 0)","Stepper/stepper-line-upcomming":"#d2d6db","Stepper/stepper-text-tertiary":"#6c737f","Stepper/stepper-line-upcomming-hovered":"#9da4ae","Stepper/stepper-button-current":"#1b8354","Stepper/stepper-line-current":"#d2d6db"}
```

## Variants

Progress Indicator `30150:68350` is ONE step (circle + connector + text); a stepper is a row or column of these.

| axis | values |
|---|---|
| RTL | no, yes |
| Alignment | Horizontal (158 x 88), Vertical (198 x 128) |
| State | Completed, Current, Upcomming [sic] |
| Hover | no, yes |
| Focused | no, yes (not offered for Upcomming) |

Booleans: `nextStep` (draw the connector; off for the last step), `showStepName`, `showDescription`.

_StepperBase `30150:68301`: Status Completed / Current / Upcomming; Hover; Focused; Style `Cricles` [sic] (32 x 32) or `dot` (16 x 16).

LTR ids: Horizontal Completed `30150:68351`, Current `30150:68439`, Upcomming `30150:68411`; hover: `30150:68381` / `30150:68469` / `30150:68425`; focused: `30150:68365` / `30150:68453`. Vertical Completed `30150:68498`, Current `30150:68526`, Upcomming `30150:68554`. Base circles: Completed `30150:68302`, Current `30150:68316`, Upcomming `30150:68332`; dots: `30150:68338`, `30150:68342`, `30150:68346`.

## Spec

### Step circle (Style=Cricles)
- 32 x 32px, `border-radius: 999px`.
- Number: Text md/Medium 16px / 24px weight 500, centred.

| Status | circle | content |
|---|---|---|
| Completed | filled `stepper/stepper-button-completed` #1b8354, no border | 16px `tick-02` check icon, white (`Icon/icon-oncolor` #ffffff; token from the variables list) |
| Current | no fill, `border: 2px solid stepper/stepper-button-current` #1b8354 | step number in `stepper/stepper-button-current` #1b8354 |
| Upcomming | no fill, `border: 2px solid stepper/stepper-button-upcomming` #d2d6db | step number in `stepper/stepper-button-upcomming` #d2d6db |

Style=dot: 16 x 16 (metadata only; colours not read).

### Connector line
- Thickness 2px (horizontal: `height: 2px; flex: 1`; vertical: `width: 2px; flex: 1`). It starts directly at the circle's edge with no gap, and fills the rest of the step's width or height.
- Colour by the state of the step it leaves: Completed `stepper/stepper-line-completed` #1b8354; Current `stepper/stepper-line-current` #d2d6db; Upcomming `stepper/stepper-line-upcomming` #d2d6db.

### Text
- Column, `gap: progress-text-content-gap` 4px, `padding-right: progress-text-content-side-padding` 16px (end side), `white-space: nowrap`.
- Step name: 16px / 24px. **Current = Text md/Medium (500)**; Completed and Upcomming = Text md/Regular (400).
- Description: Text sm/Regular 14px / 20px.

| State | step name colour | description colour |
|---|---|---|
| Completed | `stepper/stepper-text-primary` #1f2a37 | `stepper/stepper-text-secondary` #384250 |
| Current | `stepper/stepper-text-primary` #1f2a37 | `stepper/stepper-text-secondary` #384250 |
| Upcomming | `stepper/stepper-text-tertiary` #6c737f | `stepper/stepper-text-tertiary` #6c737f |

### Layouts
- **Horizontal**: step is a column, `gap: progress-indicator-gap` 8px, items start: row 1 = circle + connector (items centre, full width); row 2 = text block under the circle, start-aligned. Sample step 158 x 88.
- **Vertical**: step is a row, `gap: progress-indicator-gap` 8px, items start: column 1 = circle + connector (sample height 128px, connector fills below the circle); column 2 = text block to the side of the circle. Sample step 198 x 128.

## States

| State | change | source |
|---|---|---|
| Hover, Completed | circle `stepper/stepper-button-completed-hovered` #166a45, line `stepper/stepper-line-completed-hovered` #166a45 | inferred from tokens |
| Hover, Upcomming | line `stepper/stepper-line-upcomming-hovered` #9da4ae | inferred from tokens |
| Hover, Current | no dedicated token in the set | not read |
| Focused | focused variants are 8px wider than unfocused; the set carries `border/border-black` #161616, `border/border-white` #ffffff and `global/spacing-xs` 4px, so it is presumably the usual 2px black ring with 4px padding (and a white inner line on the filled circle) | inferred, not read |
| Disabled | no such state | |
