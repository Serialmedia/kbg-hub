// Dates and open times. Plain functions, used by the portal's pages and by its server, so both always agree.

const clocks = {};
const clock = (zone) => (clocks[zone] ||= new Intl.DateTimeFormat('en-US', {
  timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
}));

/** What a clock on the wall in that time zone shows at a moment (in milliseconds). */
export function wall(at, zone) {
  const w = {};
  for (const { type, value } of clock(zone).formatToParts(at)) w[type] = Number(value);
  return { year: w.year, month: w.month, day: w.day, minutes: w.hour * 60 + w.minute };
}

/** The moment a clock in that time zone shows this date and time, or null when the clocks jump over it in spring. */
export function moment(year, month, day, minutes, zone) {
  const asked = Date.UTC(year, month - 1, day, 0, minutes);
  const shown = (at) => { const w = wall(at, zone); return Date.UTC(w.year, w.month - 1, w.day, 0, w.minutes); };
  let at = asked;
  for (let i = 0; i < 2; i++) at += asked - shown(at);     // twice: the first guess can land across a clock change
  return shown(at) === asked ? at : null;
}

/** The date in that time zone as 2027-01-05, to group things by day. */
export function dayKey(at, zone) {
  const w = wall(at, zone);
  return `${w.year}-${String(w.month).padStart(2, '0')}-${String(w.day).padStart(2, '0')}`;
}

/**
 * The start times a client can pick, as moments.
 *   hours    seven entries, Sunday first: [from, to] in minutes after midnight, or null for a day off
 *   length   minutes in a meeting
 *   notice   hours a booking has to be ahead
 *   zone     the advisor's time zone, which the hours are in
 *   busy     [start, end] moments that are taken
 */
export function openTimes({ hours, length, notice, zone, busy = [], days = 21, now = Date.now() }) {
  const today = wall(now, zone);
  const earliest = now + notice * 3600e3;
  const step = length <= 15 ? 15 : 30;
  const times = [];
  for (let i = 0; i <= days; i++) {
    const date = new Date(Date.UTC(today.year, today.month - 1, today.day + i));
    const open = hours[date.getUTCDay()];
    if (!open) continue;
    for (let minutes = open[0]; minutes + length <= open[1]; minutes += step) {
      const start = moment(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), minutes, zone);
      if (start === null || start < earliest) continue;
      const end = start + length * 60e3;
      if (!busy.some(([from, to]) => start < to && end > from)) times.push(start);
    }
  }
  return times;
}
