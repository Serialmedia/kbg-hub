// The client portal's server: everything behind /api/portal/…
// Every request starts from who is asking. A client only ever reaches their own brand, whatever they ask for.
import { openTimes } from '../time.js';
import { SHOWS_IN_BROWSER, TYPES, extension, problemWith, titleFrom } from '../rules.js';
import { firstName } from '../format.js';
import { TAKEN, TWICE, openDatabase } from './database.js';
import { calendarDown, makeCalendar, without } from './calendar.js';
import { makeMail } from './mail.js';
import { storage } from './storage.js';
import { Problem, emailFrom, fingerprint, goTo, iso, keysFrom, later, newCode, newId, newSecret, pause, reply, same, words, zoneFrom } from './tools.js';

const HOUR = 3600e3, DAY = 24 * HOUR;
const COOKIE = '__Host-rtul', GOOGLE_COOKIE = '__Host-rtul-google';
const PHOTOS = ['stavros', 'georgia'];                       // portraits that come with the portal (photos.js)
const OFFICE = [null, [540, 1020], [540, 1020], [540, 1020], [540, 1020], [540, 1020], null];      // Monday to Friday, 9 to 5
const LENGTHS = [15, 30, 45, 60], NOTICES = [2, 12, 24, 48, 168];

const gone = (what) => new Problem(404, 'gone', `That ${what} isn’t here any more.`);
const taken = () => new Problem(409, 'taken', 'That time has just been taken. Pick another one.');
const inUse = () => new Problem(409, 'taken', 'Someone with this email already has access.');

export function makePortal(env, now = () => Date.now()) {
  if (!env.DATABASE_URL || !env.RESEND_API_KEY) return async () => reply({ code: 'off', message: 'The client portal isn’t switched on yet.' }, 503);
  const site = env.PORTAL_SITE || 'https://rtulbrands.com', portal = `${site}/portal`;
  const db = openDatabase(env.DATABASE_URL);
  const keys = keysFrom(env.PORTAL_SECRET || env.DATABASE_URL);
  const mail = makeMail({ key: env.RESEND_API_KEY, from: env.PORTAL_FROM || 'RTUL BRANDS <portal@rtulbrands.com>', portal });
  const calendar = makeCalendar({ id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET, back: `${site}/api/portal/google/done`, db, keys, now, portal, onLost: async (personId) => later(personById(personId).then((person) => mail.calendarLost({ person }))) });

  /* ---- People ---- */

  const PERSON = 'p.id, p.role, p.owner, p.client_id, p.name, p.title, p.email, p.zone, p.hours, p.length, p.notice, p.invited_at, p.last_seen_at, p.removed_at, c.brand';
  const PEOPLE = 'people p left join clients c on c.id = p.client_id';
  const asPerson = (r) => r && {
    id: r.id, role: r.role, owner: r.owner, clientId: r.client_id, name: r.name, title: r.title, email: r.email, zone: r.zone, hours: r.hours, length: r.length, notice: r.notice,
    invitedAt: +r.invited_at, lastSeenAt: r.last_seen_at && +r.last_seen_at, removed: !!r.removed_at, brand: r.brand || '',
  };
  const photo = (p) => { const name = firstName(p.name).toLowerCase(); return p.role === 'advisor' && PHOTOS.includes(name) ? name : null; };
  // what the page gets to see of a person: themselves, an advisor's face, someone at a client, someone on the team
  const toMe = (p) => ({ id: p.id, role: p.role, owner: p.owner, name: p.name, title: p.title, email: p.email, photo: photo(p), brand: p.brand, clientId: p.clientId, zone: p.zone });
  const toFace = (p) => ({ id: p.id, name: p.name, title: p.title, length: p.length, photo: photo(p) });
  const toContact = (p) => ({ id: p.id, name: p.name, email: p.email, invitedAt: p.invitedAt, lastSeenAt: p.lastSeenAt });
  const toColleague = (p) => ({ id: p.id, name: p.name, title: p.title, email: p.email, photo: photo(p) });

  const personById = async (id) => asPerson(await db.one(`select ${PERSON} from ${PEOPLE} where p.id = $1`, String(id || '')));
  const personByEmail = async (email) => asPerson(await db.one(`select ${PERSON} from ${PEOPLE} where p.email = $1 and p.removed_at is null and not coalesce(c.paused, false)`, email));
  const ADVISORS = `select ${PERSON} from ${PEOPLE} where p.role = 'advisor' and p.removed_at is null order by p.owner desc, p.invited_at`;
  const CONTACTS = `select ${PERSON} from ${PEOPLE} where p.client_id = $1 and p.removed_at is null order by p.invited_at, p.id`;
  const contactsOf = async (clientId) => (await db.rows(CONTACTS, clientId)).map(asPerson);
  async function advisorFor(id) {
    const person = await personById(id);
    if (person?.role !== 'advisor' || person.removed) throw gone('advisor');
    return person;
  }
  const NEW_PERSON = `insert into people (id, role, owner, client_id, name, title, email, hours, invited_at) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`;
  const newPerson = ({ role, owner = false, clientId = null, name, title = '', email }) => {
    const id = newId();
    return { id, row: [NEW_PERSON, id, role, owner, clientId, name, title, email, role === 'advisor' ? JSON.stringify(OFFICE) : null, iso(now())] };
  };
  const once = async (work) => { try { return await work; } catch (e) { if (e.code === TWICE) throw inUse(); throw e; } };

  let begun = null, settled = null;
  const begin = () => (begun ||= db.ready().catch((e) => { begun = null; throw e; }));
  const settle = () => (settled ||= followSetting().catch((e) => { settled = null; throw e; }));

  /** The owner's email comes from the settings at Vercel; everyone else is added in the portal. Changing the setting later moves
      the owner to the new address and signs them out everywhere, which is the way back in when their old email is lost.
      An email they choose in the portal stands until the setting changes again. */
  async function followSetting() {
    if (!env.PORTAL_OWNER) return;
    let email;
    try { email = emailFrom(env.PORTAL_OWNER); } catch { return void console.error('PORTAL_OWNER is not an email address'); }
    const known = await db.one(`select value from settings where key = 'owner'`), owner = asPerson(await db.one(`select ${PERSON} from ${PEOPLE} where p.owner and p.removed_at is null`));
    if (owner && known?.value === email) return;
    const keep = [`insert into settings (key, value) values ('owner', $1) on conflict (key) do update set value = excluded.value`, email];
    try {
      if (!owner) {
        const { row } = newPerson({ role: 'advisor', owner: true, name: words(env.PORTAL_OWNER_NAME, 120) || 'Stavros', title: words(env.PORTAL_OWNER_TITLE, 80) || 'Founder', email });
        await db.all([row, keep]);
      } else if (owner.email === email) await db.rows(...keep);
      else {
        const [moved] = await db.all([
          ['update people set email = $3 where id = $1 and email = $2 returning id', owner.id, owner.email, email],
          ['delete from codes where person_id = $1', owner.id],
          ['delete from sessions where person_id = $1', owner.id],
          keep,
        ]);
        if (!moved.length) return;                              // another copy of the server got there first
        await note(owner, 'sign-in email changed in the settings at Vercel', email);
        await later(mail.newEmail({ to: owner.email, email }));
      }
    } catch (e) {
      if (e.code !== TWICE) throw e;
      if (owner) console.error('PORTAL_OWNER belongs to someone else in the portal');
    }
  }

  /** Who did what. Kept in the log table. */
  const note = (me, what, about = '', clientId = me.clientId) => later(db.rows('insert into log (at, person, client_id, what, about) values ($1, $2, $3, $4, $5)', iso(now()), `${me.name} <${me.email}>`, clientId, what, about));

  /** Allows something so many times in so many seconds. */
  async function limit(key, most, seconds) {
    const { count } = await db.one(`insert into limits (key, count, until) values ($1, 1, $2) on conflict (key) do update set
      count = case when limits.until < $3 then 1 else limits.count + 1 end, until = case when limits.until < $3 then excluded.until else limits.until end returning count`, key, iso(now() + seconds * 1e3), iso(now()));
    if (count > most) throw new Problem(429, 'slow', 'That’s a lot of tries in a short time. Wait a while, then try again.');
  }

  /* ---- Signing in ---- */

  const cookies = (request) => Object.fromEntries((request.headers.get('cookie') || '').split(/;\s*/).map((c) => [c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)]));
  const cookie = (name, value, seconds) => `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${seconds}`;
  const ip = (request) => request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';

  async function visitor(request) {
    const token = cookies(request)[COOKIE];
    if (!token) return null;
    const mark = fingerprint(token);
    const row = await db.one(`select ${PERSON}, s.used_at from sessions s join people p on p.id = s.person_id left join clients c on c.id = p.client_id
      where s.mark = $1 and s.used_at > $2 and s.made_at > $3 and p.removed_at is null and not coalesce(c.paused, false)`, mark, iso(now() - 30 * DAY), iso(now() - 180 * DAY));
    return row && { ...asPerson(row), session: { mark, token, resting: now() - row.used_at > HOUR } };
  }

  /** Keeps the last few codes of a person, so one that arrives late still works. */
  async function giveCode(person, email) {
    const code = newCode();
    await db.rows('insert into codes (person_id, email, mark, until) values ($1, $2, $3, $4)', person.id, email, keys.mark(`${person.id} ${email} ${code}`), iso(now() + 10 * 60e3));
    await mail.code({ to: email, code });
  }
  async function checkCode(person, email, code) {
    const digits = String(code || '').replace(/\D/g, '');
    const live = person ? await db.rows('select mark from codes where person_id = $1 and email = $2 and until > $3 order by until desc limit 3', person.id, email, iso(now())) : [];
    if (!live.filter(({ mark }) => same(mark, keys.mark(`${person.id} ${email} ${digits}`))).length) throw new Problem(400, 'code', 'That code isn’t right, or it’s more than 10 minutes old. Check it, or send a new one.');
  }

  /** The answer is the same, and takes the same time, whether or not the email has access. */
  async function sendCode({ request, body }) {
    const email = emailFrom(body.email), ready = pause(900 + Math.random() * 400);
    await limit(`codes from ${ip(request)}`, 20, 3600);
    await limit(`codes to ${email} from ${ip(request)}`, 6, 3600);         // a stranger can't use up someone else's share
    await limit(`codes to ${email}`, 20, 3600);
    const person = await personByEmail(email);
    try { if (person) await giveCode(person, email); } catch (e) { console.error(e); throw new Problem(503, 'mail', 'We couldn’t send the email. Try again in a minute.'); }
    await ready;
    if (Math.random() < 0.1) await later(tidy());
  }
  async function signIn({ request, body }) {
    const email = emailFrom(body.email);
    await limit(`tries from ${ip(request)}`, 60, 3600);
    await limit(`tries for ${email} from ${ip(request)}`, 10, 900);
    await limit(`tries for ${email}`, 100, 86400);
    const person = await personByEmail(email);
    await checkCode(person, email, body.code);
    const token = newSecret(), zone = person.role === 'client' && zoneFrom(request.headers.get('x-zone')) || person.zone;
    await db.all([
      ['insert into sessions (mark, person_id, made_at, used_at) values ($1, $2, $3, $3)', fingerprint(token), person.id, iso(now())],
      ['update people set last_seen_at = $2, zone = $3 where id = $1', person.id, iso(now()), zone],
      ['delete from codes where person_id = $1', person.id],
      ['delete from limits where key = any($1)', [`tries for ${email} from ${ip(request)}`, `tries for ${email}`, `codes to ${email} from ${ip(request)}`]],
    ]);
    await note(person, 'signed in');
    return reply({ me: toMe({ ...person, zone }) }, 200, { 'set-cookie': cookie(COOKIE, token, 30 * 86400) });
  }
  async function signOut({ me }) {
    if (me) await db.rows('delete from sessions where mark = $1', me.session.mark);
    return reply({}, 200, { 'set-cookie': cookie(COOKIE, '', 0) });
  }

  /** Changing the email someone signs in with: a code goes to the new one first. */
  async function askNewEmail({ me, body }) {
    const email = emailFrom(body.email);
    if (email === me.email) throw new Problem(400, 'email', 'That’s the email you already use.');
    await limit(`new emails of ${me.id}`, 6, 3600);
    if (await db.one('select 1 as yes from people where email = $1 and removed_at is null', email)) throw inUse();
    try { await giveCode(me, email); } catch (e) { console.error(e); throw new Problem(503, 'mail', 'We couldn’t send the email. Try again in a minute.'); }
  }
  async function changeEmail({ me, body }) {
    const email = emailFrom(body.email);
    await limit(`tries for new email of ${me.id}`, 10, 900);
    await checkCode(me, email, body.code);
    await once(db.all([
      ['update people set email = $2 where id = $1', me.id, email],
      ['delete from codes where person_id = $1', me.id],
      ['delete from sessions where person_id = $1 and mark <> $2', me.id, me.session.mark],
    ]));
    await note(me, 'changed their sign-in email', email);
    await later(mail.newEmail({ to: me.email, email }));
    return { me: toMe({ ...me, email }) };
  }

  /** Clears out what has run its course, now and then. */
  async function tidy() {
    await db.all([['delete from codes where until < $1', iso(now())], ['delete from limits where until < $1', iso(now())], ['delete from sessions where used_at < $1 or made_at < $2', iso(now() - 30 * DAY), iso(now() - 180 * DAY)]]);
    const lost = await db.rows('delete from files where ready_at is null and added_at < $1 returning path', iso(now() - DAY));
    await storage.remove(lost.map((f) => f.path));
  }

  /* ---- A client's space ---- */

  async function clientFor(me, id) {
    const row = await db.one('select id, brand, advisor_id, paused from clients where id = $1', me.role === 'client' ? me.clientId : String(id || ''));
    if (!row) throw gone('client');
    return { id: row.id, brand: row.brand, advisorId: row.advisor_id, paused: row.paused };
  }
  const toFile = (f) => ({
    id: f.id, clientId: f.client_id, kind: f.kind, title: f.title, type: f.ext.toUpperCase(), bytes: f.bytes, by: f.by_name, byId: f.by_id,
    from: f.from_us ? 'us' : 'client', addedAt: +f.ready_at, seenAt: f.seen_at && +f.seen_at, month: f.month,
  });
  const MEETINGS = `select m.id, m.client_id, m.advisor_id, m.person_id, m.starts_at, m.ends_at, m.topic, m.event_id, m.call_url, m.round, c.brand, p.name as who
    from meetings m join clients c on c.id = m.client_id join people p on p.id = m.person_id where m.cancelled_at is null`;
  const asMeeting = (m) => ({
    id: m.id, clientId: m.client_id, advisorId: m.advisor_id, personId: m.person_id, startsAt: +m.starts_at, endsAt: +m.ends_at, topic: m.topic,
    eventId: m.event_id, callUrl: m.call_url, round: m.round, brand: m.brand, who: m.who,
  });
  const toMeeting = (m) => { const { eventId, round, personId, ...rest } = asMeeting(m); return rest; };

  async function space({ me, url }) {
    const client = await clientFor(me, url.searchParams.get('client'));
    const coming = await db.rows('select distinct advisor_id from meetings where client_id = $1 and event_id is not null and cancelled_at is null and ends_at > $2', client.id, iso(now()));
    await calendar.catchUp(coming.map((m) => m.advisor_id));
    const [people, advisors, files, meetings] = await db.all([
      [CONTACTS, client.id], [ADVISORS],
      ['select * from files where client_id = $1 and ready_at is not null order by ready_at desc, id', client.id],
      [`${MEETINGS} and m.client_id = $1 order by m.starts_at`, client.id],
    ]);
    return {
      client, people: me.role === 'advisor' ? people.map(asPerson).map(toContact) : [], advisors: advisors.map(asPerson).map(toFace), files: files.map(toFile), meetings: meetings.map(toMeeting),
    };
  }

  /* ---- Files ---- */

  async function fileFor(me, id) {
    const file = await db.one('select * from files where id = $1 and ready_at is not null and ($2::text is null or client_id = $2)', String(id), me.role === 'client' ? me.clientId : null);
    if (!file) throw gone('file');
    return file;
  }
  /** Notes the file down and gives the browser an address to send it to. It is listed once it has arrived. */
  async function startUpload({ me, body }) {
    const client = await clientFor(me, body.clientId);
    const name = words(body.name, 200, 'Choose a file first.'), bytes = Number(body.bytes), kind = body.kind === 'report' ? 'report' : 'document';
    if (kind === 'report' && me.role !== 'advisor') throw new Problem(403, 'no', 'Only advisors add reports.');
    const wrong = problemWith(name, bytes);
    if (wrong || !Number.isInteger(bytes)) throw new Problem(400, 'file', wrong || 'This file can’t be read.');
    const month = kind === 'report' ? words(body.month, 7) : null;
    if (kind === 'report' && !/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) throw new Problem(400, 'month', 'Choose the month it covers.');
    await limit(`uploads by ${me.id}`, 200, 3600);
    const id = newId(), ext = extension(name), title = words(body.title, 120) || titleFrom(name);
    const plain = titleFrom(name).normalize('NFKD').replace(/[^A-Za-z0-9 ]+/g, '').trim().replace(/ +/g, '-').slice(0, 60) || 'file';
    const path = `clients/${client.id}/${id}/${plain}.${ext}`;
    await db.rows(`insert into files (id, client_id, kind, title, ext, bytes, month, path, by_id, by_name, from_us, added_at) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      id, client.id, kind, title, ext, bytes, month, path, me.id, me.name, me.role === 'advisor', iso(now()));
    return { id, address: await storage.uploadAddress(path, bytes) };
  }
  async function finishUpload({ me, id, body }) {
    const file = await db.one('select * from files where id = $1 and by_id = $2 and ready_at is null', id, me.id);
    if (!file) throw gone('file');
    const bytes = await storage.size(file.path);
    if (!bytes) throw new Problem(409, 'upload', 'The file didn’t arrive. Try again.');
    const tell = body.tell !== false;
    await db.rows('update files set ready_at = $2, bytes = $3, told = $4 where id = $1', id, iso(now()), bytes, !tell);
    await note(me, 'added a file', file.title, file.client_id);
    if (tell && !body.more) await later(tellAboutFiles(me, file.client_id));       // several files at once make one email, after the last
  }
  async function tellAboutFiles(me, clientId) {
    const files = await db.rows('update files set told = true where client_id = $1 and by_id = $2 and ready_at is not null and not told returning title, month', clientId, me.id);
    const client = await clientFor({ role: 'advisor' }, clientId);
    if (!files.length || (me.role === 'advisor' && client.paused)) return;
    const readers = me.role === 'advisor' ? await contactsOf(clientId) : [await personById(client.advisorId)];
    await Promise.all(readers.map((person) => mail.files({ person, by: me, brand: client.brand, files })));
  }
  async function openFile({ me, id, url }) {
    const file = await fileFor(me, id);
    const stream = await storage.read(file.path);
    if (!stream) throw gone('file');
    if (!file.seen_at && file.from_us === (me.role === 'client')) {
      await db.rows('update files set seen_at = $2 where id = $1 and seen_at is null', file.id, iso(now()));
      await note(me, 'opened a file', file.title, file.client_id);
    }
    const save = url.searchParams.has('save') || !SHOWS_IN_BROWSER.includes(file.ext);
    const name = `${file.title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'File'}.${file.ext}`;
    const coded = encodeURIComponent(name).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    return new Response(stream, { headers: {
      'content-type': TYPES[file.ext] + (/^text\//.test(TYPES[file.ext]) ? '; charset=utf-8' : ''), 'content-length': String(file.bytes),
      'content-disposition': `${save ? 'attachment' : 'inline'}; filename="${name.normalize('NFKD').replace(/[^\x20-\x7e]+/g, '')}"; filename*=UTF-8''${coded}`,
      'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex',
    } });
  }
  async function removeFile({ me, id }) {
    const file = await fileFor(me, id);
    if (me.role !== 'advisor' && file.by_id !== me.id) throw new Problem(403, 'no', 'Only the person who added a file can remove it.');
    await storage.remove([file.path]);
    await db.rows('delete from files where id = $1', file.id);
    await note(me, 'removed a file', file.title, file.client_id);
  }

  /* ---- Meetings ---- */

  /** An advisor's open times. meeting is one that is being moved: it doesn't stand in its own way. */
  async function openTimesOf(advisor, meeting) {
    const from = now(), to = from + 23 * DAY;
    const booked = await db.rows('select starts_at, ends_at from meetings where advisor_id = $1 and cancelled_at is null and ends_at > $2 and starts_at < $3 and id <> $4', advisor.id, iso(from), iso(to), meeting?.id || '');
    let plans = [];
    try { plans = await calendar.busy(advisor.id, from, to) || []; } catch (e) { console.error(e); throw calendarDown(); }     // better no times than wrong ones
    if (meeting) plans = without(plans, [meeting.startsAt, meeting.endsAt]);
    return openTimes({
      hours: advisor.hours, length: meeting ? (meeting.endsAt - meeting.startsAt) / 60e3 : advisor.length, notice: advisor.notice, zone: advisor.zone,
      busy: [...booked.map((m) => [+m.starts_at, +m.ends_at]), ...plans], now: from,
    }).filter((at) => at !== meeting?.startsAt);
  }
  async function meetingFor(me, id) {
    const row = await db.one(`${MEETINGS} and m.id = $1 and ($2::text is null or m.client_id = $2)`, String(id), me.role === 'client' ? me.clientId : null);
    if (!row) throw gone('meeting');
    const meeting = asMeeting(row), [advisor, person] = await Promise.all([personById(meeting.advisorId), personById(meeting.personId)]);
    if (meeting.startsAt <= now()) throw new Problem(409, 'past', 'This meeting has already started.');
    return { meeting, advisor, person, brand: meeting.brand };
  }
  async function times({ me, url }) {
    const except = url.searchParams.get('except');
    if (!except) return { times: await openTimesOf(await advisorFor(url.searchParams.get('advisor'))) };
    const { meeting, advisor } = await meetingFor(me, except);
    return { times: await openTimesOf(advisor, meeting) };
  }

  /** Google tells the client itself when the meeting is in the advisor's calendar. Without that, both get an email with a calendar file. */
  async function tell(what, { meeting, before, advisor, person, brand, by, google, leaving }) {
    const readers = google ? (by.id === advisor.id ? [] : [advisor]) : [advisor, person];
    await Promise.all(readers.filter((to) => !to.removed).map((to) => mail.meeting({ what, meeting, before, to, advisor, person, brand, by, file: !google, now: now(), leaving: leaving && to.id !== advisor.id })));
  }
  /** Asks something of Google Calendar without letting it stand in the way of the booking itself. */
  const google = async (work) => { try { return await work; } catch (e) { console.error(e); return null; } };

  async function book({ me, body }) {
    const client = await clientFor(me, body.clientId), advisor = await advisorFor(body.advisorId);
    const person = me.role === 'client' ? me : (await contactsOf(client.id))[0];
    const startsAt = Number(body.startsAt), topic = words(body.topic, 200);
    const { n } = await db.one('select count(*)::int as n from meetings where client_id = $1 and cancelled_at is null and ends_at > $2', client.id, iso(now()));
    if (n >= 10) throw new Problem(409, 'many', 'You already have 10 meetings booked. Cancel one to book another.');
    if (!(await openTimesOf(advisor)).includes(startsAt)) throw taken();
    const meeting = { id: newId(), clientId: client.id, advisorId: advisor.id, startsAt, endsAt: startsAt + advisor.length * 60e3, topic, round: 0, eventId: null, callUrl: null };
    try {
      await db.rows('insert into meetings (id, client_id, advisor_id, person_id, starts_at, ends_at, topic, made_at) values ($1, $2, $3, $4, $5, $6, $7, $8)', meeting.id, client.id, advisor.id, person.id, iso(startsAt), iso(meeting.endsAt), topic, iso(now()));
    } catch (e) { if (e.code === TAKEN) throw taken(); throw e; }
    const event = await google(calendar.add(meeting, advisor, person, client.brand));
    if (event) { Object.assign(meeting, event); await db.rows('update meetings set event_id = $2, call_url = $3 where id = $1', meeting.id, event.eventId, event.callUrl); }
    await note(me, 'booked a meeting', iso(startsAt), client.id);
    await later(tell('booked', { meeting, advisor, person, brand: client.brand, by: me, google: !!event }));
    return { id: meeting.id };
  }
  async function move({ me, id, body }) {
    const found = await meetingFor(me, id), { meeting, advisor } = found, before = meeting.startsAt, startsAt = Number(body.startsAt);
    if (advisor.removed || !(await openTimesOf(advisor, meeting)).includes(startsAt)) throw taken();
    Object.assign(meeting, { startsAt, endsAt: meeting.endsAt + startsAt - before, round: meeting.round + 1 });
    try { await db.rows('update meetings set starts_at = $2, ends_at = $3, round = $4 where id = $1 and cancelled_at is null', meeting.id, iso(startsAt), iso(meeting.endsAt), meeting.round); } catch (e) { if (e.code === TAKEN) throw taken(); throw e; }
    const told = await google(calendar.move(meeting, advisor));
    await note(me, 'moved a meeting', `${iso(before)} to ${iso(startsAt)}`, meeting.clientId);
    await later(tell('moved', { ...found, before, by: me, google: !!told }));
  }
  async function cancel({ me, id }) { await callOff(await meetingFor(me, id), me); }
  async function callOff(found, by, leaving = false) {
    const { meeting } = found;
    meeting.round++;
    await db.rows('update meetings set cancelled_at = $2, round = $3 where id = $1', meeting.id, iso(now()), meeting.round);
    const told = await google(calendar.remove(meeting));
    await note(by, 'cancelled a meeting', iso(meeting.startsAt), meeting.clientId);
    await later(tell('cancelled', { ...found, by, google: !!told, leaving }));
  }

  /* ---- What advisors do ---- */

  async function clients() {
    const [rows, people, advisors] = await db.all([
      [`select c.id, c.brand, c.advisor_id, c.paused,
          (select count(*)::int from files f where f.client_id = c.id and f.ready_at is not null and not f.from_us and f.seen_at is null) as fresh,
          (select min(m.starts_at) from meetings m where m.client_id = c.id and m.cancelled_at is null and m.ends_at > $1) as next_at
        from clients c order by lower(c.brand), c.id`, iso(now())],
      [`select ${PERSON} from ${PEOPLE} where p.role = 'client' and p.removed_at is null order by p.invited_at, p.id`], [ADVISORS],
    ]);
    const contacts = people.map(asPerson);
    return {
      advisors: advisors.map(asPerson).map(toFace),
      clients: rows.map((c) => ({ id: c.id, brand: c.brand, advisorId: c.advisor_id, paused: c.paused, people: contacts.filter((p) => p.clientId === c.id).map(toContact), fresh: c.fresh, nextAt: c.next_at && +c.next_at })),
    };
  }
  const contact = (body) => ({ role: 'client', name: words(body.name, 120, 'Enter their name.'), email: emailFrom(body.email) });
  const invite = async (person, brand, by) => later(mail.inviteClient({ person, brand, by }));

  async function addClient({ me, body }) {
    const brand = words(body.brand, 120, 'Enter the brand’s name.'), who = contact(body), advisor = await advisorFor(body.advisorId || me.id), id = newId();
    const { row } = newPerson({ ...who, clientId: id });
    await once(db.all([['insert into clients (id, brand, advisor_id, made_at) values ($1, $2, $3, $4)', id, brand, advisor.id, iso(now())], row]));
    await note(me, 'added a client', `${brand}, ${who.email}`, id);
    await invite(who, brand, me);
    return { id };
  }
  async function changeClient({ me, id, body }) {
    const client = await clientFor(me, id);
    if ('advisorId' in body) await db.rows('update clients set advisor_id = $2 where id = $1', client.id, (await advisorFor(body.advisorId)).id);
    if (typeof body.paused === 'boolean') {
      await db.all([['update clients set paused = $2 where id = $1', client.id, body.paused], ...(body.paused ? [['delete from sessions where person_id in (select id from people where client_id = $1)', client.id]] : [])]);
      await note(me, body.paused ? 'paused access' : 'turned access back on', client.brand, client.id);
    }
  }
  /** Everything of theirs goes: files, people, meetings. */
  async function removeClient({ me, id }) {
    const client = await clientFor(me, id);
    const coming = await db.rows(`${MEETINGS} and m.client_id = $1 and m.starts_at > $2`, client.id, iso(now()));
    for (const row of coming) await callOff(await meetingFor(me, row.id), me, true);
    const files = await db.rows('select path from files where client_id = $1', client.id);
    for (let i = 0; i < files.length; i += 500) await storage.remove(files.slice(i, i + 500).map((f) => f.path));
    await db.rows('delete from clients where id = $1', client.id);
    await note(me, 'removed a client', client.brand, client.id);
  }
  async function addPerson({ me, id, body }) {
    const client = await clientFor(me, id), who = contact(body), { row } = newPerson({ ...who, clientId: client.id });
    await once(db.rows(...row));
    await note(me, 'gave access', who.email, client.id);
    await invite(who, client.brand, me);
  }
  async function contactFor(id) {
    const person = await personById(id);
    if (person?.role !== 'client' || person.removed) throw gone('person');
    return person;
  }
  const signOutEverywhere = (id) => [['delete from sessions where person_id = $1', id], ['delete from codes where person_id = $1', id]];
  async function removePerson({ me, id }) {
    const person = await contactFor(id);
    if ((await contactsOf(person.clientId)).length < 2) throw new Problem(409, 'last', 'Every client needs at least one person. You can pause access instead.');
    await db.all([['update people set removed_at = $2 where id = $1', person.id, iso(now())], ...signOutEverywhere(person.id)]);
    await note(me, 'took access away', person.email, person.clientId);
  }
  async function inviteAgain({ me, id }) {
    const person = await contactFor(id);
    await limit(`invitations to ${person.id}`, 5, 3600);
    await db.rows('update people set invited_at = $2 where id = $1', person.id, iso(now()));
    await invite(person, person.brand, me);
  }

  async function agenda({ me }) {
    await calendar.catchUp([me.id]);
    const [advisors, meetings, connected] = await db.all([[ADVISORS], [`${MEETINGS} and m.advisor_id = $1 and m.ends_at > $2 order by m.starts_at`, me.id, iso(now())], ['select 1 as yes from calendars where person_id = $1', me.id]]);
    return { calendar: !calendar.canConnect || connected.length > 0, advisors: advisors.map(asPerson).map(toFace), meetings: meetings.map(toMeeting) };
  }

  /* ---- Settings ---- */

  async function settings({ me }) {
    const [advisors, connected] = await db.all([[ADVISORS], ['select email from calendars where person_id = $1', me.id]]);
    return {
      hours: me.hours, length: me.length, notice: me.notice, zone: me.zone, google: connected[0]?.email || null, canConnect: calendar.canConnect,
      team: me.owner ? advisors.map(asPerson).map(toColleague) : null,
    };
  }
  async function saveSettings({ me, body }) {
    const { hours, length, notice } = body;
    const span = (day) => day === null || (Array.isArray(day) && day.length === 2 && day.every((m) => Number.isInteger(m) && m >= 0 && m <= 1440 && m % 15 === 0) && day[0] < day[1]);
    if (!Array.isArray(hours) || hours.length !== 7 || !hours.every(span) || !LENGTHS.includes(length) || !NOTICES.includes(notice)) throw new Problem(400, 'hours', 'Those hours can’t be saved. Check them and try again.');
    await db.rows('update people set hours = $2, length = $3, notice = $4 where id = $1', me.id, JSON.stringify(hours), length, notice);
  }
  async function googleStart({ me }) {
    if (!calendar.canConnect) return goTo(`${portal}#/settings`);
    const { address, state, proof } = calendar.start(me.email);
    return goTo(address, { 'set-cookie': cookie(GOOGLE_COOKIE, `${state}.${proof}`, 600) });
  }
  async function googleDone({ me, request, url }) {
    const [state, proof] = (cookies(request)[GOOGLE_COOKIE] || '').split('.');
    let how = 'again';
    if (url.searchParams.get('error')) how = 'refused';
    else if (state && proof && same(state, url.searchParams.get('state')) && url.searchParams.get('code')) {
      try { how = await calendar.finish(me.id, url.searchParams.get('code'), proof); } catch (e) { console.error(e); }
      if (how === 'connected') await note(me, 'connected Google Calendar');
    }
    return goTo(`${portal}?google=${how}#/settings`, { 'set-cookie': cookie(GOOGLE_COOKIE, '', 0) });
  }
  const googleStop = ({ me }) => calendar.disconnect(me.id);

  async function addAdvisor({ me, body }) {
    const who = { role: 'advisor', name: words(body.name, 120, 'Enter their name.'), title: words(body.title, 80, 'Enter their title. Clients see it.'), email: emailFrom(body.email) };
    await once(db.rows(...newPerson(who).row));
    await note(me, 'added an advisor', who.email);
    await later(mail.inviteAdvisor({ person: who, by: me }));
  }
  /** Their clients move to the owner. Their coming meetings are called off, and those clients hear about it. */
  async function removeAdvisor({ me, id }) {
    const advisor = await advisorFor(id);
    if (advisor.id === me.id) throw new Problem(400, 'self', 'You can’t remove yourself.');
    for (const row of await db.rows(`${MEETINGS} and m.advisor_id = $1 and m.starts_at > $2`, advisor.id, iso(now()))) await callOff(await meetingFor(me, row.id), me);
    await calendar.disconnect(advisor.id);
    await db.all([['update people set removed_at = $2 where id = $1', advisor.id, iso(now())], ...signOutEverywhere(advisor.id), ['update clients set advisor_id = $2 where advisor_id = $1', advisor.id, me.id]]);
    await note(me, 'removed an advisor', advisor.email);
  }

  /* ---- Requests ---- */

  const ROUTES = [
    ['GET me', 'anyone', ({ me }) => ({ me: me && toMe(me) })],
    ['POST code', 'anyone', sendCode], ['POST session', 'anyone', signIn], ['DELETE session', 'anyone', signOut],
    ['POST email', 'member', askNewEmail], ['PATCH email', 'member', changeEmail],
    ['GET space', 'member', space],
    ['POST files', 'member', startUpload], ['POST files/:id/ready', 'member', finishUpload], ['GET files/:id', 'member', openFile], ['DELETE files/:id', 'member', removeFile],
    ['GET times', 'member', times], ['POST meetings', 'member', book], ['PATCH meetings/:id', 'member', move], ['DELETE meetings/:id', 'member', cancel],
    ['GET clients', 'advisor', clients], ['POST clients', 'advisor', addClient], ['PATCH clients/:id', 'advisor', changeClient], ['DELETE clients/:id', 'owner', removeClient],
    ['POST clients/:id/people', 'advisor', addPerson], ['DELETE people/:id', 'advisor', removePerson], ['POST people/:id/invite', 'advisor', inviteAgain],
    ['GET agenda', 'advisor', agenda], ['GET settings', 'advisor', settings], ['PATCH settings', 'advisor', saveSettings],
    ['GET google/start', 'advisor', googleStart], ['GET google/done', 'advisor', googleDone], ['DELETE google', 'advisor', googleStop],
    ['POST advisors', 'owner', addAdvisor], ['DELETE advisors/:id', 'owner', removeAdvisor],
  ].map(([route, who, act]) => { const [method, path] = route.split(' '); return { method, who, act, path: new RegExp(`^${path.replace(':id', '([\\w-]{1,40})')}$`) }; });
  const may = { anyone: () => true, member: (me) => !!me, advisor: (me) => me?.role === 'advisor', owner: (me) => !!me?.owner };

  const hostOf = (request, url) => request.headers.get('x-forwarded-host') || request.headers.get('host') || url.host;
  /** Anything that changes something has to come from the portal's own page. */
  function fromOurPage(request, url) {
    try { return new URL(request.headers.get('origin')).host === hostOf(request, url); } catch { return false; }
  }
  async function bodyOf(request) {
    const text = await request.text();
    if (text.length > 20000) throw new Problem(413, 'big', 'That’s too much text.');
    let body;
    try { body = JSON.parse(text || '{}'); } catch { /* not JSON */ }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Problem(400, 'body', 'Something was missing. Try again.');
    return body;
  }

  return async function answer(request) {
    const url = new URL(request.url);
    const path = (url.pathname.replace(/^\/api\/portal\/?/, '') || url.searchParams.get('path') || '').replace(/\/$/, '');
    const onScreen = request.method === 'GET' && /text\/html/.test(request.headers.get('accept') || '');       // a link followed in the browser, not a question from the page
    try {
      const found = ROUTES.map((route) => ({ route, match: route.method === request.method && route.path.exec(path) })).find(({ match }) => match);
      if (!found) throw new Problem(404, 'nowhere', 'There’s nothing here.');
      if (request.method !== 'GET' && !fromOurPage(request, url)) throw new Problem(403, 'origin', 'This only works from the client portal.');
      await begin();
      if (hostOf(request, url) === new URL(site).host) await settle();           // not an old copy of the site, with old settings
      const me = await visitor(request);
      if (!may[found.route.who](me)) throw me ? new Problem(403, 'no', 'You don’t have access to that.') : new Problem(401, 'out', 'You’ve been signed out. Sign in again to carry on.');
      const body = request.method === 'GET' ? {} : await bodyOf(request);
      const result = await found.route.act({ me, request, url, body, id: found.match[1] });
      const response = result instanceof Response ? result : reply(result);
      if (me?.session.resting && found.route.act !== signOut) {           // seen again after an hour: the 30 days start over
        await db.all([['update sessions set used_at = $2 where mark = $1', me.session.mark, iso(now())], ['update people set last_seen_at = $2 where id = $1', me.id, iso(now())]]);
        response.headers.append('set-cookie', cookie(COOKIE, me.session.token, 30 * 86400));
      }
      return response;
    } catch (e) {
      if (!(e instanceof Problem)) console.error(e);
      if (onScreen && e.code === 'out') return goTo(portal);
      const { status, code, message } = e instanceof Problem ? e : { status: 500, code: 'error', message: 'Something went wrong on our side. Try again in a minute.' };
      return onScreen ? new Response(message, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } }) : reply({ code, message }, status);
    }
  };
}
