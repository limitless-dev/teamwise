# DGA "Foundations - Platforms Code" (Figma `S8iNCf2UzJNjtH0wwpCI86`) vs teamwise

Read on 2026-12-03 with 19 Figma calls (9 `get_design_context`, 7 `get_variable_defs`, 3 `get_metadata`; listed in section 8). Read-only: no Figma write tool was used and no project file was edited.
Project files compared: `packages/ui/src/styles/dga-palette.css`, `packages/ui/src/styles/globals.css` (Tailwind `^4.3.3`).

Conventions: values are px unless stated. "(inferred)" = derived from geometry or arithmetic, not printed or bound in Figma. Alpha from 8-digit hex is rounded to 2 decimals (`0D`=0.05, `0F`=0.06, `1A`=0.10, `08`=0.03, `14`=0.08, `2E`=0.18, `24`=0.14).

---

## 1. Colour palettes (Colors page `2:3`)

Source: swatch fills (`bg-[#hex]`) from `get_design_context` on `2078:10668` and `2078:10703`. Neutral and SA were not re-read (already known to match).

**Gold** (Secondary, `--dga-gold-*`)
25: #fffef7, 50: #fffef2, 100: #fffce6, 200: #fcf3bd, 300: #fae996, 400: #f7d54d, 500: #f5bd02, 600: #dba102, 700: #b87b02, 800: #945c01, 900: #6e3c00, 950: #472400

**Lavender** (Secondary, `--dga-lavender-*`)
25: #fefcff, 50: #f9f5fa, 100: #f2e9f5, 200: #e1cce8, 300: #ccadd9, 400: #a57bba, 500: #80519f, 600: #6d428f, 700: #532d75, 800: #3d1d5e, 900: #281047, 950: #16072e

**Error** (`--dga-red-*`)
25: #fffbfa, 50: #fef3f2, 100: #fee4e2, 200: #fecdca, 300: #fda29b, 400: #f97066, 500: #f04438, 600: #d92d20, 700: #b42318, 800: #912018, 900: #7a271a, 950: #55160c

**Warning** (`--dga-yellow-*`)
25: #fffcf5, 50: #fffaeb, 100: #fef0c7, 200: #fedf89, 300: #fec84b, 400: #fdb022, 500: #f79009, 600: #dc6803, 700: #b54708, 800: #93370d, 900: #7a2e0e, 950: #4e1d09

**Info** (`--dga-blue-*`)
25: #f5faff, 50: #eff8ff, 100: #d1e9ff, 200: #b2ddff, 300: #84caff, 400: #53b1fd, 500: #2e90fa, 600: #1570ef, 700: #175cd3, 800: #1849a9, 900: #194185, 950: #102a56

**Success** (`--dga-green-*`)
25: #f6fef9, 50: #ecfdf3, 100: #dcfae6, 200: #abefc6, 300: #75e0a7, 400: #47cd89, 500: #17b26a, 600: #079455, 700: #067647, 800: #085d3a, 900: #074d31, 950: #053321

### Differs from project
- None. Script comparison of all 72 steps against `dga-palette.css`: 0 differences.

### Figma's own inconsistencies (no action for the project)
- Info 50: fill is #eff8ff, but the hex printed on the swatch reads `ECFDF3` (copied from Success 50). The fill and the `Background/background-info-50` variable (#eff8ff) agree; the project uses #eff8ff.
- Gold 600 is labelled "Primary 600" and Lavender 500 "Primary 500" (marks each palette's main shade: gold-600 #dba102, lavender-500 #80519f). Project `--tertiary` is lavender-500, consistent with that.

---

## 2. Text colours (`2078:10869` "Text Colors with Background")

Values are the variables bound to each caption (`get_design_context` + `get_variable_defs`).

| Group | Role | Figma variable | Value | Palette step |
|---|---|---|---|---|
| Dark text on light | Primary Text | `Text/text-default` | #161616 | black |
| | Secondary Text | `Text/text-primary-paragraph` | #384250 | neutral-700 |
| | Tertiary Text | `Text 2/text-tertiary` | #4d5761 | neutral-600 |
| Light text on dark (bg `Colors/Neutral/950` #0d121c) | Primary Text | `Text 2/text-primary_on-color` (= `Text/text-oncolor-primary`) | #ffffff | white |
| | Secondary Text | `Text 2/text-secondary_on-color` | #ffffffb2 | white 70% |
| | Tertiary Text | `Text 2/text-tertiary_on-color` | #ffffff99 | white 60% |
| Platforms Code (brand) text on light | Primary Text | `Text 2/text-brand-primary` | #14573a | sa-800 |
| | Secondary Text | `Text 2/text-brand-secondary` | #1b8354 | sa-600 |
| | Tertiary Text | `Text 2/text-brand-tertiary` | #25935f | sa-500 |
| Semantic text on light | Error Primary Text | `Text/text-error` | #b42318 | red-700 |
| | Warning Primary Text | `Text 2/text-warning-primary` | #b54708 | yellow-700 |
| | Success Primary Text | `Text 2/text-success-primary` | #067647 | green-700 |
| | Info Primary Text | `Text 2/text-info-primary` | #175cd3 | blue-700 |

Other variables bound in this section: `Text/text-display` #1f2a37 (headings), `Background/background-card` #ffffff, `Background/background-neutral-100` #f3f4f6, `Border 2/border-primary` #d2d6db, `Border/border-neutral-secondary` #e5e7eb, `Button/button-background-primary-default` #1b8354.

### Differs from project
| Token | Project | Figma |
|---|---|---|
| `--muted-foreground` (light) | neutral-500 #6c737f (commented as DGA `text-secondary-paragraph`) | The lowest tier this page shows is `text-tertiary` = neutral-600 #4d5761. `text-secondary-paragraph` does not appear on any frame I read, so the project value is neither confirmed nor contradicted; it is one step lighter than the page's tertiary. |
| `.dark --paragraph` | neutral-100 #f3f4f6 | on-dark secondary = white 70% (#ffffffb2). Not a like-for-like token (see Dark mode). |
| `.dark --muted-foreground` | neutral-400 #9da4ae | on-dark tertiary = white 60% (#ffffff99); over #0d121c that composites to about #9ea0a4 (inferred), close to the project's value. |

Matches: `--foreground` #161616 = text-default; `--heading` neutral-800 = text-display; `--paragraph` neutral-700 = text-primary-paragraph; `--destructive`/`--warning`/`--success`/`--info` = the 700 steps; `--link` sa-600 = text-brand-secondary; `--border` neutral-300 = border-primary.

### Figma's own inconsistencies
- Swatch titles disagree with the bound variables: "Primary Text" swatch is titled "Gray 950 / 0D121C" but bound to `text-default` #161616; the four semantic swatches are titled "... 600" (D92D20, DC6803, 1B8354, 1570EF) but the captions are bound to the 700 steps; the brand swatches print neutral hexes (0D121C, 384250, 4D5761) under "SA 800/600/500". The project follows the variables, which is the safer reading.
- A second token, `Text/text-primary` = #0d121c (neutral-950), is bound on the Typography/Spacing/Radius documentation frames. The project has no equivalent (it uses #161616 everywhere for default text).

---

## 3. Typography (page `2:4`)

Three frames: `Typography / Desktop` (`8:23264`), `/ Tablet` (`4422:335`), `/ Mobile` (`4422:492`). The size, line-height and paragraph-spacing variables resolve differently in each, i.e. the type scale is a variable collection with Desktop/Tablet/Mobile modes.

- Families: `Font Family/font-family-display` = `Font Family/font-family-text` = **IBM Plex Sans Arabic**.
- Weights (every style has all four): Regular 400, Medium 500, Semibold 600, Bold 700 (`Font Wieght/font-weight-*`, sic).
- Letter spacing: **-2%** on Display 2xl, xl, lg, md (printed as "Tracking: -2%"; styles carry `letterSpacing: -2`). 0 on Display sm, xs and all Text styles.
- Paragraph spacing: equals the font size on desktop, except Text 2xs (12). Differs on tablet/mobile (table).

Format: size / line-height (paragraph spacing).

| Style | Desktop | rem (desktop, printed) | Tablet | Mobile | Tracking |
|---|---|---|---|---|---|
| Display 2xl | 72 / 90 (72) | 4.5 / 5.625 | 56 / 72 (46) | 48 / 64 (56) | -2% |
| Display xl | 60 / 72 (60) | 3.75 / 4.5 | 48 / 64 (56) | 40 / 56 (48) | -2% |
| Display lg | 48 / 60 (48) | 3 / 3.75 | 36 / 48 (40) | 32 / 40 (36) | -2% |
| Display md | 36 / 44 (36) | 2.25 / 2.75 | 30 / 40 (32) | 24 / 32 (30) | -2% |
| Display sm | 30 / 38 (30) | 1.875 / 2.375 | 24 / 32 (28) | 20 / 28 (24) | 0 |
| Display xs | 24 / 32 (24) | 1.5 / 2 | 20 / 28 (24) | 18 / 24 (20) | 0 |
| Text xl | 20 / 30 (20) | 1.25 / 1.875 | 18 / 26 (18) | 16 / 24 (16) | 0 |
| Text lg | 18 / 28 (18) | 1.125 / 1.75 | 16 / 24 (16) | 14 / 20 (14) | 0 |
| Text md | 16 / 24 (16) | 1 / 1.5 | 14 / 20 (14) | 12 / 18 (12) | 0 |
| Text sm | 14 / 20 (14) | 0.875 / 1.25 | 12 / 16 (12) | 10 / 14 (10) | 0 |
| Text xs | 12 / 18 (12) | 0.75 / 1.125 | 10 / 14 (10) | 8 / 12 (8) | 0 |
| Text 2xs | 10 / 14 (12) | (label wrong, see below) | 8 / 12 (10) | 8 / 10 (8) | 0 |

Usage rules: **none stated on this page.** It is a specimen sheet only (typeface, four weights, twelve rows). Usage seen on the other documentation pages (observation, not a rule): page section titles use Display sm/Bold, sub-section titles Display xs/Semibold, sub-headings Text lg/Semibold or Bold, body Text md/Regular in `text-primary-paragraph`, captions Text sm/Regular, swatch and table labels Text md/Medium, Text xs/Medium for table headers.

Figma inconsistencies: the Text 2xs row prints "Font size: 12px / 0.75rem | Line height: 18px" (copied from Text xs) while the variables are 10 / 14; Display 2xl tablet paragraph spacing is 46, out of sequence (xl is 56) and probably a typo for 64 or 56; several variable names use a capital I instead of l (`typo-size-text-Ig`, `display-Ig`).

### Differs from project
Project scale = Tailwind defaults plus three overrides (xs 12/18, xl 20/30, 3xl 30/38). Compared with the Desktop column.

| Token | Project | Figma (desktop) |
|---|---|---|
| `text-7xl` (Display 2xl) | 72 / 72 | 72 / 90, tracking -2% |
| `text-6xl` (Display xl) | 60 / 60 | 60 / 72, tracking -2% |
| `text-5xl` (Display lg) | 48 / 48 | 48 / 60, tracking -2% |
| `text-4xl` (Display md) | 36 / 40 | 36 / 44, tracking -2% |
| Text 2xs | no token (one `text-[10px]` in the codebase) | 10 / 14 |
| Responsive scale | one fixed scale at every width | separate Tablet and Mobile values for every step |

Matches: `text-3xl` 30/38, `text-2xl` 24/32, `text-xl` 20/30, `text-lg` 18/28, `text-base` 16/24, `text-sm` 14/20, `text-xs` 12/18; font family; weights 400/500/600/700 (all four are imported).
Note: the project does not currently use `text-4xl` to `text-7xl` anywhere in `apps/web/src` or `packages/ui/src`, so the four display differences are latent.

---

## 4. Effect styles (page `2:5`)

Source: effect styles returned by `get_variable_defs` on `2078:25880`, cross-checked against the fills on the example squares and the documentation table (`2078:26041`). The page says: "The shadow effect in Platforms Code encompasses 7 different effects."

Colour base for every layer: #101828 (rgb 16 24 40). Format: x y blur spread / alpha.

| Style | Layer 1 | Layer 2 |
|---|---|---|
| `Shadows/shadow-xs` | 0 1 2 0 / 0.05 (`#1018280D`) | |
| `Shadows/shadow-sm` | 0 1 2 0 / 0.05 (`#1018280D`) | 0 1 3 0 / 0.05 (`#1018280D`) |
| `Shadows/shadow-md` | 0 2 4 -2 / 0.06 (`#1018280F`) | 0 4 8 -2 / 0.10 (`#1018281A`) |
| `Shadows/shadow-lg` | 0 4 6 -2 / 0.03 (`#10182808`) | 0 12 16 -4 / 0.08 (`#10182814`) |
| `Shadows/shadow-xl` | 0 8 8 -4 / 0.03 (`#10182808`) | 0 20 24 -4 / 0.08 (`#10182814`) |
| `Shadows/shadow-2xl` | 0 24 48 -12 / 0.18 (`#1018282E`) | |
| `Shadows/shadow-3xl` | 0 32 64 -12 / 0.14 (`#10182824`) | |

Backdrop blur effect styles: `Backdrop blurs/backdrop-blur-sm` 8, `-md` 16, `-lg` 24, `-xl` 40 (BACKGROUND_BLUR radius).

Focus ring: **no focus-ring effect style on this page.** The only effect styles are the seven shadows and four backdrop blurs. No inner shadows, no layer blurs.

The documentation table on the same page disagrees with the styles in three cells:
- shadow-sm opacities are printed as 10% (y1 blur3) and 6% (y1 blur2); the style and the example square both use 5% for both layers.
- shadow-lg large layer spread is printed as -6; the style is -4.
- shadow-2xl Y is printed as 240; the style is 24.

Guidance on the page: use subtle elevation (light shadows, slight height); avoid many or exaggerated shadows.

### Differs from project
| Token | Project | Figma |
|---|---|---|
| `--shadow-sm` | 0 1 2 0 / 0.06, 0 1 3 0 / 0.10 | effect style: 0 1 2 0 / 0.05, 0 1 3 0 / 0.05. (The page's table prints 6% and 10%, i.e. the project matches the table, not the style that components actually use.) |
| backdrop blur `md` | Tailwind default 12 (not overridden; default quoted from Tailwind v4, not read from the project) | 16 |
| backdrop blur `lg` | Tailwind default 16 | 24 |
| backdrop blur `xl` | Tailwind default 24 | 40 |

Matches: `--shadow-xs`, `-md`, `-lg`, `-xl`, `-2xl`, `-3xl` are identical to the effect styles. Backdrop blur `sm` 8 matches the Tailwind default. The project uses bare `backdrop-blur` in three places and no sized variant.

---

## 5. Spacing, radius and grids (page `2:6`)

### Spacing scale (semantic)
| Token | px | rem |
|---|---|---|
| spacing-none | 0 | 0 |
| spacing-xxs | 2 | 0.125 |
| spacing-xs | 4 | 0.25 |
| spacing-sm | 6 | 0.375 |
| spacing-md | 8 | 0.5 |
| spacing-lg | 12 | 0.75 |
| spacing-xl | 16 | 1 |
| spacing-2xl | 20 | 1.25 |
| spacing-3xl | 24 | 1.5 |
| spacing-4xl | 32 | 2 |
| spacing-5xl | 40 | 2.5 |
| spacing-6xl | 48 | 3 |
| spacing-7xl | 64 | 4 (table prints "6rem", a typo) |
| spacing-8xl | 80 | 5 |
| spacing-9xl | 96 | 6 |
| spacing-10xl | 128 | 8 |
| spacing-11xl | 160 | 10 |

Primitive scale (`Spacing/<n> (<px>)`, n = px / 4): 0, 0.5 (2), 1 (4), 1.5 (6), 2 (8), 3 (12), 4 (16), 5 (20), 6 (24), 8 (32), 10 (40), 12 (48), 16 (64), 20 (80), 24 (96), 32 (128), 40 (160), 48 (192), 56 (224), 64 (256), 80 (320), 96 (384), 120 (480), 160 (640), 180 (720), 192 (768), 256 (1024), 320 (1280), 360 (1440), 400 (1600), 480 (1920). (A 140/560 step is implied by `width-md` but was not returned as a primitive.)

Width tokens: width-xxs 320, width-xs 384, width-sm 480, width-md 560, width-lg 640, width-xl 768, width-2xl 1024, width-3xl 1280, width-4xl 1440, width-5xl 1600, width-6xl 1920. (Table prints width-xs as "34rem"; 384px = 24rem.)

Container tokens: `container-padding-mobile` 16, `container-padding-desktop` 32, `container-max-width-desktop` 1280. `paragraph-max-width` 720 (table prints "20rem"; 720px = 45rem).

### Radius scale
| Token | px | rem |
|---|---|---|
| radius-none | 0 | 0 |
| radius-xs | 2 | 0.125 |
| radius-sm | 4 | 0.25 |
| radius-md | 8 | 0.5 |
| radius-lg | 16 | 1 |
| radius-xl | 24 | 1.5 |
| radius-full | 9999 | infinity |

Stray values, not part of the scale: the documentation chrome on the Spacing frame resolves a different `radius-sm` = 6 (a leftover from the Untitled UI base kit, which the Radius note names), and the Effect styles page resolves a `radius-2xl` = 16. The Radius page itself lists only the seven tokens above.

### Border widths
Not listed anywhere on the page. No border-width tokens were returned. (Observed in the documentation only: 1px card and table borders, 2px on the radius examples.)

### Breakpoints and grid
The page gives three reference layouts, not a named breakpoint list.

| Layout | Viewport | Columns | Gutter | Side margin (container padding) | Content width | Max container |
|---|---|---|---|---|---|---|
| Desktop | 1440 (`width-4xl`), titled "Desktop 1,280px" | 12 (inferred from 13 guides: 2 margins + 11 gutters) | 32 | 32 (`container-padding-desktop`) | 1,216 (printed) | 1,280 (printed, `container-max-width-desktop`); 80 outside it at 1440 |
| Tablet | 768 | 6 (inferred from 7 guides) | 32 | 32 | 704 (printed) | full width |
| Mobile | 375 ("iPhone 375px") | 4 (inferred from 5 guides) | 16 | 16 (`container-padding-mobile`) | 343 (printed) | full width |

Column widths (inferred by arithmetic): desktop 72, tablet 90.67, mobile 73.75.
"Container grid layouts" inside the 1280 container: 12, 6, 5, 3 and 2 columns, all "auto". Their gutters are layout-grid settings and were not exposed by the tools.

### Differs from project
| Token | Project | Figma |
|---|---|---|
| Spacing | no named tokens; Tailwind's 4px base (`--spacing`) | named `spacing-*` scale. Every Figma value is reachable with Tailwind steps (0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40), so there is no value difference, only naming. |
| Radius | xs 2, sm 4, md 8, lg 16, xl 24 | identical. Tailwind's default `rounded-2xl/3xl/4xl` remain available in the project but have no DGA counterpart. |
| Container max width | not defined in the two files; pages use `max-w-6xl` (1152) four times, `max-w-5xl` (1024) once | 1280 (`container-max-width-desktop`) with 32 padding (16 on mobile) |
| `--breakpoint-4xl` | 2000 | no breakpoint tokens; the nearest width token is `width-6xl` 1920 |
| `--breakpoint-3xl` | 1600 | equals `width-5xl` 1600 |
| Grid | none defined | 12 columns / 32 gutter (desktop), 6 / 32 (tablet), 4 / 16 (mobile) |

---

## 6. Dark mode

- None of the four pages defines dark-theme values, and none says the system has no dark theme. The subject is simply absent.
- Every variable came back with a single value. `get_variable_defs` resolves a node's current mode only, so this does not prove the collections have no Dark mode; it only shows that no frame on these pages is set to one. The modes that are demonstrably in use are Desktop / Tablet / Mobile for typography.
- The only dark-surface guidance is the "Light Text colors on dark backgrounds" block: on `Colors/Neutral/950` #0d121c, text is white, white 70% and white 60% (`text-*_on-color`). These are "on colour" tokens for dark or coloured surfaces inside a light theme.
- Consequence for the project: the `.dark` block in `globals.css` cannot be checked against this file. Its comments refer to "DGA's own dark theme"; that reference must come from somewhere else (for example the published `@platformscode` package), not from these pages.

---

## 7. Incidental observations (component tokens seen while reading, outside the brief)

| Token | Project | Figma |
|---|---|---|
| `--secondary` (commented `button-background-neutral-*`) | neutral-100 #f3f4f6 | `Button/button-background-neutral-default` resolved to #f9fafb (neutral-50) on a Do/Don't illustration on the Effect styles page. One resolved instance only; check on the Button component before changing. |

Seen and matching: `Background/background-body` #f9fafb (`--background`), `Background/background-card` #ffffff, `Border/border-neutral-primary` #d2d6db, `Table/table-background-header` #f3f4f6, `Table/table-text-head` #384250, `Tag/tag-background-neutral-light` #f9fafb, `Tag/tag-text-neutral` #1f2a37, `Tag/tag-text-success` #085d3a with background #ecfdf3 and border #abefc6, `Button/button-background-primary-default` #1b8354.
Seen with no project counterpart: `Border/border-neutral-secondary` #e5e7eb (general secondary border), `Table/table-text-body` #161616, `Table/table-cell-h-padding` 16, `Table/table-cell-v-padding` 8, `Table/table-cell-gap` 8, `Button/buttons-lg-padding` 16, `Button/buttons-sm-padding` 8, `Button/buttons-sm-gap` 4, `Alpha/alpha-black-10` #0000001a, `Background/background-SA-Flag` #074d31.

---

## 8. Calls made and what was not read

19 Figma calls (limit 25):

| # | Tool | Node | Result |
|---|---|---|---|
| 1 | get_design_context | `2078:10668` Gold + Lavender | full |
| 2 | get_design_context | `2078:10703` four semantic palettes | full (saved to file, parsed) |
| 3 | get_design_context | `2078:10869` text colours | full |
| 4 | get_variable_defs | `2078:10869` | full |
| 5 | get_metadata | `2:4` Typography | full |
| 6 | get_variable_defs | `8:23264` Typography / Desktop | full |
| 7 | get_variable_defs | `4422:335` Typography / Tablet | full |
| 8 | get_variable_defs | `4422:492` Typography / Mobile | full |
| 9 | get_design_context | `8:23266` Desktop type section | full (saved, parsed) |
| 10 | get_metadata | `2:5` Effect styles | full |
| 11 | get_variable_defs | `2078:25880` Effect styles | full |
| 12 | get_design_context | `2078:26041` shadow table body | full (saved, parsed) |
| 13 | get_metadata | `2:6` Spacing, radius & grids | full (saved, parsed) |
| 14 | get_variable_defs | `2078:32714` Spacing | full |
| 15 | get_variable_defs | `5:7110` Radius | full |
| 16 | get_design_context | `5:7113` Radius content | full |
| 17 | get_design_context | `5:6716` spacing / widths / containers tables | full (saved, parsed) |
| 18 | get_design_context | `5:7176` grid layouts | full |
| 19 | get_design_context | `5:7238` container grid layouts | full |

No call failed or was refused. Calls 4 and 5 were issued in the same step instead of one at a time; everything else was sequential.

Not read, or not available:
- Neutral and SA palettes (`2078:10629`), by instruction.
- Any other section of the Colors page (backgrounds, borders, icons, alpha, component colour roles). Only the palette frames and the text-colour section were read.
- The backdrop-blur table text and the primitive-spacing table text (`5:6939`): values taken from effect styles and variables instead.
- Tablet and Mobile type frames' printed text (values taken from variables).
- Type usage rules, border-width tokens, a named breakpoint list, a focus-ring effect style: looked for, not present on these pages.
- Gutters of the 6/5/3/2-column container layouts and the actual Figma layout-grid settings: not exposed by the read tools; column counts for the three device layouts are inferred from the guide counts.
- Whether the variable collections have a Dark mode: cannot be determined with read-only tools.
