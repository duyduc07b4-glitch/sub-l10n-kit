#!/usr/bin/env node
// sub-l10n-kit — offline subtitle localization table manager.
// extract: subtitle -> translation table (CSV/JSON) with empty targets
// merge:   filled table + original subtitle -> translated subtitle
// check:   quality gate over a translation table (CI-friendly, exit 1)
// stats:   cue/word counts and completion of a translation table
// It never translates anything itself and never touches the network.

import { readFileSync, writeFileSync } from "node:fs";
import {
  detectFormat,
  parseSubtitles,
  serializeSubtitles,
} from "./subtitle.js";
import { parseTable, serializeTable, tableFormatFromName } from "./table.js";
import { checkTable, computeStats, extractRows, mergeCues } from "./l10n.js";

const HELP = `sub-l10n-kit — subtitle localization tables (extract / merge / check / stats)

Usage:
  sub-l10n-kit extract <input.srt|input.vtt> [--format csv|json] [-o table.csv]
  sub-l10n-kit merge <original.srt|vtt> <table.csv|json> [-o out.srt] [--format srt|vtt]
  sub-l10n-kit check <table.csv|json> [--max-ratio 1.8] [--json]
  sub-l10n-kit stats <table.csv|json> [--json]

extract  Write a translation table: n, start, end, source, translation (empty).
merge    Join a filled table back onto the original subtitle. Timings come
         from the original file. Fails (exit 1, nothing written) if any cue
         is missing a translation or the table names an unknown cue.
check    Report per-cue problems: EMPTY translation, LONG translation
         (over --max-ratio times the source length, default 1.8), MARKUP
         (broken tags / raw timecodes), ORDER (sequence broken). Exit 1
         when any problem is found.
stats    Cue count, translated count, completion %, word counts.

Without -o, extract/merge write to stdout. Table format is chosen from
the -o / table file extension (.json = JSON, anything else = CSV).
`;

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-o" || a === "--out") flags.out = argv[++i];
    else if (a === "--format") flags.format = argv[++i];
    else if (a === "--max-ratio") flags.maxRatio = Number(argv[++i]);
    else if (a === "--json") flags.json = true;
    else if (a === "--help" || a === "-h") flags.help = true;
    else positional.push(a);
  }
  return { positional, flags };
}

function readInput(path) {
  try {
    return readFileSync(path, "utf8");
  } catch (err) {
    throw new Error(`Cannot read ${path}: ${err.message}`);
  }
}

function writeOutput(flags, content) {
  if (flags.out) writeFileSync(flags.out, content, "utf8");
  else process.stdout.write(content);
}

function cmdExtract(positional, flags) {
  const [input] = positional;
  if (!input) throw new Error("extract needs an input subtitle file");
  const content = readInput(input);
  const format = detectFormat(content, input);
  const cues = parseSubtitles(content, format);
  const rows = extractRows(cues, format);
  const tableFormat = flags.format || tableFormatFromName(flags.out || "");
  writeOutput(flags, serializeTable(rows, tableFormat));
  console.error(`extract: ${rows.length} cues from ${input} (${format})`);
}

function cmdMerge(positional, flags) {
  const [original, table] = positional;
  if (!original || !table) {
    throw new Error("merge needs <original subtitle> and <translation table>");
  }
  const content = readInput(original);
  const format = detectFormat(content, original);
  const cues = parseSubtitles(content, format);
  const rows = parseTable(readInput(table), tableFormatFromName(table));
  const result = mergeCues(cues, rows);
  if (!result.cues) {
    if (result.missing.length > 0) {
      console.error(
        `merge: missing translation for cue(s): ${result.missing.join(", ")}`,
      );
    }
    if (result.unknown.length > 0) {
      console.error(
        `merge: table has cue number(s) not in the original: ${result.unknown.join(", ")}`,
      );
    }
    process.exitCode = 1;
    return;
  }
  const outFormat = flags.format || format;
  writeOutput(flags, serializeSubtitles(result.cues, outFormat));
  console.error(`merge: wrote ${result.cues.length} cues (${outFormat})`);
}

function cmdCheck(positional, flags) {
  const [table] = positional;
  if (!table) throw new Error("check needs a translation table file");
  const rows = parseTable(readInput(table), tableFormatFromName(table));
  const problems = checkTable(rows, { maxRatio: flags.maxRatio });
  if (flags.json) {
    console.log(JSON.stringify({ ok: problems.length === 0, problems }, null, 2));
  } else if (problems.length === 0) {
    console.log(`check: OK — ${rows.length} cues, no problems`);
  } else {
    for (const p of problems) console.log(`cue ${p.n}: [${p.code}] ${p.message}`);
    console.log(`check: ${problems.length} problem(s) in ${rows.length} cues`);
  }
  if (problems.length > 0) process.exitCode = 1;
}

function cmdStats(positional, flags) {
  const [table] = positional;
  if (!table) throw new Error("stats needs a translation table file");
  const rows = parseTable(readInput(table), tableFormatFromName(table));
  const s = computeStats(rows);
  if (flags.json) {
    console.log(JSON.stringify(s, null, 2));
  } else {
    console.log(`cues:          ${s.cues}`);
    console.log(`translated:    ${s.translated}`);
    console.log(`untranslated:  ${s.untranslated}`);
    console.log(`completion:    ${s.completion}%`);
    console.log(`source words:  ${s.sourceWords}`);
    console.log(`target words:  ${s.translationWords}`);
  }
}

function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const [command, ...rest] = positional;
  if (!command || flags.help) {
    console.log(HELP);
    return;
  }
  try {
    if (command === "extract") cmdExtract(rest, flags);
    else if (command === "merge") cmdMerge(rest, flags);
    else if (command === "check") cmdCheck(rest, flags);
    else if (command === "stats") cmdStats(rest, flags);
    else {
      console.error(`Unknown command: ${command}\n`);
      console.error(HELP);
      process.exitCode = 2;
    }
  } catch (err) {
    console.error(`error: ${err.message}`);
    process.exitCode = 2;
  }
}

main();
