# Issues ledger: multi-select label filter

Issue: derinbay/stampboard#90. This is a new design-system pattern: a popup multi-select. The
CEO waived the constitution §2 design-choice step for this pattern only (issue #90, "What the CEO
asked", 2026-11-30): the ux-designer writes the options and picks one. The choice is
**Option 1**. It was not sent to the CEO and no decision issue was opened.

Mockups, static and script-free, built from `index.html` tokens and the `demo.mjs` fixture:

| Option | Light | Dark |
|---|---|---|
| 1 (chosen) | [`option-1-light.html`](issue-label-filter/mockups/option-1-light.html) (EN) | [`option-1-dark.html`](issue-label-filter/mockups/option-1-dark.html) (TR) |
| 2 | [`option-2-light.html`](issue-label-filter/mockups/option-2-light.html) | [`option-2-dark.html`](issue-label-filter/mockups/option-2-dark.html) |
| 3 | [`option-3-light.html`](issue-label-filter/mockups/option-3-light.html) | [`option-3-dark.html`](issue-label-filter/mockups/option-3-dark.html) |

Where a mockup differs from this spec, the spec wins. In the mockups:

- the popup is drawn with `position: absolute` next to its button (the spec uses fixed
  coordinates);
- the issue order is illustrative.

Measured on the mockups with headless Chromium: the Issues head is **90.5px** and the filter row
**32.5px** in every state of every option (EN; option 1 also in TR). That equals the current `master` head
with the repo chip row (90.5px, measured on `npm run demo` at 1633x930).

## 1. User goal

The owner watches the open issues of every account and organisation on one screen. CEO request
(issue #90): under Issues, filter by **every label used** on the listed issues. There are too many
labels for a chip row, so they are picked from a dropdown-like picker, and more than one can be
selected.

## 2. Entry points

The Issues ledger head on the single page `index.html`, in the existing filter row (`#isFilters`,
[ledger-filters-and-height.md §7](ledger-filters-and-height.md)). Nothing new to navigate to.
The Pull requests ledger does **not** get the control (§12).

## 3. Flow

1. The filter row shows `Labels  [All ▾]`, a divider and then the repo chips.
2. The owner opens the picker. A list of every label on the loaded issues appears, each with a
   check box and an issue count, sorted by count.
3. The owner ticks labels. Each tick filters the ledger at once. The list stays open.
   - The ledger shows the issues that carry **any** of the ticked labels (§7.3).
   - The head count becomes `shown / total`.
4. The owner closes the list with Escape, Tab, a click outside or the button. The button now
   names the selection (`bug, design`) on an ink fill, and a × button sits beside it.
5. To clear, the owner presses × (one action), or unticks every label.
6. A repo chip combines with the labels: both must hold (§7.3).
7. Every minute the data refreshes. The selection stays. A selected label that no issue carries
   any more stays selected and is shown with a count of 0 (§7.4).

## 4. Options

All three keep the filter in the existing 34px row, so the header height budget (`--lf`,
`m.floor`) is unchanged.

| Option | Mockup | Strengths | Weaknesses |
|---|---|---|---|
| **1. Label menu at the row start (chosen).** A `Labels` summary chip at the start of `#isFilters` opens a popup multi-select listbox with check boxes and counts. A × clears. Then a divider and the repo chips, which scroll as today. | `option-1-*.html` | Dropdown-style, as the brief asks. It holds any number of labels in a scrolling list. The closed chip names the selection. It takes a fixed width of at most about 290px (label, a chip of at most 220px, the 26px ×), so the repo chips keep most of the line. One tab stop when closed (two with a selection). The list flips up when the Issues body is short (about 90px at 1633x930 with Agents). Its surface reuses the note menu (`.n-menu`). | The selected names are cut off after two (`bug, design +1`), so the full set is visible only in the list. It is a new popup pattern for the ledgers. No text search: type-ahead only. |
| **2. Tokens and a searchable combobox.** A `+ Labels` button opens a text field and a filtered list. Each selected label becomes a removable ink token in the row. | `option-2-*.html` | Every selected name is always visible. Search scales to hundreds of labels. Removing one label is one click. | The tokens grow the row and push the repo chips out of view: with two tokens the label group is 210px and grows with each one. A combobox is the heaviest ARIA pattern, plus one tab stop per token. Typing is overkill for the tens of labels a single owner has. |
| **3. Repo \| Labels facet switch.** A two-segment switch swaps the one chip row between repo chips and multi-select label chips. | `option-3-*.html` | No popup and no new component: the existing chips, pressed. | The brief says labels do not fit a row: with a real label set most of them scroll out of sight. The repo and label selections are never visible together; in Repo mode only a count says labels are filtering. It is not a dropdown. |

Rejected without a mockup: a second filter line for labels. It adds another 34px exactly where
the ledgers are at their floor and breaks the `--lf` budget.

**Chosen: Option 1.** It is the only option that is dropdown-style and holds any number of labels.
It keeps the selection readable when closed, costs a fixed, small part of the row, and works in
the 90px-tall Issues body by flipping up. Option 2's always-visible names do not justify its row
growth and ARIA weight at this label count. Option 3 contradicts the brief.

## 5. Placement, markup and look

### 5.1 Markup

`#isFilters` stays the row: it keeps the class `l-filters` and the `hidden` attribute that drive
`--lf` (`index.html` line ~208), `m.floor` (~1269), `.ledger.folded .l-filters` (~303) and `lf`
in `test/browser.mjs`. It stops being the scroll box and the repo group; both move to a new inner
`#isRepos`. Replace line ~466's `<div class="l-filters" id="isFilters" ...></div>` with:

```html
<div class="l-filters is-filters" id="isFilters" hidden>
  <div class="lbl" id="isLabels" role="group" aria-labelledby="isLabelsName" hidden>
    <span class="flabel" id="isLabelsName">Labels</span>
    <button type="button" class="chip lbl-btn" id="isLabelBtn"
            aria-haspopup="listbox" aria-expanded="false" aria-controls="isLabelPop"
            aria-labelledby="isLabelsName isLabelBtn"><span class="lbl-sum">All</span><svg …caret…/></button>
    <div class="lbl-pop" id="isLabelPop" hidden>  <!-- directly after the button: sets the Tab order of §8 -->
      <p class="lbl-hint" id="isLabelHint">Show issues with any of these labels</p>
      <div class="lbl-list" id="isLabelList" role="listbox" tabindex="0"
           aria-multiselectable="true" aria-labelledby="isLabelsName" aria-describedby="isLabelHint"
           aria-activedescendant="isLbl-0">
        <div role="option" id="isLbl-0" class="lbl-opt" data-label="bug" aria-selected="true">
          <span class="lbl-box" aria-hidden="true"><svg …tick…/></span><span class="lbl-name">bug</span><b>4</b>
        </div>
        <!-- … one per label … -->
      </div>
    </div>
    <button type="button" class="chip lbl-clear" id="isLabelClear" aria-label="Clear label filter" hidden><svg …×…/></button>
  </div>
  <span class="lbl-sep" aria-hidden="true"></span>
  <div class="l-repos" id="isRepos" role="group" data-t-label="isRepoFilter" hidden></div>
</div>
<span class="sr" id="isFilterStatus" role="status"></span>
```

- `ledgerChips('is', issues, '#isRepos')`: the repo chips render into `#isRepos`, unchanged
  (`.flabel` "Repo" + `button.chip[data-v][aria-pressed]`).
- **Event hooks:** the repo click handler (line ~1572) binds to `#isRepos`, not `#isFilters`.
  Picker controls never carry `data-v`; options use `data-label`, so the repo handler cannot
  catch them.
- **Option ids:** `isLbl-<index>` in render order. `aria-activedescendant` is rewritten whenever
  the list re-renders.
- `#isLabelPop` is kept out of the `dataset.drawn` innerHTML swap of the repo chips; it updates in
  place (§7.6).
- The Pull requests ledger markup (`#prFilters`) is unchanged.

### 5.2 Visibility

| Element | Shown when |
|---|---|
| `#isFilters` (row) | Not loading, data present, **1+ loaded issue**, and (2+ repos **or** 1+ label on the loaded issues **or** a non-empty selection). With zero open issues the row is hidden and the selection is kept in memory. |
| `#isLabels` | 1+ loaded issue, and (1+ label on the loaded issues **or** a non-empty selection). |
| `#isRepos` | 2+ repos (as today). |
| `.lbl-sep` | Both `#isLabels` and `#isRepos` shown (CSS: `.lbl[hidden] + .lbl-sep, .lbl-sep:has(+ .l-repos[hidden]) { display: none; }`). |
| `#isLabelClear` | Selection non-empty. |

The row now also shows when the issues span one repo but carry labels. That costs the same
+34px that `--lf` already budgets. No height rule changes.

### 5.3 CSS

The CSS goes after the `.l-filters` rules (line ~170). There are no new tokens.

- **The popup copies the note menu's declarations** (`.n-menu`, line ~401: fixed, `z-index: 90`,
  above the notes layer at 50, `--sheet`, 1px `--rule`, 6px radius, its shadow, 13px Archivo).
  It does **not** share the class: note code (line ~2114) and `test/browser.mjs` (`menuOpen`,
  line ~521) find the note menu by `.n-menu`.
- The option row reuses `.nm-it`'s 30px metrics and `--rule-soft` hover.
- **Specificity:** `.l-filters .chip` and `.l-filters .chip:hover` (lines ~166–168) are
  `(0,2,0)`/`(0,3,0)`. The `.on` and `.lbl-clear` rules below are written to beat them, so hover
  never puts `--sheet` text on `--sheet-hover`.

```css
.l-filters.is-filters { overflow: visible; }  /* the scroll box moves to .l-repos */
.lbl { display: flex; align-items: center; gap: 6px; flex: none; }
.lbl[hidden] { display: none; }
.lbl-btn { display: inline-flex; align-items: center; gap: 6px; max-width: 220px; }
.lbl-btn .lbl-sum { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.l-filters .lbl-btn.on, .l-filters .lbl-btn.on:hover { background: var(--ink); color: var(--sheet); border-color: var(--ink); }
.l-filters .lbl-clear { display: inline-flex; padding: 5px 6px; line-height: 0; color: var(--muted); }
.l-filters .lbl-clear:hover { color: var(--ink); }  /* background and border from .l-filters .chip:hover */
.lbl-clear[hidden] { display: none; }
.lbl-sep { flex: none; width: 1px; height: 16px; background: var(--rule); margin: 0 4px; }
.l-repos { display: flex; align-items: center; gap: 6px; flex: 1 1 0; min-width: 0; contain: inline-size;
  overflow-x: auto; scrollbar-width: none; padding: 4px; margin: -4px; }  /* the focus ring stays inside */
.l-repos[hidden] { display: none; }
.lbl-pop { position: fixed; z-index: 90; width: 264px; max-width: calc(100vw - 24px); padding: 6px;
  display: flex; flex-direction: column; border: 1px solid var(--rule); border-radius: 6px; background: var(--sheet);
  color: var(--ink); box-shadow: 0 12px 28px -8px rgba(0, 0, 0, .45); font: 400 13px/1.3 Archivo, system-ui, sans-serif; }
.lbl-pop[hidden] { display: none; }
.lbl-hint { margin: 2px 6px 6px; font-size: 12px; color: var(--muted); }
.lbl-list { overflow-y: auto; min-height: 0; }
.lbl-list:focus-visible { outline: none; }  /* the active option carries the ring */
.lbl-opt { display: grid; grid-template-columns: 14px minmax(0, 1fr) auto; gap: 10px; align-items: center;
  min-height: 30px; padding: 3px 8px; border-radius: 4px; cursor: pointer; }
.lbl-opt:hover { background: var(--rule-soft); }
.lbl-list:focus-visible .lbl-opt.active { background: var(--rule-soft); outline: 2px solid var(--focus); outline-offset: -2px; }
.lbl-box { width: 14px; height: 14px; border: 1.5px solid var(--muted); border-radius: 2px; display: grid; place-items: center; color: var(--sheet); }
.lbl-box svg { visibility: hidden; }
.lbl-opt[aria-selected="true"] .lbl-box { background: var(--ink); border-color: var(--ink); }
.lbl-opt[aria-selected="true"] .lbl-box svg { visibility: visible; }
.lbl-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lbl-opt b { font: 500 12px 'JetBrains Mono', monospace; color: var(--muted); }
.lbl-opt.gone .lbl-name { color: var(--muted); font-style: italic; }
.l-of { color: var(--muted); font-size: 14px; }
.l-empty .chip { margin-top: 8px; color: var(--ink); border-color: var(--rule); }
.l-empty .chip:hover { background: var(--sheet-hover); border-color: var(--muted); }  /* not the board's --board-2 */
```

- **`contain: inline-size` on `.l-repos`** is required. Without it the row's min-content (every
  repo chip) widens the head past the ledger, which the mockups reproduced before the fix. Check:
  the `.ledger.is` width is unchanged against `master`.
- **Icons:** authored SVG with the house `svg()` helper style (16 viewBox, `currentColor`, round
  caps).
  - Caret: 10px, `m3.5 6 4.5 4.5L12.5 6`, stroke 2. Use the up variant
    `m3.5 10 4.5-4.5 4.5 4.5` while the list is open above the button.
  - ×: 12px, `m4.5 4.5 7 7M11.5 4.5l-7 7`, stroke 1.8.
  - Tick: 10px, `m3.2 8.4 3 3 6.6-7`, stroke 2.6.
- **Sizes:**

  | Element | Size |
  |---|---|
  | Summary chip | 24.5px tall (the `.chip` metrics) |
  | × | 26px wide × 24px tall |
  | Label group | `Labels` label + 6px + summary chip (`All` is 49px, at most 220px) + 6px + 26px × |
  | Measured label group | EN `All` 92px; EN `bug, design` 175px; TR `Tümü` 117px; TR `bug, design` 183px |
  | Popup | 264px wide |
  | Option row | 30px |

- **Stacked and narrow layouts:** no change. The popup is capped at `100vw - 24px`.

### 5.4 Closed summary text

| Selection | `.lbl-sum` | `.lbl-btn` class |
|---|---|---|
| none | `All` / `Tümü` | (none) |
| 1 label | `bug` | `on` |
| 2 labels | `bug, design` | `on` |
| 3+ labels | `bug, design +N`, with N = count − 2 | `on` |

- Names are in selection order.
- Long names are cut by the 220px `max-width` with an ellipsis.
- The chip's `title` is the full comma-separated list.

### 5.5 Popup position

The popup is `position: fixed` and positioned by JS from `#isLabelBtn.getBoundingClientRect()`
(`r`) on open:

- `left = min(r.left - 4, innerWidth - 12 - 264)`.
- `below = innerHeight - r.bottom - 12` and `above = r.top - 12`.
- The list's natural height is `40 + 30 × options + 12` (hint + rows + padding).
- If `below >= min(natural, 240)`, the popup opens down: `top = r.bottom + 6`,
  `max-height = below`.
- Otherwise it opens up: `bottom = innerHeight - r.top + 6`,
  `max-height = min(above, 420)`, and the caret icon points up.
- At 1633x930 with Agents showing, the Issues row sits about 150px from the bottom, so the list
  opens up over the Agents sheet (mockup scene B). Covering the ledger title while open is
  accepted.
- The popup closes on a window `resize` and on a document `scroll` outside it. It is not
  repositioned live.

## 6. Components and tokens

| | Items |
|---|---|
| Reused | `.chip`, `.flabel`, `.l-filters`, `.l-head`, `.l-count`, `.l-empty`, `.sr`, `.n-menu` declarations (copied, not the class), `.nm-it` metrics |
| Tokens | `--ink`, `--muted`, `--rule`, `--rule-soft`, `--sheet`, `--sheet-hover`, `--focus` |
| New | `.lbl*` classes, `.l-repos`, `.l-of` |

The ledgers had no popup. The note menu is the only floating surface, so its look is reused. No
existing component holds a multi-select of unbounded length (§4).

`impeccable detect` on the mockups reports only the grid-paper background and the cream paper
colour. Both are the accepted DESIGN.md world, so both are kept.

## 7. Behaviour

### 7.1 Label list

| Rule | Value |
|---|---|
| Source | `data.work.issues`: the loaded issues, at most 300. No new GitHub call. |
| Identity | The exact label string from the API: case-sensitive, no trimming or folding. `Bug` and `bug` are two entries. |
| Count | The number of loaded issues carrying that label. An issue with the same name twice counts once. **Over all loaded issues, independent of the repo filter and of the label selection**, so the list is stable while the owner ticks. |
| Order | Count descending; ties by `a.localeCompare(b, LOCALE)`. Selected labels stay in place (no jump to the top). |
| Stale selected labels | Appended after the live labels in selection order, with count `0` and the class `gone` (§7.4). |
| Issues without labels | Never match a label selection. With no selection they show as usual. |

### 7.2 Selection state

- State: `lfilter.labels`, an ordered `Set` of label strings, beside `lfilter.is`. It is held in
  memory only, never stored, starts empty on load, and is not cleared by the one-minute refresh.
  A language change reloads the page and clears it, as for the repo filter.
- `drawnWork`'s signature adds `[...lfilter.labels]` (line ~900), or a toggle will not redraw.
- The filter is applied only while `#isFilters` is shown. In the loading or no-data state the
  selection is kept and reapplies when data returns.

### 7.3 Matching: any-of, AND with repo

```text
shownIssues = issues.filter(i =>
  (!lfilter.is || i.repo === lfilter.is) &&
  (lfilter.labels.size === 0 || i.labels.some(l => lfilter.labels.has(l))))
```

- **Any-of (OR) within labels.** Owner labels are mostly categories (bug, enhancement, design,
  security). "Show me bugs or security" is the triage question; all-of rarely leaves anything
  across many repos.
- The popup states the rule in its hint line ("Show issues with any of these labels").
- The fixture tells the two rules apart: `bug` + `design` gives **5** under any-of and 1 under
  all-of.
- The repo filter and the labels combine with AND.

### 7.4 A selected label that no longer appears

The label **stays selected**:

- In the popup it is listed last with count `0`, its name muted and italic, its title
  `not on the loaded issues`. Its `.sr` suffix reads the same.
- It contributes no matches.
- It still counts in the closed summary.
- Unticking it removes it from the list at once.
- If the label returns on a later refresh, it becomes a normal option again, still ticked.

Reason: the refresh must not silently change what the owner is looking at. If every selected
label vanished, dropping them would flip the ledger back to all issues while the owner believes a
filter is on. Keeping them shows the honest result (often "no bugs left"), with a one-click way
out. This deliberately differs from the repo chips, where a vanished repo clears its filter.

A **selected repo that vanishes** still clears silently, as today; the labels stay.

### 7.5 Count, summary and `.more`

| Element | No filter active | Repo and/or label filter active |
|---|---|---|
| `#isCount` | `issueTotal` formatted (unchanged) | `{shown}<span class="l-of"> / {issueTotal}</span>`, e.g. `5 / 11` |
| `#isCount` accessible name | as today | visual text in `aria-hidden="true"`, followed by `.sr` text "`5 of 11 shown`" |
| `#isNote` (seal summary) | from the unfiltered list (unchanged) | from the unfiltered list (unchanged) |
| `.more` line | unchanged | hidden (unchanged); instead, when `issueTotal > issues.length`, a `<li class="more">` with `filteredFrom` copy |
| `#isFilterStatus` (`role="status"`) | empty | on a **user** toggle, clear or repo click only (never on a poll): "`5 of 11 issues shown`" |

- `shown` is `shownIssues.length`; the denominator is `issueTotal`, the same number the head
  shows unfiltered. Both go through `num.format`.
- This also changes the repo-only case **for the Issues ledger**: AC4 needs a count that follows
  the filter, and one ledger head must not follow one filter and ignore the other.
- The Pull requests head is unchanged (§12, open question).
- Folded ledger spine: it shows the same `#isCount`, so it reads `5 / 11` while filtered.

### 7.6 Refresh while the popup is open

- The popup stays open.
- Options are updated in place, keyed by `data-label`: counts, order, `gone`, added and removed
  labels.
- The active option stays on the same label. If that label disappeared, the option now at its
  index becomes active, or the last one.
- Focus stays on the listbox, and nothing is announced.

### 7.7 Filtered-empty result

When `shownIssues` is empty but `issues` is not, `#isList` shows
`empty(L.noMatchTitle, text)` plus `<button type="button" class="chip" data-clear-labels>`
`Clear labels`.

- `text` is `L.noMatch` or, with a repo filter, `L.noMatchRepo(shortRepo(repo))`.
- The button clears the label selection only (the repo filter stays), then focuses
  `#isLabelBtn`.

### 7.8 Fold, resize and theme

| Event | Behaviour |
|---|---|
| Folding the Issues ledger | Closes the popup; the selection stays. |
| Section resize and Reset layout | Close it. |
| Theme switch | Applies live (token-based). |
| Language switch | Reloads the page (§7.2). |
| Motion | None. The popup appears and disappears instantly, like the section resize, so `prefers-reduced-motion` needs nothing. |

## 8. Keyboard and ARIA

The pattern is a **menu button + multi-select listbox**: `aria-haspopup="listbox"`,
`aria-multiselectable="true"`, `aria-selected` on every option (explicit `"false"` included). It
uses `aria-activedescendant`, so DOM focus stays on the listbox. No `aria-checked` and no menu
roles are used.

| Where | Key | Exactly one behaviour |
|---|---|---|
| `#isLabelBtn` | Enter, Space, ArrowDown | Open; focus the listbox; the first selected option is active, else the first option. |
| `#isLabelBtn` | ArrowUp | Open; focus the listbox; the last option is active. |
| `#isLabelBtn` | click | Toggle open or closed. When it opens by pointer, focus still moves to the listbox. |
| listbox | ArrowDown / ArrowUp | Move the active option by one; no wrap. Scroll it into view. |
| listbox | Home / End | First / last option. |
| listbox | Space | Toggle the active option's `aria-selected`; filter at once; stay open. |
| listbox | Enter | Same as Space. |
| listbox | printable character(s) | Type-ahead: move to the next option whose name starts with the typed string (500ms buffer, case-insensitive). |
| listbox | Escape | Close; focus `#isLabelBtn`. |
| listbox | Tab / Shift+Tab | Close, and let focus move on naturally: Tab goes to `#isLabelClear` if shown, else the first repo chip; Shift+Tab goes to `#isLabelBtn`. |
| option | click | Toggle it; make it active; stay open. |
| document | pointerdown outside `.lbl` | Close; focus is not moved. |
| `#isLabelClear` | Enter, Space, click | Empty the selection; hide itself; focus `#isLabelBtn`. |

Every open or close sets `#isLabelBtn[aria-expanded]` and toggles `#isLabelPop[hidden]`.

**Focus order** (extends [ledger-filters-and-height.md §13](ledger-filters-and-height.md)):
PR chips → PR item links → `#isLabelBtn` → `#isLabelClear` (when shown) → Issue repo chips →
Issue item links. Inside the open popup there is one tab stop, the listbox.

**Accessible names:**

| Element | Name |
|---|---|
| `#isLabels` | group "Labels" |
| `#isLabelBtn` | "Labels All" or "Labels bug, design", plus "collapsed/expanded, popup" from the role (label-in-name holds) |
| `#isLabelClear` | `labelsClear` |
| listbox | "Labels", described by the hint |
| option | its name and count ("bug 4"); a stale one adds `labelGone` |
| `#isRepos` | `isRepoFilter` (moved from `#isFilters`) |

## 9. Screen states

| State | Filter row | Label picker | List |
|---|---|---|---|
| Empty (no open issues) | Hidden. | Hidden; the selection is kept in memory. | Today's "No open issues". |
| Loading | Hidden. | Hidden. | Today's loading state. |
| Error with a kept scan | Shown, from the kept data. | Works on the kept data. | Filtered. |
| Error with no data | Hidden. | Hidden. | Today's no-data state. |
| Partial: one repo, labels present | Shown, labels only (no divider, no repo group). | Shown. | Filtered. |
| Partial: 2+ repos, no labels | Shown, repo chips only (today's look). | Hidden. | Today. |
| Partial: more than 300 open issues | Shown. | Counts cover the loaded issues. | `filteredFrom` line while filtered (§7.5). |
| Filtered to nothing | Shown. | Shown. | Filtered-empty state with Clear labels (§7.7). |
| Offline | Last data. | Last data. | Last data. |

## 10. Copy

Add to both `STRINGS` tables in `index.html`. The `isRepoFilter` key now labels `#isRepos`.

| Key | TR | EN | Notes |
|---|---|---|---|
| `filterLabels` | `Etiketler` | `Labels` | Row label and group name. |
| `labelsAll` | `Tümü` | `All` | Summary with no selection. |
| `labelsMore(n)` | `+${n}` | `+${n}` | The summary tail for 3+ labels. |
| `labelsHint` | `Bu etiketlerden herhangi birini taşıyan issue'ları göster` | `Show issues with any of these labels` | States any-of. |
| `labelsClear` | `Etiket filtresini temizle` | `Clear label filter` | aria-label and title of ×. |
| `labelGone` | `yüklü issue'larda yok` | `not on the loaded issues` | Title and `.sr` suffix of a stale option. |
| `shownOf(n, t)` | `${t} issue'dan ${n} tanesi gösteriliyor` | `${n} of ${t} shown` | `.sr` text of `#isCount` while filtered. |
| `statusShown(n, t)` | `${t} issue'dan ${n} tanesi gösteriliyor` | `${n} of ${t} issues shown` | `#isFilterStatus`. |
| `noMatchTitle` | `Eşleşen issue yok` | `No matching issues` | |
| `noMatch` | `Seçili etiketlerden birini taşıyan yüklü issue yok.` | `No loaded issue has any of the selected labels.` | |
| `noMatchRepo(r)` | `${r} içinde seçili etiketlerden birini taşıyan yüklü issue yok.` | `No loaded issue in ${r} has any of the selected labels.` | |
| `clearLabels` | `Etiketleri temizle` | `Clear labels` | Empty-state button. |
| `filteredFrom(l, t)` | `Filtre, ${t} açık issue'dan yüklenen ${l} tanesine uygulandı.` | `Filtered from the ${l} loaded of ${t} open issues.` | `.more` line while filtered with a cap. |

Numbers go through `num.format`. Label names are data and are never translated.

## 11. Acceptance criteria

The fixture is `demo.mjs` lines 100–110, `?lang=en` unless stated, 1633x930, light and dark.
Loaded issues: 11, `issueTotal` 11.

1. The `#isFilters` row shows `Labels`, a summary chip `All`, a divider, then the repo chips.
   - Opening it lists exactly, in order: `bug 4`, `enhancement 3`, `design 2`, `decision 1`,
     `documentation 1`, `security 1`.
   - Every option has `role="option"` and `aria-selected="false"`.
2. Ticking `bug` and `design`:
   - shows **5** issues (`mobile#80`, `infra#214`, `web#144`, `auth#40`, `web#146`; any-of);
   - `#isCount` reads `5 / 11` with an accessible name of "5 of 11 shown";
   - `#isNote` is unchanged.
   
   A unit test asserts any-of: the same selection under all-of would give 1, and it gives 5.
3. After closing:
   - the chip reads `bug, design`, has the class `on` and `aria-expanded="false"`;
   - `#isLabelClear` is visible;
   - activating it restores all 11 issues and the count `11`, hides the ×, and focuses the chip.
4. Repo `web` plus `bug`, `design` shows 2 (`web#144`, `web#146`), count `2 / 11`. Repo `web`
   plus `bug` alone shows 1. Repo `api` plus `bug` shows the filtered-empty state:
   - text "No loaded issue in api has any of the selected labels.";
   - `0 / 11`;
   - its Clear labels button keeps `api` pressed and shows 2 issues, `2 / 11`.
5. Keyboard only (§8 map):
   - Tab reaches the chip; ArrowDown opens it with `aria-expanded="true"`;
   - ArrowDown, Space toggles `aria-selected`;
   - Escape closes and focus is back on the chip;
   - Tab from the open list closes it.
   
   Run in light and dark.
6. The selection survives a poll: trigger `poll(true)` (or the Refresh button) with `bug` ticked;
   `bug` is still ticked and the list unchanged. A fixture refresh without any `design` issue,
   with `design` ticked:
   - `design` stays selected, last in the list, count `0`, class `gone`;
   - the summary still names it;
   - if it was the only selection, the filtered-empty state shows.
7. Height:
   - `.ledger.is .l-head` is 90.5px with the picker closed, with a selection and with the popup
     open, in EN and TR, light and dark (the same as `master`);
   - `.ledger.is` width equals `master`;
   - `test/browser.mjs`'s height checks pass unchanged;
   - `documentElement.scrollHeight === innerHeight` at 1633x930 and 1920x1080.
8. At 1633x930 with Agents showing, the popup opens upward, fully inside the viewport. With
   Agents hidden and enough room below, it opens downward.
9. Unit tests cover the filter function: any-of, AND with repo, stale labels, exact-string
   identity, issues without labels and count ordering with ties. One e2e path covers 2 → 3 → 5
   above. README's Issues line mentions the label filter.

## 12. Pull requests ledger

**Issues only**, as asked. The markup in §5.1 is written so `#prFilters` could take the same
`.lbl` group later without a height change. The PR head count keeps ignoring its repo filter;
see §16.

## 13. Accessibility acceptance criteria

- **Contrast**, measured against the stated background:

  | Pair | Light | Dark |
  |---|---|---|
  | Summary and option text (`--ink` on `--sheet`) | 15.5:1 | 13.4:1 |
  | Selected summary chip (`--sheet` on `--ink`) | 15.5:1 | 13.4:1 |
  | Label, hint, counts, `.l-of`, stale name (`--muted` on `--sheet`) | 6.0:1 | 6.2:1 |
  | Option text on the active/hover row (`--ink` on `--rule-soft`) | 12.0:1 | 11.3:1 |
  | Count on the active/hover row (`--muted` on `--rule-soft`) | 4.6:1 | 5.2:1 |
  | Check-box outline (`--muted` 1.5px) on `--sheet` | 6.0:1 | 6.2:1 |
  | Ticked box (`--ink` fill) on `--sheet` | 15.5:1 | 13.4:1 |
  | Focus ring on `--sheet` / on `--rule-soft` | 8.4 / 6.5:1 | 7.0 / 6.0:1 |

  The 1px `--rule` chip border (1.6:1 / 1.4:1) carries no state, as for the accepted chips.
- **Not colour alone:** selection is a filled box with a tick plus `aria-selected`. The active
  summary is an ink fill plus the named labels. A stale label has italic text, the count `0` and
  the `labelGone` text.
- **Screen readers:** the names are in §8. `#isFilterStatus` announces the result only after a
  user action. Option counts are part of the option name.
- **Focus:**
  - the order is in §8;
  - the ring on the active option is inset (`outline-offset: -2px`), so the list's scroll box
    never clips it;
  - repo chip rings stay inside `.l-repos` (4px padding).
- **Target size:**
  - the summary chip is 24.5px tall, × 24px, options 30px;
  - this passes WCAG 2.2 AA 2.5.8 (24px) but not the 44pt house bar; see §16.
- **Motion:** none added.
- **Zoom:** at 200% the popup's `max-width: calc(100vw - 24px)` and its max-height keep it
  inside the viewport.

## 14. Lines to update (for the lead; not edited by this spec)

- **`DESIGN.md` line 8 (Ledgers):** append "The Issues row starts with a Labels summary chip that
  opens a multi-select listbox (any-of, counts, the note-menu surface, flips up when short of room).
  While any Issues filter is on, its head count reads `shown / total`. Its summary stays
  unfiltered. The PR head count stays unfiltered."
- **`README.md` Issues line:** mention "filter by repository and by one or more labels (any of)".
- **`ledger-filters-and-height.md` §7.1** (markup), **§7.2** ("Head count and summary: do not
  follow the filter" and "Empty filtered result: cannot happen") and **§13** (focus order): add
  "For Issues, superseded by `issue-label-filter.md` §5, §7.5, §7.7 and §8."

## 15. Platform notes

Web only, on evergreen desktop browsers (`:has()` and `contain: inline-size` are already
available).

## 16. Open questions

- **PR head count:** should the PR head also read `shown / total` under its repo filter, for
  symmetry with Issues? Decides: ux-designer after a week of use; it is a one-line follow-up.
- **Label case folding:** should `Bug` and `bug` from different repos merge into one entry? This
  spec keeps them apart (exact strings). Decides: ux-designer if the owner's real label set shows
  duplicates.
- **Repo-scoped counts:** label counts ignore the repo filter (§7.1), so a ticked label can give
  0 results inside a repo. Decides: ux-designer after use.
- **44pt targets:** the row controls stay at 24–25px, the house bar gap already named in
  ledger-filters-and-height §16. Decides: ux-designer.
