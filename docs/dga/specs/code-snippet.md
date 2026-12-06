# Code Snippet (page `18613:449`, set `18632:730`)

Figma calls: `get_metadata` page; `get_variable_defs` `18632:730`; `get_design_context` `18632:729` (Multi-Line) and `18632:728` (Single-Line). No screenshot.

## Variables

Raw, `get_variable_defs` on `18632:730`:

```json
{"radius-full":"9999","Border/border-neutral-primary":"#d2d6db","Text/text-default":"#161616","Size/Text/typo-size-text-sm":"14","Font Wieght/font-weight-bold":"Bold","Font Family/font-family-text":"IBM Plex Sans Arabic","Paragraph Spacing/Text/paragraph-spacing-text-sm":"14","Line Height/Text/line-heights-text-sm":"20","Text sm/Bold":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-bold, size: Size/Text/typo-size-text-sm, weight: 700, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","Border/border-primary":"#1b8354","spacing-xl":"16","Tab/tab-button-gap":"4","Tab/horizontal-tab-md-button-h-padding":"16","Radius/radius-sm":"4","Text/text-primary-paragraph":"#384250","Text sm/Medium":"Font(family: \"Font Family/font-family-text\", style: Font Wieght/font-weight-medium, size: Size/Text/typo-size-text-sm, weight: 500, lineHeight: Line Height/Text/line-heights-text-sm, letterSpacing: 0)","Colors/Text/text-quarterary (500)":"#667085","spacing-3xl":"24","Background/background-neutral-50":"#f9fafb","Border/border-neutral-secondary":"#e5e7eb","Global/text-default-disabled":"#9da4ae","Icon/icon-default":"#161616","Button/buttons-lg-gap":"4","Button/buttons-lg-padding":"16","Global/spacing-none":"0","Font Wieght/font-weight-medium":"Medium","Button/buttons-md-gap":"4","Button/buttons-md-padding":"12","Global/spacing-md":"8","spacing-4xl":"32","Radius/radius-lg":"16","Background/background-white":"#ffffff","Text/text-secondary":"#dba102","Text/text-primary":"#1b8354"}
```

## Variants

One axis: Type = Multi-Line `18632:729` (743 x 587), Single-Line `18632:728` (743 x 80). No RTL, size or state axes. Multi-Line booleans: `showTabList`, `showSidebar` (line numbers), `showButton` ("Show More").

## Spec

### Shell (both types)
- `background: background/background-white` #ffffff (a light theme only; there is no dark code surface).
- `border: 1px solid border/border-neutral-secondary` #e5e7eb.
- `border-radius: radius/radius-lg` 16px; Multi-Line has `overflow: hidden`.
- No shadow.

### Code typography
- Font family **Roboto Mono** (hard-coded in Figma, not a token). Size 16px.
- Multi-Line code: Roboto Mono Medium (500), 16px, `line-height: normal` with 1px between lines (`mb-px`), colour `text/text-default` #161616, `white-space: pre-wrap`, fixed text width 587px in the sample.
- Comments: `global/text-default-disabled` #9da4ae. No other syntax colours in the multi-line sample.
- Single-Line code: Roboto Mono Regular (400), 16px / 24px, `white-space: nowrap`. Two tokens of colour in the sample: the command prefix (`npm`) in `text/text-secondary` #dba102 and the command itself in `text/text-primary` #1b8354, with 12px gap between them.

### Single-Line layout
Row, `align-items:center`, `gap: 24px`, `padding: 24px` (hard-coded, equals `spacing-3xl`). Code takes the remaining width; a copy button sits at the end: icon button 32 x 32, radius `radius/radius-sm` 4px, no border or fill, 20px `copy-01` icon (`Icon/icon-default` #161616). Total height 80px.

### Multi-Line layout
Column:
1. **Header bar = a Horizontal Tab List** (optional, `showTabList`), full width, for the language (Java, Python, C, C++, HTML, PHP in the sample). It has a 3px track along the bottom: `border/border-neutral-primary` #d2d6db, `radius-full`. Each tab: padding `tab/horizontal-tab-md-button-h-padding` 16px on all sides, gap `tab/tab-button-gap` 4px. Selected tab: Text sm/Bold 14px / 20px `text/text-default` #161616, with a 3px `border/border-primary` #1b8354 selector at the bottom, inset 16px each side (`spacing-xl`), `radius-full`. Unselected: Text sm/Medium 14px / 20px `text/text-primary-paragraph` #384250.
2. Body row (`align-items:flex-start`):
   - **Line numbers ("Sidebar", optional `showSidebar`)**: `background/background-neutral-50` #f9fafb, `border-right: 1px solid border/border-neutral-secondary` #e5e7eb, padding `spacing-3xl` 24px, stretches to the body height. Numbers: Roboto Mono Bold (700) 16px, `line-height: normal` + 1px, colour `Colors/Text/text-quarterary (500)` #667085.
   - **Content**: padding `24px 24px 32px` (top `spacing-3xl`, sides `spacing-3xl`, bottom `spacing-4xl`), column, `gap: global/spacing-md` 8px, items aligned to the end.
     - First row: the code block, then the **copy button at the top right of the code**, beside the first line: icon button 40 x 40 (`button/buttons-lg-padding` 16), radius 4px, no fill, 24px `copy-01` icon.
     - Below, aligned to the end: optional "Show More" button (`showButton`): text button, height 32px, padding-x `button/buttons-md-padding` 12px, gap 4px, radius 4px, Text sm/Medium 14px / 20px #161616, trailing 20px `arrow-down-01` icon.

## States

None in Figma (the copy button and tabs are instances of Button and Horizontal Tab and carry their own states).
