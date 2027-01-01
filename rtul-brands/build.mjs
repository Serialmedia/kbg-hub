// Builds the site from src/ (pages, styles, script), assets/ (photos, logos), fonts/ and live/ (what only the live site has).
//
//   dist/live/                        the site as it goes live: the folder Vercel serves (`npm run preview` opens it on this computer)
//   dist/client-portal-preview.html   the client portal on made-up data, seen from either side
//
// Every page is one file with its styles and script inside, and its letters and pictures beside it.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';
import { HUB, SERVICES, fiveNumbers, footLinks, offers, servicePage, servicesPage } from './src/services.mjs';

const root = path.dirname(new URL(import.meta.url).pathname);
const p = (...parts) => path.join(root, ...parts);
const read = (...parts) => fs.readFileSync(p(...parts), 'utf8');

const SITE = 'https://rtulbrands.com';
// The client portal: 'preview' builds only its preview, 'live' also puts it on the site at /portal.
const PORTAL = process.env.PORTAL || 'preview';
// What each page is called, and what its button in the bar says. `long` is for the wordier buttons, which need more room on a phone.
const PITCH = { text: 'Apply to pitch', to: 'apply' };
const WORK = { text: 'Apply to work with us', to: 'apply', long: true };
const PAGES = {
  home: { file: 'home.html', id: 'main', address: '/', output: 'index.html', button: PITCH,
    title: 'RTUL BRANDS | Salon, Spa &amp; Wellness Advisory Firm',
    description: 'Operator-led advisory firm building and acquiring beauty, health, and wellness businesses. Salon coaching, spa marketing, content, and consulting.',
    share: ['share.jpg', 'The words “Build your brand. Grow with purpose.” in black on a white sky, above the Omorfia building and its sign.'],
    form: ['application-form', '/api/partner'] },
  // /services and a page for each service, all from src/services.mjs
  ...Object.fromEntries([HUB, ...SERVICES].map((service) => [service.id, {
    html: service === HUB ? servicesPage() : servicePage(service), id: service.id, address: `/${service.id}`, output: `${service.id}.html`, button: { ...WORK, wants: service.wants },
    title: service.title, description: service.description, service,
    share: [`share-${service.id}.jpg`, service === HUB ? `The words “${service.headline.flat().join(' ')}” in white on black, above a row of six things: hair shears, a red lipstick, rolled towels, a camera lens, a serum bottle and a kettlebell.` : `The words “${service.headline.flat().join(' ')}” in white on black, beside this: ${service.thing[1]}`] }])),
  show: { file: 'pitch-your-brand.html', id: 'pitch-your-brand', address: '/pitch-your-brand', output: 'pitch-your-brand.html', button: { text: 'Apply to be on the show', to: 'show-apply', long: true },
    title: 'Pitch Your Brand YouTube Show | RTUL BRANDS',
    description: 'The YouTube show for beauty and wellness founders, hosted by Stavros Kyriacou. The Season 1 winner gets a $50K investment, subject to due diligence.',
    share: ['share-pitch-your-brand.jpg', 'A founder on stage in a spotlight, facing an audience, with the words “Pitch Your Brand” and “The Season 1 winner gets a $50K investment in their business, subject to due diligence once the show is over”.'],
    form: ['show-form', '/api/apply'] },
  about: { file: 'about.html', id: 'about', address: '/about', output: 'about.html', button: PITCH,
    title: 'About RTUL BRANDS | Beauty, Health &amp; Wellness Advisory Firm',
    description: 'RTUL BRANDS is an operator-led advisory firm building and acquiring beauty, health, and wellness businesses. Meet the team.',
    share: ['share.jpg', 'The words “Build your brand. Grow with purpose.” in black on a white sky, above the Omorfia building and its sign.'] },
  missing: { file: '404.html', id: 'missing', address: null, output: '404.html', button: PITCH,
    title: 'Page not found | RTUL BRANDS',
    description: 'This page doesn’t exist.' },
};

/* ---- The pieces ---- */

// src/site.css -> what the pages carry: every page except the portal has the same styles, and the same script from src/site.js.
const minify = async (code, loader) => (await esbuild.transform(code, { loader, minify: true, target: loader === 'css' ? ['safari15.4', 'chrome103', 'firefox103'] : 'es2018', charset: 'utf8', legalComments: 'none' })).code.trim();
const css = await minify(read('src', 'site.css'), 'css');
const js = `(()=>{${await minify(read('src', 'site.js'), 'js')}})()`;
if (js.includes('</script') || css.includes('</style')) throw new Error('the page would end early');

// Logo symbol (traced from the supplied PNG by tools/trace_logo.py)
const logo = JSON.parse(read('build', 'rtul-wordmark.json'));
const symbol =
  `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">` +
  `<symbol id="rtul-wordmark" viewBox="${logo.viewBox}"><path fill="currentColor" fill-rule="evenodd" d="${logo.d}"/></symbol></svg>`;

const icon = (size, width, d) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
const ICONS = {
  __TICK__: icon(18, 3.2, 'M5 12.5l5 5L19.500 7'),
  __ON__: icon(28, 2.4, 'M9.500 5.500L16 12l-6.500 6.500').replace('<svg ', '<svg class="on" ') + icon(28, 3, 'M4.500 12.500l5.500 5.500L20 6.500').replace('<svg ', '<svg class="done" '),
};

// Links to the client portal are only there once it is.
const LOGIN = PORTAL === 'live' && process.env.PORTAL_LINKS !== 'off';
const skeleton = read('src', 'index.html').replace(/[ \t]*<!--portal-->([\s\S]*?)<!--\/portal-->\n/g, (whole, link) => (LOGIN ? `${link}\n` : '')).replace('<!--__SERVICE_LINKS__-->', footLinks);
const parts = Object.fromEntries(Object.entries(PAGES).map(([name, page]) => [name, (page.html || read('src', page.file)).trim()
  .replace('<!--__SERVICES__-->', () => offers()).replace('<!--__NUMBERS__-->', () => fiveNumbers('home')).replace(/__(TICK|ON)__/g, (marker) => ICONS[marker])]));
for (const [name, html] of Object.entries(parts)) if (!html.includes(`data-title="${PAGES[name].title}"`)) throw new Error(`the title of ${name} is not the same in its file and in build.mjs`);
const homeOf = {};       // which page an id is on
for (const [name, html] of Object.entries(parts)) for (const [, id] of html.matchAll(/\sid="([^"]+)"/g)) homeOf[id] = name;

// Fonts (SIL Open Font License). RTUL Sans is Mona Sans, cut down to what the pages use and renamed, as its licence asks (tools/make_font.py).
const FONT = ['RTUL Sans', 'normal', '400 700', 'fonts/rtul-sans.woff2', true, 'fallback'];
// The client portal has two of its own. Fraunces is cut down to the three static styles it uses.
const PORTAL_FONTS = [
  // family, style, weight, file, needed at once, while it loads: 'block' waits a moment, 'swap' shows a system font
  ['Fraunces', 'normal', '300', 'fonts/fraunces-display-normal.woff2', true, 'block'],
  ['Fraunces', 'italic', '300', 'fonts/fraunces-display-italic.woff2', true, 'block'],
  ['Fraunces Text', 'italic', '400', 'fonts/fraunces-text-italic.woff2', false, 'block'],
  ['Instrument Sans', 'normal', '400 700', 'fonts/instrument-sans.woff2', true, 'swap'],
];
const THINGS = SERVICES.map(({ thing }) => thing[0]);
const IMAGES = {
  __IMG_HERO_WIDE__: 'assets/hero-wide.webp',
  __IMG_HERO_PHONE__: 'assets/hero-phone.webp',
  __IMG_NAME_WIDE_DIM__: 'assets/name-wide-dim.webp',
  __IMG_NAME_WIDE_LIT__: 'assets/name-wide-lit.webp',
  __IMG_NAME_PHONE_DIM__: 'assets/name-phone-dim.webp',
  __IMG_NAME_PHONE_LIT__: 'assets/name-phone-lit.webp',
  ...Object.fromEntries(THINGS.flatMap((name) => [[`__IMG_OBJECT_${name.toUpperCase()}__`, `assets/object-${name}.webp`], [`__IMG_BIG_${name.toUpperCase()}__`, `assets/big-${name}.webp`]])),
  __IMG_OMORFIA_LOGO__: 'assets/omorfia-logo.png',
  __IMG_KYRIACOU_LOGO__: 'assets/kyriacou-logo.png',
  __IMG_OMO_LOGO__: 'assets/omo-logo.png',
  __IMG_OMORFIA__: 'assets/omorfia-bw.webp',
  __IMG_KYRIACOU__: 'assets/kyriacou-bw.webp',
  __IMG_OMO__: 'assets/omo-bw.webp',
  __IMG_SALON__: 'assets/salon-bw.webp',
  __IMG_HALL__: 'assets/hall-bw.webp',
  __IMG_STAGE__: 'assets/stage-bw.webp',
  __IMG_STAGE_WIDE__: 'assets/stage-wide.webp',
  __IMG_FACE_STAVROS__: 'assets/face-stavros.webp',
  __IMG_FACE_GEORGIA__: 'assets/face-georgia.webp',
  __IMG_TEAM_STAVROS__: 'assets/team-stavros-bw.webp',
  __IMG_TEAM_GEORGIA__: 'assets/team-georgia-bw.webp',
};

const face = ([family, style, weight], src, display) =>
  `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};font-display:${display};src:url(${src}) format("woff2")}`;

// Function replacers, so "$" in the payloads is never treated specially. Every replacement must find its place.
const swap = (html, from, to, all = false) => {
  if (!(from instanceof RegExp ? html.search(from) >= 0 : html.includes(from))) throw new Error(`nothing to replace: ${from}`);
  const put = typeof to === 'function' ? to : () => to;
  return all ? html.replaceAll(from, put) : html.replace(from, put);
};
const finish = (html) => {
  const left = html.match(/__[A-Z][A-Z_]+__/);
  if (left) throw new Error(`marker left behind: ${left[0]}`);
  return html;
};

const b64 = (file) => fs.readFileSync(p(file)).toString('base64');

/* ---- The live site: one page per address, with its letters and pictures as separate files ---- */

const live = (...rest) => path.join(process.env.LIVE_OUT ? path.resolve(process.env.LIVE_OUT) : p('dist', 'live'), ...rest);
const put = (file, data) => { fs.mkdirSync(path.dirname(live(file)), { recursive: true }); fs.writeFileSync(live(file), data); };
// Files under /assets carry a mark of their content in the name, so browsers can keep them for good.
const placed = {};
function asset(file, name = path.basename(file)) {
  if (placed[file]) return placed[file];
  const bytes = fs.readFileSync(p(file));
  const { name: stem, ext } = path.parse(name);
  const address = `/assets/${stem}-${createHash('sha256').update(bytes).digest('hex').slice(0, 8)}${ext}`;
  put(address, bytes);
  return (placed[file] = address);
}

// What search engines are told about a page, in their own format (schema.org). Everything in it is on the page as well.
const plain = (html) => html.replace(/<[^>]+>/g, '').replaceAll('&amp;', '&').replaceAll('&nbsp;', ' ');
const FIRM = { '@type': 'Organization', '@id': `${SITE}/#organization`, name: 'RTUL BRANDS', url: `${SITE}/` };
function facts(name) {
  const { address, description, service } = PAGES[name];
  if (name === 'home') return [
    { '@type': 'WebSite', '@id': `${SITE}/#website`, name: FIRM.name, alternateName: ['RTUL', 'RTUL BRANDS LLC', 'rtulbrands.com'], url: FIRM.url, publisher: { '@id': FIRM['@id'] } },
    { ...FIRM, legalName: 'RTUL BRANDS LLC', alternateName: 'RTUL', description: plain(description), logo: { '@type': 'ImageObject', url: `${SITE}/logo.png`, width: 512, height: 512 },
      address: { '@type': 'PostalAddress', addressRegion: 'NY', addressCountry: 'US' } },
  ];
  if (!service || service === HUB) return [];
  return [
    { '@type': 'Service', '@id': `${SITE}${address}#service`, name: service.name, serviceType: service.name, description: plain(description), url: SITE + address, provider: FIRM, audience: { '@type': 'BusinessAudience', audienceType: service.audience } },
    { '@type': 'BreadcrumbList', itemListElement: [[HUB.name, PAGES[HUB.id].address], [service.name, address]].map(([label, at], i) => ({ '@type': 'ListItem', position: i + 1, name: label, item: SITE + at })) },
    { '@type': 'FAQPage', mainEntity: service.answers.map(([question, answer]) => ({ '@type': 'Question', name: plain(question), acceptedAnswer: { '@type': 'Answer', text: plain(answer) } })) },
  ];
}

const THEME = { white: '#ffffff', gray: '#f1f2f4', black: '#000000' };      // the grounds in src/site.css
const NOTHING = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
// Pictures that fill a screen come in two cuts: wide ones are in site.css, and these take their place on smaller screens.
// Each screen loads only its own. [the marker, from which width the wide one shows, the marker of the wide one]
const CUTS = [['__IMG_HERO_PHONE__', '47.5625rem', '__IMG_HERO_WIDE__'], ['__IMG_STAGE__', '68.8125rem', '__IMG_STAGE_WIDE__']];

function livePage(name) {
  const { id, title, description, address, share, form, button, service } = PAGES[name];
  const ground = parts[name].match(/data-ground="(\w+)"/)[1];
  let html = skeleton;
  html = swap(html, '__TITLE__', title);
  html = swap(html, '__DESCRIPTION__', description);
  html = swap(html, '__THEME__', THEME[ground], true);
  html = swap(html, '__GROUND__', ground);
  html = swap(html, '__MAIN__', id);
  html = swap(html, '__LONG__', button.long ? ' is-long' : '');
  html = swap(html, '<!--__LOGO_SYMBOL__-->', symbol);
  html = swap(html, '<!--__BUTTON__-->', `<a class="btn" href="#${button.to}"${name === 'home' ? ' data-begin' : ''}${button.wants ? ` data-wants="${button.wants}"` : ''}>${button.text}</a>`);
  html = swap(html, '<!--__PAGE__-->', parts[name]);
  // The link to the page on screen is marked, and so is the one to /services on the pages under it.
  html = html.replaceAll(`data-opens="${name}"`, `data-opens="${name}" aria-current="page"`);
  if (service && name !== HUB.id) html = html.replaceAll(`data-opens="${HUB.id}"`, `data-opens="${HUB.id}" aria-current="true"`);
  html = html.replace(/ data-(opens|title)="[^"]*"/g, '');

  // Links to a place on another page get that page's address.
  html = html.replace(/(<a\s[^>]*?)href="#([^"]*)"/g, (whole, start, to) => {
    if (to === 'top') return name === 'home' ? whole : `${start}href="${PAGES.home.address}"`;
    const other = homeOf[to];
    if (!other) throw new Error(`link to nowhere: #${to}`);
    if (other === name) return whole;
    return `${start}href="${PAGES[other].address}${to === PAGES[other].id ? '' : '#' + to}"`;
  });

  // Connect the form: where its answers go, and a box only robots fill in.
  if (form) {
    html = swap(html, '<!--__NO_SCRIPT__-->', '<noscript><p class="note">This form needs JavaScript. Turn it on in your browser to apply.</p></noscript>');
    html = swap(html, / id="([^"]+)" method="post"/, (whole, at) => { if (at !== form[0]) throw new Error(`another form: ${at}`); return `${whole} data-endpoint="${form[1]}"`; });
    html = swap(html, '</form>', '<div class="trap" aria-hidden="true"><label>Leave this empty <input type="text" name="_trap" tabindex="-1" autocomplete="off"></label></div>\n</form>');
  }

  // What the first screen shows is asked for right away; the big pictures in two cuts, only the one that fits.
  const first = [];
  for (const [small, from, wide] of CUTS) {
    const at = html.match(new RegExp(`<img [^>]*src="${small}"[^>]*>`));
    if (!at) continue;
    html = swap(html, at[0], `<picture><source media="(min-width: ${from})" srcset="${NOTHING}">${at[0]}</picture>`);
    if (at[0].includes('fetchpriority="high"')) first.push(`<link rel="preload" href="${asset(IMAGES[wide])}" as="image" type="image/webp" media="(min-width: ${from})" fetchpriority="high">`);
  }

  const head = address ? [
    `<link rel="canonical" href="${SITE}${address}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="RTUL BRANDS">',
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:url" content="${SITE}${address}">`,
    `<meta property="og:image" content="${SITE}/${share[0]}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:image:alt" content="${share[1]}">`,
    '<meta name="twitter:card" content="summary_large_image">',
  ] : ['<meta name="robots" content="noindex">'];
  head.push(
    '<link rel="icon" href="/favicon.ico" sizes="32x32">',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    `<link rel="preload" href="${asset(FONT[3])}" as="font" type="font/woff2" crossorigin>`,
    ...first);
  // Shows Google that the site is his (Search Console, kyriacousb@gmail.com). Taking it away ends that.
  if (name === 'home') head.push('<meta name="google-site-verification" content="IIwPvcrwJQXvNTtVBhbIRcFP603j1wFxbTkdt1WYcjM">');
  const said = facts(name);
  if (said.length) head.push(`<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': said }).replace(/</g, '\\u003c')}</script>`);
  // Where a browser knows how, the next page is fetched as soon as the pointer or a finger is on its link.
  head.push('<script type="speculationrules">{"prefetch":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":"/portal"}},{"not":{"href_matches":"/api/*"}}]},"eagerness":"moderate"}]}</script>');
  html = swap(html, '<!--__HEAD__-->', head.join('\n'));

  // Notes for whoever edits the source stay in the source.
  html = html.replace(/<!--[\s\S]*?-->/g, '').replace(/[ \t]*\n\s*/g, '\n').trim() + '\n';
  html = swap(html, '/*__CSS__*/', css);
  html = swap(html, '/*__FONTS__*/', face(FONT, asset(FONT[3]), FONT[5]));
  html = swap(html, '/*__JS__*/', js);
  for (const [marker, file] of Object.entries(IMAGES)) if (html.includes(marker)) html = swap(html, marker, asset(file), true);
  return finish(html);
}

/* ---- The client portal: one page that runs as an app (src/portal) ---- */

const PORTAL_IMAGES = { __IMG_PORTAL_STAVROS__: 'assets/portal-stavros.jpg', __IMG_PORTAL_GEORGIA__: 'assets/portal-georgia.jpg' };
let portalSheet = null;
function portalCss() {                 // src/portal/portal.css is written with Tailwind
  if (portalSheet) return portalSheet;
  execFileSync(p('node_modules', '.bin', 'tailwindcss'), ['-i', p('src', 'portal', 'portal.css'), '-o', p('build', 'portal.css'), '--minify'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  return (portalSheet = read('build', 'portal.css').trim());
}
async function portalScript(entry, address) {
  const { outputFiles } = await esbuild.build({ entryPoints: [p('src', 'portal', entry)], bundle: true, write: false, minify: true, format: 'iife', target: 'es2020', jsx: 'automatic', jsxImportSource: 'preact', legalComments: 'none' });
  let code = outputFiles[0].text.trim();
  for (const [marker, file] of Object.entries(PORTAL_IMAGES)) code = swap(code, marker, address(file), true);
  if (code.includes('</script')) throw new Error('the script would end early');
  return code;
}
function portalPage({ head, sheet, fonts, script }) {
  let html = read('src', 'portal', 'index.html');
  html = swap(html, '<!--__HEAD__-->\n', head);
  html = swap(html, '<!--__LOGO_SYMBOL__-->', symbol);
  html = swap(html, '/*__CSS__*/', sheet);
  html = swap(html, '/*__FONTS__*/', fonts);
  html = swap(html, '<!--__SCRIPT__-->', script);
  return finish(html);
}
async function portalPreview() {
  const inside = (file) => `data:image/jpeg;base64,${b64(file)}`;
  return portalPage({
    head: '', sheet: portalCss(), fonts: PORTAL_FONTS.map((font) => face(font, `data:font/woff2;base64,${b64(font[3])}`, 'block')).join('\n'),
    script: `<script>${await portalScript('preview.jsx', inside)}</script>`,
  });
}
/** The page at /portal, the server behind /api/portal/…, and what Vercel has to know about both. */
async function portalLive() {
  const code = await portalScript('live.jsx', asset);
  const address = `/assets/portal-${createHash('sha256').update(code).digest('hex').slice(0, 8)}.js`;
  put(address, code);
  const html = portalPage({
    head: ['<link rel="icon" href="/favicon.ico" sizes="32x32">', '<link rel="icon" href="/favicon.svg" type="image/svg+xml">', '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
      ...PORTAL_FONTS.filter((font) => font[4]).map((font) => `<link rel="preload" href="${asset(font[3])}" as="font" type="font/woff2" crossorigin>`), ''].join('\n'),
    sheet: portalCss(), fonts: PORTAL_FONTS.map((font) => face(font, asset(font[3]), font[5])).join(''),
    script: `<script src="${address}"></script>`,
  });
  put('portal.html', html);

  // One file with everything in it, so nothing has to be installed at Vercel.
  const server = await esbuild.build({
    entryPoints: [p('src', 'portal', 'server', 'index.js')], bundle: true, write: false, platform: 'node', target: 'node22', format: 'esm', legalComments: 'none', charset: 'utf8',
    banner: { js: "import { createRequire } from 'node:module';\nconst require = createRequire(import.meta.url);" },
  });
  put('api/portal.mjs', server.outputFiles[0].text);

  // Only this page's own scripts run on it, and it only talks to this server and to the file store.
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, script]) => `'sha256-${createHash('sha256').update(script).digest('base64')}'`);
  const policy = ["default-src 'none'", `script-src 'self' ${inline.join(' ')}`, "style-src 'unsafe-inline'", "img-src 'self' data:", "font-src 'self'", "connect-src 'self' https://vercel.com https://*.blob.vercel-storage.com", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"];
  const settings = JSON.parse(fs.readFileSync(live('vercel.json'), 'utf8'));
  settings.rewrites = [...(settings.rewrites || []), { source: '/api/portal/:path*', destination: '/api/portal' }];
  settings.headers.push({ source: '/portal', headers: [{ key: 'Content-Security-Policy', value: policy.join('; ') }, { key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Robots-Tag', value: 'noindex' }] });
  settings.functions = { 'api/portal.mjs': { maxDuration: 60 } };
  put('vercel.json', JSON.stringify(settings, null, 2) + '\n');
  return { page: html.length, script: code.length, server: server.outputFiles[0].text.length };
}

/* ---- Write everything ---- */

const kb = (n) => (n / 1024).toFixed(0) + ' KB';
if (!process.env.LIVE_OUT) {
  const portal = await portalPreview();
  fs.mkdirSync(p('dist'), { recursive: true });
  fs.writeFileSync(p('dist', 'client-portal-preview.html'), portal);
  console.log(`dist/client-portal-preview.html  ${kb(portal.length)}`);
}

fs.rmSync(live(), { recursive: true, force: true });
fs.cpSync(p('live'), live(), { recursive: true });
put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.values(PAGES).filter(({ address }) => address).map(({ address }) => `  <url><loc>${SITE}${address}</loc></url>`).join('\n')}\n</urlset>\n`);
for (const name of Object.keys(PAGES)) {
  const html = livePage(name);
  put(PAGES[name].output, html);
  console.log(`${path.relative(root, live(PAGES[name].output))}  ${kb(html.length)}`);
}
if (PORTAL === 'live') { const sizes = await portalLive(); console.log(`${path.relative(root, live('portal.html'))}  ${kb(sizes.page)}, its script ${kb(sizes.script)}, its server ${kb(sizes.server)}`); }
console.log(`(css ${kb(css.length)}, script ${kb(js.length)})`);
