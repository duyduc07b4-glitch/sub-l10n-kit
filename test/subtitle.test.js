import { test } from "node:test";
import assert from "node:assert/strict";
import {
  detectFormat,
  msToTimecode,
  parseSubtitles,
  serializeSubtitles,
  timecodeToMs,
} from "../src/subtitle.js";

const SRT = `1
00:00:01,000 --> 00:00:03,500
Hello, world.

2
00:00:04,000 --> 00:00:06,250
Second line
with two rows.

3
01:02:03,004 --> 01:02:05,000
Last one.
`;

const VTT = `WEBVTT

intro
00:00:01.000 --> 00:00:03.500 align:start position:0%
Hello, world.

00:00:04.000 --> 00:00:06.250
Second cue.
`;

test("timecode conversions both ways", () => {
  assert.equal(timecodeToMs("00:00:01,000"), 1000);
  assert.equal(timecodeToMs("01:02:03.004"), 3723004);
  assert.equal(timecodeToMs("02:03,500"), 123500);
  assert.equal(msToTimecode(3723004, "srt"), "01:02:03,004");
  assert.equal(msToTimecode(3723004, "vtt"), "01:02:03.004");
  assert.throws(() => timecodeToMs("not a time"));
});

test("detectFormat: header wins, then extension, default srt", () => {
  assert.equal(detectFormat(VTT), "vtt");
  assert.equal(detectFormat(SRT, "x.vtt"), "vtt");
  assert.equal(detectFormat(SRT, "x.srt"), "srt");
});

test("parse SRT: cues, timings, multi-line text", () => {
  const cues = parseSubtitles(SRT, "srt");
  assert.equal(cues.length, 3);
  assert.deepEqual(
    cues.map((c) => [c.n, c.start, c.end]),
    [
      [1, 1000, 3500],
      [2, 4000, 6250],
      [3, 3723004, 3725000],
    ],
  );
  assert.equal(cues[1].text, "Second line\nwith two rows.");
});

test("parse WebVTT: skips header, keeps id and settings", () => {
  const cues = parseSubtitles(VTT, "vtt");
  assert.equal(cues.length, 2);
  assert.equal(cues[0].id, "intro");
  assert.equal(cues[0].settings, "align:start position:0%");
  assert.equal(cues[0].start, 1000);
  assert.equal(cues[1].id, null);
});

test("serialize SRT renumbers and uses comma timecodes", () => {
  const cues = parseSubtitles(SRT, "srt");
  const out = serializeSubtitles(cues, "srt");
  const again = parseSubtitles(out, "srt");
  assert.deepEqual(
    again.map((c) => [c.start, c.end, c.text]),
    cues.map((c) => [c.start, c.end, c.text]),
  );
  assert.match(out, /00:00:01,000 --> 00:00:03,500/);
});

test("serialize WebVTT round trip keeps timings and header", () => {
  const cues = parseSubtitles(VTT, "vtt");
  const out = serializeSubtitles(cues, "vtt");
  assert.match(out, /^WEBVTT/);
  const again = parseSubtitles(out, "vtt");
  assert.deepEqual(
    again.map((c) => [c.start, c.end, c.text]),
    cues.map((c) => [c.start, c.end, c.text]),
  );
});

test("BOM and CRLF input parse cleanly", () => {
  const messy = "﻿" + SRT.replace(/\n/g, "\r\n");
  const cues = parseSubtitles(messy, "srt");
  assert.equal(cues.length, 3);
  assert.equal(cues[0].text, "Hello, world.");
});
