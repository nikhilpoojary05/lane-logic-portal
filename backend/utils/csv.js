// Build CSV text that opens safely and correctly in Excel / Google Sheets.

// A cell starting with one of these is run as a formula by spreadsheet apps, so a
// user-entered name like "=HYPERLINK(...)" could act when an admin opens the export.
// Prefixing an apostrophe makes the app show it as plain text.
const FORMULA_START = /^[=+\-@\t\r]/;

const cell = (value) => {
    if (value === null || value === undefined) return '';
    let text = value instanceof Date ? value.toISOString() : String(value);
    if (FORMULA_START.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/* columns: [{ key, header }]; rows: objects. Starts with a UTF-8 byte-order mark so
   Excel reads non-English names correctly, and uses CRLF line ends per RFC 4180. */
const toCsv = (columns, rows) => {
    const lines = [columns.map((c) => cell(c.header)).join(',')];
    for (const row of rows) lines.push(columns.map((c) => cell(row[c.key])).join(','));
    return '﻿' + lines.join('\r\n') + '\r\n';
};

module.exports = { toCsv, cell };
