// One page of a table, for GET ?page=0&pageSize=25&sort=name&dir=desc&q=text
const db = require('../db');

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

const wholeNumber = (value, fallback, min, max) => {
    const n = /^[0-9]{1,9}$/.test(value) ? Number(value) : fallback;
    return Math.min(max, Math.max(min, n));
};

/* `spec` is written by the route, never taken from the request:
     columns  SELECT list            from    table and joins
     key      unique column (the default order, and the tie-breaker so rows never repeat across pages)
     sort     { requestName: sqlColumn } that may be sorted by
     search   text columns that ?q= looks in
   Without ?page the whole table is returned as a plain array (used by exports and pickers). */
const list = async (query, { columns, from, key, sort, search }) => {
    if (query.page === undefined) {
        const [rows] = await db.promise().query(`SELECT ${columns} FROM ${from} ORDER BY ${key}`);
        return rows;
    }

    const pageSize = wholeNumber(query.pageSize, DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);
    const page = wholeNumber(query.page, 0, 0, 1e9);
    const q = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';
    const column = Object.hasOwn(sort, query.sort) ? sort[query.sort] : key;
    const direction = query.dir === 'desc' ? 'DESC' : 'ASC';

    // INSTR rather than LIKE, so % and _ in a search are ordinary characters
    const where = q ? `WHERE ${search.map((c) => `INSTR(${c}, ?) > 0`).join(' OR ')}` : '';
    const params = q ? search.map(() => q) : [];

    const [[rows], [[{ total }]]] = await Promise.all([
        db.promise().query(
            `SELECT ${columns} FROM ${from} ${where} ORDER BY ${column} ${direction}, ${key} LIMIT ? OFFSET ?`,
            [...params, pageSize, page * pageSize]
        ),
        db.promise().query(`SELECT COUNT(*) AS total FROM ${from} ${where}`, params),
    ]);
    return { rows, total: Number(total) };
};

module.exports = { list, MAX_PAGE_SIZE };
