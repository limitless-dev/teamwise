# Text input (page `954:19434`)

**STATUS: PARTIAL. Only `get_metadata` succeeded.** Every later Figma call failed with
`You've reached the Figma MCP tool call limit on the Starter plan`. There are no token names,
no hex values, no focus-ring construction and no screenshot in this file. Nothing below is a
colour or token spec; it is structure and pixel sizes from metadata only.

## Variables

NOT RETRIEVED. `get_variable_defs` on `30150:130250` (Text Input) failed with the tool call
limit error. Not attempted for `30150:134187` (Label) or `30150:134236` (_Input Prefix-Suffix).

## Variants

Three component sets on the page (source: `get_metadata`).

### `30150:130250` "Text Input" (288 variants, frame 2704x2896)

| Axis | Values |
|---|---|
| RTL | False, True |
| State | Default, Hovered, Pressed, Focused, Read-only, Disabled |
| Filled | True, False |
| Error | False, True |
| Size | Large, Medium |
| Style | Default, Filled darker, Filled lighter |

There is no Small size. Error is an axis independent of State, so Error exists in combination
with every state including Focused, Read-only and Disabled.

### `30150:134187` "Label" (16 variants)

| Axis | Values |
|---|---|
| RTL | False, True |
| Type | Regular (Default), Semibold |
| Size | Medium, Large |
| Disabled | False, True |

### `30150:134236` "_Input Prefix-Suffix" (64 variants)

| Axis | Values |
|---|---|
| RTL | False, True |
| Type | Dropdown, Text |
| State | Default, Hovered, Pressed, Selected, Focused, Disabled |
| Style | Solid, Subtle |
| Size | Large, Medium |

Type=Text exists only in State=Default and State=Disabled (it is not interactive).

## Geometry

From metadata bounding boxes only. Padding, gap, radius, border width, icon size and text
styles were NOT retrieved (they need `get_design_context` / `get_variable_defs`).

| Thing | Large | Medium |
|---|---|---|
| Whole Text Input variant (label + field) | 320 x 68 | 320 x 60 |
| Label box height (= label line-height, inferred) | 24 | 20 |
| Prefix/Suffix box height | 40 | 32 |
| Prefix/Suffix width, Type=Text | 63 | 51 |
| Prefix/Suffix width, Type=Dropdown | 115 | 95 |

- Field (control) height is very probably **40 px Large / 32 px Medium** (inferred: the
  prefix/suffix sits inside the field and is 40 / 32 high; not read from the field node itself).
- Large: 24 (label) + 4 (gap) + 40 (field) = 68 (inferred decomposition).
- Medium: 60 total with a 32 field leaves 28 for label + gap; 20 + 8 or 24 + 4. Unresolved.
- Error=True variants have the same 68 / 60 height as Error=False, so the error/helper text
  does not add to the variant's bounds in the default configuration (inferred: helper slot is
  hidden by default or absent from the component).

## States

NOT RETRIEVED. No `get_design_context` call was possible. No background/border/text/icon
tokens are known for any state.

## Focus

NOT RETRIEVED. Only a weak structural hint: node ids of consecutive variants step by 13 for
Default/Hovered/Read-only/Disabled, 14 for Pressed and 16-17 for Focused, which suggests the
Focused variants contain about three extra layers (inferred; consistent with a focus ring built
from extra layers rather than a stroke colour change, but unverified).

## Notes

- No screenshot: `get_screenshot` was not possible, so `shots/text-input.png` does not exist.
- Label is its own component set with a Regular/Semibold weight axis and a Disabled axis.

## Node ids to resume with (LTR, Style=Default)

Component-set frames for `get_variable_defs` / `get_screenshot`: `30150:130250`, `30150:134187`, `30150:134236`.

| State | Filled | Error | Large | Medium |
|---|---|---|---|---|
| Default | False | False | `30150:130264` | `30150:130921` |
| Default | True | False | `30150:130251` | `30150:130908` |
| Default | False | True | `30150:130290` | `30150:130947` |
| Hovered | False | False | `30150:130368` | `30150:131024` |
| Pressed | False | False | `30150:130473` | `30150:131129` |
| Focused | False | False | `30150:130587` | `30150:131243` |
| Focused | True | True | `30150:130604` | `30150:131259` |
| Read-only | True | False | `30150:130700` | `30150:131355` |
| Disabled | False | False | `30150:130817` | `30150:131472` |
| Disabled | True | False | `30150:130804` | `30150:131459` |

Label: Regular/Medium `30150:134188`, Regular/Large `30150:134212`, Semibold/Medium `30150:134200`, Regular/Medium/Disabled `30150:134194`.
Prefix-Suffix: Dropdown/Default/Solid/Large `30150:134237`, Text/Default/Solid/Large `30150:134242`, Dropdown/Default/Subtle/Large `30150:134253`, Dropdown/Focused/Solid/Large `30150:134421`.
