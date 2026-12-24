// Driving-test booking rules, shared by request validation, booking and the
// free-slot listing so they can never disagree.
const { localIsoDate } = require('./utils/dates');

const FIRST_SLOT_HOUR = 9;   // first test starts 09:00
const LAST_SLOT_HOUR = 16;   // last test starts 16:00 (tests run until 17:00)
const SLOT_CAPACITY = 1;     // tests per slot (one examiner)
const BOOKING_WINDOW = { minDaysAhead: 1, maxMonthsAhead: 3 }; // tomorrow .. 3 months out

const pad = (n) => String(n).padStart(2, '0');

/* Slot start times: ['09:00', '10:00', ..., '16:00'] */
const SLOT_TIMES = Array.from(
    { length: LAST_SLOT_HOUR - FIRST_SLOT_HOUR + 1 },
    (_, i) => `${pad(FIRST_SLOT_HOUR + i)}:00`
);

const firstBookableDate = () => localIsoDate({ days: BOOKING_WINDOW.minDaysAhead });
const lastBookableDate = () => localIsoDate({ months: BOOKING_WINDOW.maxMonthsAhead });

/* Every bookable date, as 'YYYY-MM-DD' strings in order */
const bookableDates = () => {
    const last = lastBookableDate();
    const dates = [];
    for (let d = BOOKING_WINDOW.minDaysAhead; ; d++) {
        const date = localIsoDate({ days: d });
        if (date > last) return dates;
        dates.push(date);
    }
};

module.exports = {
    SLOT_TIMES,
    SLOT_CAPACITY,
    firstBookableDate,
    lastBookableDate,
    bookableDates,
};
