// Core localization-table logic: extract, merge, check, stats.
// No translation happens here — this kit manages the frame around
// translation work done by a human or another tool.

import { msToTimecode } from "./subtitle.js";

export function extractRows(cues, format) {
  return cues.map((cue) => ({
    n: cue.n,
    start: msToTimecode(cue.start, format),
    end: msToTimecode(cue.end, format),
    source: cue.text,
    translation: "",
  }));
}

// Join a filled table back onto the original cues. Timings and cue
// metadata always come from the originals; the table only supplies
// text. Returns { cues } or { missing: [n...], unknown: [n...] }.
export function mergeCues(cues, rows) {
  const byNumber = new Map();
  for (const row of rows) byNumber.set(row.n, row);
  const known = new Set(cues.map((c) => c.n));
  const unknown = rows.filter((r) => !known.has(r.n)).map((r) => r.n);
  const missing = [];
  const merged = cues.map((cue) => {
    const row = byNumber.get(cue.n);
    const text = row ? String(row.translation ?? "") : "";
    if (text.trim() === "") {
      missing.push(cue.n);
      return null;
    }
    return { ...cue, text };
  });
  if (missing.length > 0 || unknown.length > 0) {
    return { cues: null, missing, unknown };
  }
  return { cues: merged, missing, unknown };
}

const TIMECODE_IN_TEXT = /\d{1,2}:\d{2}:\d{2}[.,]\d{3}\s*-->/;

function markupProblem(text) {
  if (text.includes("-->")) return "contains a cue timing arrow (-->)";
  if (TIMECODE_IN_TEXT.test(text)) return "contains a raw timecode";
  let depth = 0;
  for (const ch of text) {
    if (ch === "<") depth++;
    if (ch === ">") {
      depth--;
      if (depth < 0) return "has a stray '>' without a matching '<'";
    }
  }
  if (depth > 0) return "has an unclosed '<' tag";
  return null;
}

function charLen(s) {
  return [...String(s)].length;
}

// Quality gate over a translation table. Returns a list of
// { n, code, message } problems; empty list means the table passes.
export function checkTable(rows, options = {}) {
  const maxRatio = options.maxRatio ?? 1.8;
  const problems = [];
  const seen = new Set();
  rows.forEach((row, i) => {
    const expected = i + 1;
    if (row.n !== expected) {
      problems.push({
        n: row.n,
        code: "ORDER",
        message: `row ${i + 1} has n=${row.n}, expected ${expected} (sequence broken)`,
      });
    }
    if (seen.has(row.n)) {
      problems.push({ n: row.n, code: "ORDER", message: `duplicate cue number ${row.n}` });
    }
    seen.add(row.n);

    const translation = String(row.translation ?? "");
    if (translation.trim() === "") {
      problems.push({ n: row.n, code: "EMPTY", message: "translation is empty" });
      return;
    }
    const sourceLen = charLen(row.source ?? "");
    const transLen = charLen(translation);
    if (sourceLen > 0 && transLen / sourceLen > maxRatio) {
      problems.push({
        n: row.n,
        code: "LONG",
        message:
          `translation is ${transLen} chars vs ${sourceLen} source chars ` +
          `(ratio ${(transLen / sourceLen).toFixed(2)} > ${maxRatio})`,
      });
    }
    const markup = markupProblem(translation);
    if (markup) {
      problems.push({ n: row.n, code: "MARKUP", message: `translation ${markup}` });
    }
  });
  return problems;
}

function wordCount(text) {
  const t = String(text ?? "").trim();
  if (t === "") return 0;
  return t.split(/\s+/).length;
}

export function computeStats(rows) {
  let translated = 0;
  let sourceWords = 0;
  let translationWords = 0;
  for (const row of rows) {
    sourceWords += wordCount(row.source);
    if (String(row.translation ?? "").trim() !== "") {
      translated++;
      translationWords += wordCount(row.translation);
    }
  }
  const total = rows.length;
  return {
    cues: total,
    translated,
    untranslated: total - translated,
    completion: total === 0 ? 0 : Math.round((translated / total) * 1000) / 10,
    sourceWords,
    translationWords,
  };
}
