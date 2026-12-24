const { toCsv, cell } = require('../utils/csv');

describe('cell()', () => {
    test('plain values are left alone', () => {
        expect(cell('Puttur')).toBe('Puttur');
        expect(cell(42)).toBe('42');
        expect(cell(null)).toBe('');
        expect(cell(undefined)).toBe('');
    });

    test('commas, quotes and line breaks are quoted per RFC 4180', () => {
        expect(cell('Doe, John')).toBe('"Doe, John"');
        expect(cell('the "fast" one')).toBe('"the ""fast"" one"');
        expect(cell('line one\nline two')).toBe('"line one\nline two"');
    });

    test('values a spreadsheet would run as formulas are neutralised', () => {
        expect(cell('=HYPERLINK("http://x","click")')).toBe('"\'=HYPERLINK(""http://x"",""click"")"');
        expect(cell('+91 98765')).toBe("'+91 98765");
        expect(cell('-1')).toBe("'-1");
        expect(cell('@SUM(A1)')).toBe("'@SUM(A1)");
    });
});

test('toCsv() writes a BOM, a header row and CRLF-terminated rows', () => {
    const csv = toCsv(
        [{ key: 'name', header: 'Name' }, { key: 'score', header: 'Score' }],
        [{ name: 'Lena', score: 85 }, { name: 'Doe, John', score: null }]
    );
    expect(csv).toBe('﻿Name,Score\r\nLena,85\r\n"Doe, John",\r\n');
});
