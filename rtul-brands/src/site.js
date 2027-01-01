// The site's behaviour, on every page except the client portal (src/portal): the bar and its menu, the light that follows the
// scroll, the five numbers, the shot list, and the two applications. Without it every page can still be read and walked
// through; only the applications need it.

const doc = document;
const root = doc.documentElement;
const all = (selector, from = doc) => Array.from(from.querySelectorAll(selector));
const part = (v) => Math.max(0, Math.min(1, v));
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** Runs something that scrolls without the page's smooth scrolling. */
function atOnce(move) {
  root.style.scrollBehavior = 'auto';
  if (root.offsetHeight >= 0) move();      // reading the height first makes the line above count
  root.style.scrollBehavior = '';
}

/* ------------------------------------------------------------------
   The bar, and what follows the scroll
   The bar takes the ground of whatever is under it. Light crosses the metal name, and the statement lights up word by word.
   ------------------------------------------------------------------ */
const THEME = { white: '#ffffff', gray: '#f1f2f4', black: '#000000' };      // the grounds in site.css, for the phone's own bar
const bar = doc.querySelector('[data-bar]');
const theme = doc.querySelector('meta[name="theme-color"]');
const grounds = all('main [data-ground]');
const metal = all('[data-metal]');
const say = doc.querySelector('[data-say]');
const words = say ? say.textContent.trim().split(/\s+/).map((word) => Object.assign(doc.createElement('span'), { textContent: word })) : [];
if (say) say.replaceChildren(...words.flatMap((word) => [word, ' ']));

let asking = null;          // the part of the page with an open application in it

function follow() {
  const view = innerHeight;
  const still = calm.matches;
  metal.forEach((el) => el.style.setProperty('--lit', still ? '1' : part((view * 0.84 - el.getBoundingClientRect().top) / (view * 0.66)).toFixed(3)));
  if (say) {
    const box = say.getBoundingClientRect();
    const done = still ? 1 : (view * 0.86 - box.top) / (box.height + view * 0.3);
    words.forEach((word, i) => word.classList.toggle('is-dim', done * words.length <= i + 0.5));
  }
  const edge = bar.getBoundingClientRect().bottom + 1;
  let on = grounds[0].dataset.ground;
  grounds.forEach((el) => { if (el.getBoundingClientRect().top <= edge + ('early' in el.dataset ? 90 : 0)) on = el.dataset.ground; });
  if (bar.dataset.on !== on) bar.dataset.on = on;
  if (theme.content !== THEME[on]) theme.content = THEME[on];
  root.style.background = scrollY < view ? THEME[grounds[0].dataset.ground] : THEME.black;      // what shows when the page is pulled past its top or its end
  bar.classList.toggle('is-busy', !!asking && asking.getBoundingClientRect().top <= edge);
}
let due = false;
function soon() {
  if (due) return;
  due = true;
  requestAnimationFrame(() => { due = false; follow(); });
}
addEventListener('scroll', soon, { passive: true });
addEventListener('resize', soon);
addEventListener('pageshow', soon);
calm.addEventListener('change', soon);

/* ---- The menu, on phones and tablets ---- */
const menu = bar.querySelector('[data-menu]');
const sheet = doc.getElementById('mobile-menu');
const behind = all('main, .foot, .skip');

function setMenu(open) {
  sheet.classList.toggle('is-open', open);
  menu.setAttribute('aria-expanded', String(open));
  root.classList.toggle('is-held', open);               // the page under it stays where it is
  behind.forEach((el) => { el.inert = open; });
}
menu.addEventListener('click', () => setMenu(!sheet.classList.contains('is-open')));
bar.addEventListener('click', (event) => { if (event.target.closest('a')) setMenu(false); });
doc.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !sheet.classList.contains('is-open')) return;
  setMenu(false);
  menu.focus();
});
matchMedia('(min-width: 68.8125rem)').addEventListener('change', (event) => { if (event.matches) setMenu(false); });

/* ------------------------------------------------------------------
   Five numbers: pick one from the list, and read it
   ------------------------------------------------------------------ */
all('[data-nums]').forEach((box) => {
  const tabs = box.querySelector('[data-tabs]');
  const read = box.querySelector('[data-read]');
  const numbers = Array.from(read.children);
  const buttons = numbers.map((number, i) => {
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = number.querySelector('h3').textContent;
    button.addEventListener('click', () => pick(i));
    return button;
  });
  function pick(chosen) {
    numbers.forEach((number, i) => number.classList.toggle('is-off', i !== chosen));
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === chosen)));
  }
  tabs.append(...buttons);
  tabs.hidden = false;
  box.classList.add('is-live');
  pick(1);
  read.setAttribute('aria-live', 'polite');
});

/* ------------------------------------------------------------------
   The shot list: a strip to swipe, with two buttons for a mouse
   ------------------------------------------------------------------ */
all('[data-rail]').forEach((rail) => {
  const track = rail.querySelector('[data-track]');
  const buttons = rail.querySelector('[data-buttons]');
  const prev = rail.querySelector('[data-prev]');
  const next = rail.querySelector('[data-next-one]');
  const go = (by) => track.scrollBy({ left: by * (track.children[1].offsetLeft - track.children[0].offsetLeft), behavior: calm.matches ? 'auto' : 'smooth' });
  function update() {
    const end = track.scrollWidth - track.clientWidth;
    const atStart = track.scrollLeft < 4;
    const atEnd = track.scrollLeft > end - 4;
    buttons.hidden = end < 4;
    if (atStart && doc.activeElement === prev) next.focus();      // the button in use is about to switch off
    if (atEnd && doc.activeElement === next) prev.focus();
    prev.disabled = atStart;
    next.disabled = atEnd;
  }
  prev.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));
  track.addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
});

/* ------------------------------------------------------------------
   The two applications
   Each form carries data-endpoint, the address that files its answers (live/api). The page says "received" only after
   that address has confirmed it.
   ------------------------------------------------------------------ */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HANDLE = /^@[A-Za-z0-9._]{1,30}$/;
const BARE_HANDLE = /^@?[A-Za-z0-9._]{1,30}$/;
const WEB_LINK = /^(https?:\/\/)?([A-Za-z0-9-]+\.)+[A-Za-z]{2,}(\/\S*)?$/;
const YEAR = /^(19|20)[0-9]{2}$/;
const needed = (message) => (v) => (v ? '' : message);
const email = (v) => (!v ? 'Enter your email address.' : EMAIL.test(v) ? '' : 'Enter an email address like name@brand.com.');

/** What is filled in under one name. Ticked boxes come as one line. */
function answer(form, name) {
  const fields = all(`[name="${name}"]`, form);
  if (!/^(radio|checkbox)$/.test(fields[0].type)) return fields[0].value.trim();
  return fields.filter((field) => field.checked).map((field) => field.value).join(', ');
}

/** Everything filled in, by name, the way the address in data-endpoint expects it. Ticked boxes come as a list. */
function answers(form) {
  const given = {};
  Array.from(form.elements).forEach((field) => {
    if (!field.name || (/^(radio|checkbox)$/.test(field.type) && !field.checked)) return;
    if (field.type === 'checkbox') (given[field.name] = given[field.name] || []).push(field.value);
    else given[field.name] = (field.value || '').trim();
  });
  return given;
}

function message(title, text) {
  const heading = doc.createElement('h3');
  const line = doc.createElement('p');
  heading.textContent = title;
  line.textContent = text;
  return [heading, line];
}

/**
 * What both forms share: saying what is wrong with an answer, and sending them all.
 * questions: { name: check }, where check(answer) gives '' or the message to show.
 */
function setUpForm(form, questions, { brand, changed = () => {}, received }) {
  form.noValidate = true;       // the messages below take the place of the browser's own
  const names = Object.keys(questions);
  const cell = (name) => form.querySelector(`[data-field="${name}"]`);
  const fieldsOf = (name) => all(`[name="${name}"]`, form);
  const wrong = (name) => questions[name](answer(form, name));
  let tried = false;            // after the first press of the button, every answer is checked as it changes

  function show(name, text) {
    const error = cell(name).querySelector('.error');
    const group = cell(name).querySelector('[role="radiogroup"]');
    error.textContent = text;
    error.hidden = !text;
    (group ? [group] : fieldsOf(name)).forEach((el) => { if (text) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); });
  }
  /** Shows what is wrong with these answers, and returns the names of the ones to fix. */
  function check(which = names) {
    which.forEach((name) => show(name, wrong(name)));
    return which.filter((name) => wrong(name));
  }
  function recheck(name, loud) {
    const text = wrong(name);
    if (!text || tried || loud) show(name, text);
    changed(name);
  }
  names.forEach((name) => fieldsOf(name).forEach((field) => {
    if (/^(radio|checkbox)$/.test(field.type) || field.tagName === 'SELECT') {
      field.addEventListener('change', () => { failed.replaceChildren(); recheck(name, false); });
      return;
    }
    field.addEventListener('blur', () => recheck(name, field.value.trim() !== ''));
    field.addEventListener('input', () => {
      failed.replaceChildren();
      if (field.hasAttribute('aria-invalid')) recheck(name, true);
      else changed(name);
    });
  }));

  // Long answers: the box grows with the text, and counts where there is a limit to show.
  all('textarea', form).forEach((box) => {
    const count = doc.getElementById(`${box.id}-count`);
    box.addEventListener('input', () => {
      if (count) count.textContent = `${box.value.length} / ${box.maxLength}`;
      box.style.height = 'auto';
      box.style.height = `${box.scrollHeight + 4}px`;
    });
  });

  const button = form.querySelector('[type="submit"]');
  const label = button.textContent;
  const failed = form.querySelector('[data-failed]');
  let sending = false;

  async function send() {
    if (sending) return;
    sending = true;
    button.textContent = 'Sending…';
    button.setAttribute('aria-disabled', 'true');
    failed.replaceChildren();
    const given = answers(form);
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 30000);
    let saved = false;
    try {
      const reply = await fetch(form.dataset.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(given), signal: stop.signal });
      const result = await reply.json();
      saved = reply.ok && !!result && result.ok === true;
    } catch (error) { /* said below */ }
    clearTimeout(timer);
    sending = false;
    button.textContent = label;
    button.removeAttribute('aria-disabled');
    if (saved) {
      const sent = form.querySelector('[data-sent]');
      sent.replaceChildren(...message('Application received', `Thank you. We’ve received your application for ${given[brand]} and our team will review it. If there’s a fit, we may contact you at ${given.email}.`));
      form.querySelector('[data-questions]').hidden = true;      // the questions make way for the message
      sent.hidden = false;
      form.classList.add('sent');
      received(sent);
      return;
    }
    const box = doc.createElement('div');
    box.className = 'status is-bad';
    box.append(...message('Not sent', `Your application didn’t go through. Your answers are still here, so wait a minute and press “${label}” again.`));
    failed.replaceChildren(box);
    box.scrollIntoView({ block: 'nearest' });
  }
  return { check, wrong, send, try: () => { tried = true; } };
}

/** Puts a part of the page at the top of the screen. */
const toTop = (el) => atOnce(() => scrollTo(0, Math.round(el.getBoundingClientRect().top + scrollY)));

/* ---- The homepage: apply for a partnership, one question at a time ----
   Every question is a step in the browser's history, so the phone's own back button goes back one question. */
const KEPT = 'rtul-wants';      // what a service page's button ticks on the form, kept until the homepage is there
const PARTNERSHIP = {
  category: needed('Choose a category.'),
  lookingFor: needed('Choose at least one option.'),
  stage: needed('Choose your current stage.'),
  revenue: needed('Choose your monthly revenue.'),
  membershipShare: needed('Choose a percent range.'),
  description: needed('Describe your brand in a few sentences.'),
  brandName: needed('Enter your brand name.'),
  link: (v) => (!v ? 'Add a website or an Instagram handle.' : HANDLE.test(v) || WEB_LINK.test(v) ? '' : 'Use a link like brand.com or a handle like @brand.'),
  founderName: needed('Enter your name.'),
  email,
};

function setUpPartnership(section) {
  const rest = section.querySelector('[data-rest]');
  const form = section.querySelector('form');
  const steps = all('[data-step]', form);
  const inStep = steps.map((step) => all('[data-field]', step).map((field) => field.dataset.field));
  const share = form.querySelector('[data-field="membershipShare"]');
  const input = (name, value) => all(`[name="${name}"]`, form).find((field) => field.value === value);
  let at = 0;             // the question on screen, counted from 1; 0 while the application is folded away
  let reached = 1;        // where "Apply to pitch" picks up again
  let opener = null;      // the link that opened it
  let sent = false;
  let placed = null;      // how far down the page a question was put

  const works = setUpForm(form, PARTNERSHIP, {
    brand: 'brandName',
    changed: () => ready(at),
    received: (message) => {
      sent = true;
      toTop(section);
      message.focus({ preventScroll: true });
    },
  });

  const missing = (n) => inStep[n - 1].filter((name) => works.wrong(name));
  /** The first question that still has to be answered. */
  const first = () => { const i = steps.findIndex((step, k) => missing(k + 1).length); return i < 0 ? steps.length : i + 1; };

  // "Next" goes gray until there is an answer. Where a tap moves on by itself it is only there for the keyboard, and on the way back.
  function ready(n) {
    if (!n || n === steps.length) return;
    const button = steps[n - 1].querySelector('[data-next]');
    if (missing(n).length) button.setAttribute('aria-disabled', 'true');
    else button.removeAttribute('aria-disabled');
  }

  function show(n) {
    at = n;
    reached = n;
    asking = section;
    rest.hidden = true;
    form.hidden = false;
    steps.forEach((step, i) => { step.hidden = i !== n - 1; });
    form.querySelector('[data-count]').textContent = `${n} / ${steps.length}`;
    form.querySelector('[data-count-said]').textContent = `Question ${n} of ${steps.length}`;
    const step = steps[n - 1];
    if ('auto' in step.dataset) step.querySelector('[data-next-row]').hidden = missing(n).length > 0;
    ready(n);
    toTop(section);
    placed = scrollY;
    step.querySelector('h2').focus({ preventScroll: true });
    follow();
  }

  function fold() {
    at = 0;
    asking = null;
    form.hidden = true;
    rest.hidden = false;
    follow();
  }

  // The browser would put each question back where it was left; they all start at the top instead.
  const add = (state) => { history.pushState(state, '', '#apply'); history.scrollRestoration = 'manual'; };
  const here = () => (history.state && history.state.step ? history.state : { step: 0, depth: 0 });

  function goTo(n) {
    if (here().step === n && at === n) { show(n); return; }
    if (!at) history.replaceState({ y: Math.round(scrollY) }, '');
    add({ step: n, before: at, depth: at ? here().depth + 1 : 1 });
    show(n);
  }

  function begin(wants, link) {
    if (sent) { toTop(section); return; }
    opener = link;
    if (wants) input('lookingFor', wants).checked = true;
    goTo(wants ? Math.min(2, first()) : Math.min(reached, first()));
  }

  function next() {
    const bad = works.check(inStep[at - 1]);
    if (!bad.length) { goTo(at + 1); return; }
    fix(bad[0]);
  }

  function fix(name) {
    const field = all(`[name="${name}"]`, form)[0];
    const box = form.querySelector(`[data-field="${name}"]`).getBoundingClientRect();
    field.focus({ preventScroll: true });
    scrollTo({ top: scrollY + Math.max(section.getBoundingClientRect().top, box.top - Math.max(96, (innerHeight - box.height) / 2)) });      // in the middle, but never above the question
  }

  function back() {
    const state = here();
    if (state.step === at && state.before === at - 1 && state.depth > 0) { history.back(); return; }
    if (at > 1) { history.replaceState({ step: at - 1, depth: 0 }, ''); show(at - 1); return; }
    history.replaceState(null, '');
    fold();
    toTop(section);
    rest.querySelector('h2').focus({ preventScroll: true });
  }

  addEventListener('popstate', () => {
    const state = here();
    if (sent && state.depth > 0) { history.go(-state.depth); return; }      // one press leaves a finished application
    if (state.step && !sent) { show(Math.min(state.step, first())); return; }
    if (!at) return;
    if (!sent) fold();
    if (!history.state || !(history.state.y >= 0)) return;
    atOnce(() => scrollTo(0, history.state.y));                             // back to where they were on the page
    if (!sent && opener) opener.focus({ preventScroll: true });
  });

  doc.addEventListener('click', (event) => {
    const link = event.target.closest('[data-begin]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    begin(link.dataset.wants, link);
  });
  all('[data-next]', form).forEach((button) => button.addEventListener('click', next));
  form.querySelector('[data-back]').addEventListener('click', back);

  // One tap on a category or a stage is the whole answer. Arrow keys only move the choice, so the keyboard gets "Next".
  steps.forEach((step, i) => {
    if (!('auto' in step.dataset)) return;
    all('input', step).forEach((field) => field.addEventListener('click', (event) => {
      if (event.detail === 0) { step.querySelector('[data-next-row]').hidden = false; return; }
      setTimeout(() => { if (at === i + 1) next(); }, 170);
    }));
  });

  // Without revenue there is no share of it to ask about.
  const none = () => answer(form, 'revenue') === 'Pre-revenue';
  form.addEventListener('change', (event) => {
    if (event.target.name !== 'revenue') return;
    if (none()) input('membershipShare', 'None yet').checked = true;
    else if (share.hidden) input('membershipShare', 'None yet').checked = false;
    share.hidden = none();
    if (none()) works.check(['membershipShare']);      // takes its message away, if it had one
    ready(at);
  });
  share.hidden = none();

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (at < steps.length) { next(); return; }
    works.try();
    const bad = works.check();
    if (!bad.length) { works.send(); return; }
    const n = inStep.findIndex((names) => names.includes(bad[0])) + 1;
    if (n !== at) goTo(n);
    fix(bad[0]);
  });

  // Arriving at rtulbrands.com/#apply opens the application.
  if (location.hash !== '#apply') return;
  let wants = '';
  try { wants = sessionStorage.getItem(KEPT); sessionStorage.removeItem(KEPT); } catch (error) { /* storage is off: nothing gets ticked */ }
  const wanted = wants && input('lookingFor', wants);
  if (wanted) wanted.checked = true;
  const n = Math.min(here().step || 1, first());
  history.replaceState({ step: n, before: n === here().step ? here().before : -1, depth: n === here().step ? here().depth : 0 }, '');
  history.scrollRestoration = 'manual';
  show(n);
  // The letters arrive a moment later and can move things, so it is put in its place once more, unless someone has scrolled.
  const settle = () => {
    if (at !== n || sent) return;
    if (Math.abs(scrollY - placed) < 4) { toTop(section); placed = scrollY; }
    if (doc.activeElement === section || doc.activeElement === doc.body) steps[n - 1].querySelector('h2').focus({ preventScroll: true });      // the address itself takes the focus to the section
  };
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(settle);
  addEventListener('load', settle);
}

/* ---- Pitch Your Brand: apply to be on the show ---- */
const SHOW = {
  name: needed('Enter your name.'),
  email,
  brand: needed('Enter your brand name.'),
  category: needed('Choose a category.'),
  website: (v) => (!v || WEB_LINK.test(v) ? '' : 'Use a link like brand.com.'),
  instagram: (v) => (!v || BARE_HANDLE.test(v) || WEB_LINK.test(v) ? '' : 'Use a handle like @brand.'),
  founded: (v) => (!v || YEAR.test(v) ? '' : 'Enter a four-digit year, like 2024.'),
  about: needed('Tell us what your business does.'),
  pitch: needed('Tell us why we should feature your brand.'),
};
const SHOW_LABELS = { name: 'Full name', email: 'Email', brand: 'Brand name', category: 'Category', website: 'Website', instagram: 'Instagram', founded: 'Year founded', about: 'Your business', pitch: 'Why we should feature you' };

function setUpShow(section) {
  const form = section.querySelector('form');
  asking = section;             // its questions are always open
  const summary = form.querySelector('[data-summary]');
  const title = summary.querySelector('p');
  const list = summary.querySelector('ul');

  const works = setUpForm(form, SHOW, {
    brand: 'brand',
    changed: () => { if (!summary.hidden) summarize(Object.keys(SHOW).filter((name) => works.wrong(name))); },
    received: (message) => {
      section.querySelector('[data-rest]').hidden = true;
      toTop(section);
      message.focus({ preventScroll: true });
      follow();
    },
  });

  function summarize(bad) {
    title.textContent = bad.length === 1 ? 'Fix 1 field to continue' : `Fix ${bad.length} fields to continue`;
    list.replaceChildren(...bad.map((name) => {
      const item = doc.createElement('li');
      const link = doc.createElement('a');
      const field = form.querySelector(`[name="${name}"]`);
      link.href = `#${field.id}`;
      link.textContent = `${SHOW_LABELS[name]}: ${works.wrong(name)}`;
      link.addEventListener('click', (event) => {
        event.preventDefault();
        field.focus({ preventScroll: true });
        field.scrollIntoView({ block: 'center' });
      });
      item.append(link);
      return item;
    }));
    summary.hidden = bad.length === 0;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    works.try();
    const bad = works.check();
    summarize(bad);
    if (!bad.length) { works.send(); return; }
    summary.scrollIntoView({ block: 'start' });
    summary.focus({ preventScroll: true });
  });
}

const application = doc.getElementById('application-form');
if (application) setUpPartnership(application.closest('section'));
else doc.addEventListener('click', (event) => {
  // "Apply" on a service page ticks that service on the homepage's form.
  const link = event.target.closest('a[data-wants]');
  if (link) try { sessionStorage.setItem(KEPT, link.dataset.wants); } catch (error) { /* storage is off: nothing gets ticked */ }
});
const showForm = doc.getElementById('show-form');
if (showForm) setUpShow(showForm.closest('section'));

follow();
