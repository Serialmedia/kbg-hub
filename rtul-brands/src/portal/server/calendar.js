// Advisors' Google Calendars. The portal asks when an advisor is busy, and puts its meetings in their calendar with a
// video link. Google then invites the client itself, and tells them when a meeting moves or is cancelled.
import { Problem, iso, newSecret, fingerprint } from './tools.js';
import { firstName } from '../format.js';

const SCOPES = ['https://www.googleapis.com/auth/calendar.freebusy', 'https://www.googleapis.com/auth/calendar.events.owned'];
const EVENTS = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const patience = () => AbortSignal.timeout(8000);

export function makeCalendar({ id, secret, back, db, keys, now, onLost, portal }) {
  const calendar = {
    canConnect: !!(id && secret),

    /** Where to send an advisor to give access, and what to remember until they come back. */
    start(email) {
      const state = newSecret(), proof = newSecret();
      const address = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      for (const [k, v] of Object.entries({
        client_id: id, redirect_uri: back, response_type: 'code', scope: ['openid', 'email', ...SCOPES].join(' '), access_type: 'offline', prompt: 'consent',
        state, code_challenge: fingerprint(proof), code_challenge_method: 'S256', login_hint: email,
      })) address.searchParams.set(k, v);
      return { address: String(address), state, proof };
    },

    /** They are back with a code: swap it for tokens and keep them, locked. Says 'connected', or 'partial' when a box was left unticked. */
    async finish(personId, code, proof) {
      const got = await tokens({ grant_type: 'authorization_code', code, code_verifier: proof, redirect_uri: back });
      if (!SCOPES.every((scope) => got.scope?.split(' ').includes(scope)) || !got.refresh_token) return 'partial';
      const { email = '' } = JSON.parse(Buffer.from(String(got.id_token).split('.')[1] || 'e30', 'base64url').toString('utf8'));   // straight from Google over TLS, so its signature needs no check
      await db.rows(`insert into calendars (person_id, email, refresh, access, access_until) values ($1, $2, $3, $4, $5)
        on conflict (person_id) do update set email = excluded.email, refresh = excluded.refresh, access = excluded.access, access_until = excluded.access_until, looked_at = null`,
      personId, email, keys.lock(got.refresh_token), keys.lock(got.access_token), iso(now() + got.expires_in * 1e3));
      return 'connected';
    },

    async disconnect(personId) {
      const row = await db.one('delete from calendars where person_id = $1 returning refresh', personId);
      if (!row) return;
      try { await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', signal: patience(), body: new URLSearchParams({ token: keys.unlock(row.refresh) }) }); } catch { /* it is gone from here either way */ }
    },

    /** The advisor's plans between two moments as [[start, end], ...], or null when no calendar is connected. */
    async busy(personId, from, to) {
      const token = await access(personId);
      if (!token) return null;
      const { calendars } = await ask(token, 'POST', 'https://www.googleapis.com/calendar/v3/freeBusy', { timeMin: iso(from), timeMax: iso(to), items: [{ id: 'primary' }] });
      if (calendars?.primary?.errors) throw new Error('Google could not read the calendar: ' + JSON.stringify(calendars.primary.errors));
      return (calendars?.primary?.busy || []).map(({ start, end }) => [Date.parse(start), Date.parse(end)]);
    },

    /** Puts a meeting in the calendar. Returns { eventId, callUrl }, or null when no calendar is connected. */
    async add(meeting, advisor, person, brand) {
      const token = await access(advisor.id);
      if (!token) return null;
      const event = await ask(token, 'POST', `${EVENTS}?conferenceDataVersion=1&sendUpdates=all`, {
        summary: `RTUL BRANDS: ${firstName(person.name)} and ${firstName(advisor.name)}`,
        description: [brand, meeting.topic, `Change or cancel it in the portal: ${portal}`].filter(Boolean).join('\n\n'),
        start: { dateTime: iso(meeting.startsAt), timeZone: advisor.zone }, end: { dateTime: iso(meeting.endsAt), timeZone: advisor.zone },
        attendees: [{ email: person.email, displayName: person.name }], guestsCanInviteOthers: false,
        extendedProperties: { private: { rtulPortal: 'meeting' } },
        conferenceData: { createRequest: { requestId: meeting.id, conferenceSolutionKey: { type: 'hangoutsMeet' } } },
      });
      return { eventId: event.id, callUrl: event.hangoutLink || null };
    },
    async move(meeting, advisor) {
      const token = meeting.eventId && await access(advisor.id);
      if (!token) return false;
      await ask(token, 'PATCH', `${EVENTS}/${encodeURIComponent(meeting.eventId)}?sendUpdates=all`, { start: { dateTime: iso(meeting.startsAt), timeZone: advisor.zone }, end: { dateTime: iso(meeting.endsAt), timeZone: advisor.zone } });
      return true;
    },
    async remove(meeting) {
      const token = meeting.eventId && await access(meeting.advisorId);
      if (!token) return false;
      try { await ask(token, 'DELETE', `${EVENTS}/${encodeURIComponent(meeting.eventId)}?sendUpdates=all`); } catch (e) { if (e.status !== 404 && e.status !== 410) throw e; }     // already deleted there
      return true;
    },

    /** Advisors also move and delete meetings in Google Calendar itself. This brings those changes here, at most once a minute for each advisor. */
    async catchUp(personIds) {
      const due = personIds.length ? await db.rows(`update calendars set looked_at = $2 where person_id = any($1) and (looked_at is null or looked_at < $3) returning person_id`, personIds, iso(now()), iso(now() - 60e3)) : [];
      await Promise.all(due.map(async ({ person_id: personId }) => {
        try {
          const token = await access(personId);
          if (!token) return;
          const here = await db.rows('select id, event_id, starts_at, ends_at, call_url from meetings where advisor_id = $1 and event_id is not null and cancelled_at is null and ends_at > $2', personId, iso(now()));
          if (!here.length) return;
          const query = new URLSearchParams({ privateExtendedProperty: 'rtulPortal=meeting', showDeleted: 'true', singleEvents: 'true', maxResults: '250', timeMin: iso(now() - 30 * 864e5) });
          const { items = [] } = await ask(token, 'GET', `${EVENTS}?${query}`);
          for (const meeting of here) {
            const event = items.find((e) => e.id === meeting.event_id)
              || await ask(token, 'GET', `${EVENTS}/${encodeURIComponent(meeting.event_id)}`).catch((e) => { if (e.status === 404 || e.status === 410) return { status: 'cancelled' }; throw e; });
            if (event.status === 'cancelled') { await db.rows('update meetings set cancelled_at = $2 where id = $1', meeting.id, iso(now())); continue; }
            const from = Date.parse(event.start?.dateTime), to = Date.parse(event.end?.dateTime), link = event.hangoutLink || meeting.call_url;
            if (!(to > from) || (from === +meeting.starts_at && to === +meeting.ends_at && link === meeting.call_url)) continue;
            await db.rows('update meetings set starts_at = $2, ends_at = $3, call_url = $4, round = round + 1 where id = $1', meeting.id, iso(from), iso(to), link).catch((e) => console.error('A meeting moved in Google Calendar does not fit:', e.message));
          }
        } catch (e) { console.error('Google Calendar could not be read:', e.message); }
      }));
    },
  };

  async function tokens(what) {
    const answer = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', signal: patience(), body: new URLSearchParams({ client_id: id, client_secret: secret, ...what }) });
    const data = await answer.json().catch(() => ({}));
    if (!answer.ok) throw Object.assign(new Error(`Google refused: ${data.error || answer.status}`), { refused: data.error });
    return data;
  }
  /** A working access token for an advisor, or null when their calendar isn't connected (any more). */
  async function access(personId) {
    if (!calendar.canConnect) return null;
    const row = await db.one('select refresh, access, access_until from calendars where person_id = $1', personId);
    if (!row) return null;
    try {
      if (+row.access_until > now() + 60e3) return keys.unlock(row.access);
      const got = await tokens({ grant_type: 'refresh_token', refresh_token: keys.unlock(row.refresh) });
      await db.rows('update calendars set access = $2, access_until = $3 where person_id = $1', personId, keys.lock(got.access_token), iso(now() + got.expires_in * 1e3));
      return got.access_token;
    } catch (e) {
      if (e.refused && e.refused !== 'invalid_grant') throw e;
      if (!e.refused && !/unable to authenticate|unsupported state|invalid/i.test(e.message)) throw e;
      await db.rows('delete from calendars where person_id = $1', personId);        // they took the access back, or the key changed
      await onLost(personId);
      return null;
    }
  }
  async function ask(token, method, address, body) {
    const answer = await fetch(address, { method, signal: patience(), headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
    if (!answer.ok) throw Object.assign(new Error(`Google Calendar answered ${answer.status}: ${(await answer.text()).slice(0, 300)}`), { status: answer.status });
    return answer.status === 204 ? null : answer.json();
  }
  return calendar;
}

/** Takes one stretch of time out of a list of busy ones: a meeting that is being moved doesn't stand in its own way. */
export function without(busy, [from, to]) {
  return busy.flatMap(([start, end]) => (end <= from || start >= to ? [[start, end]] : [[start, Math.min(end, from)], [Math.max(start, to), end]].filter(([a, b]) => b > a)));
}
export const calendarDown = () => new Problem(503, 'calendar', 'The calendar can’t be checked right now. Try again in a minute.');
