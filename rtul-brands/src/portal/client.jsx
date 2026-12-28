// What a client sees: home, documents, reports, meetings.
import { useState } from 'preact/hooks';
import { Button, Link, Portrait, Title, Waiting, useData, usePortal } from './ui.jsx';
import { Documents, FileRow, Reports, isNew, useFileActions } from './files.jsx';
import { Book, MeetingRow, NextMeeting, past, upcoming, useMeetingActions } from './meetings.jsx';
import { count, firstName, longDay, time } from './format.js';
import { wall } from './time.js';

export const CLIENT_PLACES = [['/', 'Home', 'home'], ['/documents', 'Documents', 'documents'], ['/reports', 'Reports', 'reports'], ['/meetings', 'Meetings', 'meetings']];

export function Client() {
  const { api, me, path } = usePortal();
  const space = useData('space', () => api.space());
  if (!space.data) return <Waiting error={space.error} retry={space.reload} />;
  const { files, advisors } = space.data;
  const props = { ...space.data, reload: space.reload };
  if (path === '/documents') return <><Title>Documents</Title><Documents files={files} who="RTUL BRANDS" reload={space.reload} uploadTo={me.clientId} /></>;
  if (path === '/reports') return <><Title>Reports</Title><Reports files={files} who="RTUL BRANDS" reload={space.reload} uploadTo={me.clientId} /></>;
  if (path === '/meetings') return <Meetings {...props} advisors={advisors} />;
  return <Home {...props} />;
}

function greeting(zone) {
  const { minutes } = wall(Date.now(), zone);
  return minutes < 720 ? 'Good morning' : minutes < 1020 ? 'Good afternoon' : 'Good evening';
}

function Home({ client, files, meetings, advisors, reload }) {
  const { me, go } = usePortal();
  const { onOpen, onRemove, dialogs } = useFileActions(reload);
  const nameOf = (m) => advisors.find((a) => a.id === m.advisorId)?.name || 'RTUL BRANDS';
  const move = useMeetingActions({ advisors, reload, nameOf });
  const next = upcoming(meetings)[0];
  const [held] = useState(() => new Set(files.filter((f) => isNew(f, me)).map((f) => f.id)));      // stays put while you look, even once opened
  const fresh = files.filter((f) => held.has(f.id) || isNew(f, me));
  const advisor = advisors.find((a) => a.id === client.advisorId) || advisors[0];
  return (
    <>
      <Title tab="Home">{greeting(me.zone)}, <span class="p-keep">{firstName(me.name)}.</span></Title>
      <div class="p-columns">
        <div>
          <NextMeeting meeting={next} withName={next && nameOf(next)} onMove={move.onMove} onCancel={move.onCancel}>
            <div class="p-pane-actions"><button class="btn btn--sm btn--clear" type="button" onClick={() => go('/meetings')}>Book a meeting</button></div>
          </NextMeeting>
          <section class="p-section" aria-labelledby="new-title">
            <h2 class="p-h2" id="new-title">New for you</h2>
            {fresh.length
              ? <ul class="p-rows" role="list">{fresh.map((file) => <FileRow key={file.id} file={file} plain onOpen={onOpen} onRemove={onRemove} />)}</ul>
              : <p class="p-empty">You’re up to date.</p>}
          </section>
        </div>
        {advisor && (
          <section class="p-section p-advisor" aria-labelledby="advisor-title">
            <h2 class="p-h2" id="advisor-title">Your advisor</h2>
            <div class="p-advisor-in">
              <Portrait person={advisor} />
              <div><p class="p-advisor-name">{advisor.name}</p><p>{advisor.title}</p></div>
            </div>
            {next && <Button kind="quiet" onClick={() => go('/meetings')}>Book a meeting</Button>}
          </section>
        )}
      </div>
      {dialogs}{move.dialogs}
    </>
  );
}

function Meetings({ client, meetings, advisors, reload }) {
  const { me } = usePortal();
  const nameOf = (m) => advisors.find((a) => a.id === m.advisorId)?.name || 'RTUL BRANDS';
  const { onMove, onCancel, dialogs } = useMeetingActions({ advisors, reload, nameOf });
  const [next, ...later] = upcoming(meetings);
  const before = past(meetings);
  return (
    <>
      <Title>Meetings</Title>
      {next && <NextMeeting meeting={next} withName={nameOf(next)} onMove={onMove} onCancel={onCancel} />}
      {later.length > 0 && <ul class="p-rows p-rows--after" role="list" aria-label="Also coming up">{later.map((m) => <MeetingRow key={m.id} meeting={m} withName={nameOf(m)} onMove={onMove} onCancel={onCancel} />)}</ul>}
      <section class="p-section" aria-labelledby="book-title">
        <h2 class="p-h2" id="book-title">Book a meeting</h2>
        <Book advisors={advisors} usual={client.advisorId} clientId={me.clientId} reload={reload} />
      </section>
      {before.length > 0 && (
        <section class="p-section" aria-labelledby="past-title">
          <h2 class="p-h2" id="past-title">Past meetings</h2>
          <ul class="p-rows" role="list">{before.map((m) => <MeetingRow key={m.id} meeting={m} withName={nameOf(m)} />)}</ul>
        </section>
      )}
      {dialogs}
    </>
  );
}
