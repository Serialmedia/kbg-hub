// The preview's stand-in for the server: made-up clients and files, kept in memory and gone when the page is closed.
// Both sides share it, so what a client uploads shows up for the advisor, and the other way round.
import { moment, openTimes, wall } from './time.js';
import { extension } from './rules.js';

const ZONE = 'America/New_York', DAY = 864e5, HOUR = 3600e3;
export class ApiError extends Error { constructor(code, message) { super(message); this.code = code; } }
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const nine = [540, 1020];

export function makeStore() {
  const now = Date.now();
  let ids = 0;
  const id = (kind) => `${kind}${++ids}`;
  const ago = (days, hours = 0) => now - days * DAY - hours * HOUR;
  const monthsBack = (n) => { const w = wall(now, ZONE); return new Date(Date.UTC(w.year, w.month - 1 - n, 1)).toISOString().slice(0, 7); };
  /** a Tuesday, Wednesday or Thursday some days from now, at a time on the clock in New York */
  const on = (days, minutes) => {
    const w = wall(now + days * DAY, ZONE);
    const date = new Date(Date.UTC(w.year, w.month - 1, w.day));
    while (![2, 3, 4].includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() + (days > 0 ? 1 : -1));
    return moment(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), minutes, ZONE);
  };
  const stavros = { id: 'a1', role: 'advisor', owner: true, name: 'Stavros', title: 'Founder', email: 'stavros@example.com', photo: 'stavros', zone: ZONE, hours: [null, null, [600, 960], [600, 960], [600, 960], null, null], length: 30, notice: 24 };
  const georgia = { id: 'a2', role: 'advisor', name: 'Georgia', title: 'Lead Salon Advisor', email: 'georgia@example.com', photo: 'georgia', zone: ZONE, hours: [null, nine, nine, nine, nine, [540, 780], null], length: 30, notice: 24 };
  const store = {
    ZONE, id, stavros, georgia, advisors: [stavros, georgia],
    clients: [
      { id: 'c1', brand: 'Sample Skin Studio', advisorId: 'a2', paused: false },
      { id: 'c2', brand: 'Sample Pilates', advisorId: 'a1', paused: false },
      { id: 'c3', brand: 'Sample Soap Co.', advisorId: 'a2', paused: false },
    ],
    people: [
      { id: 'p1', role: 'client', clientId: 'c1', name: 'Maya Ellis', email: 'maya@example.com', invitedAt: ago(41), lastSeenAt: ago(2, 3) },
      { id: 'p2', role: 'client', clientId: 'c2', name: 'Jonah Reyes', email: 'jonah@example.com', invitedAt: ago(26), lastSeenAt: ago(5) },
      { id: 'p3', role: 'client', clientId: 'c3', name: 'Priya Shah', email: 'priya@example.com', invitedAt: ago(1, 2), lastSeenAt: null },
    ],
    files: [], meetings: [],
  };
  const file = (clientId, kind, title, name, bytes, by, addedAt, seenAt, month = null) => store.files.push({
    id: id('f'), clientId, kind, title, type: extension(name).toUpperCase(), bytes, by: by.name, byId: by.id, from: by.role === 'advisor' ? 'us' : 'client', addedAt, seenAt, month });
  const [maya, jonah] = store.people;
  file('c1', 'document', 'Price list', 'price-list.xlsx', 48200, maya, ago(1, 5), null);
  file('c1', 'document', 'Membership plan outline', 'membership-plan.docx', 86400, georgia, ago(4, 2), null);
  file('c1', 'document', 'Treatment menu', 'treatment-menu.pdf', 1240000, maya, ago(12), ago(11));
  file('c1', 'document', 'Partnership agreement', 'partnership-agreement.pdf', 312000, stavros, ago(38), ago(37));
  file('c1', 'report', 'Marketing report', 'marketing.pdf', 2180000, georgia, ago(3), null, monthsBack(1));
  file('c1', 'report', 'Membership report', 'membership.pdf', 640000, georgia, ago(3), ago(2, 3), monthsBack(1));
  file('c1', 'report', 'Marketing report', 'marketing.pdf', 1960000, georgia, ago(33), ago(31), monthsBack(2));
  file('c1', 'report', 'Membership report', 'membership.pdf', 610000, georgia, ago(33), ago(31), monthsBack(2));
  file('c2', 'document', 'Class schedule', 'classes.pdf', 220000, jonah, ago(6), ago(5));
  file('c2', 'document', 'Partnership agreement', 'partnership-agreement.pdf', 308000, stavros, ago(24), ago(22));
  file('c2', 'report', 'Marketing report', 'marketing.pdf', 1730000, stavros, ago(4), null, monthsBack(1));
  const meet = (clientId, advisor, startsAt, topic) => store.meetings.push({ id: id('m'), clientId, advisorId: advisor.id, startsAt, endsAt: startsAt + advisor.length * 60e3, topic, callUrl: startsAt > now ? '#call' : null });
  meet('c1', georgia, on(7, 630), 'Going over the membership plan');
  meet('c2', stavros, on(8, 840), '');
  meet('c1', georgia, on(-19, 660), 'First ideas for memberships');
  return store;
}

export function makeApi(store, side, photos) {
  const mine = side === 'advisor' ? store.stavros : store.people[0];
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || store.ZONE;
  const clientOf = (id) => store.clients.find((c) => c.id === id);
  const show = (person) => ({ ...person, zone: side === 'advisor' ? store.ZONE : zone, photo: photos[person.photo] || null, brand: person.clientId ? clientOf(person.clientId).brand : '' });
  const advisors = () => store.advisors.map((a) => ({ id: a.id, name: a.name, title: a.title, length: a.length, photo: photos[a.photo] || null }));
  const withNames = (m) => ({ ...m, brand: clientOf(m.clientId).brand, who: store.people.find((p) => p.clientId === m.clientId)?.name });
  const taken = (advisorId, except) => store.meetings.filter((m) => m.advisorId === advisorId && m.id !== except).map((m) => [m.startsAt, m.endsAt]);
  /** other plans in the advisor's calendar: made up, but the same ones each time you look */
  const plans = (advisor) => {
    const busy = [];
    for (let day = 0; day < 24; day++) for (let k = 0; k < 3; k++) {
      const luck = Math.abs(Math.sin((day + 1) * 12.9898 + (k + 1) * 78.233 + advisor.id.charCodeAt(1)) * 43758.5453) % 1;
      const w = wall(Date.now() + day * DAY, store.ZONE);
      const start = moment(w.year, w.month, w.day, 540 + Math.floor(luck * 15) * 30, store.ZONE);
      if (start) busy.push([start, start + (1 + (k % 3)) * HOUR]);
    }
    return busy;
  };
  const emailTaken = (email) => [...store.people, ...store.advisors].some((p) => p.email.toLowerCase() === email.trim().toLowerCase());
  let signedIn = false;
  const after = async (value, ms = 160) => { await wait(ms); return typeof value === 'function' ? value() : value; };

  return {
    sample: true,
    enter() { signedIn = true; },
    me: () => after(() => (signedIn ? show(mine) : null), 0),
    sendCode: () => after(null, 500),
    signIn: () => after(() => { signedIn = true; mine.lastSeenAt = Date.now(); return show(mine); }, 500),
    signOut: () => after(() => { signedIn = false; }),
    askNewEmail: (email) => after(() => { if (emailTaken(email)) throw new ApiError('taken', 'Someone with this email already has access.'); }, 400),
    changeEmail: (email) => after(() => { mine.email = email; return show(mine); }, 400),
    address: () => null,
    opened: (file) => after(() => { const f = store.files.find((x) => x.id === file.id); if (!f.seenAt && (f.from === 'us') === (side === 'client')) f.seenAt = Date.now(); }, 0),

    space: (id = mine.clientId) => after(() => ({
      client: { ...clientOf(id) },
      people: store.people.filter((p) => p.clientId === id).map((p) => ({ ...p })),
      advisors: advisors(),
      files: store.files.filter((f) => f.clientId === id).sort((a, b) => b.addedAt - a.addedAt).map((f) => ({ ...f })),
      meetings: store.meetings.filter((m) => m.clientId === id).map(withNames),
    })),
    async upload(file, { clientId, kind, title, month }, onSent) {
      for (let i = 1; i <= 8; i++) { await wait(110); onSent(i / 8); }
      store.files.push({ id: store.id('f'), clientId, kind, title, type: extension(file.name).toUpperCase(), bytes: file.size, by: mine.name, byId: mine.id, from: side === 'advisor' ? 'us' : 'client', addedAt: Date.now(), seenAt: null, month });
    },
    removeFile: (file) => after(() => { store.files = store.files.filter((f) => f.id !== file.id); }),

    times: (advisorId, except) => after(() => {
      const a = store.advisors.find((x) => x.id === advisorId);
      return openTimes({ hours: a.hours, length: a.length, notice: a.notice, zone: store.ZONE, busy: [...plans(a), ...taken(a.id, except)] }).filter((at) => at !== store.meetings.find((m) => m.id === except)?.startsAt);
    }, 260),
    book: ({ advisorId, startsAt, topic, clientId }) => after(() => {
      const a = store.advisors.find((x) => x.id === advisorId);
      store.meetings.push({ id: store.id('m'), clientId, advisorId, startsAt, endsAt: startsAt + a.length * 60e3, topic, callUrl: '#call' });
    }, 400),
    move: (id, startsAt) => after(() => { const m = store.meetings.find((x) => x.id === id); m.endsAt += startsAt - m.startsAt; m.startsAt = startsAt; }, 400),
    cancel: (id) => after(() => { store.meetings = store.meetings.filter((m) => m.id !== id); }, 300),

    clients: () => after(() => ({
      advisors: advisors(),
      clients: store.clients.map((c) => ({
        ...c, people: store.people.filter((p) => p.clientId === c.id).map((p) => ({ ...p })),
        fresh: store.files.filter((f) => f.clientId === c.id && f.from === 'client' && !f.seenAt).length,
        nextAt: store.meetings.filter((m) => m.clientId === c.id && m.endsAt > Date.now()).map((m) => m.startsAt).sort((a, b) => a - b)[0] || null,
      })).sort((a, b) => a.brand.localeCompare(b.brand)),
    })),
    addClient: ({ brand, name, email, advisorId }) => after(() => {
      if (emailTaken(email)) throw new ApiError('taken', 'Someone with this email already has access.');
      const id = store.id('c');
      store.clients.push({ id, brand: brand.trim(), advisorId, paused: false });
      store.people.push({ id: store.id('p'), role: 'client', clientId: id, name: name.trim(), email: email.trim(), invitedAt: Date.now(), lastSeenAt: null });
      return { id };
    }, 400),
    changeClient: (id, what) => after(() => { Object.assign(clientOf(id), what); }),
    removeClient: (id) => after(() => { for (const list of ['people', 'files', 'meetings']) store[list] = store[list].filter((x) => x.clientId !== id); store.clients = store.clients.filter((c) => c.id !== id); }, 400),
    addPerson: (clientId, { name, email }) => after(() => {
      if (emailTaken(email)) throw new ApiError('taken', 'Someone with this email already has access.');
      store.people.push({ id: store.id('p'), role: 'client', clientId, name: name.trim(), email: email.trim(), invitedAt: Date.now(), lastSeenAt: null });
    }, 400),
    removePerson: (id) => after(() => { store.people = store.people.filter((p) => p.id !== id); }),
    invite: (id) => after(() => { store.people.find((p) => p.id === id).invitedAt = Date.now(); }),

    agenda: () => after(() => ({ calendar: !!mine.google, advisors: advisors(), meetings: store.meetings.filter((m) => m.advisorId === mine.id).map(withNames) })),
    settings: () => after(() => ({
      hours: mine.hours, length: mine.length, notice: mine.notice, zone: store.ZONE, google: mine.google || null,
      team: mine.owner ? store.advisors.map((a) => ({ id: a.id, name: a.name, title: a.title, email: a.email, photo: photos[a.photo] || null })) : null,
    })),
    saveSettings: (what) => after(() => { Object.assign(mine, what); }, 300),
    disconnectGoogle: () => after(() => { mine.google = null; }),
    addAdvisor: ({ name, title, email }) => after(() => {
      if (emailTaken(email)) throw new ApiError('taken', 'Someone with this email already has access.');
      store.advisors.push({ id: store.id('a'), role: 'advisor', name: name.trim(), title: title.trim(), email: email.trim(), zone: store.ZONE, hours: [null, nine, nine, nine, nine, nine, null], length: 30, notice: 24 });
    }, 400),
    removeAdvisor: (id) => after(() => {
      store.advisors = store.advisors.filter((a) => a.id !== id);
      for (const c of store.clients) if (c.advisorId === id) c.advisorId = mine.id;
      store.meetings = store.meetings.filter((m) => m.advisorId !== id || m.startsAt < Date.now());
    }),
  };
}
