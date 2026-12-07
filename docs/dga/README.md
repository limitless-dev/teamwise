# The DGA design system in teamwise

Teamwise's look follows the Saudi Digital Government Authority's "Platforms Code" design system. This folder is the working record: where the specs come from, how to read them through the Figma MCP server, what has been built, and every place teamwise departs from the design on purpose.

Read this before changing anything in `packages/ui`, and add to it when you read something new from Figma or decide something: the next agent has no other way to learn it.

## Sources, and which one wins

| source                                                                                        | what it is                                                                                                                             | use it for                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Figma: **Components Library - Platforms Code (Community)**, file key `saXxzjixU87EKjooM6mOYa` | Every component, as variant sets                                                                                                       | Everything it covers. **Figma wins** when sources disagree.                                                                                                                                                         |
| Figma: **Foundations - Platforms Code (Community)**, file key `S8iNCf2UzJNjtH0wwpCI86`        | Palettes, type scale, shadows, spacing, radius                                                                                         | Raw values. Pages: Colors `2:3`, Typography `2:4`, Effect styles `2:5`, Spacing, radius & grids `2:6`.                                                                                                              |
| npm package `@platformscode/core` (0.0.53 was used)                                           | DGA's own web components. Tokens for light and dark in `dist/core/core.css`; one folder per component in `dist/collection/components/` | What Figma lacks: the **dark theme**, the modal overlay, and **behaviour** (a component's `.js` documents its properties). `npm pack @platformscode/core` and untar it somewhere temporary; it is not a dependency. |
| `design.dga.gov.sa/guidelines/components/...`                                                 | Usage guidelines                                                                                                                       | Linked from Figma component descriptions. Not read so far.                                                                                                                                                          |

The package differs from Figma in small ways (neutral and status colours off by one unit on 16 steps, tag text 800 instead of 700, table header text, button focus drawn inside the box). Those were all settled in Figma's favour.

## Reading Figma through the MCP server

The tools are `mcp__plugin_figma_figma__*`. They are deferred: load their schemas with ToolSearch before the first call.

1. `create_session` with the file key and a one-line task description. Pass the returned `sessionId` on every later call.
2. Load the `figma:figma-design-to-code` skill before the first `get_design_context`, and pass `skillNames: "figma-design-to-code"` on those calls.
3. Find the node, then read it:

| tool                 | give it                                                       | you get                                                                         | notes                                                                                                                                             |
| -------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_metadata`       | no node: the page list. A page id: its frames and variant ids | names, ids, sizes                                                               | Cheap. The page list is copied below, so skip that call.                                                                                          |
| `get_variable_defs`  | a **component-set frame id** (not a page id)                  | every token the set's variants use, with values                                 | The fastest way to a component's colours, type and spacing.                                                                                       |
| `get_design_context` | one variant id                                                | reference React/Tailwind code with token names and fallbacks, plus a screenshot | The real spec. Asking for a whole set frame often returns every variant at once. Output over about 25k tokens is cut off: ask for a smaller node. |
| `get_screenshot`     | any node                                                      | a PNG                                                                           | Rarely needed: `get_design_context` already includes one.                                                                                         |

Rules that cost time to learn:

- **Quota.** The owner's Figma team is on Professional: 200 reads a day, 10 a minute. Figma does not report what is left, so keep the log at the end of this file current. On 2026-12-03 about 185 were used.
- **One reader, in sequence.** Do not fan Figma reads out across subagents: they trip the per-minute limit and repeat each other's calls.
- **Palette swatches are instances**, so `get_variable_defs` returns nothing for them. Read a palette frame with `get_design_context`.
- **Icons** come back as temporary SVG URLs. Teamwise does not download them: it uses the nearest `lucide-react` icon (DGA's set is Hugeicons stroke-rounded). Note the DGA icon name in a comment or the spec.
- The reference code is a description, not code to paste. Translate it to the tokens and components below.

### Page ids of the components file

```
Accordions 816:699          Avatar 5699:53513           Breadcrumb 820:20369
Buttons 1:1183              Card 8940:22264             Charts 19850:4603
Checkbox 954:11220          Carousel 17240:195          Content Switcher 8330:33094
Chip 17196:1419             Code Snippet 18613:449      Date Picker 5822:2
Digital Stamp 17274:104     Dropdown Input 18:0         Divider 18691:8221
File upload 856:31729       Floating Button 19393:1343  Filtration 23075:1094
Inline Alert 1730:46041     Link 2486:33110             List 7848:2246
Loading 5698:11129          Modals 172:4293             Menu 5822:20153
Metric 19007:6084           Notification 2573:18301     Notification Toast 8680:37365
Number Input 21073:6160     Pagination 225:7288         Progress Bar 17620:3282
Progress indicator 5515:23355  Quote 2213:119791        Radio 22542:145
Rating 8386:52465           Radial Stepper 19868:572    Skeleton 21647:131
Switch 5403:403539          Structured List 8818:451    Slider 17856:9313
Search Box 19297:16294      Slideout Menu 23333:6177    Table 5698:36892
Tabs 43:0                   Tags 12:539                 Text input 954:19434
Textarea 954:20490          Tooltip 5286:30929
UI Shell: Nav Header 429:130167, Nav Drawer 530:295832, Second Level Nav Header 18738:4312,
          Table of Content 2445:78507, Footer 4205:18569
```

Component-set frame ids and variant ids are in the spec notes.

## The spec notes (`specs/`)

Raw reading notes, one file per component, each listing the Figma calls it came from, the variables, the variant ids and the measured spec. They record what Figma said on the day; the code is what teamwise does.

- `specs/*.md`: detailed notes, read with `get_design_context`.
- `specs/components-second-pass.md`: text input, table, tags, checkbox, switch, textarea, modal, inline alert, toast, tooltip, menu, nav drawer, link, loading, skeleton, divider, dropdown list item, buttons, in numbered sections. Its raw variables are in `specs/vars/`.
- `specs/foundations.md`: palettes, type, shadows, spacing and radius, compared with the project.
- `specs/first-pass/*.md`: the earliest notes, mostly variant axes, ids and sizes from `get_metadata`. Where one says "NOT OBTAINED", the answer is in a later file. **A later file wins over a first-pass file.**

Read in session but with no notes file: UI Shell Nav Header (`429:130167`); what was learned is in the comments of `nav-header.tsx`.

When you read a component, add or extend its file in `specs/`: the calls made, the raw variables, the ids, what was measured, and "(inferred)" on anything not read directly.

## How the design reaches the code

- `packages/ui/src/styles/dga-palette.css`: the eight palettes as `--dga-<palette>-<step>`, exactly Figma's values. Nothing else holds a hex colour.
- `packages/ui/src/styles/globals.css`: semantic tokens that point at the palette, once under `:root` and once under `.dark`, then mapped to Tailwind colours in `@theme inline`. Also the type scale, radii (2 / 4 / 8 / 16 / 24), shadows, and the utilities `focus-ring`, `focus-ring-inset`, `focus-ring-filled`, `skeleton-shimmer`. A comment beside each token names the DGA token it stands for.
- `packages/ui/src/components/*.tsx`: shadcn components on Base UI, restyled, plus components DGA has and shadcn does not.
- Screens (`apps/web`) use the components and the semantic classes (`text-warning`, `bg-primary-subtle`). They never use a Tailwind palette colour, a hex value or a `dark:` pair.

Two Tailwind traps in this setup:

- `outline-none` sets `--tw-outline-style: none`, so `focus-visible:outline-2` after it draws nothing. Use the `focus-ring*` utilities.
- `shadcn/tailwind.css` redefines the variants `data-open`, `data-closed`, `data-checked`, `data-unchecked`, `data-selected`, `data-disabled`, `data-active`, `data-horizontal`, `data-vertical`. `data-selected:` there means `[data-selected="true"]`, not the bare attribute. For a state of your own, pick another attribute name (the chip uses `data-filled`).

## What is built

DGA component, then the file under `packages/ui/src/components/`. "Partly" is explained in the next section.

| DGA component                    | teamwise                                                                                                                 | state                                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Accordions                       | `accordion.tsx`                                                                                                          | built                                                                                                                          |
| Avatar                           | `avatar.tsx`                                                                                                             | built: a picture with the initials behind it, or the initials alone; circle only                                               |
| Breadcrumb                       | `breadcrumb.tsx`                                                                                                         | built                                                                                                                          |
| Buttons                          | `button.tsx`                                                                                                             | built: primary, neutral (black), secondary solid and outline, subtle, destructive, link; 40 / 32 / 24                          |
| Card                             | `card.tsx`                                                                                                               | built                                                                                                                          |
| Charts                           | `apps/web/src/components/tests/trend-line.tsx`, `apps/web/src/components/releases/`, `apps/web/src/components/workload/` | the trend line, the columns and lanes of the Releases screen (decision 20), and the columns of the Workload page (decision 21) |
| Checkbox                         | `checkbox.tsx`                                                                                                           | built: 20px and 16px, primary and neutral                                                                                      |
| Chip                             | `chip.tsx`                                                                                                               | built; the on-color style is not                                                                                               |
| Code Snippet                     | `code-snippet.tsx`                                                                                                       | built                                                                                                                          |
| Content Switcher                 | `content-switcher.tsx`                                                                                                   | built                                                                                                                          |
| Divider                          | `separator.tsx`                                                                                                          | built                                                                                                                          |
| Dropdown Input                   | `select.tsx` (`SelectInput`)                                                                                             | built                                                                                                                          |
| Filtration                       | `filtration.tsx`                                                                                                         | partly: see `specs/filtration.md`                                                                                              |
| Inline Alert                     | `alert.tsx`                                                                                                              | built                                                                                                                          |
| Link                             | the `text-link` colour, the `link` variant of `button.tsx`, `ExternalLink` in the web app                                | built                                                                                                                          |
| Loading                          | `spinner.tsx`                                                                                                            | built                                                                                                                          |
| Menu                             | `dropdown-menu.tsx`                                                                                                      | built                                                                                                                          |
| Metric                           | `metric.tsx`                                                                                                             | built                                                                                                                          |
| Modals                           | `dialog.tsx`, `alert-dialog.tsx`, `sheet.tsx`                                                                            | built                                                                                                                          |
| Notification Toast               | `sonner.tsx`                                                                                                             | built                                                                                                                          |
| Number Input                     | `number-input.tsx`                                                                                                       | built                                                                                                                          |
| Pagination                       | `pagination.tsx`                                                                                                         | partly                                                                                                                         |
| Progress Bar                     | `progress.tsx`                                                                                                           | built                                                                                                                          |
| Progress indicator               | `stepper.tsx`                                                                                                            | built                                                                                                                          |
| Search Box                       | `search-box.tsx`                                                                                                         | partly                                                                                                                         |
| Skeleton                         | `skeleton.tsx`                                                                                                           | built                                                                                                                          |
| Structured List                  | `item.tsx`                                                                                                               | built                                                                                                                          |
| Switch                           | `switch.tsx`                                                                                                             | built                                                                                                                          |
| Table                            | `table.tsx`                                                                                                              | built, with sort and filter controls in headings                                                                               |
| Tabs                             | `tabs.tsx`                                                                                                               | built: underline and tab list, three sizes                                                                                     |
| Tags                             | `badge.tsx`, `status-tag.tsx`                                                                                            | built                                                                                                                          |
| Text input, Textarea             | `input.tsx` (`InputGroup`, `InputAffix`), `textarea.tsx`, `field.tsx`, `label.tsx`                                       | built                                                                                                                          |
| Tooltip                          | `tooltip.tsx`                                                                                                            | built                                                                                                                          |
| UI Shell: Nav Header, Nav Drawer | `nav-header.tsx`, `nav-drawer.tsx`                                                                                       | partly                                                                                                                         |

Not built, because no screen needs them yet: Carousel, Date Picker, Digital Stamp, File upload, Floating Button, List, Notification (the banner), Quote, Radio, Rating, Radial Stepper, Slider, Slideout Menu, Second Level Nav Header, Table of Content, Footer. `native-select.tsx` is left from before and nothing uses it.

## Decisions and deliberate departures

Add to this list, with the date, when you decide something. Do not undo one of these without asking the owner.

1. **Dark theme** comes from the package, adjusted where its values vanish on teamwise's dark surfaces (fills one step lighter; the black "neutral" fill inverts). Figma has no dark theme.
2. **Table body text is 14px**; Figma's is 16px with 64px rows. The dashboards are dense.
3. **Dialog buttons are 40px and green**; Figma's sample shows 32px and black.
4. **No government emblem.** The header shows the Teamwise mark where DGA shows the national logo.
5. **Navigation** (2026-12-03): the drawer runs the full height with the logo on top, and the header beside it holds the area tabs. Nav Header's mega menus and its green variant are not built. Navigation group labels are not in Figma.
6. **Icons** are lucide, not DGA's Hugeicons.
7. **Focus** is a 2px ring from the `focus-ring*` utilities, drawn inside the box on filled controls as in Figma.
8. **Sorting**: a heading cycles ascending, descending, then back to the screen's own order. Figma has Sort Up and Sort Down and does not say which is ascending; Up is taken as ascending.
9. **Pagination** has no page-jump menu; **Search Box** has no microphone button.
10. **Filtering** (2026-12-03), full reasoning in `specs/filtration.md`:
    - A table's filters are one piece of state, made by `useFilters` in `apps/web/src/hooks/use-table.ts` from "facets" (what a row can be filtered by). Options and counts come from the rows. Within one filter any chosen option matches; across filters all must match.
    - The same state feeds the Filter button above a table, the filter buttons in its headings, and the result chips (`apps/web/src/components/dashboard/table-filters.tsx`).
    - Nothing changes until **Apply**, as in DGA. Clear takes effect at once. A result chip removes its filter when pressed.
    - The panel is a popover, its list scrolls, the actions stay in view, and the chevron flips when open.
    - A chosen option that no row has any more is out of effect, not forgotten.
    - A table inside a card (the sprint issue tables) has heading filters and chips only, no Filter button.
    - Only the checkbox and single-select groups are built.
    - On Vulnerabilities one Filter button covers the vulnerabilities of every Repository (Severity, State, Repository, Dependency), next to the "Open only / All" choice, which decides what the filters start from. The per-Package tables are narrow, so their headings sort (Severity, Dependency, Detected, Resolved) but carry no filter buttons, and their cells use 10px side padding to fit.
11. **Paging** (2026-12-03): any list that can pass 10 rows gets a foot with "11 to 20 of 34", a "Rows per page" dropdown (10, 20, 50, All) and DGA's Pagination: `TablePager` in `apps/web/src/components/dashboard/table-pager.tsx`, on `usePages`. The foot does not show while the list fits in 10 rows.
    - The rows-per-page dropdown is teamwise's own: the Pagination page in Figma has no such control.
    - The chosen size is remembered in the browser per kind of list, and every list of that kind on screen follows it at once.
    - Where it is: sprint issues, Merge Requests, the attention list, the action log, Members, team workload, Jira versions, a Repository's Releases, a Repository's Packages and each Package's vulnerabilities, and the commits of a Gap. Lists start at 10 rows; Merge Requests, the attention list and Members start at 20.
    - Not paged on purpose: the connection check report and the data collection table, which are short fixed lists read as a whole. The timeline is read on from today, so it shows more instead of turning pages (decision 13).
    - A new list that can pass 10 rows should use the same two pieces.
12. **A filter chip says what it filters when the bare value would not**: "13 points", not "13" (a facet's `chip`). Number options list largest first (a facet's `sort`).
13. **Timeline** (2026-12-03): DGA has no timeline component, so this is teamwise's own, built from DGA's vocabulary (`apps/web/src/components/timeline/timeline-rail.tsx`).
    - One rail with time running up the page: the furthest day ahead at the top, today as a green line across the middle, each day below one further back. The rail is dashed above today and solid below it, and fades at both ends.
    - A day is a node on the rail (hollow until the day has come, amber when something on it is overdue), a date beside it and its events in one panel. A month is named where the rail enters it.
    - Each kind of event has a colour family, set in `kind-meta.ts`: Releases the brand green, Deployments, merges down and merges blue, sprint and Jira version dates lavender, issue traffic grey, anything overdue amber.
    - An event is two lines. The first is what it is about (the subject in semibold, then its summary) and where it went, drawn instead of told: a status as a Status Tag with the status it left in grey before it, a branch as a mono Badge, an arrow between. The second, small and grey, names the kind of event, then who and what else. The Project is named only when the timeline has more than one. The parts come from the API (`subject`, `summary`, `from`, `to`, `person`, `note` on a timeline event); `title` and `detail` remain as the sentence form for the AI context.
    - Filtering is the same Filtration as on the tables (decision 10): a search box and the Filter button, with kind of event, Project and person in the panel. An earlier version had one toggle chip per kind above the rail; the user found it unintuitive (2026-12-03), so it is gone. With no chips there is no legend: the kind is named on each event's second line.
    - Each side of today starts with the days nearest it and shows more a stretch at a time (`useReveal` in `use-table.ts`). A stretch is 20 events, in whole days, because events are what is drawn: a quiet fortnight and one busy day cost the same. At the end of each side an outline button ("Show earlier days", "Show later days") sits on the rail beside "6 of 19 days behind shown".
      - The days behind also come in by themselves as the reader scrolls down to them (`useWhenNear`), so the button there is mostly for the keyboard. The days ahead open upwards, where scrolling cannot ask for them, so they come only from the button.
      - Pressing a button moves focus to the first day it brought in, which is where the button was.
      - It replaced a `TablePager` at each end (days per page). The user asked for scrolling or "see more" instead (2026-12-03): numbered pages cut a timeline at arbitrary days, and a second page hid the days next to today.
      - The API still sends the whole timeline (60 days back, 120 ahead). The search and the filter counts work over all of it, and the server is on the same machine, so what is saved is what the browser draws.
    - The only motion is a slow pulse on the Today node, off under reduced motion.

14. **Tests and coverage, and Vulnerabilities, are two screens** (2026-12-03). They were one, which read as if vulnerabilities came from the tests. Nothing here was read from Figma: the Figma tools were not available in that session, so these are built from components already in the repo.
    - The four tiles above each screen are DGA Metric cards. Inside a Repository card a figure is the same idea at a smaller size (30px, not a second card).
    - A trend is DGA's trend line (`trend-line.tsx`, one per figure: tests, test time, pipeline time, coverage). Only coverage takes a side, green rising and red falling; the others are drawn in the info blue, because more tests or a longer run is not in itself good or bad.
    - How tests ended is one bar split into failed, passed and skipped in the status colours, always with the numbers written beneath (`outcome-bar.tsx`). A suite's share of test time is a plain bar in the info blue (`suites-table.tsx`).
    - The list of tests is an Accordion row inside the card, closed unless a test failed, so a screen of many Repositories stays readable.
    - The Charts page in Figma (`19850:4603`) has not been read beyond the trend line. Read it before adding a bar or donut chart of DGA's own.

15. **The attention list** (2026-12-03): teamwise's own layout, from DGA's Status Tag, Tags, Avatar and Card. The owner could not tell what mattered or which text was which, and the briefing stood in the way of the list.
    - Three lanes, most pressing first: **Do first**, **Do next**, **Can wait**. The rules are fixed and live in `apps/backend/src/api/dashboards/attention-priority.ts`; each lane's heading says its rule in one line, so the ranking is never a mystery. A lane folds; Can wait starts folded unless it is all there is.
    - Items about the same issue or Merge Request are one row with several reasons (`toRows` in `apps/web/src/components/attention/attention-rows.ts`). Putting the row aside puts all its reasons aside; a new reason brings the subject back.
    - A row is fixed columns, not a sentence: why (a Status Tag), what (title, then the reference in mono and the reason in grey), who, since when, actions. The tag's colour is the family of the reason: red broken or blocked, amber slowing down, blue someone asking the lead, grey the lead's own list. The Project gets a column only when the list spans several and is at least 64rem wide. Below 48rem the columns stack. The widths are container queries on the list, since the drawer changes how wide it is.
    - The tabs filter (Everything, For me, In my Teams, Put aside); they no longer split the list. The navigation badge counts Do first.
    - The briefing is one line until opened (`briefing-bar.tsx`), showing how the note begins; the browser remembers which way it was left.
    - This screen is `max-w-6xl`; the others are `max-w-5xl`.

16. **Merge Requests** (2026-12-03). The user found each row "filled with text with many random plain info", and could not rely on the page. The table now answers one question per row: what is this waiting on.
    - An open row starts with its **status** as a Status Tag (the word is defined in `GLOSSARY.md`, worked out in `apps/web/src/components/merge-requests/status.ts`) and, small beneath it, who or what it waits on. That line is dark and medium when the next move is the reader's own. Draft, Conflicts and No reviewer are no longer separate badges.
    - The list comes ordered by status, the held up first, then the reader's own, then the longest quiet. A bar above the table splits the same rows by status with the count of each written under it (the Tests screen's outcome bar, with six parts). The bar is not a control: filtering by status is in the Status heading and the Filter panel, as on every table.
    - Under a title, one small line: the reference, the target branch in mono after an arrow, the issue chips, the comment count when there is one. The source branch is in that line's tooltip and in the search; it is shown only for a Deployment or a Merge down. A draft's title drops GitLab's "Draft:".
    - Reviewers are faces with a green tick on those who approved; names are in the tooltip, and the status line names whoever is still awaited. The pipeline is a Status Tag without its pill, so the status stays the only filled tag in a row.
    - Time is "Last activity" with how long it has been open beneath; a Stale row says so there, in the warning colour. The merged list has "Time to merge" in place of comments. The Comments column and its sort are gone.
    - Inner cells use 10px side padding (as decision 10 did for the Package tables) and the page is `max-w-7xl`, so a row keeps to two lines from about 1440px wide.

17. **The page heading** (2026-12-03): the same on every page, in `Page` (`apps/web/src/components/layout/page.tsx`). Figma was not read for this: DGA has no page-heading component, and the Breadcrumb was already built.
    - A Breadcrumb is always above the title: the area (Dashboards, System, Settings), then the page as the navigation names it, then the page's own title when it is below a listed page (Settings, Projects, Atlas). It is worked out from the address and `navigation.ts`, the same map the header tabs and the drawer use, so a page never declares its own. The area links to its first page, as its tab does. It replaced the "back to Projects" button on a Project.
    - The title and description are on one side and the buttons that act on the whole page on the other, at the 40px size. They drop under the description when the page is too narrow for both.
    - On a dashboard the button is "Refresh now", with the age of the data and the refresh interval in two small lines beside it (`FreshnessStatus` in `apps/web/src/components/dashboard/freshness.tsx`). It used to be a line of its own under the description. What the last refresh could not read is still a warning alert under the heading (`FreshnessProblems`).
    - An action that belongs to one card (Add a Repository, Refresh everything) stays in that card's heading, also opposite its title.

18. **Avatars with pictures** (2026-12-03): `Avatar` takes `src`, DGA's Image type (`specs/avatar.md`: the picture covers the circle on the surface colour, inside the same 2px ring). Figma was not read again for this. Teamwise's own additions: `src` may list several addresses to try in order (GitLab's avatar, then Jira's), and the initials show while a picture loads and stay when none arrives, so a missing avatar never leaves a blank or a broken image. Jira's built-in grey avatar counts as none: initials tell people apart, a grey figure does not.

19. **Text a model wrote** (2026-12-03): the briefing, the risk notes, a Merge Request's summary and the answers on Ask. The owner found them hard to read, "all plain text", with nothing saying what to focus on. Figma was not read: DGA has no component for running prose, so this is set from the type scale and tokens already in `globals.css`.
    - The shape is asked for, then drawn. `SCANNABLE` in `apps/backend/src/api/ai/ai.service.ts` tells every model to open with one sentence that gives the bottom line, to write one thing per bullet under a short heading for each group, and to bold only what is wrong or what to do. `AiText` (`apps/web/src/components/ai/ai-text.tsx`) draws exactly that. Change the two together.
    - The opening sentence is the only text set larger (16px, medium, heading colour). Every heading level a model uses becomes the same 14px semibold label, because a note is a dozen lines. Bullets have a drawn dot; what hangs under one (a risk's "Next step") has a dash.
    - An issue key or Merge Request reference that teamwise has collected is a link in mono and the link colour, with its title in a tooltip. The backend decides which (`references.ts`), so a reference the model made up stays plain text. That is the one thing in a note that is checked.
    - On Ask the answer is open text across the page and the question is a quiet bubble on the far side. The answer used to sit in a grey bubble and the question in solid green, which drew the eye to the reader's own words.
    - A table is allowed only for comparing people or Repositories and is drawn with `Table`. Images are not shown. Text that keeps to none of this still reads as paragraphs with its line breaks.

20. **Release statistics** (2026-12-03): the owner found two counts, for the last 30 and the last 90 days, too little to see anything by. Figma was not read again: the colours and the square bar corners come from the Charts variables already in `specs/charts.md`; everything else here is teamwise's own.
    - One switch (DGA's Content Switcher: 30 days, 90 days, 6 months, 12 months, All) and one Project dropdown scope every figure and chart in the section, so they always agree. The browser remembers the period. The counting is in `apps/web/src/components/releases/release-stats.ts`, in local calendar days.
    - Four Metric cards: Releases made (with the change from the same length of time before, in the neutral tone, since more Releases is not in itself better), the usual gap (the middle one of the gaps between days with a Release), the time since the last Release, and commits not yet in a Release. The last two are about now, whatever the period.
    - A comparison is shown only when the Releases read reach back across the whole earlier period. Teamwise reads the newest 100 tags of a Repository; where GitLab has more (`olderNotRead` on the view), a line under the section says from which date the counts fall short.
    - "When Releases were made" (`release-rhythm.tsx`) is one chart in three columns that share row heights: names, dates, figures. On top, columns count every Repository together per day (up to a month), per week counted back from today (up to a year) or per calendar month (longer). Under them one lane per Repository on the same dates, a dot for each Release on the day it was made. Identity is the row, not a colour, so any number of Repositories reads the same way.
    - Bars are DGA's brand green with square corners (`Radius/radius-none`), at most 24px wide, on DGA's grid-line colour. Dots are 10px with a 2px ring in the card's colour, inside a 24px target; a dot is a link to its tag in GitLab.
    - Pointing anywhere in the dates marks that column through every lane and shows a note beside the pointer in the Tooltip's colours: the count first, then the dates, then the Releases. The same note shows when a dot takes keyboard focus. That card has `overflow-visible` so the note is not cut at its edge.
    - Three smaller cards each lead with their finding as a sentence: the day of the week (seven bars, each with its number, Sunday first), the kind of Release read from the tag's name (v3.0.0 major, v2.4.0 minor, v2.4.1 a patch; hidden when no tag is a version number) and the highs and lows (longest quiet stretch, busiest column, longest run, largest Release of those measured).
    - New tokens in `globals.css`: `chart-brand-1`, `-2`, `-3` (one hue in three strengths, from DGA's "Style Color=Brand": sa-900, sa-600, sa-400; on the dark theme sa-200, sa-400, sa-600, so the strongest is always furthest from the surface) and `chart-grid` (`Border/border-background-white`). The series itself is `chart-brand-2`. The lightest step is under 3:1 on white, so it is never the only carrier: its number is written beside it.
    - Below 56rem of card width the figures beside a lane keep only the count; below 42rem the axis names only the quarters.
    - This screen is `max-w-6xl`.
21. **Workload** (2026-12-06): a page of its own, with a People and a Teams view. Figma was not read: the page is built from pieces already there (Metric, Table, Sheet, Content Switcher, the chart tokens of decision 20), and the Charts page beyond the trend line is still unread.
    - People is one table, a row a person, the heaviest load first. The load bar is the Sprints screen's own (`TallyBar`, every bar to one scale). "Against their Usual" is written as words and numbers ("5, usually 2.3"), with a warning Badge when it is marked: no colour carries it alone. Headings over a single small number may wrap, so ten columns fit `max-w-7xl`.
    - A person opens in a Sheet beside the list, as a Merge Request does, at `max-w-2xl` so two breakdowns fit side by side. A breakdown (`breakdown.tsx`) is a list of label, count and a 6px bar that is its share of the largest slice; a slice that wants the lead's eye (overdue, over two weeks in one status) takes the warning tone.
    - "Sprint by sprint" (`held-chart.tsx`) is one column a closed sprint and one for now, square-cornered, the number over each column. Sprints the Usual counts are `chart-brand-2`, earlier ones `chart-brand-3`, now is `chart-brand-1`; the Usual is a dashed line across with its figure written under the chart. It shows one figure a sprint and nothing of what was finished, which is the rule and not a shortcut.
    - Teams (`board-outcomes.tsx`) is a real table, a row the Project or a Team and a column a sprint or a week, so it reads to a screen reader as "7 finished, 2 Carried over". In each cell a column drawn to the card's one scale, with both numbers under it. Carried over is the warning tone on top of the finished green, teamwise's own choice: the two strengths of the brand green could not be told apart on the dark theme, and Carried over is the part to look at.
    - A sprint's name under a chart drops what every name opens with ("Atlas Sprint 41" reads "41"); the full name and the date it closed are in its title.

## Checking a change

`pnpm lint`, `pnpm check-types` and `pnpm test` must pass. Then look at it: `pnpm dev` (web on 5180, backend on 4100, simulated data), in light and dark. The earlier passes drove Chrome with `playwright-core` scripts to click through and screenshot; those scripts were temporary and are not in the repo. A throwaway route under `apps/web/src/routes/` is a quick way to see a component in every variant: delete it afterwards and confirm `routeTree.gen.ts` is back to what it was.

## Figma read log

| date       | reads    | what                                                                                                    |
| ---------- | -------- | ------------------------------------------------------------------------------------------------------- |
| 2026-12-03 | about 20 | First pass on the Starter plan; the monthly quota ran out part-way.                                     |
| 2026-12-03 | about 80 | Full component pass after the upgrade to Professional.                                                  |
| 2026-12-03 | 19       | Foundations file.                                                                                       |
| 2026-12-03 | about 60 | Components not yet built, tabs, skeleton, loader, breadcrumb, input affixes, Nav Header and Nav Drawer. |
| 2026-12-03 | 4        | Filtration: page list, page `23075:1094`, variant `30150:36732`, variables of `30150:36417`.            |
