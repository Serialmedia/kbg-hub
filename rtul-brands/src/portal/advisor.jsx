// What an advisor sees: clients, one client, their meetings, and settings.
import { useState } from 'preact/hooks';
import { Button, Choice, Confirm, Dialog, Field, Icon, Link, Portrait, Tick, Title, Waiting, useData, usePortal } from './ui.jsx';
import { Documents, Reports } from './files.jsx';
import { MeetingRow, Times, past, upcoming, useMeetingActions } from './meetings.jsx';
import { clockTime, count, firstName, longDay, onDay, shortDay, time, zoneName } from './format.js';
import { dayKey } from './time.js';
import { EMAIL } from './rules.js';

export const ADVISOR_PLACES = [['/', 'Clients', 'clients'], ['/meetings', 'Meetings', 'meetings'], ['/settings', 'Settings', 'settings']];

export function Advisor() {
  const { path } = usePortal();
  const [, area, id, tab] = path.split('/');
  if (area === 'clients' && id) return <OneClient key={id} id={id} tab={tab || 'documents'} />;
  if (area === 'meetings') return <Agenda />;
  if (area === 'settings') return <Settings />;
  return <Clients />;
}

/* ---- All clients ---- */

function Clients() {
  const { api, me } = usePortal();
  const { data, error, reload } = useData('clients', () => api.clients());
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');
  if (!data) return <><Title>Clients</Title><Waiting error={error} retry={reload} /></>;
  const wanted = search.trim().toLowerCase();
  const shown = data.clients.filter((c) => !wanted || `${c.brand} ${c.people.map((p) => p.name + ' ' + p.email).join(' ')}`.toLowerCase().includes(wanted));
  return (
    <>
      <Title>Clients</Title>
      <div class="p-bar">
        <Button onClick={() => setAdding(true)}>Add a client</Button>
        {data.clients.length > 7 && <Field label="Search" class="p-search">{(a) => <input {...a} type="search" value={search} onInput={(e) => setSearch(e.currentTarget.value)} />}</Field>}
      </div>
      {shown.length ? (
        <ul class="p-rows" role="list">
          {shown.map((c) => (
            <li class="p-row p-row--client" key={c.id}>
              <div class="p-row-text">
                <Link class="p-row-title" to={`/clients/${c.id}/documents`}>{c.brand}</Link>
                <p class="p-facts">
                  <span>{c.people.map((p) => p.name).join(', ')}</span>
                  <span>{c.paused ? 'Access paused' : c.nextAt ? `Next meeting ${shortDay(c.nextAt, me.zone)}` : c.people.some((p) => p.lastSeenAt) ? 'No meeting booked' : 'Invited, not signed in yet'}</span>
                </p>
              </div>
              {c.fresh > 0 && <span class="p-new">{count(c.fresh, 'new file')}</span>}
              <span class="p-row-go"><Icon name="next" /></span>
            </li>
          ))}
        </ul>
      ) : <p class="p-empty">{wanted ? 'No client matches that.' : 'No clients yet. Add one and they’ll get an email with a link to sign in.'}</p>}
      {adding && <AddClient advisors={data.advisors} onClose={() => setAdding(false)} reload={reload} />}
    </>
  );
}

function AddClient({ advisors, onClose, reload }) {
  const { api, me, say, go } = usePortal();
  const [form, setForm] = useState({ brand: '', name: '', email: '', advisorId: me.id });
  const [error, setError] = useState({});
  const [busy, setBusy] = useState(false);
  const bind = (key) => ({ value: form[key], onInput: (e) => setForm({ ...form, [key]: e.currentTarget.value }) });
  async function add(e) {
    e.preventDefault();
    if (busy) return;
    const wrong = {};
    if (!form.brand.trim()) wrong.brand = 'Enter the brand’s name.';
    if (!form.name.trim()) wrong.name = 'Enter their name.';
    if (!EMAIL.test(form.email.trim())) wrong.email = 'Enter an email address, like name@example.com.';
    setError(wrong);
    if (Object.keys(wrong).length) return;
    setBusy(true);
    try {
      const { id } = await api.addClient(form);
      await reload(); onClose();
      say(`${form.brand.trim()} was added. The invitation is on its way to ${form.email.trim()}.`);
      go(`/clients/${id}/documents`);
    } catch (problem) { setError({ email: problem.message }); setBusy(false); }
  }
  return (
    <Dialog title="Add a client" onClose={onClose}>
      <form class="p-form" onSubmit={add} noValidate>
        <Field label="Brand" error={error.brand}>{(a) => <input {...a} type="text" autocomplete="off" maxLength={120} {...bind('brand')} />}</Field>
        <Field label="Contact’s name" error={error.name}>{(a) => <input {...a} type="text" autocomplete="off" maxLength={120} {...bind('name')} />}</Field>
        <Field label="Their email" error={error.email}>{(a) => <input {...a} type="email" autocomplete="off" inputmode="email" autocapitalize="none" maxLength={200} {...bind('email')} />}</Field>
        <Field label="Advisor">{(a) => <select {...a} value={form.advisorId} onChange={(e) => setForm({ ...form, advisorId: e.currentTarget.value })}>{advisors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>}</Field>
        <p class="p-note">They’ll get an email with a link to sign in.</p>
        <div class="p-actions"><Button type="submit" busy={busy}>{busy ? 'Adding' : 'Add and invite'}</Button><Button kind="quiet" onClick={onClose}>Cancel</Button></div>
      </form>
    </Dialog>
  );
}

/* ---- One client ---- */

const TABS = [['documents', 'Documents'], ['reports', 'Reports'], ['meetings', 'Meetings'], ['people', 'Access']];

function OneClient({ id, tab }) {
  const { api, me, known } = usePortal();
  const { data, error, reload } = useData('space:' + id, () => api.space(id));
  const row = known.get('clients')?.clients.find((c) => c.id === id);
  const brand = data?.client.brand || row?.brand || '';
  return (
    <>
      <Link class="p-back" to="/"><Icon name="back" />Clients</Link>
      <Title tab={brand}>{brand || 'Client'}</Title>
      {data && <p class="p-under">{data.people.map((p) => p.name).join(', ')}. Advisor: {data.advisors.find((a) => a.id === data.client.advisorId)?.name}</p>}
      <nav class="p-tabs" aria-label="This client">
        {TABS.map(([key, text]) => <Link key={key} to={`/clients/${id}/${key}`} aria-current={tab === key ? 'page' : undefined}>{text}</Link>)}
      </nav>
      {!data ? <Waiting error={error} retry={reload} />
        : tab === 'reports' ? <Reports files={data.files} who={data.people[0]?.name || brand} reload={reload} uploadTo={id} />
        : tab === 'meetings' ? <ClientMeetings {...data} reload={reload} />
        : tab === 'people' ? <Access {...data} reload={reload} />
        : <Documents files={data.files} who={data.people[0]?.name || brand} reload={reload} uploadTo={id} />}
    </>
  );
}

function ClientMeetings({ meetings, advisors, client, people, reload }) {
  const nameOf = (m) => m.who || people[0]?.name || client.brand;
  const withAdvisor = (m) => `${nameOf(m)} and ${firstName(advisors.find((a) => a.id === m.advisorId)?.name || 'an advisor')}`;
  const { onMove, onCancel, dialogs } = useMeetingActions({ advisors, reload, nameOf });
  const next = upcoming(meetings), before = past(meetings);
  return (
    <>
      {next.length
        ? <ul class="p-rows" role="list">{next.map((m) => <MeetingRow key={m.id} meeting={m} withName={withAdvisor(m)} onMove={onMove} onCancel={onCancel} />)}</ul>
        : <p class="p-empty">No meeting booked. {firstName(nameOf({}))} can pick a time in the portal.</p>}
      {before.length > 0 && (
        <section class="p-section" aria-labelledby="past-title">
          <h2 class="p-h2" id="past-title">Past meetings</h2>
          <ul class="p-rows" role="list">{before.map((m) => <MeetingRow key={m.id} meeting={m} withName={withAdvisor(m)} />)}</ul>
        </section>
      )}
      {dialogs}
    </>
  );
}

function Access({ client, people, advisors, files, reload }) {
  const { api, me, say, go, known } = usePortal();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [pausing, setPausing] = useState(false);
  const [ending, setEnding] = useState(false);
  const change = async (what, done) => { try { await api.changeClient(client.id, what); await reload(); say(done); } catch (e) { say(e.message); } };
  return (
    <>
      <div class="p-bar"><Button onClick={() => setAdding(true)}>Add a person</Button></div>
      <ul class="p-rows" role="list">
        {people.map((p) => (
          <li class="p-row" key={p.id}>
            <Portrait person={p} class="p-portrait--small" />
            <div class="p-row-text">
              <p class="p-row-title">{p.name}</p>
              <p class="p-facts"><span>{p.email}</span><span>{p.lastSeenAt ? `Signed in ${onDay(p.lastSeenAt, me.zone)}` : `Invited ${onDay(p.invitedAt, me.zone)}, not signed in yet`}</span></p>
              {!p.lastSeenAt && <div class="p-links"><button class="p-link" type="button" onClick={async () => { try { await api.invite(p.id); await reload(); say(`A new invitation is on its way to ${p.email}.`); } catch (e) { say(e.message); } }}>Send the invitation again</button></div>}
            </div>
            {people.length > 1 && <div class="p-tools"><button class="p-tool" type="button" aria-label={`Remove ${p.name}`} onClick={() => setRemoving(p)}><Icon name="remove" /></button></div>}
          </li>
        ))}
      </ul>
      <section class="p-section" aria-labelledby="who-title">
        <h2 class="p-h2" id="who-title">Advisor</h2>
        <Field label={`Who looks after ${client.brand}`}>{(a) => (
          <select {...a} value={client.advisorId} onChange={(e) => change({ advisorId: e.currentTarget.value }, 'Advisor changed.')}>{advisors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
        )}</Field>
      </section>
      <section class="p-section" aria-labelledby="pause-title">
        <h2 class="p-h2" id="pause-title">{client.paused ? 'Access is paused' : 'Pause access'}</h2>
        <p>{client.paused ? 'Nobody at this brand can sign in. Their files are kept.' : 'Nobody at this brand will be able to sign in until you turn access back on. Their files are kept.'}</p>
        <div class="p-actions">
          {client.paused
            ? <Button kind="quiet" onClick={() => change({ paused: false }, 'Access is back on.')}>Turn access back on</Button>
            : <Button kind="quiet" onClick={() => setPausing(true)}>Pause access</Button>}
        </div>
      </section>
      {me.owner && (
        <section class="p-section" aria-labelledby="end-title">
          <h2 class="p-h2" id="end-title">Remove this client</h2>
          <p>This deletes {client.brand} from the portal, with every document, report and meeting.</p>
          <div class="p-actions"><Button kind="quiet" onClick={() => setEnding(true)}>Remove client</Button></div>
        </section>
      )}
      {adding && <AddPerson client={client} onClose={() => setAdding(false)} reload={reload} />}
      {removing && <Confirm title={`Remove ${removing.name}?`} yes="Remove" no="Keep" onClose={() => setRemoving(null)} act={async () => { await api.removePerson(removing.id); await reload(); say(`${removing.name} was removed.`); }}><p>They won’t be able to sign in any more. Files they added stay.</p></Confirm>}
      {pausing && <Confirm title="Pause access?" yes="Pause access" no="Leave it on" onClose={() => setPausing(false)} act={async () => { await api.changeClient(client.id, { paused: true }); await reload(); say('Access is paused.'); }}><p>Anyone at {client.brand} who is signed in now is signed out.</p></Confirm>}
      {ending && (
        <Confirm title={`Remove ${client.brand}?`} yes="Remove client" no="Keep" onClose={() => setEnding(false)}
          act={async () => { await api.removeClient(client.id); known.delete('clients'); known.delete('space:' + client.id); go('/'); say(`${client.brand} was removed.`); }}>
          <p>{files.length ? `${count(files.length, 'file')} and everything else here will be deleted.` : 'Everything here will be deleted.'} This can’t be undone.</p>
        </Confirm>
      )}
    </>
  );
}

function AddPerson({ client, onClose, reload }) {
  const { api, say } = usePortal();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState({});
  const [busy, setBusy] = useState(false);
  async function add(e) {
    e.preventDefault();
    if (busy) return;
    const wrong = {};
    if (!name.trim()) wrong.name = 'Enter their name.';
    if (!EMAIL.test(email.trim())) wrong.email = 'Enter an email address, like name@example.com.';
    setError(wrong);
    if (Object.keys(wrong).length) return;
    setBusy(true);
    try { await api.addPerson(client.id, { name, email }); await reload(); onClose(); say(`The invitation is on its way to ${email.trim()}.`); }
    catch (problem) { setError({ email: problem.message }); setBusy(false); }
  }
  return (
    <Dialog title="Add a person" onClose={onClose}>
      <form class="p-form" onSubmit={add} noValidate>
        <p>They’ll see everything {client.brand} sees.</p>
        <Field label="Name" error={error.name}>{(a) => <input {...a} type="text" autocomplete="off" maxLength={120} value={name} onInput={(e) => setName(e.currentTarget.value)} />}</Field>
        <Field label="Email" error={error.email}>{(a) => <input {...a} type="email" autocomplete="off" inputmode="email" autocapitalize="none" maxLength={200} value={email} onInput={(e) => setEmail(e.currentTarget.value)} />}</Field>
        <div class="p-actions"><Button type="submit" busy={busy}>{busy ? 'Adding' : 'Add and invite'}</Button><Button kind="quiet" onClick={onClose}>Cancel</Button></div>
      </form>
    </Dialog>
  );
}

/* ---- An advisor's own meetings ---- */

function Agenda() {
  const { api, me } = usePortal();
  const { data, error, reload } = useData('agenda', () => api.agenda());
  const actions = useMeetingActions({ advisors: data?.advisors || [], reload, nameOf: (m) => m.who });
  if (!data) return <><Title>Meetings</Title><Waiting error={error} retry={reload} /></>;
  const next = upcoming(data.meetings);
  const days = [...new Set(next.map((m) => dayKey(m.startsAt, me.zone)))];
  return (
    <>
      <Title>Meetings</Title>
      {!data.calendar && <p class="p-notice">Your Google Calendar isn’t connected, so clients can book over other plans. <Link class="p-link" to="/settings">Connect it</Link></p>}
      {days.length ? days.map((key) => {
        const list = next.filter((m) => dayKey(m.startsAt, me.zone) === key);
        return (
          <section class="p-section p-section--day" key={key} aria-labelledby={'day-' + key}>
            <h2 class="p-h2" id={'day-' + key}>{longDay(list[0].startsAt, me.zone)}</h2>
            <ul class="p-rows" role="list">
              {list.map((m) => (
                <li class="p-row p-row--meeting" key={m.id}>
                  <span class="p-hour">{time(m.startsAt, me.zone)}</span>
                  <div class="p-row-text">
                    <Link class="p-row-title" to={`/clients/${m.clientId}/documents`}>{m.brand}</Link>
                    <p class="p-facts"><span>{m.who}</span>{m.topic && <span>{m.topic}</span>}</p>
                    <div class="p-links">
                      {m.callUrl && <a class="p-link" href={m.callUrl} target="_blank" rel="noopener" onClick={(e) => { if (api.sample) e.preventDefault(); }}>Join video call</a>}
                      <button class="p-link" type="button" onClick={() => actions.onMove(m)}>Change time</button>
                      <button class="p-link" type="button" onClick={() => actions.onCancel(m)}>Cancel</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      }) : <p class="p-empty">Nothing booked. Clients pick from the hours you set in <Link class="p-link" to="/settings">Settings</Link>.</p>}
      {actions.dialogs}
    </>
  );
}

/* ---- Settings ---- */

const DAYS = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday'], [0, 'Sunday']];
const STARTS = Array.from({ length: 33 }, (_, i) => 360 + i * 30);        // 6:00 AM to 10:00 PM

function Settings() {
  const { api } = usePortal();
  const { data, error, reload } = useData('settings', () => api.settings());
  if (!data) return <><Title>Settings</Title><Waiting error={error} retry={reload} /></>;
  return (
    <>
      <Title>Settings</Title>
      <Hours data={data} reload={reload} />
      <Google data={data} reload={reload} />
      {data.team && <Team data={data} reload={reload} />}
    </>
  );
}

function Hours({ data, reload }) {
  const { api, say } = usePortal();
  const [hours, setHours] = useState(data.hours);
  const [length, setLength] = useState(data.length);
  const [notice, setNotice] = useState(data.notice);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (day, value) => setHours(hours.map((h, i) => (i === day ? value : h)));
  const changed = JSON.stringify([hours, length, notice]) !== JSON.stringify([data.hours, data.length, data.notice]);
  async function save() {
    setBusy(true); setError('');
    try { await api.saveSettings({ hours, length, notice }); await reload(); say('Your meeting hours are saved.'); } catch (e) { setError(e.message); }
    setBusy(false);
  }
  return (
    <section class="p-section p-section--first" aria-labelledby="hours-title">
      <h2 class="p-h2" id="hours-title">When clients can book you</h2>
      <ul class="p-hours" role="list">
        {DAYS.map(([day, name]) => {
          const open = hours[day];
          return (
            <li key={day}>
              <Tick name={name} checked={!!open} onChange={(on) => set(day, on ? [540, 1020] : null)}><span class="p-long">{name}</span><span class="p-short">{name.slice(0, 3)}</span></Tick>
              {open ? (
                <span class="p-range">
                  <select class="control" aria-label={`${name} from`} value={open[0]} onChange={(e) => { const from = Number(e.currentTarget.value); set(day, [from, Math.max(open[1], from + 30)]); }}>{STARTS.slice(0, -1).map((m) => <option key={m} value={m}>{clockTime(m)}</option>)}</select>
                  <span>to</span>
                  <select class="control" aria-label={`${name} to`} value={open[1]} onChange={(e) => set(day, [open[0], Number(e.currentTarget.value)])}>{STARTS.filter((m) => m > open[0]).map((m) => <option key={m} value={m}>{clockTime(m)}</option>)}</select>
                </span>
              ) : <span class="p-off">Not available</span>}
            </li>
          );
        })}
      </ul>
      <Choice label="Meeting length" options={[[15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 hour']]} value={length} onChange={(v) => setLength(Number(v))} />
      <Field label="Clients have to book at least">{(a) => (
        <select {...a} value={notice} onChange={(e) => setNotice(Number(e.currentTarget.value))}>{[[2, '2 hours ahead'], [12, '12 hours ahead'], [24, '1 day ahead'], [48, '2 days ahead'], [168, '1 week ahead']].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      )}</Field>
      <p class="p-note">All hours are {zoneName(data.zone)}.</p>
      {error && <p class="field-error" role="alert">{error}</p>}
      <div class="p-actions"><Button busy={busy} onClick={save} kind={changed ? '' : 'quiet'}>{busy ? 'Saving' : 'Save hours'}</Button></div>
    </section>
  );
}

function Google({ data, reload }) {
  const { api, say } = usePortal();
  if (data.canConnect === false) return null;           // not set up at Google yet
  return (
    <section class="p-section" aria-labelledby="google-title">
      <h2 class="p-h2" id="google-title">Google Calendar</h2>
      {data.google
        ? <p>Connected as {data.google}. Times you’re busy are hidden from clients, and bookings land in your calendar with a video link.</p>
        : <p>Connect it so clients only see times you’re free, and bookings land in your calendar with a video link.</p>}
      <div class="p-actions">
        {data.google
          ? <Button kind="quiet" onClick={async () => { try { await api.disconnectGoogle(); await reload(); say('Google Calendar is disconnected.'); } catch (e) { say(e.message); } }}>Disconnect</Button>
          : <Button onClick={() => (api.sample ? say('In the live portal, this opens Google’s sign-in.') : window.location.assign(api.googleAddress))}>Connect Google Calendar</Button>}
      </div>
    </section>
  );
}

function Team({ data, reload }) {
  const { api, me, say } = usePortal();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null);
  return (
    <section class="p-section" aria-labelledby="team-title">
      <h2 class="p-h2" id="team-title">Advisors</h2>
      <ul class="p-rows" role="list">
        {data.team.map((a) => (
          <li class="p-row" key={a.id}>
            <Portrait person={a} class="p-portrait--small" />
            <div class="p-row-text"><p class="p-row-title">{a.name}</p><p class="p-facts"><span>{a.title}</span><span>{a.email}</span></p></div>
            {a.id !== me.id && <div class="p-tools"><button class="p-tool" type="button" aria-label={`Remove ${a.name}`} onClick={() => setRemoving(a)}><Icon name="remove" /></button></div>}
          </li>
        ))}
      </ul>
      <div class="p-actions"><Button kind="quiet" onClick={() => setAdding(true)}>Add an advisor</Button></div>
      {adding && <AddAdvisor onClose={() => setAdding(false)} reload={reload} />}
      {removing && <Confirm title={`Remove ${removing.name}?`} yes="Remove" no="Keep" onClose={() => setRemoving(null)} act={async () => { await api.removeAdvisor(removing.id); await reload(); say(`${removing.name} was removed. Their clients are now yours.`); }}><p>They won’t be able to sign in any more. Their clients move to you, and their coming meetings are cancelled.</p></Confirm>}
    </section>
  );
}

function AddAdvisor({ onClose, reload }) {
  const { api, say } = usePortal();
  const [form, setForm] = useState({ name: '', title: '', email: '' });
  const [error, setError] = useState({});
  const [busy, setBusy] = useState(false);
  const bind = (key) => ({ value: form[key], onInput: (e) => setForm({ ...form, [key]: e.currentTarget.value }) });
  async function add(e) {
    e.preventDefault();
    if (busy) return;
    const wrong = {};
    if (!form.name.trim()) wrong.name = 'Enter their name.';
    if (!form.title.trim()) wrong.title = 'Enter their title. Clients see it.';
    if (!EMAIL.test(form.email.trim())) wrong.email = 'Enter an email address, like name@example.com.';
    setError(wrong);
    if (Object.keys(wrong).length) return;
    setBusy(true);
    try { await api.addAdvisor(form); await reload(); onClose(); say(`The invitation is on its way to ${form.email.trim()}.`); }
    catch (problem) { setError({ email: problem.message }); setBusy(false); }
  }
  return (
    <Dialog title="Add an advisor" onClose={onClose}>
      <form class="p-form" onSubmit={add} noValidate>
        <p>Advisors can see every client.</p>
        <Field label="Name" error={error.name}>{(a) => <input {...a} type="text" autocomplete="off" maxLength={120} {...bind('name')} />}</Field>
        <Field label="Title" error={error.title}>{(a) => <input {...a} type="text" autocomplete="off" maxLength={80} {...bind('title')} />}</Field>
        <Field label="Email" error={error.email}>{(a) => <input {...a} type="email" autocomplete="off" inputmode="email" autocapitalize="none" maxLength={200} {...bind('email')} />}</Field>
        <div class="p-actions"><Button type="submit" busy={busy}>{busy ? 'Adding' : 'Add and invite'}</Button><Button kind="quiet" onClick={onClose}>Cancel</Button></div>
      </form>
    </Dialog>
  );
}
