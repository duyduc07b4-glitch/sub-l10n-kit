import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "cli.js");

const SRT = `1
00:00:01,000 --> 00:00:03,500
Hello, world.

2
00:00:04,000 --> 00:00:06,250
Goodbye for now.
`;

function run(args) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });
}

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "sub-l10n-kit-"));
  const srt = join(dir, "movie.en.srt");
  writeFileSync(srt, SRT, "utf8");
  return { dir, srt };
}

test("CLI round trip: extract -> fill -> check -> merge -> stats", () => {
  const { dir, srt } = setup();
  const table = join(dir, "movie.vi.csv");

  const ex = run(["extract", srt, "-o", table]);
  assert.equal(ex.status, 0, ex.stderr);
  const csv = readFileSync(table, "utf8");
  assert.match(csv, /^n,start,end,source,translation/);
  assert.match(csv, /"Hello, world\.",\s*$/m);

  // A translator fills the translation column.
  const filled = csv
    .replace('"Hello, world.",', '"Hello, world.","Xin chào thế giới."')
    .replace("Goodbye for now.,", 'Goodbye for now.,"Tạm biệt nhé."');
  writeFileSync(table, filled, "utf8");

  const chk = run(["check", table]);
  assert.equal(chk.status, 0, chk.stdout + chk.stderr);
  assert.match(chk.stdout, /OK/);

  const out = join(dir, "movie.vi.srt");
  const mg = run(["merge", srt, table, "-o", out]);
  assert.equal(mg.status, 0, mg.stderr);
  const merged = readFileSync(out, "utf8");
  assert.match(merged, /00:00:01,000 --> 00:00:03,500\nXin chào thế giới\./);
  assert.match(merged, /00:00:04,000 --> 00:00:06,250\nTạm biệt nhé\./);

  const st = run(["stats", table, "--json"]);
  assert.equal(st.status, 0);
  const stats = JSON.parse(st.stdout);
  assert.equal(stats.cues, 2);
  assert.equal(stats.completion, 100);
});

test("CLI check exits 1 and names the empty cue", () => {
  const { dir, srt } = setup();
  const table = join(dir, "t.csv");
  run(["extract", srt, "-o", table]);
  const chk = run(["check", table]);
  assert.equal(chk.status, 1);
  assert.match(chk.stdout, /cue 1: \[EMPTY\]/);
  assert.match(chk.stdout, /cue 2: \[EMPTY\]/);
});

test("CLI merge refuses a half-filled table and writes no output", () => {
  const { dir, srt } = setup();
  const table = join(dir, "t.csv");
  const out = join(dir, "out.srt");
  run(["extract", srt, "-o", table]);
  const mg = run(["merge", srt, table, "-o", out]);
  assert.equal(mg.status, 1);
  assert.match(mg.stderr, /missing translation for cue\(s\): 1, 2/);
  assert.throws(() => readFileSync(out, "utf8"), /ENOENT/);
});

test("CLI extract to JSON table works", () => {
  const { dir, srt } = setup();
  const table = join(dir, "t.json");
  const ex = run(["extract", srt, "-o", table]);
  assert.equal(ex.status, 0, ex.stderr);
  const rows = JSON.parse(readFileSync(table, "utf8"));
  assert.equal(rows.length, 2);
  assert.equal(rows[0].source, "Hello, world.");
  assert.equal(rows[0].translation, "");
});

test("CLI usage errors exit 2", () => {
  assert.equal(run(["bogus"]).status, 2);
  assert.equal(run(["extract", "/nonexistent/file.srt"]).status, 2);
});
