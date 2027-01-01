// The service pages, and everything search engines are told, on the live build. PASS / FAIL lines.
import { COMPUTER, PHONE, broken, close, finish, ok, open, settle, site, sticksOut } from '../kit.mjs';
import { HUB, SERVICES } from '../../src/services.mjs';
import fs from 'node:fs';

const SITE = 'https://rtulbrands.com';
const get = async (address) => { const r = await fetch(site.url + address, { redirect: 'manual' }); return { code: r.status, type: r.headers.get('content-type'), text: await r.text() }; };
const ids = SERVICES.map((s) => s.id);
const PAGES = ['/', '/services', ...ids.map((id) => `/${id}`), '/about', '/pitch-your-brand'];

/* ------------------------------------------------------------------ 1. What a search engine finds */
{
  const map = (await get('/sitemap.xml')).text, listed = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(SITE, '') || '/');
  ok(JSON.stringify([...listed].sort()) === JSON.stringify([...PAGES].sort()) && /^<\?xml/.test(map), 'the sitemap lists every page and nothing else', listed.join(' '));
  const robots = (await get('/robots.txt')).text; ok(/^User-agent: \*\nAllow: \/$/m.test(robots) && robots.includes(`Sitemap: ${SITE}/sitemap.xml`) && !/Disallow/.test(robots), 'robots.txt lets everyone in and points to it');
  const titles = [], descriptions = [], bad = [], seen = new Set(['/']), queue = ['/'], lengths = [];
  while (queue.length) { const at = queue.shift(), { code, text } = await get(at); if (code !== 200) { bad.push(`${at} ${code}`); continue; } for (const [, href] of text.matchAll(/<a\s[^>]*?href="(\/[^"#]*)/g)) if (!seen.has(href)) { seen.add(href); queue.push(href); } }
  ok(!bad.length && PAGES.every((a) => seen.has(a)), 'following links from the homepage reaches every page, and no link is broken', bad.join() || `${seen.size} addresses`);
  const places = []; for (const address of PAGES) { const { text } = await get(address); for (const [, to, id] of text.matchAll(/<a\s[^>]*?href="(\/[\w-]*)?#([\w-]+)"/g)) if (id !== 'top' && !(await get(to || address)).text.includes(` id="${id}"`)) places.push(`${address} ${to || ''}#${id}`); } ok(!places.length, 'and every link to a part of a page finds it', places.join());
  const page = await open('/', [1280, 800], { js: false });
  for (const address of PAGES) {
    await page.goto(site.url + address);
    const r = await page.evaluate(() => { const m = (s, a = 'content') => document.querySelector(s)?.getAttribute(a); return { title: document.title, description: m('meta[name=description]'), canonical: m('link[rel=canonical]', 'href'), robots: m('meta[name=robots]'), og: m('meta[property="og:title"]'), url: m('meta[property="og:url"]'), image: m('meta[property="og:image"]'), alt: m('meta[property="og:image:alt"]'), h1: [...document.querySelectorAll('h1')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()), levels: [...document.querySelectorAll('main h1, main h2, main h3')].map((e) => +e.tagName[1]), noAlt: [...document.images].filter((i) => !i.hasAttribute('alt')).length, words: document.querySelector('main').textContent.trim().split(/\s+/).length }; });
    titles.push(r.title); descriptions.push(r.description); lengths.push(`${address} ${r.title.length}/${r.description.length}`);
    if (r.h1.length !== 1 || r.canonical !== SITE + address || r.robots || r.og !== r.title || r.url !== SITE + address || r.noAlt) bad.push(`${address} ${JSON.stringify(r).slice(0, 300)}`);
    if (r.levels.some((l, i) => i && l > r.levels[i - 1] + 1)) bad.push(`${address} headings skip a level: ${r.levels.join('')}`);
    const file = `dist/live${r.image.replace(SITE, '')}`; if (!fs.existsSync(file) || fs.statSync(file).size > 300000 || !r.alt) bad.push(`${address} share picture ${r.image}`);
    if (ids.includes(address.slice(1)) && r.words < 380) bad.push(`${address} thin: ${r.words} words`);
    if (r.title.length > 60 || r.description.length > 160 || r.description.length < 70) bad.push(`${address} title ${r.title.length}, description ${r.description.length}`);
  }
  ok(!bad.length, 'every page has one headline, its own address, a title and description that fit, headings in order and a share picture', bad.join(' || ') || lengths.join(', '));
  ok(new Set(titles).size === PAGES.length && new Set(descriptions).size === PAGES.length, 'no two pages share a title or a description'); await close(page);
  const tag = /<head>[\s\S]*<meta name="google-site-verification" content="[\w-]{43}">[\s\S]*<\/head>/, tagged = []; for (const address of PAGES) if (tag.test((await get(address)).text)) tagged.push(address); ok(tagged.join() === '/', 'the homepage, and only the homepage, carries Google’s verification tag', tagged.join(' '));
}

/* ------------------------------------------------------------------ 2. Structured data: it says what the page says */
{
  const facts = async (address) => { const m = (await get(address)).text.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/); return m ? JSON.parse(m[1])['@graph'] : []; }, bad = [];
  const home = await facts('/'), web = home.find((x) => x['@type'] === 'WebSite'), firm = home.find((x) => x['@type'] === 'Organization'), logo = await get(firm.logo.url.replace(SITE, ''));
  ok(web.name === 'RTUL BRANDS' && web.url === `${SITE}/` && web.alternateName.includes('RTUL') && firm.name === 'RTUL BRANDS' && firm.legalName === 'RTUL BRANDS LLC' && logo.code === 200 && logo.type === 'image/png' && !/Kyriacou|Stavros|Georgia/.test(JSON.stringify(home)), 'the homepage tells search engines its name, its firm and its logo, and no one’s last name', JSON.stringify(firm.address));
  const page = await open('/', [1280, 800], { js: false });
  for (const service of SERVICES) {
    const said = await facts(`/${service.id}`), of = (t) => said.find((x) => x['@type'] === t); await page.goto(`${site.url}/${service.id}`);
    const shown = await page.evaluate(() => ({ qa: [...document.querySelectorAll('.qa details')].map((d) => [d.querySelector('h3').textContent.trim(), d.querySelector('p').textContent.trim()]), crumbs: [...document.querySelectorAll('.crumbs li')].map((l) => l.textContent.trim()) }));
    if (JSON.stringify(of('FAQPage').mainEntity.map((q) => [q.name, q.acceptedAnswer.text])) !== JSON.stringify(shown.qa)) bad.push(`${service.id} answers differ`);
    if (JSON.stringify(of('BreadcrumbList').itemListElement.map((i) => i.name)) !== JSON.stringify(shown.crumbs)) bad.push(`${service.id} crumbs differ`);
    if (of('Service').provider['@id'] !== firm['@id'] || of('Service').url !== `${SITE}/${service.id}` || /<|&amp;/.test(JSON.stringify(said))) bad.push(`${service.id} service`);
  }
  ok(!bad.length, 'each service page’s structured data matches its questions, answers and place on the site', bad.join()); await close(page);
  const keys = fs.readdirSync('dist/live').filter((f) => /^[0-9a-f]{32}\.txt$/.test(f)), key = await get(`/${keys[0]}`); ok(keys.length === 1 && key.code === 200 && key.text === keys[0].slice(0, -4) && /text\/plain/.test(key.type), 'the key file for IndexNow holds its own name');
}

/* ------------------------------------------------------------------ 3. The pages themselves */
for (const [label, size, phone] of [['phone', PHONE, true], ['computer', COMPUTER, false]]) {
  const bad = [];
  for (const id of [HUB.id, ...ids]) { const page = await open(`/${id}`, size, { still: true, phone }); for (const d of await page.locator('.qa summary').all()) await d.click(); const trouble = await broken(page); if (trouble) bad.push(`${id}: ${trouble}`); if (page.errors.length || page.out.length) bad.push(`${id} ${page.errors.concat(page.out).join()}`); await close(page); }
  ok(!bad.length, `${label}: every service page passes the accessibility checks, with its answers open, and has no script errors`, bad.join(' | '));
}
{ // nothing too wide, and no headline breaks where it shouldn't
  const sides = [], breaks = [];
  for (const address of ['/services', ...ids.map((id) => `/${id}`), '/about']) { const page = await open(address, PHONE); for (const width of [320, 344, 360, 375, 390, 412, 430, 540, 600, 700, 760, 768, 820, 860, 861, 912, 1024, 1100, 1101, 1180, 1280, 1440, 1728, 1920, 2560]) { await page.setViewportSize({ width, height: 860 }); await page.waitForTimeout(25); const out = await sticksOut(page); if (out) sides.push(`${address} at ${width}: ${out}`); const broke = await page.evaluate(() => [...document.querySelectorAll('.top h1 .l')].filter((l) => l.getBoundingClientRect().height > parseFloat(getComputedStyle(l).fontSize) * 1.5 || l.scrollWidth > l.clientWidth + 1).map((l) => l.textContent.trim()).join()); if (broke) breaks.push(`${address} at ${width}: ${broke}`); } await close(page); }
  ok(!sides.length, 'nothing sticks out at 25 widths', sides.slice(0, 4).join(' | ')); ok(!breaks.length, 'every headline keeps its own lines at all of them (if not, correct its span in src/services.mjs)', breaks.slice(0, 4).join(' | '));
}
{ // moving around
  const page = await open('/', PHONE, { phone: true }); const at = () => page.evaluate(() => [location.pathname, Math.round(scrollY), document.querySelector('h1').textContent.replace(/\s+/g, ' ')]);
  await page.press('#start a:has-text("Salon coaching")'); await page.waitForURL('**/salon-coach'); ok((await at())[1] === 0 && /^A salon coach who runs a salon\.$/.test((await at())[2]), 'a service on the homepage opens its page', (await at()).join());
  await page.press('.topics a'); await page.waitForURL('**/salon-marketing'); await page.press('.foot a:has-text("Spa marketing")'); await page.waitForURL('**/spa-marketing'); await page.press('.crumbs a'); await page.waitForURL('**/services'); const listed = await page.evaluate(() => [...document.querySelectorAll('.every .line a')].map((a) => a.getAttribute('href')).join()); ok(listed === ids.map((id) => `/${id}`).join(), 'links in the text, the footer and the line above the headline work, and /services lists all six');
  await page.goBack(); await page.waitForURL('**/spa-marketing'); await page.press('.shown a, .topics a'); ok(!page.errors.length, 'no script errors on the way', page.errors.join()); await close(page);
}
{ // the shot list
  for (const [label, size, phone] of [['phone', PHONE, true], ['computer', COMPUTER, false]]) { const page = await open('/salon-content-creation', size, { phone }); await page.evaluate(() => document.querySelector('.shots').scrollIntoView({ block: 'center', behavior: 'instant' })); const left = () => page.evaluate(() => document.querySelector('.shots').scrollLeft); const start = [await left(), await page.locator('[data-prev]').isDisabled()]; await page.press('[data-next-one]'); await page.waitForTimeout(600); const one = await left(); let n = 1; while (n < 12 && !(await page.locator('[data-next-one]').isDisabled())) { await page.press('[data-next-one]'); await page.waitForTimeout(600); n++; } const end = await page.evaluate(() => { const r = document.querySelector('.shots').lastElementChild.getBoundingClientRect(); return r.right <= innerWidth && r.left >= 0; }); await page.press('[data-prev]'); await page.waitForTimeout(600); const back = await left(); ok(start[0] === 0 && start[1] && one > 200 && end && back > 0 && n < 9, `${label}: the shot list steps from the first frame to the last, which is fully in view`, `${n} steps`); await settle(page); await close(page); }
}
await finish();
