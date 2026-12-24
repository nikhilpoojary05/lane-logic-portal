const pad = (n) => String(n).padStart(2, '0');

const isRealDate = (y, m, d) => {
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};

/* 'DD/MM/YYYY' -> 'YYYY-MM-DD', or null if it isn't a real calendar date */
const dmyToIso = (value) => {
    const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(value || '').trim());
    if (!match) return null;
    const [d, m, y] = match.slice(1).map(Number);
    return isRealDate(y, m, d) ? `${y}-${pad(m)}-${pad(d)}` : null;
};

/* true for a real 'YYYY-MM-DD' date */
const isIsoDate = (value) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    return Boolean(match) && isRealDate(...match.slice(1).map(Number));
};

/* Server-local calendar date as 'YYYY-MM-DD', offset by whole days/months */
const localIsoDate = ({ days = 0, months = 0 } = {}) => {
    const d = new Date();
    d.setMonth(d.getMonth() + months);
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* 'YYYY-MM-DD' -> '19 Oct 2026', for messages and emails */
const formatDate = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return `${d} ${MONTHS[m - 1]} ${y}`;
};

/* 'HH:MM' -> '9:00 AM' */
const formatTime = (hhmm) => {
    const [h, min] = hhmm.split(':').map(Number);
    return `${((h + 11) % 12) + 1}:${pad(min)} ${h < 12 ? 'AM' : 'PM'}`;
};

module.exports = { dmyToIso, isIsoDate, localIsoDate, formatDate, formatTime };
