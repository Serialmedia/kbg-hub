// How dates, sizes and names are written. Used by the pages and by the server's emails.
import { dayKey } from './time.js';

const made = {};
const write = (name, options) => (at, zone) =>
  (made[name + zone] ||= new Intl.DateTimeFormat('en-US', { ...options, timeZone: zone })).format(at).replace(/\u202f/g, ' ');

export const longDay = write('long', { weekday: 'long', month: 'long', day: 'numeric' });    // Tuesday, January 5
export const shortDay = write('short', { weekday: 'short', month: 'short', day: 'numeric' }); // Tue, Jan 5
export const weekday = write('weekday', { weekday: 'short' });                                // Tue
export const longWeekday = write('longweekday', { weekday: 'long' });                         // Tuesday
export const monthShort = write('month', { month: 'short' });                                 // Jan
export const dayNumber = write('day', { day: 'numeric' });                                    // 5
export const time = write('time', { hour: 'numeric', minute: '2-digit' });                    // 10:30 AM
const date = write('date', { month: 'short', day: 'numeric' });
const dateAndYear = write('dateyear', { month: 'short', day: 'numeric', year: 'numeric' });

/** today, yesterday, on Dec 12, or on Dec 12, 2025 */
export function onDay(at, zone, now = Date.now()) {
  if (dayKey(at, zone) === dayKey(now, zone)) return 'today';
  if (dayKey(at, zone) === dayKey(now - 864e5, zone)) return 'yesterday';
  return 'on ' + (dayKey(at, zone).slice(0, 4) === dayKey(now, zone).slice(0, 4) ? date : dateAndYear)(at, zone);
}

/** America/New_York is "New York time" */
export const zoneName = (zone) => (/^(UTC|GMT|Etc\/)/.test(zone) ? 'UTC' : zone.split('/').pop().replace(/_/g, ' ') + ' time');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 2026-11 is { name: 'November', year: '2026' } */
export const monthOf = (key) => ({ name: MONTHS[Number(key.slice(5, 7)) - 1], year: key.slice(0, 4) });
/** The last months, newest first, as [{ key: '2026-11', label: 'November 2026' }] */
export function lastMonths(count, zone, now = Date.now()) {
  const [year, month] = dayKey(now, zone).split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const key = new Date(Date.UTC(year, month - 1 - i, 1)).toISOString().slice(0, 7);
    const { name, year: y } = monthOf(key);
    return { key, label: `${name} ${y}` };
  });
}

/** 9:00 AM from minutes after midnight */
export const clockTime = (minutes) => `${Math.floor(minutes / 60) % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${minutes % 1440 < 720 ? 'AM' : 'PM'}`;

export const size = (bytes) => (bytes < 999500 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1e6).toFixed(1).replace(/\.0$/, '')} MB`);
export const firstName = (name) => name.trim().split(/\s+/)[0];
export const initials = (name) => { const w = name.trim().split(/\s+/); return (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase(); };
/** 2 new files, 1 new file */
export const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
