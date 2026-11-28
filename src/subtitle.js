// Subtitle parsing and serialization for SRT and WebVTT.
// Zero dependencies. Cues are held as { n, id, start, end, settings, text }
// where start/end are milliseconds (numbers) so timings survive a
// round trip extract -> translate -> merge without drifting.

export function timecodeToMs(tc) {
  const m = String(tc).trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/);
  if (!m) throw new Error(`Invalid timecode: ${tc}`);
  const h = Number(m[1] || 0);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const ms = Number(m[4].padEnd(3, "0"));
  return ((h * 60 + min) * 60 + sec) * 1000 + ms;
}

export function msToTimecode(ms, format) {
  const total = Math.max(0, Math.round(ms));
  const h = Math.floor(total / 3600000);
  const min = Math.floor((total % 3600000) / 60000);
  const sec = Math.floor((total % 60000) / 1000);
  const mmm = total % 1000;
  const sep = format === "vtt" ? "." : ",";
  const p2 = (v) => String(v).padStart(2, "0");
  return `${p2(h)}:${p2(min)}:${p2(sec)}${sep}${String(mmm).padStart(3, "0")}`;
}

const TIMING_RE = /(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}|\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}|\d{1,2}:\d{2}[.,]\d{1,3})(.*)$/;

function splitBlocks(content) {
  return content
    .replace(/^﻿/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split(/\n{2,}/)
    .map((b) => b.replace(/^\n+|\n+$/g, ""))
    .filter((b) => b.trim() !== "");
}

export function detectFormat(content, filename = "") {
  if (/^\s*WEBVTT/.test(content)) return "vtt";
  if (/\.vtt$/i.test(filename)) return "vtt";
  return "srt";
}

export function parseSubtitles(content, format) {
  const fmt = format || detectFormat(content);
  const blocks = splitBlocks(content);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split("\n");
    if (fmt === "vtt") {
      if (/^WEBVTT/.test(lines[0])) {
        lines.shift();
        if (lines.length === 0) continue;
      }
      if (/^(NOTE|STYLE|REGION)/.test(lines[0])) continue;
    }
    const timingIdx = lines.findIndex((l) => TIMING_RE.test(l));
    if (timingIdx === -1) continue;
    const tm = lines[timingIdx].match(TIMING_RE);
    let id = null;
    let indexLine = null;
    for (let i = 0; i < timingIdx; i++) {
      if (/^\d+$/.test(lines[i].trim())) indexLine = lines[i].trim();
      else id = lines[i];
    }
    cues.push({
      n: cues.length + 1,
      id: fmt === "vtt" ? id : null,
      sourceIndex: indexLine,
      start: timecodeToMs(tm[1]),
      end: timecodeToMs(tm[2]),
      settings: fmt === "vtt" ? tm[3].trim() || null : null,
      text: lines.slice(timingIdx + 1).join("\n"),
    });
  }
  return cues;
}

export function serializeSubtitles(cues, format) {
  if (format === "vtt") {
    const parts = ["WEBVTT", ""];
    for (const cue of cues) {
      if (cue.id) parts.push(cue.id);
      const settings = cue.settings ? ` ${cue.settings}` : "";
      parts.push(
        `${msToTimecode(cue.start, "vtt")} --> ${msToTimecode(cue.end, "vtt")}${settings}`,
      );
      parts.push(cue.text, "");
    }
    return parts.join("\n");
  }
  const parts = [];
  cues.forEach((cue, i) => {
    parts.push(
      String(i + 1),
      `${msToTimecode(cue.start, "srt")} --> ${msToTimecode(cue.end, "srt")}`,
      cue.text,
      "",
    );
  });
  return parts.join("\n");
}
