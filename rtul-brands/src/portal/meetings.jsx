// Meetings: the next one, picking an open time, moving and cancelling.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Confirm, Dialog, Field, Icon, Portrait, usePortal } from './ui.jsx';
import { dayNumber, firstName, longDay, longWeekday, monthShort, shortDay, time, weekday, zoneName } from './format.js';
import { dayKey, wall } from './time.js';

export const upcoming = (meetings, now = Date.now()) => meetings.filter((m) => m.endsAt > now).sort((a, b) => a.startsAt - b.startsAt);
export const past = (meetings, now = Date.now()) => meetings.filter((m) => m.endsAt <= now).sort((a, b) => b.startsAt - a.startsAt);

/** The dark pane: the one thing on the home screen that stands out. */
export function NextMeeting({ meeting, withName, onMove, onCancel, children }) {
  const { me } = usePortal();
  if (!meeting) return <section class="p-pane" aria-labelledby="next-meeting"><p class="p-pane-label">Next meeting</p><h2 id="next-meeting">Nothing booked</h2>{children}</section>;
  return (
    <section class="p-pane" aria-labelledby="next-meeting">
      <p class="p-pane-label">Next meeting</p>
      <h2 id="next-meeting">{longDay(meeting.startsAt, me.zone)}</h2>
      <p class="p-pane-line">{time(meeting.startsAt, me.zone)} with {withName}</p>
      {meeting.topic && <p class="p-pane-topic">{meeting.topic}</p>}
      <div class="p-pane-actions">
        <JoinLink meeting={meeting} />
        <button class="p-link" type="button" onClick={() => onMove(meeting)}>Change time</button>
        <button class="p-link" type="button" onClick={() => onCancel(meeting)}>Cancel</button>
      </div>
    </section>
  );
}

function JoinLink({ meeting }) {
  const { api, say } = usePortal();
  if (!meeting.callUrl) return null;
  return <a class="btn btn--sm btn--clear" href={meeting.callUrl} target="_blank" rel="noopener" onClick={(e) => { if (api.sample) { e.preventDefault(); say('In the live portal, this opens the video call.'); } }}>Join video call</a>;
}

export function MeetingRow({ meeting, withName, onMove, onCancel }) {
  const { me } = usePortal();
  return (
    <li class="p-row p-row--meeting">
      <span class="p-date" aria-hidden="true"><b>{dayNumber(meeting.startsAt, me.zone)}</b>{monthShort(meeting.startsAt, me.zone)}</span>
      <div class="p-row-text">
        <p class="p-row-title">{withName}</p>
        <p class="p-facts"><span class="sr-only">{longDay(meeting.startsAt, me.zone)}</span><span>{longWeekday(meeting.startsAt, me.zone)} at {time(meeting.startsAt, me.zone)}</span>{meeting.topic && <span>{meeting.topic}</span>}</p>
        {onMove && (
          <div class="p-links">
            <button class="p-link" type="button" onClick={() => onMove(meeting)}>Change time</button>
            <button class="p-link" type="button" onClick={() => onCancel(meeting)}>Cancel</button>
          </div>
        )}
      </div>
    </li>
  );
}

/* ---- Picking an open time ---- */

const part = (minutes) => (minutes < 720 ? 'Morning' : minutes < 1020 ? 'Afternoon' : 'Evening');

export function Times({ advisor, chosen, onChoose, ignore }) {
  const { api, me } = usePortal();
  const [times, setTimes] = useState(null);
  const [error, setError] = useState(null);
  const [day, setDay] = useState(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let here = true;
    setTimes(null); setError(null); setDay(null);
    api.times(advisor.id, ignore).then((list) => { if (here) { setTimes(list); setDay(list.length ? dayKey(list[0], me.zone) : null); } }, (e) => here && setError(e));
    return () => { here = false; };
  }, [advisor.id, round]);
  const days = useMemo(() => {
    const byDay = new Map();
    for (const at of times || []) { const key = dayKey(at, me.zone); if (!byDay.has(key)) byDay.set(key, []); byDay.get(key).push(at); }
    return byDay;
  }, [times]);

  if (error) return <div class="p-empty" role="alert"><p>{error.message}</p><Button small kind="quiet" onClick={() => setRound(round + 1)}>Try again</Button></div>;
  if (!times) return <p class="p-waiting" role="status">Finding open times</p>;
  if (!times.length) return <p class="p-empty">{firstName(advisor.name)} has no open times in the next three weeks.</p>;
  const today = days.get(day) || [];
  return (
    <div class="p-times">
      <div class="p-days" role="group" aria-label="Day">
        {[...days].map(([key, list]) => (
          <button class="p-day" type="button" key={key} aria-pressed={key === day} onClick={() => { setDay(key); onChoose(null); }}>
            <span class="sr-only">{longDay(list[0], me.zone)}</span>
            <span aria-hidden="true">{weekday(list[0], me.zone)}</span><b aria-hidden="true">{dayNumber(list[0], me.zone)}</b><span aria-hidden="true">{monthShort(list[0], me.zone)}</span>
          </button>
        ))}
      </div>
      {['Morning', 'Afternoon', 'Evening'].map((name) => {
        const list = today.filter((at) => part(wall(at, me.zone).minutes) === name);
        return list.length > 0 && (
          <div class="p-part" key={name} role="group" aria-label={name}>
            <p class="p-label" aria-hidden="true">{name}</p>
            <div class="p-slots">{list.map((at) => <button class="p-slot" type="button" key={at} aria-pressed={at === chosen} onClick={() => onChoose(at)}>{time(at, me.zone)}</button>)}</div>
          </div>
        );
      })}
      <p class="p-note">{advisor.length}-minute meetings, shown in {zoneName(me.zone)}.</p>
    </div>
  );
}

export function Book({ advisors: everyone, usual, clientId, reload }) {
  const { api, me, say } = usePortal();
  const [advisorId, setAdvisorId] = useState(usual);
  const [chosen, setChosen] = useState(null);
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [round, setRound] = useState(0);        // counts bookings, so the times are asked for again after each one
  const advisors = [...everyone].sort((a, b) => (b.id === usual) - (a.id === usual));        // their own advisor first
  const advisor = advisors.find((a) => a.id === advisorId) || advisors[0];
  async function book() {
    setBusy(true); setError('');
    try {
      await api.book({ advisorId: advisor.id, startsAt: chosen, topic: topic.trim(), clientId });
      say(`Booked for ${shortDay(chosen, me.zone)} at ${time(chosen, me.zone)}. The invitation is on its way.`);
      setChosen(null); setTopic(''); setRound(round + 1);
      await reload();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { setError(e.message); if (e.code === 'taken') { setChosen(null); setRound(round + 1); } }
    setBusy(false);
  }
  return (
    <div class="p-book">
      {advisors.length > 1 && (
        <fieldset class="p-who">
          <legend class="p-label">Who with</legend>
          {advisors.map((a) => (
            <label class="p-who-one" key={a.id}>
              <input type="radio" name="advisor" checked={a.id === advisor.id} onChange={() => { setAdvisorId(a.id); setChosen(null); }} />
              <Portrait person={a} />
              <span><b>{a.name}</b><small>{a.title}</small></span>
            </label>
          ))}
        </fieldset>
      )}
      <Times key={round} advisor={advisor} chosen={chosen} onChoose={setChosen} />
      {error && <p class="field-error" role="alert">{error}</p>}
      {chosen && (
        <div class="p-confirm">
          <Field label="What would you like to talk about?" hint="Optional">{(a) => <input {...a} type="text" maxLength={200} value={topic} onInput={(e) => setTopic(e.currentTarget.value)} />}</Field>
          <Button busy={busy} onClick={book}>{busy ? 'Booking' : `Book ${shortDay(chosen, me.zone)} at ${time(chosen, me.zone)}`}</Button>
        </div>
      )}
    </div>
  );
}

/** Moving and cancelling, the same wherever meetings are listed. */
export function useMeetingActions({ advisors, reload, nameOf }) {
  const { api, me, say } = usePortal();
  const [moving, setMoving] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const dialogs = (
    <>
      {moving && <Move meeting={moving} advisor={advisors.find((a) => a.id === moving.advisorId)} name={nameOf(moving)} onClose={() => setMoving(null)} reload={reload} />}
      {cancelling && (
        <Confirm title="Cancel this meeting?" yes="Cancel the meeting" onClose={() => setCancelling(null)}
          act={async () => { await api.cancel(cancelling.id); await reload(); say('The meeting was cancelled.'); }}>
          <p>{longDay(cancelling.startsAt, me.zone)} at {time(cancelling.startsAt, me.zone)} with {nameOf(cancelling)}. They’ll get an email.</p>
        </Confirm>
      )}
    </>
  );
  return { onMove: setMoving, onCancel: setCancelling, dialogs };
}

function Move({ meeting, advisor, name, onClose, reload }) {
  const { api, me, say } = usePortal();
  const [chosen, setChosen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function move() {
    setBusy(true); setError('');
    try { await api.move(meeting.id, chosen); await reload(); onClose(); say(`Moved to ${shortDay(chosen, me.zone)} at ${time(chosen, me.zone)}.`); }
    catch (e) { setError(e.message); setBusy(false); setChosen(null); }
  }
  return (
    <Dialog title="Change the time" onClose={onClose}>
      <div class="p-dialog-text"><p>With {name}. Now {longDay(meeting.startsAt, me.zone)} at {time(meeting.startsAt, me.zone)}.</p></div>
      <Times advisor={advisor} chosen={chosen} onChoose={setChosen} ignore={meeting.id} />
      {error && <p class="field-error" role="alert">{error}</p>}
      <div class="p-actions">
        {chosen && <Button busy={busy} onClick={move}>{busy ? 'Moving' : `Move to ${shortDay(chosen, me.zone)} at ${time(chosen, me.zone)}`}</Button>}
        <Button kind="quiet" onClick={onClose}>Keep the time</Button>
      </div>
    </Dialog>
  );
}
