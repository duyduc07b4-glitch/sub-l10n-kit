import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSubtitles, serializeSubtitles } from "../src/subtitle.js";
import { checkTable, computeStats, extractRows, mergeCues } from "../src/l10n.js";

const SRT = `1
00:00:01,000 --> 00:00:03,500
Hello, world.

2
00:00:04,000 --> 00:00:06,250
Goodbye for now.

3
00:00:07,000 --> 00:00:09,000
ありがとう。
`;

function filledRows() {
  const cues = parseSubtitles(SRT, "srt");
  const rows = extractRows(cues, "srt");
  rows[0].translation = "Xin chào, thế giới.";
  rows[1].translation = "Tạm biệt nhé.";
  rows[2].translation = "Cảm ơn.";
  return { cues, rows };
}

test("extract: one row per cue, empty translation, source timecodes", () => {
  const cues = parseSubtitles(SRT, "srt");
  const rows = extractRows(cues, "srt");
  assert.equal(rows.length, 3);
  assert.equal(rows[0].start, "00:00:01,000");
  assert.equal(rows[0].end, "00:00:03,500");
  assert.equal(rows[0].source, "Hello, world.");
  assert.equal(rows[0].translation, "");
});

test("round trip extract -> translate -> merge keeps every timing exactly", () => {
  const { cues, rows } = filledRows();
  const result = mergeCues(cues, rows);
  assert.ok(result.cues);
  assert.deepEqual(
    result.cues.map((c) => [c.start, c.end]),
    cues.map((c) => [c.start, c.end]),
  );
  const out = serializeSubtitles(result.cues, "srt");
  const back = parseSubtitles(out, "srt");
  assert.deepEqual(
    back.map((c) => [c.start, c.end, c.text]),
    [
      [1000, 3500, "Xin chào, thế giới."],
      [4000, 6250, "Tạm biệt nhé."],
      [7000, 9000, "Cảm ơn."],
    ],
  );
});

test("merge with a missing translation names the exact cue, writes nothing", () => {
  const { cues, rows } = filledRows();
  rows[1].translation = "   ";
  const result = mergeCues(cues, rows);
  assert.equal(result.cues, null);
  assert.deepEqual(result.missing, [2]);
});

test("merge rejects table rows that are not in the original", () => {
  const { cues, rows } = filledRows();
  rows.push({ n: 9, start: "", end: "", source: "x", translation: "y" });
  const result = mergeCues(cues, rows);
  assert.equal(result.cues, null);
  assert.deepEqual(result.unknown, [9]);
});

test("check: clean table passes", () => {
  const { rows } = filledRows();
  assert.deepEqual(checkTable(rows), []);
});

test("check: EMPTY caught per cue", () => {
  const { rows } = filledRows();
  rows[2].translation = "";
  const problems = checkTable(rows);
  assert.deepEqual(problems.map((p) => [p.n, p.code]), [[3, "EMPTY"]]);
});

test("check: LONG caught over the default ratio, configurable", () => {
  const rows = [
    { n: 1, start: "", end: "", source: "Hi.", translation: "This translation is far far longer than the tiny source line." },
  ];
  assert.equal(checkTable(rows)[0].code, "LONG");
  assert.deepEqual(checkTable(rows, { maxRatio: 99 }), []);
});

test("check: MARKUP catches unclosed tag, stray bracket, raw timecode", () => {
  const mk = (t) => [{ n: 1, start: "", end: "", source: "Hello there, this is a fairly long source line.", translation: t }];
  assert.equal(checkTable(mk("Hello <i there"))[0].code, "MARKUP");
  assert.equal(checkTable(mk("Hello > there"))[0].code, "MARKUP");
  assert.ok(checkTable(mk("At 00:00:01,000 --> 00:00:02,000 he said")).some((p) => p.code === "MARKUP"));
  assert.deepEqual(checkTable(mk("Hello <i>there</i>")), []);
});

test("check: ORDER catches gaps and duplicates", () => {
  const gap = [
    { n: 1, start: "", end: "", source: "a", translation: "a" },
    { n: 3, start: "", end: "", source: "b", translation: "b" },
  ];
  assert.ok(checkTable(gap).some((p) => p.code === "ORDER"));
  const dup = [
    { n: 1, start: "", end: "", source: "a", translation: "a" },
    { n: 1, start: "", end: "", source: "b", translation: "b" },
  ];
  assert.ok(checkTable(dup).filter((p) => p.code === "ORDER").length >= 1);
});

test("stats matches a hand count on a small table", () => {
  const rows = [
    { n: 1, start: "", end: "", source: "one two three", translation: "một hai" },
    { n: 2, start: "", end: "", source: "four", translation: "" },
    { n: 3, start: "", end: "", source: "five six", translation: "năm sáu bảy" },
  ];
  assert.deepEqual(computeStats(rows), {
    cues: 3,
    translated: 2,
    untranslated: 1,
    completion: 66.7,
    sourceWords: 6,
    translationWords: 5,
  });
});

test("stats on an empty table is all zeros", () => {
  assert.deepEqual(computeStats([]), {
    cues: 0, translated: 0, untranslated: 0, completion: 0, sourceWords: 0, translationWords: 0,
  });
});
