// The service pages and everything search engines are told, on the live build. PASS / FAIL lines. (qa/services/fit.mjs checks the widths.)
import { launch } from '../pw.mjs'; import { serve } from '../live/server.mjs'; import { HUB, SERVICES } from '../../src/services.mjs';
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
const require = createRequire(path.resolve('package.json')), axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
let failures = 0, passes = 0; const ok = (c, name, extra = '') => { c ? passes++ : failures++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
const received = []; const google = async (url, options) => { received.push(Object.fromEntries(options.body)); return { ok: true, status: 200, url, text: async () => 'Your response has been recorded.' }; };
const site = await serve('dist/live', { google }), browser = await launch(), SITE = 'https://rtulbrands.com';
const get = async (address) => { const r = await fetch(site.url + address, { redirect: 'manual' }); return { code: r.status, type: r.headers.get('content-type'), text: await r.text() }; };
async function open(address, w, h, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: !!o.phone, isMobile: !!o.phone, reducedMotion: o.still ? 'reduce' : 'no-preference', javaScriptEnabled: o.js !== false });
  const p = await ctx.newPage(); p._errors = []; p.on('console', (m) => { if (m.type() === 'error') p._errors.push(m.text()); }); p.on('pageerror', (e) => p._errors.push(String(e)));
  await p.goto(site.url + address); if (o.js !== false) await p.evaluate(() => document.fonts.ready); return p;
}
const ids = SERVICES.map((s) => s.id), PAGES = ['/', '/services', ...ids.map((id) => '/' + id), '/about', '/pitch-your-brand'];

/* 1. What a search engine finds */
{
  const map = (await get('/sitemap.xml')).text, listed = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(SITE, '') || '/');
  ok(JSON.stringify([...listed].sort()) === JSON.stringify([...PAGES].sort()) && /^<\?xml/.test(map), 'the sitemap lists every page and nothing else', listed.join(' '));
  const robots = (await get('/robots.txt')).text; ok(/^User-agent: \*\nAllow: \/$/m.test(robots) && robots.includes(`Sitemap: ${SITE}/sitemap.xml`) && !/Disallow/.test(robots), 'robots.txt lets everyone in and points to it');
  const titles = [], descriptions = [], bad = [], seen = new Set(['/']), queue = ['/']; const lengths = [];
  while (queue.length) { const at = queue.shift(), { code, text } = await get(at); if (code !== 200) { bad.push(`${at} ${code}`); continue; } for (const [, href] of text.matchAll(/<a\s[^>]*?href="(\/[^"#]*)/g)) if (!seen.has(href)) { seen.add(href); queue.push(href); } }
  ok(!bad.length && PAGES.every((a) => seen.has(a)), 'following links from the homepage reaches every page, and no link is broken', bad.join() || [...seen].length + ' addresses');
  const p = await open('/', 1280, 800, { js: false });
  for (const address of PAGES) {
    await p.goto(site.url + address);
    const r = await p.evaluate(() => { const m = (s, a = 'content') => document.querySelector(s)?.getAttribute(a); return { title: document.title, description: m('meta[name=description]'), canonical: m('link[rel=canonical]', 'href'), robots: m('meta[name=robots]'), og: m('meta[property="og:title"]'), url: m('meta[property="og:url"]'), image: m('meta[property="og:image"]'), alt: m('meta[property="og:image:alt"]'), h1: [...document.querySelectorAll('h1')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()), levels: [...document.querySelectorAll('main h1, main h2, main h3')].map((e) => +e.tagName[1]), noAlt: [...document.images].filter((i) => !i.hasAttribute('alt')).length, words: document.querySelector('main').textContent.trim().split(/\s+/).length }; });
    titles.push(r.title); descriptions.push(r.description); lengths.push(`${address} ${r.title.length}/${r.description.length}`);
    if (r.h1.length !== 1 || r.canonical !== SITE + address || r.robots || r.og !== r.title || r.url !== SITE + address || r.noAlt) bad.push(address + ' ' + JSON.stringify(r).slice(0, 300));
    if (r.levels.some((l, i) => i && l > r.levels[i - 1] + 1)) bad.push(address + ' headings skip a level: ' + r.levels.join(''));
    const file = 'dist/live' + r.image.replace(SITE, ''); if (!fs.existsSync(file) || fs.statSync(file).size > 300000 || !r.alt) bad.push(address + ' share picture ' + r.image);
    if (ids.includes(address.slice(1)) && r.words < 380) bad.push(address + ' thin: ' + r.words + ' words'); if (r.title.length > 60 || r.description.length > 160 || r.description.length < 70) bad.push(`${address} title ${r.title.length}, description ${r.description.length}`);
  }
  ok(!bad.length, 'every page has one headline, its own address, a title and description that fit, headings in order and a share picture', bad.join(' || ') || lengths.join(', '));
  ok(new Set(titles).size === PAGES.length && new Set(descriptions).size === PAGES.length, 'no two pages share a title or a description');
  await p.context().close();
}
{ // the tag that keeps the site verified in Google Search Console
  const tag = /<head>[\s\S]*<meta name="google-site-verification" content="[\w-]{43}">[\s\S]*<\/head>/, with_ = []; for (const address of PAGES) if (tag.test((await get(address)).text)) with_.push(address);
  ok(with_.join() === '/', 'the homepage, and only the homepage, carries Google’s verification tag', with_.join(' '));
}
/* 2. Structured data: it says what the page says */
{
  const facts = async (address) => { const m = (await get(address)).text.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/); return m ? JSON.parse(m[1])['@graph'] : []; }, bad = [];
  const home = await facts('/'), web = home.find((x) => x['@type'] === 'WebSite'), firm = home.find((x) => x['@type'] === 'Organization');
  const logo = await get(firm.logo.url.replace(SITE, '')); ok(web.name === 'RTUL BRANDS' && web.url === SITE + '/' && web.alternateName.includes('RTUL') && firm.name === 'RTUL BRANDS' && firm.legalName === 'RTUL BRANDS LLC' && logo.code === 200 && logo.type === 'image/png' && !/Kyriacou|Stavros|Georgia/.test(JSON.stringify(home)), 'the homepage tells search engines its name, its firm and its logo, and no one’s last name', JSON.stringify(firm.address));
  const p = await open('/', 1280, 800, { js: false });
  for (const service of SERVICES) {
    const said = await facts('/' + service.id), of = (t) => said.find((x) => x['@type'] === t); await p.goto(site.url + '/' + service.id);
    const shown = await p.evaluate(() => ({ qa: [...document.querySelectorAll('.qa details')].map((d) => [d.querySelector('h3').textContent.trim(), d.querySelector('p').textContent.trim()]), crumbs: [...document.querySelectorAll('.crumbs li')].map((l) => l.textContent.trim()) }));
    if (JSON.stringify(of('FAQPage').mainEntity.map((q) => [q.name, q.acceptedAnswer.text])) !== JSON.stringify(shown.qa)) bad.push(service.id + ' answers differ'); if (JSON.stringify(of('BreadcrumbList').itemListElement.map((i) => i.name)) !== JSON.stringify(shown.crumbs)) bad.push(service.id + ' crumbs differ');
    if (of('Service').provider['@id'] !== firm['@id'] || of('Service').url !== `${SITE}/${service.id}` || /<|&amp;/.test(JSON.stringify(said))) bad.push(service.id + ' service');
  }
  ok(!bad.length, 'each service page’s structured data matches its questions, answers and place on the site', bad.join()); await p.context().close();
  const keys = fs.readdirSync('dist/live').filter((f) => /^[0-9a-f]{32}\.txt$/.test(f)); const key = await get('/' + keys[0]); ok(keys.length === 1 && key.code === 200 && key.text === keys[0].slice(0, -4) && /text\/plain/.test(key.type), 'the key file for IndexNow holds its own name');
}
/* 3. The pages themselves */
for (const [label, w, h, phone] of [['phone', 390, 844, true], ['computer', 1440, 900, false]]) {
  const bad = [];
  for (const id of [HUB.id, ...ids]) {
    const p = await open('/' + id, w, h, { still: true, phone }); const H = await p.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < H; y += h * 0.6) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(60); }
    for (const d of await p.locator('.qa summary').all()) await d.click();
    await p.evaluate(axeSource); const a = await p.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } })); if (a.violations.length) bad.push(id + ': ' + a.violations.map((v) => `${v.id} ${v.nodes[0].target} ${v.nodes.length}`).join(', '));
    if (p._errors.length) bad.push(id + ' ' + p._errors.join()); await p.context().close();
  }
  ok(!bad.length, `${label}: every service page passes the accessibility checks, with its answers open`, bad.join(' | '));
}
{ // the headline fogs over and clears by itself, soon
  const left = []; for (const id of [HUB.id, ...ids]) { const p = await open('/' + id, 390, 844, { phone: true }); const fog = () => p.evaluate((n) => { const c = document.querySelector(`[data-glass="${n}"] > canvas`), k = c.width / c.clientWidth, box = document.querySelector('h1').getBoundingClientRect(), z = c.getBoundingClientRect(); const d = c.getContext('2d').getImageData(Math.round((box.left - z.left) * k), Math.round((box.top - z.top + 8) * k), Math.round(box.width * 0.8 * k), Math.round((box.height - 10) * k)).data; let s = 0, n2 = 0; for (let i = 3; i < d.length; i += 4 * 37) { s += d[i]; n2++; } return +(s / n2 / 255).toFixed(3); }, id);
    const before = await fog(); await p.waitForTimeout(2600); left.push([id, before, await fog()]); await p.context().close(); }
  ok(left.every(([, a, b]) => a > 0.6 && b < 0.03), 'each headline starts fogged and is clear within three seconds', left.map((l) => l.join(' ')).join(', '));
}
{ // moving around without reloading; the service is ticked on the form
  const p = await open('/', 390, 844, { phone: true, still: true }); await p.evaluate(() => { window.same = 1; }); const at = () => p.evaluate(() => ({ same: window.same, path: location.pathname + location.hash, title: document.title, shown: document.querySelector('[data-page]:not([hidden])').id, y: Math.round(scrollY), focus: document.activeElement.id }));
  await p.locator('.offer a', { hasText: 'Salon marketing' }).click(); await p.waitForURL('**/salon-marketing'); await p.waitForTimeout(200); let s = await at(); ok(s.same && s.shown === 'salon-marketing' && s.y === 0 && /^Salon Marketing/.test(s.title) && s.focus === 'salon-marketing', 'a service on the homepage opens its page without reloading', JSON.stringify(s));
  await p.locator('.topics a:visible').click(); await p.waitForURL('**/salon-content-creation'); await p.waitForTimeout(200); s = await at(); ok(s.same && s.shown === 'salon-content-creation' && s.y === 0, 'a link in the text opens the next one');
  await p.locator('.foot-link', { hasText: 'Spa marketing' }).click(); await p.waitForURL('**/spa-marketing'); await p.waitForTimeout(200); s = await at(); ok(s.same && s.shown === 'spa-marketing' && s.y === 0, 'so does a link in the footer');
  await p.click('#menu-toggle'); const current = await p.locator('#mobile-menu a[aria-current]').innerText(); await p.locator('#mobile-menu a', { hasText: 'Services' }).click(); await p.waitForURL('**/services'); await p.waitForTimeout(200); s = await at(); ok(current === 'Services' && s.shown === 'services' && s.same, '“Services” in the menu is marked on a service page and opens the list');
  await p.goBack(); await p.waitForURL('**/spa-marketing'); await p.waitForTimeout(200); ok((await at()).shown === 'spa-marketing', 'the back button goes back');
  await p.locator('main:visible .intro .btn').click(); await p.waitForURL('**/#apply'); await p.waitForTimeout(300); const ticked = () => p.evaluate(() => [...document.querySelectorAll('[name=lookingFor]:checked')].map((b) => b.value).join()); const top = await p.evaluate(() => Math.round(document.getElementById('apply').getBoundingClientRect().top)); s = await at();
  ok(s.same && s.shown === 'main' && await ticked() === 'Marketing' && top > -5 && top < 140, '“Apply to work with us” lands on the form with that service ticked', `${await ticked()}, ${top}px`);
  await p.locator('label:has(input[value="Capital"])').click(); await p.locator('.foot-link', { hasText: 'Salon coaching' }).click(); await p.waitForURL('**/salon-coach'); await p.locator('main:visible .join .btn').click(); await p.waitForURL('**/#apply'); await p.waitForTimeout(300); ok(await ticked() === 'Capital,Marketing', 'what is already ticked is left alone', await ticked());
  ok(!p._errors.length, 'no script errors on the way', p._errors.join()); await p.context().close();
}
{ // the new choices reach the inbox
  const send = async (lookingFor) => (await fetch(site.url + '/api/partner', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ founderName: 'Test Founder', email: 'a@brand.com', brandName: 'Test Salon', link: 'brand.com', category: 'Beauty', stage: 'Growing', revenue: '$25K to $49K', membershipShare: 'None yet', lookingFor, description: 'x' }) })).json();
  const reply = await send(['Capital', 'Consulting', 'Strategic partnership', 'Coaching', 'Marketing', 'Content creation']); ok(reply.ok && /^Looking for: Capital, Consulting, Strategic partnership, Coaching, Marketing, Content creation\. /.test(received.at(-1)['entry.1023116939']), 'all six choices are filed with an application');
}
{ // the shot list
  const p = await open('/salon-content-creation', 390, 844, { phone: true, still: true }); await p.locator('.shots').scrollIntoViewIfNeeded(); const n = () => p.locator('.shots [data-reel-now]').innerText(); const a = await n(); await p.click('.shots [data-reel-next]'); await p.waitForTimeout(500); const b = await n(); for (let i = 0; i < 8; i++) { if (await p.locator('.shots [data-reel-next]').isDisabled()) break; await p.click('.shots [data-reel-next]'); await p.waitForTimeout(350); }
  const r = await p.evaluate(() => { const t = document.querySelector('.shots .reel-track'), last = t.lastElementChild.getBoundingClientRect(); return { last: Math.round(last.right), vw: innerWidth, wide: document.documentElement.scrollWidth }; }); ok(a === '1' && b === '2' && await n() === '8' && r.last <= r.vw && r.wide === r.vw, 'the shot list steps from the first frame to the last, which is fully in view', JSON.stringify(r)); await p.context().close();
}
{ // a sketch never runs into the words under it
  const bad = []; let least = 99; for (const w of [320, 344, 360, 375, 390, 430, 600, 768, 820, 1024, 1180, 1200, 1280, 1440, 1920]) { const p = await open('/salon-content-creation', w, 800, { still: true }); const gaps = await p.evaluate(() => [...document.querySelectorAll('.shot')].map((s) => Math.round(s.querySelector('h3').getBoundingClientRect().top - s.querySelector('.shot-pic').getBoundingClientRect().bottom))); least = Math.min(least, ...gaps); if (Math.min(...gaps) < 0) bad.push(`${w}px: ${gaps.join(' ')}`); await p.context().close(); }
  ok(!bad.length, 'in the shot list no sketch touches its words, at 15 widths', bad.join(' | ') || `at least ${least}px apart`);
}
{ // without JavaScript, and on paper
  const p = await open('/salon-coach', 390, 844, { js: false }); const text = await p.evaluate(() => document.querySelector('main').innerText.length); await p.locator('.qa summary').first().click(); await p.waitForTimeout(150); const open1 = await p.locator('.qa details').first().evaluate((d) => d.open); await p.locator('main .intro .btn').click(); await p.waitForURL('**/#apply'); ok(text > 2000 && open1, 'without JavaScript the page is all there, answers open and the button reaches the form', `${text} letters, open: ${open1}`); await p.context().close();
}
console.log(`\n${passes} passed, ${failures} failed`); await browser.close(); site.close(); process.exit(failures ? 1 : 0);
