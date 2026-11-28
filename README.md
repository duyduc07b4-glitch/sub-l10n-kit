# sub-l10n-kit

A dependency-free, fully offline toolkit for managing subtitle localization
work. It handles the frame around translation — extracting dialogue into a
table, merging a filled table back into a timed subtitle file, checking the
result, and reporting progress. It does **not** translate anything itself and
never calls a network API: a human translator or another tool fills the table.

Works with SRT and WebVTT. Node.js ≥ 18, zero dependencies.

## Install

```sh
git clone https://github.com/duyduc07b4-glitch/sub-l10n-kit.git
cd sub-l10n-kit
node src/cli.js --help
# or link it as a command:
npm link
```

## Workflow

```sh
# 1. Extract dialogue from the source subtitle into a translation table
sub-l10n-kit extract movie.en.srt -o movie.csv

# 2. Fill the `translation` column in any spreadsheet editor or text editor
#    (or hand the table to a translator / another tool)

# 3. Verify the filled table before merging
sub-l10n-kit check movie.csv

# 4. Merge it back onto the original timings
sub-l10n-kit merge movie.en.srt movie.csv -o movie.vi.srt

# 5. Track progress at any point
sub-l10n-kit stats movie.csv
```

## Commands

### `extract <input.srt|input.vtt> [-o table.csv] [--format csv|json]`

Writes one table row per cue: cue number, start and end timecodes (in the
source file's own format), the source text, and an empty translation column.
Without `-o` the table goes to stdout. The table format follows the `-o`
extension (`.json` for JSON, anything else for CSV) unless `--format` is given.

### `merge <original> <table> [-o out] [--format srt|vtt]`

Joins a filled table back onto the original subtitle. Timings, cue order and
WebVTT cue settings always come from the original file — the table only
supplies text, so editing a timecode cell in the table can never corrupt the
output. Merge **fails with exit code 1 and writes nothing** if any cue is
missing a translation (the exact cue numbers are printed) or if the table
contains a cue number that does not exist in the original. Output format
defaults to the original file's format.

### `check <table> [--max-ratio 1.8] [--json]`

Quality gate over a translation table. Reports one line per problem and
exits 1 when any problem is found, so it can gate a CI pipeline:

| Code     | Meaning                                                        |
|----------|----------------------------------------------------------------|
| `EMPTY`  | translation cell is empty                                      |
| `LONG`   | translation longer than `--max-ratio` × the source length (in characters, default ratio 1.8) |
| `MARKUP` | translation contains a broken tag (`<` without `>` or a stray `>`), a raw timecode, or a `-->` arrow |
| `ORDER`  | cue numbers are not the unbroken sequence 1, 2, 3, … (gap or duplicate) |

### `stats <table> [--json]`

Prints cue count, translated/untranslated counts, completion percentage,
and word counts for source and target text.

## Translation table format

CSV (default) or JSON with the same five columns:

| Column        | Meaning                                             |
|---------------|-----------------------------------------------------|
| `n`           | cue number, matching the original subtitle          |
| `start`       | start timecode (reference only — merge ignores it)  |
| `end`         | end timecode (reference only — merge ignores it)    |
| `source`      | original dialogue                                   |
| `translation` | translated dialogue — the only column you fill in   |

CSV follows the usual quoting rules, so dialogue containing commas, quotes
or line breaks is safe. Multi-line cues keep their line breaks in both CSV
and JSON.

## Limitations (honest list)

- **No machine translation.** This kit manages tables; the translating is
  done by whoever or whatever fills the `translation` column.
- **The length check is a heuristic.** A translation longer than 1.8× the
  source is flagged, not condemned — some language pairs legitimately expand.
  Tune it with `--max-ratio`.
- **Markup checking is shallow.** It catches unclosed/stray angle brackets
  and pasted timecodes, but does not validate that tags are meaningful or
  properly nested.
- Word counts split on whitespace, which suits space-separated languages;
  counts for Japanese or Chinese text are rough character-group estimates,
  not linguistic word counts.
- Styling blocks (WebVTT `STYLE`/`REGION`) and SRT formatting beyond cue
  text are not preserved; cue identifiers and per-cue WebVTT settings are.

## Development

```sh
npm test   # node --test, no dependencies to install
```

## License

MIT © Nguyen Duy Duc
