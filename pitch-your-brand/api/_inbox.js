// Files an application in the Google Form "Pitch Your Brand applications". That form fills its linked
// spreadsheet and emails its owner. It is the only place applications go, so it has to stay published.
const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSdBxVSzW4ZIAf0MWHVUGh87FK9OEgsJb8_QlPABX1Th3PD-Tw/formResponse?hl=en';

// column in the spreadsheet: its question in the Google Form
const QUESTIONS = {
  name: 480941735,
  email: 1999659374,
  brand: 958837142,
  category: 1735174115,
  website: 304287674,
  instagram: 1093817378,
  founded: 1844551163,
  stage: 1934094488,
  revenue: 1654614660,
  capital: 122131760,
  about: 2038045470,
  pitch: 1023116939,
  use: 1665220126,
};

// fill({ text, link, list }) turns what the site's form sent into { column: answer }.
//   text(field, longest, required)  one answer, trimmed and cut to length
//   link(field, longest, required)  the same for a web address, with https:// in front so it opens from the sheet
//   list(field)                     the ticked choices
module.exports = (fill) => async (req, res) => {
  const fail = (code, message) => res.status(code).json({ ok: false, message });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return fail(405, 'Applications are sent from the form on the site.');
  }

  let sent;
  try { sent = req.body; } catch { /* not JSON */ }
  if (!sent || typeof sent !== 'object' || Array.isArray(sent)) return fail(400, 'No application was sent.');
  if (typeof sent._trap === 'string' && sent._trap.trim()) return fail(400, 'No application was sent.'); // a box people never see: a robot filled it in

  const missing = [];
  const text = (field, longest, required = false) => {
    const answer = typeof sent[field] === 'string' ? sent[field].trim().slice(0, longest) : '';
    if (required && !answer) missing.push(field);
    return answer;
  };
  const link = (field, longest, required) => {
    const answer = text(field, longest, required);
    return answer && !/^https?:\/\//i.test(answer) && !answer.startsWith('@') ? `https://${answer}` : answer;
  };
  const list = (field) => (Array.isArray(sent[field]) ? sent[field] : [])
    .filter((choice) => typeof choice === 'string' && choice.trim()).slice(0, 8).map((choice) => choice.trim().slice(0, 60));

  const row = fill({ text, link, list });
  if (missing.length) return fail(400, `These answers are missing: ${missing.join(', ')}.`);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(row.email)) return fail(400, 'The email address is not valid.');

  const answers = new URLSearchParams();
  for (const [column, answer] of Object.entries(row)) if (answer) answers.set(`entry.${QUESTIONS[column]}`, answer);

  try {
    const reply = await fetch(FORM, { method: 'POST', body: answers, signal: AbortSignal.timeout(20000) });
    const page = await reply.text();
    // Google shows this page only once the response is saved. A closed or changed form gives another one.
    if (reply.ok && /usp=form_confirm|response has been recorded/i.test(page)) return res.status(200).json({ ok: true });
    console.error('Google Form did not record an application:', reply.status, new URL(reply.url).pathname);
  } catch (error) {
    console.error('Google Form could not be reached:', error.name);
  }
  return fail(502, 'The application could not be saved.');
};
