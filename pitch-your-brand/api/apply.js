// Receives an application from the form on pitchyourbrand.com and files it in the Google Form
// "Pitch Your Brand applications". That form fills its linked spreadsheet and emails its owner.
// It is the only place applications go, so it has to stay published.
const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSdBxVSzW4ZIAf0MWHVUGh87FK9OEgsJb8_QlPABX1Th3PD-Tw/formResponse?hl=en';

// site field: [question in the Google Form, longest answer, required]
const FIELDS = {
  name: [480941735, 120, true],
  email: [1999659374, 200, true],
  brand: [958837142, 160, true],
  category: [1735174115, 80, true],
  website: [304287674, 300],
  instagram: [1093817378, 120],
  founded: [1844551163, 4],
  stage: [1934094488, 80],
  revenue: [1654614660, 80],
  capital: [122131760, 80],
  about: [2038045470, 4000, true],
  pitch: [1023116939, 4000, true],
  use: [1665220126, 4000],
};

module.exports = async (req, res) => {
  const fail = (code, message) => res.status(code).json({ok: false, message});
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return fail(405, 'Applications are sent from the form on the site.');
  }

  let sent;
  try { sent = req.body; } catch { /* not JSON */ }
  if (!sent || typeof sent !== 'object') return fail(400, 'No application was sent.');

  const answers = new URLSearchParams();
  for (const [field, [question, longest, required]] of Object.entries(FIELDS)) {
    const answer = typeof sent[field] === 'string' ? sent[field].trim().slice(0, longest) : '';
    if (required && !answer) return fail(400, `This answer is missing: ${field}.`);
    if (answer) answers.set(`entry.${question}`, answer);
  }
  if (!/^[^\s@]+@[^\s@]+$/.test(sent.email.trim())) return fail(400, 'The email address is not valid.');

  try {
    const reply = await fetch(FORM, {method: 'POST', body: answers, signal: AbortSignal.timeout(20000)});
    const page = await reply.text();
    // Google shows this page only once the response is saved. A closed or changed form gives another one.
    if (reply.ok && /usp=form_confirm|response has been recorded/i.test(page)) return res.status(200).json({ok: true});
    console.error('Google Form did not record an application:', reply.status, new URL(reply.url).pathname);
  } catch (e) {
    console.error('Google Form could not be reached:', e.name);
  }
  return fail(502, 'The application could not be saved.');
};
