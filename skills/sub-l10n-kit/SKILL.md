---
name: sub-l10n-kit
description: Manage the frame around subtitle localization work — extract dialogue from an SRT or WebVTT file into a CSV or JSON translation table, check a filled table for empty, over-long, markup-broken or out-of-order entries, merge the table back onto the original timings, and report completion stats. Use when a human translator or another tool fills the table and the extraction, checking and merging must stay exact, offline and scriptable. Never use it to translate text, since it performs no machine translation and never calls a network API.
---

# sub-l10n-kit

`sub-l10n-kit` handles the frame around subtitle
translation — extracting dialogue into a table,
merging a filled table back into a timed subtitle
file, checking the result, and reporting progress. It
does **not** translate anything itself and never calls
a network API: a human translator or another tool
fills the table. Timings, cue order and WebVTT cue
settings always come from the original file — the
table only supplies text, so editing a timecode cell
in the table can never corrupt the output.

Requires Node.js ≥ 18. Zero dependencies, fully
offline. Not on npm — run it in place from a clone of
the repository (use the `node src/cli.js` form below).

Works with SRT and WebVTT.

## When to use

- Starting a localization job: `extract` the source
  subtitles into a table a translator can fill in any
  spreadsheet or text editor.
- Gating a filled table in CI with `check` before it
  is merged or shipped.
- Merging a verified table back onto the original
  timings with `merge` — it refuses, writing nothing,
  if any cue is missing a translation or the table
  names a cue that does not exist.
- Tracking progress at any point with `stats` — cue
  counts, completion percentage, word counts.

## When NOT to use

- Translating — there is deliberately no machine
  translation; something else fills the
  `translation` column.
- Styling work — WebVTT `STYLE`/`REGION` blocks and
  SRT formatting beyond cue text are not preserved
  (cue identifiers and per-cue WebVTT settings are).
- Judging translation quality — `check` is a shallow
  mechanical gate (emptiness, length ratio, broken
  markup, numbering), not a review.

## Commands

Run from the repository clone:

```bash
node src/cli.js extract movie.en.srt -o movie.csv        # table with an empty translation column
node src/cli.js check movie.csv                          # quality gate; exit 1 on any problem
node src/cli.js stats movie.csv                          # progress and word counts
node src/cli.js merge movie.en.srt movie.csv -o movie.vi.srt
node src/cli.js --help
```

Without `-o`, `extract` and `merge` write to stdout.
The table format follows the `-o` or table file
extension (`.json` for JSON, anything else for CSV)
unless `--format` is given; merge output format
defaults to the original file's format.

The translation table has five columns in CSV or
JSON: `n` (cue number, matching the original), `start`
and `end` (timecodes, reference only — merge ignores
them), `source`, and `translation` — the only column
you fill in. CSV follows the usual quoting rules, and
multi-line cues keep their line breaks in both
formats.

`check` reports one line per problem and exits 1 when
any is found:

| Code | Meaning |
| --- | --- |
| `EMPTY` | translation cell is empty |
| `LONG` | translation longer than `--max-ratio` × the source length in characters (default ratio 1.8) |
| `MARKUP` | broken tag (`<` without `>` or a stray `>`), a raw timecode, or a `-->` arrow in the translation |
| `ORDER` | cue numbers are not the unbroken sequence 1, 2, 3, … (gap or duplicate) |

`check` and `stats` both accept `--json` for
machine-readable output.

Exit codes, verified below: `0` success, or a `check`
with no problems; `1` `check` found problems, or
`merge` refused (missing translations or unknown cue
numbers — the exact cue numbers are printed and
nothing is written); `2` an unreadable input file.

## Verified behavior (smoke-tested 30/11/2026, fictional data)

- `extract` on a fictional 3-cue SRT wrote a CSV with
  the five documented columns and an empty
  `translation` column, exit 0; extracting to a
  `.json` target produced the same rows as JSON.
- After the table was filled with fictional
  translations, `check` printed `check: OK — 3 cues,
  no problems` and exited 0, and `stats` reported
  3 cues, 100% completion, 15 source words and 21
  target words (`--json` printed the same figures as
  an object).
- `merge` wrote the translated SRT with the original
  timecodes untouched — only the cue text changed —
  and exited 0.
- A table with an empty translation, an over-long
  translation containing an unclosed `<` tag, and a
  duplicated cue number made `check` print all five
  problems — `EMPTY`, `ORDER` (twice), `LONG` (ratio
  5.10 > 1.8) and `MARKUP` — and exit 1.
- `merge` with that table exited 1, printed
  `missing translation for cue(s): 1, 2`, and wrote
  no output file at all.
- A nonexistent input file exited 2 with a one-line
  error.
- Library calls verified: `parseSubtitles` parsed the
  SRT, `extractRows` produced the table rows,
  `checkTable` on the filled table returned an empty
  problem list, `computeStats` matched the CLI
  figures, `mergeCues` returned `{ cues, missing: [],
  unknown: [] }` with the merged cue carrying the
  translation and the original start/end, and
  `csvToRows`/`rowsToCsv` round-tripped the table.

## Library use

```js
import { parseSubtitles, serializeSubtitles } from './src/subtitle.js';
import { extractRows, mergeCues, checkTable, computeStats } from './src/l10n.js';
import { csvToRows, rowsToCsv } from './src/table.js';

const cues = parseSubtitles(srtText, 'srt');
const rows = extractRows(cues, 'srt');            // fill rows[i].translation
rows[i].translation = '...';
const problems = checkTable(rows);                // [] means the table passes
const { cues: merged, missing, unknown } = mergeCues(cues, rows);
const out = serializeSubtitles(merged, 'srt');
```

Note: `mergeCues` returns `{ cues, missing, unknown }`
— on any missing translation or unknown cue number
`cues` is `null` and the two lists name the offending
cue numbers; it never returns a partial merge.

## Limitations

Honest list (from the README, confirmed in testing):

- **No machine translation.** The kit manages tables;
  the translating is done by whoever or whatever fills
  the `translation` column.
- **The length check is a heuristic.** A translation
  longer than 1.8× the source is flagged, not
  condemned — some language pairs legitimately expand.
  Tune it with `--max-ratio`.
- **Markup checking is shallow.** It catches
  unclosed/stray angle brackets and pasted timecodes,
  but does not validate that tags are meaningful or
  properly nested.
- Word counts split on whitespace, which suits
  space-separated languages; counts for Japanese or
  Chinese text are rough character-group estimates,
  not linguistic word counts.
- Styling blocks (WebVTT `STYLE`/`REGION`) and SRT
  formatting beyond cue text are not preserved; cue
  identifiers and per-cue WebVTT settings are.
