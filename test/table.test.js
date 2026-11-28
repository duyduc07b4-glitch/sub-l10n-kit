import { test } from "node:test";
import assert from "node:assert/strict";
import {
  csvToRows,
  jsonToRows,
  parseTable,
  rowsToCsv,
  rowsToJson,
  serializeTable,
} from "../src/table.js";

const ROWS = [
  { n: 1, start: "00:00:01,000", end: "00:00:03,500", source: "Hello, world.", translation: "Xin chào, thế giới." },
  { n: 2, start: "00:00:04,000", end: "00:00:06,250", source: 'She said "go"\nand left.', translation: "Cô ấy nói \"đi\"\nrồi rời đi." },
  { n: 3, start: "00:00:07,000", end: "00:00:09,000", source: "こんにちは、世界。", translation: "" },
];

test("CSV round trip: commas, quotes, embedded newlines survive", () => {
  const csv = rowsToCsv(ROWS);
  assert.match(csv, /^n,start,end,source,translation\n/);
  assert.deepEqual(csvToRows(csv), ROWS);
});

test("JSON round trip", () => {
  assert.deepEqual(jsonToRows(rowsToJson(ROWS)), ROWS);
});

test("parseTable/serializeTable dispatch on format", () => {
  assert.deepEqual(parseTable(rowsToCsv(ROWS), "csv"), ROWS);
  assert.deepEqual(parseTable(rowsToJson(ROWS), "json"), ROWS);
  assert.equal(serializeTable(ROWS, "csv"), rowsToCsv(ROWS));
  assert.equal(serializeTable(ROWS, "json"), rowsToJson(ROWS));
});

test("CSV with a missing column is rejected", () => {
  assert.throws(() => csvToRows("n,start,end,source\n1,a,b,c\n"), /missing column: translation/);
});

test("Vietnamese and Japanese text is not mangled by CSV", () => {
  const csv = rowsToCsv(ROWS);
  assert.ok(csv.includes("Xin chào, thế giới."));
  assert.ok(csv.includes("こんにちは、世界。"));
  assert.deepEqual(csvToRows(csv)[2].source, "こんにちは、世界。");
});
