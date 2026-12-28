// The emails the portal sends, through Resend. Each one says one thing, with one button.
import { firstName, longDay, monthOf, shortDay, time, zoneName } from '../format.js';

const INK = '#0a3237', FOG = '#d6e4e1', CLEAR = '#f1fbf8';
const safe = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** One email as a web page and as plain text. lines are paragraphs; a big line stands out, like the sign-in code. */
function write({ title, lines, big, button, foot }) {
  const text = [title, ...(big ? [big] : []), ...lines, ...(button ? [`${button[0]}: ${button[1]}`] : []), ...(foot ? [foot] : []), 'RTUL BRANDS LLC, New York'].join('\n\n');
  const p = (line, style = '') => `<p style="margin:0 0 16px;font:400 16px/1.55 'Helvetica Neue',Helvetica,Arial,sans-serif;color:${INK};${style}">${safe(line)}</p>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${safe(title)}</title></head>
<body style="margin:0;padding:0;background:${FOG}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${FOG}"><tr><td align="center" style="padding:32px 16px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px"><tr><td style="padding:0 4px 20px;font:600 13px/1 'Helvetica Neue',Helvetica,Arial,sans-serif;letter-spacing:.2em;color:${INK}">RTUL BRANDS</td></tr>
<tr><td style="background:#ffffff;border-radius:22px;padding:32px 28px 28px">
<h1 style="margin:0 0 18px;font:400 27px/1.2 Georgia,'Times New Roman',serif;letter-spacing:-.01em;color:${INK}">${safe(title)}</h1>
${big ? `<p style="margin:0 0 18px;padding:16px 20px;background:${CLEAR};border-radius:14px;font:600 30px/1.2 'Helvetica Neue',Helvetica,Arial,sans-serif;letter-spacing:.16em;color:${INK}">${safe(big)}</p>` : ''}
${lines.map((line) => p(line)).join('\n')}
${button ? `<p style="margin:24px 0 8px"><a href="${safe(button[1])}" style="display:inline-block;padding:15px 26px;border-radius:999px;background:${INK};color:${CLEAR};font:600 16px/1.2 'Helvetica Neue',Helvetica,Arial,sans-serif;text-decoration:none">${safe(button[0])}</a></p>` : ''}
${foot ? p(foot, 'margin:20px 0 0;font-size:14px') : ''}
</td></tr><tr><td style="padding:20px 4px 0;font:400 13px/1.5 'Helvetica Neue',Helvetica,Arial,sans-serif;color:${INK}">RTUL BRANDS LLC, New York</td></tr></table>
</td></tr></table></body></html>`;
  return { html, text };
}

/** A calendar invitation as a file, for when Google Calendar isn't connected and can't send its own. */
export function invitation({ meeting, advisor, person, cancelled, now, portal }) {
  const stamp = (at) => new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const plain = (text) => String(text).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RTUL BRANDS//Client portal//EN', `METHOD:${cancelled ? 'CANCEL' : 'REQUEST'}`, 'BEGIN:VEVENT',
    `UID:${meeting.id}@rtulbrands.com`, `SEQUENCE:${meeting.round}`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(meeting.startsAt)}`, `DTEND:${stamp(meeting.endsAt)}`,
    `SUMMARY:${plain(`RTUL BRANDS: ${firstName(person.name)} and ${firstName(advisor.name)}`)}`, `DESCRIPTION:${plain([meeting.topic, `Change or cancel it in the portal: ${portal}`].filter(Boolean).join('\n'))}`,
    `ORGANIZER;CN=${plain(advisor.name)}:mailto:${advisor.email}`, `ATTENDEE;CN=${plain(person.name)};ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED:mailto:${person.email}`,
    `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`, 'END:VEVENT', 'END:VCALENDAR',
  ];
  // The format wants lines of at most 75 bytes, carried on with a space.
  const fold = (line) => { const out = []; let now = ''; for (const c of line) { if (Buffer.byteLength(now + c) > 73) { out.push(now); now = ' '; } now += c; } return [...out, now].join('\r\n'); };
  return { filename: 'meeting.ics', content: Buffer.from(lines.map(fold).join('\r\n') + '\r\n').toString('base64'), content_type: `text/calendar; charset=utf-8; method=${cancelled ? 'CANCEL' : 'REQUEST'}` };
}

export function makeMail({ key, from, portal }) {
  async function send({ to, subject, replyTo, attachments, ...content }) {
    const { html, text } = write(content);
    const answer = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, html, text, ...(replyTo ? { reply_to: replyTo } : {}), ...(attachments ? { attachments } : {}) }),
    });
    if (!answer.ok) throw new Error(`Resend answered ${answer.status}: ${(await answer.text()).slice(0, 300)}`);
  }
  const open = ['Open the portal', portal];
  const when = (meeting, zone) => `${longDay(meeting.startsAt, zone)} at ${time(meeting.startsAt, zone)} (${zoneName(zone)})`;
  const short = (meeting, zone) => `${shortDay(meeting.startsAt, zone)} at ${time(meeting.startsAt, zone)}`;

  return {
    code: ({ to, code }) => send({
      to, subject: `${code.slice(0, 3)} ${code.slice(3)} is your RTUL BRANDS sign-in code`,
      title: 'Your sign-in code', big: `${code.slice(0, 3)} ${code.slice(3)}`,
      lines: ['Enter it on the client portal’s sign-in page. It works for 10 minutes.'],
      foot: 'If you didn’t ask for this, you can ignore it. Nobody can sign in without the code.',
    }),
    inviteClient: ({ person, brand, by }) => send({
      to: person.email, replyTo: by.email, subject: `${firstName(by.name)} invited you to the RTUL BRANDS client portal`,
      title: `Welcome, ${firstName(person.name)}`,
      lines: [`This is where you’ll find documents and reports for ${brand}, and book meetings with your advisor.`, `Sign in with this email address, ${person.email}. There’s no password: each time, we’ll email you a code.`],
      button: open,
    }),
    inviteAdvisor: ({ person, by }) => send({
      to: person.email, replyTo: by.email, subject: `${firstName(by.name)} added you as an advisor at RTUL BRANDS`,
      title: `Welcome, ${firstName(person.name)}`,
      lines: ['In the client portal you can see every client, share documents and reports, and set the hours clients can book you.', `Sign in with this email address, ${person.email}. There’s no password: each time, we’ll email you a code. Then connect your Google Calendar in Settings.`],
      button: open,
    }),
    files: ({ person, by, brand, files }) => {
      const name = (f) => (f.month ? `${f.title}, ${monthOf(f.month).name} ${monthOf(f.month).year}` : f.title);
      const what = files.length === 1 ? files[0].title : `${files.length} files`;
      const did = by.role === 'advisor' ? `${firstName(by.name)} added ${what}` : `${by.name} uploaded ${what}`;
      return send({
        to: person.email, replyTo: by.email, subject: by.role === 'advisor' ? did : `${brand}: ${did}`, title: did,
        lines: [files.length === 1 ? `${name(files[0])} is in the portal${by.role === 'advisor' ? '' : `, under ${brand}`}.` : `In the portal${by.role === 'advisor' ? '' : `, under ${brand}`}: ${files.map(name).join('; ')}.`],
        button: open,
      });
    },
    /** what: booked, moved or cancelled. to is the advisor or the client. file: attach a calendar invitation. */
    meeting: ({ what, meeting, before, to, advisor, person, brand, by, file, now, leaving }) => {
      const other = to.id === advisor.id ? person : advisor, zone = to.zone;
      const title = { booked: 'Your meeting is booked', moved: 'Your meeting has a new time', cancelled: 'Your meeting was cancelled' }[what];
      const lead = { booked: 'Booked', moved: 'New time', cancelled: 'Cancelled' }[what];
      const who = to.id === advisor.id ? `${other.name} of ${brand}` : firstName(other.name);
      return send({
        to: to.email, replyTo: other.email, subject: `${lead}: ${short(meeting, zone)} with ${to.id === advisor.id ? other.name : firstName(other.name)}`, title,
        lines: [
          `${when(meeting, zone)} with ${who}.`,
          ...(what === 'moved' && before ? [`It was ${longDay(before, zone)} at ${time(before, zone)}.`] : []),
          ...(meeting.topic ? [`To talk about: ${meeting.topic}`] : []),
          ...(meeting.callUrl && what !== 'cancelled' ? [`Video call: ${meeting.callUrl}`] : []),
          ...(what === 'cancelled' ? [`${by.id === to.id ? 'You' : firstName(by.name)} cancelled it.${to.id === advisor.id || leaving ? '' : ' You can pick another time in the portal.'}`] : ['Need another time? Change or cancel it in the portal.']),
        ],
        ...(leaving ? {} : { button: open }),
        ...(file ? { attachments: [invitation({ meeting, advisor, person, cancelled: what === 'cancelled', now, portal })] } : {}),
      });
    },
    calendarLost: ({ person }) => send({
      to: person.email, subject: 'Your Google Calendar is no longer connected to the client portal',
      title: 'Connect your calendar again', lines: ['Google stopped letting the portal read your calendar. Until you connect it again, clients can book over your other plans.'],
      button: ['Open Settings', `${portal}#/settings`],
    }),
    newEmail: ({ to, email }) => send({
      to, subject: 'Your sign-in email for the RTUL BRANDS client portal changed',
      title: 'Your sign-in email changed', lines: [`From now on you sign in with ${email}.`, 'If this wasn’t you, reply to this email right away.'],
    }),
  };
}
