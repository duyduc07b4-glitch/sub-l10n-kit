// Translation table read/write: CSV or JSON.
// Row shape: { n, start, end, source, translation }
// start/end are timecode strings in the source file's own format,
// kept for human reference; merge re-reads timings from the original
// subtitle file, so an edited timecode cell can never corrupt output.

export const TABLE_COLUMNS = ["n", "start", "end", "source", "translation"];

function csvEscape(value) {
  const s = String(value ?? "");
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function rowsToCsv(rows) {
  const lines = [TABLE_COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(TABLE_COLUMNS.map((c) => csvEscape(row[c])).join(","));
  }
  return lines.join("\n") + "\n";
}

export function parseCsv(content) {
  const text = String(content).replace(/^﻿/, "");
  const records = [];
  let field = "";
  let record = [];
  let inQuotes = false;
  let i = 0;
  const pushField = () => {
    record.push(field);
    field = "";
  };
  const pushRecord = () => {
    pushField();
    records.push(record);
    record = [];
  };
  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      i++;
      continue;
    }
    if (ch === ",") {
      pushField();
      i++;
      continue;
    }
    if (ch === "\n") {
      pushRecord();
      i++;
      continue;
    }
    if (ch === "\r") {
      i++;
      continue;
    }
    field += ch;
    i++;
  }
  if (field !== "" || record.length > 0) pushRecord();
  return records.filter((r) => !(r.length === 1 && r[0] === ""));
}

export function csvToRows(content) {
  const records = parseCsv(content);
  if (records.length === 0) return [];
  const header = records[0].map((h) => h.trim());
  const idx = {};
  for (const col of TABLE_COLUMNS) {
    const at = header.indexOf(col);
    if (at === -1) throw new Error(`Translation table is missing column: ${col}`);
    idx[col] = at;
  }
  return records.slice(1).map((rec) => ({
    n: Number(rec[idx.n]),
    start: rec[idx.start] ?? "",
    end: rec[idx.end] ?? "",
    source: rec[idx.source] ?? "",
    translation: rec[idx.translation] ?? "",
  }));
}

export function rowsToJson(rows) {
  return JSON.stringify(rows, null, 2) + "\n";
}

export function jsonToRows(content) {
  const data = JSON.parse(content);
  if (!Array.isArray(data)) throw new Error("JSON translation table must be an array");
  return data.map((r) => ({
    n: Number(r.n),
    start: r.start ?? "",
    end: r.end ?? "",
    source: r.source ?? "",
    translation: r.translation ?? "",
  }));
}

export function tableFormatFromName(filename = "") {
  if (/\.json$/i.test(filename)) return "json";
  return "csv";
}

export function parseTable(content, format) {
  return format === "json" ? jsonToRows(content) : csvToRows(content);
}

export function serializeTable(rows, format) {
  return format === "json" ? rowsToJson(rows) : rowsToCsv(rows);
}
