// What the tests share: the live build served the way Vercel serves it, with a stand-in for Google, and a browser to look at it with.
// Nothing here reaches the real inbox.
import { launch } from './pw.mjs';
import { serve } from './live/server.mjs';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(path.resolve('package.json'));
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
export const PHONE = [390, 844];
export const COMPUTER = [1440, 900];

let passes = 0;
let failures = 0;
export const ok = (fine, name, extra = '') => { if (fine) passes++; else failures++; console.log(`${fine ? 'PASS' : 'FAIL'}  ${name}${extra ? `  — ${extra}` : ''}`); };

/** What the stand-in for Google does next ('ok', 'slow', 'down', 'closed', 'refused'), and everything it was sent. */
export const inbox = { mode: 'ok', received: [] };
const google = async (url, options) => {
  if (inbox.mode === 'down') throw Object.assign(new Error('x'), { name: 'TypeError' });
  if (inbox.mode === 'slow') await new Promise((done) => setTimeout(done, 1200));
  if (inbox.mode === 'closed') return { ok: true, status: 200, url: url.replace('formResponse', 'closedform'), text: async () => '<html>no longer accepting</html>' };
  if (inbox.mode === 'refused') return { ok: false, status: 400, url, text: async () => '<html>bad</html>' };
  inbox.received.push({ url, method: options.method, entries: Object.fromEntries(options.body) });
  return { ok: true, status: 200, url, text: async () => '<html><body>Your response has been recorded.</body></html>' };
};
console.error = () => {};          // the functions log what goes wrong, which is expected here

export const site = await serve('dist/live', { google });
export const browser = await launch();

/** Opens a page. o: phone, still (less motion), js: false, before(page). Errors and requests to anywhere else are kept in page.errors and page.out. */
export async function open(address, [width, height], o = {}) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: !!o.phone, isMobile: !!o.phone, reducedMotion: o.still ? 'reduce' : 'no-preference', javaScriptEnabled: o.js !== false });
  const page = await context.newPage();
  // Presses the middle of something the way a finger or a mouse does, whatever its state, and says so when something else is on top of it.
  const press = async (what) => {
    const el = page.locator(what).first();
    await el.waitFor();
    await el.scrollIntoViewIfNeeded();
    let box = null; for (let i = 0, still = 0; i < 80 && still < 4; i++) { const now = await el.boundingBox(); still = box && now && now.y === box.y && now.x === box.x ? still + 1 : 0; box = now; await page.waitForTimeout(30); }
    const middle = () => [box.x + box.width / 2, box.y + box.height / 2];
    const over = () => el.evaluate((e, [x, y]) => { const top = document.elementFromPoint(x, y); return top && (e.contains(top) || top.contains(e)) ? '' : `${top && top.outerHTML.slice(0, 80)}`; }, middle());
    if (await over()) { await el.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); box = await el.boundingBox(); const top = await over(); if (top) throw new Error(`${what} is covered by ${top}`); }
    const [x, y] = middle();
    if (o.phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
  };
  Object.assign(page, { errors: [], out: [], sent: [], press });
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push(String(e)));
  page.on('request', (r) => { if (!r.url().startsWith(site.url) && !/^(data|about|blob):/.test(r.url())) page.out.push(r.url()); if (r.method() === 'POST') page.sent.push(r.postDataJSON()); });
  if (o.before) await o.before(page);
  await page.goto(site.url + address);
  if (o.js !== false) await page.evaluate(() => document.fonts.ready);
  return page;
}
export const close = (page) => page.context().close();

/** Waits until nothing scrolls any more. */
export async function settle(page) {
  for (let last = -1, still = 0, i = 0; i < 100 && still < 4; i++) { const y = await page.evaluate(() => scrollY); still = y === last ? still + 1 : 0; last = y; await page.waitForTimeout(50); }
}

/** The accessibility rules broken on the page as it is now. */
export async function broken(page) {
  await page.waitForTimeout(300);      // colours that are changing have to arrive first
  await page.evaluate(axe);
  const found = await page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } }));
  return found.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).slice(0, 3).join(', ')}`).join(' | ');
}

/** Whatever sticks out past the sides of the screen. Strips that are meant to be swiped don't count. */
export const sticksOut = (page) => page.evaluate(() => {
  const width = document.documentElement.clientWidth;
  const swiped = (el) => { for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX) && p !== document.body && p !== document.documentElement) return true; return false; };
  const out = [...document.querySelectorAll('body *')].filter((el) => {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || el.closest('.sr, .skip, .trap, svg, .thing') || swiped(el)) return false;
    const r = el.getBoundingClientRect();
    return (r.width || r.height) && (r.right > width + 0.5 || r.left < -0.5);
  }).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`);
  const wide = document.documentElement.scrollWidth - width;
  return [...(wide > 0 ? [`the page is ${wide}px too wide`] : []), ...new Set(out)].slice(0, 5).join(', ');
});

export async function finish() {
  await browser.close();
  site.close();
  console.log(`\n${passes} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
}
