// Builds the site from src/ (pages, styles, script), assets/ (photos, logos), fonts/ and live/ (what only the live site has).
//
//   dist/live/                        the site as it goes live: the folder Vercel serves
//   dist/rtul-brands-website.html     a preview in one file: every page, opening on the homepage
//   dist/about-page.html              the same preview, opening on the About page
//   dist/pitch-your-brand-page.html   and opening on the Pitch Your Brand page
//   dist/client-portal-preview.html   the client portal on made-up data, seen from either side
//
// The previews carry everything inside them and send nothing. Only the live build connects the two application forms.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';
import { HUB, SERVICES, footLinks, offers, servicePage, servicesPage } from './src/services.mjs';

const root = path.dirname(new URL(import.meta.url).pathname);
const p = (...parts) => path.join(root, ...parts);
const read = (...parts) => fs.readFileSync(p(...parts), 'utf8');

const SITE = 'https://rtulbrands.com';
// The client portal: 'preview' builds only its preview, 'live' also puts it on the site at /portal.
const PORTAL = process.env.PORTAL || 'preview';
const PAGES = {
  home: { file: 'home.html', id: 'main', address: '/', output: 'index.html',
    title: 'RTUL BRANDS | Salon, Spa &amp; Wellness Advisory Firm',
    description: 'Operator-led advisory firm building and acquiring beauty, health, and wellness businesses. Salon coaching, spa marketing, content, and consulting.',
    share: ['share.jpg', 'The words “Build your brand. Grow with purpose.” on steamed-up glass wiped clear, with a teal sauna and its glowing stones behind.'],
    form: ['application-form', '/api/partner'] },
  // /services and a page for each service, all from src/services.mjs
  ...Object.fromEntries([HUB, ...SERVICES].map((service) => [service.id, {
    html: service === HUB ? servicesPage() : servicePage(service), id: service.id, address: `/${service.id}`, output: `${service.id}.html`,
    title: service.title, description: service.description, service,
    share: [`share-${service.id}.jpg`, `The words “${service.headline.flat().join(' ')}” on steamed-up glass wiped clear, with a teal sauna wall behind.`] }])),
  show: { file: 'pitch-your-brand.html', id: 'pitch-your-brand', address: '/pitch-your-brand', output: 'pitch-your-brand.html',
    title: 'Pitch Your Brand YouTube Show | RTUL BRANDS',
    description: 'The YouTube show for beauty and wellness founders, hosted by Stavros Kyriacou. The Season 1 winner gets a $50K investment, subject to due diligence.',
    share: ['share-pitch-your-brand.jpg', 'A founder on stage in a spotlight, facing an audience, with the words “Pitch Your Brand” and “The Season 1 winner gets a $50K investment in their business, subject to due diligence once the show is over”.'],
    form: ['show-form', '/api/apply'] },
  about: { file: 'about.html', id: 'about', address: '/about', output: 'about.html',
    title: 'About RTUL BRANDS | Beauty, Health &amp; Wellness Advisory Firm',
    description: 'RTUL BRANDS is an operator-led advisory firm building and acquiring beauty, health, and wellness businesses. Meet the team.',
    share: ['share.jpg', 'The words “Build your brand. Grow with purpose.” on steamed-up glass wiped clear, with a teal sauna and its glowing stones behind.'] },
  missing: { file: '404.html', id: 'missing', address: null, output: '404.html',
    title: 'Page not found | RTUL BRANDS',
    description: 'This page doesn’t exist.' },
};

/* ---- The pieces ---- */

// Tailwind -> CSS
const styles = (from, to) => {
  execFileSync(p('node_modules', '.bin', 'tailwindcss'), ['-i', p('src', from), '-o', p('build', to), '--minify'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  return read('build', to).trim();
};
const css = styles('input.css', 'tailwind.css');

// Logo symbol (traced from the supplied PNG by tools/trace_logo.py)
const logo = JSON.parse(read('build', 'rtul-wordmark.json'));
const symbol =
  `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">` +
  `<symbol id="rtul-wordmark" viewBox="${logo.viewBox}"><path fill="currentColor" fill-rule="evenodd" d="${logo.d}"/></symbol></svg>`;

// src/app.js and what it imports -> one script. Readable in the previews, small on the live site.
const script = async (minify) => {
  const { outputFiles } = await esbuild.build({ entryPoints: [p('src', 'app.js')], bundle: true, write: false, minify, format: 'iife', target: 'es2017', charset: 'utf8', legalComments: 'none' });
  const code = outputFiles[0].text.trim();
  if (code.includes('</script')) throw new Error('the script would end early');
  return code;
};
const js = await script(false);
const liveJs = await script(true);
// Links to the client portal are only there once it is, and never in the previews, which don't have it.
const LOGIN = PORTAL === 'live' && process.env.PORTAL_LINKS !== 'off';
const skeleton = (login) => read('src', 'index.html').replace(/[ \t]*<!--portal-->([\s\S]*?)<!--\/portal-->\n/g, (whole, link) => (login ? `${link}\n` : ''))
  .replace('<!--__SERVICE_LINKS__-->', footLinks).replaceAll('__SERVICE_PAGES__', [HUB, ...SERVICES].map(({ id }) => id).join(' '));
const parts = Object.fromEntries(Object.entries(PAGES).map(([name, page]) => [name, (page.html || read('src', page.file)).trim().replace('<!--__SERVICES__-->', () => offers())]));
for (const [name, html] of Object.entries(parts)) if (!html.includes(`data-title="${PAGES[name].title}"`)) throw new Error(`the title of ${name} is not the same in its file and in build.mjs`);
const homeOf = {};       // which page an id is on
for (const [name, html] of Object.entries(parts)) for (const [, id] of html.matchAll(/\sid="([^"]+)"/g)) homeOf[id] = name;

// Fonts (SIL Open Font License). Fraunces is cut down to the three static styles the page uses (tools/make_fonts.py).
const FONTS = [
  // family, style, weight, file, needed at once, while it loads: 'block' waits a moment, 'swap' shows a system font
  ['Fraunces', 'normal', '300', 'fonts/fraunces-display-normal.woff2', true, 'block'],
  ['Fraunces', 'italic', '300', 'fonts/fraunces-display-italic.woff2', true, 'block'],
  ['Fraunces Text', 'italic', '400', 'fonts/fraunces-text-italic.woff2', false, 'block'],
  ['Instrument Sans', 'normal', '400 700', 'fonts/instrument-sans.woff2', true, 'swap'],
];
const IMAGES = {
  __IMG_OMORFIA_PHOTO__: 'assets/omorfia-photo.jpg',
  __IMG_OMORFIA_LOGO__: 'assets/omorfia-logo.png',
  __IMG_KYRIACOU_PHOTO__: 'assets/kyriacou-photo.jpg',
  __IMG_KYRIACOU_LOGO__: 'assets/kyriacou-logo.png',
  __IMG_OMO_LOGO__: 'assets/omo-logo.png',
  __IMG_OMO_PHOTO__: 'assets/omo-photo.jpg',
  __IMG_STAGE__: 'assets/stage-photo.jpg',
  __IMG_ABOUT_SALON__: 'assets/about-salon.jpg',
  __IMG_ABOUT_HALL__: 'assets/about-hall.jpg',
  __IMG_ABOUT_OMORFIA__: 'assets/about-omorfia.jpg',
  __IMG_ABOUT_SKINCARE__: 'assets/about-skincare.jpg',
  __IMG_ABOUT_OMO__: 'assets/about-omo.jpg',
  __IMG_TEAM_STAVROS__: 'assets/team-stavros.jpg',
  __IMG_TEAM_GEORGIA__: 'assets/team-georgia.jpg',
};
// The song, once there is one (tools/prepare_song.sh makes both files). Without it the sound button stays hidden.
const SONG_PREVIEW = 'assets/music.mp3';
const SONG_LIVE = process.env.SONG_LIVE || 'assets/music-live.mp3';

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

// The pages named in carries, opening on the one named in opens.
function page(carries, opens, login = false) {
  let html = skeleton(login);
  html = swap(html, '__TITLE__', PAGES[opens].title);
  html = swap(html, '__DESCRIPTION__', PAGES[opens].description);
  html = swap(html, '<!--__PAGES__-->', carries.map((name) => {
    const [tag] = parts[name].match(/<main [^>]*>/);
    const shown = tag.replace(/ hidden>$/, '>');
    return parts[name].replace(tag, () => (name === opens ? shown : shown.replace(/>$/, ' hidden>')));
  }).join('\n\n'));
  html = swap(html, '<!--__LOGO_SYMBOL__-->', symbol);
  html = swap(html, 'href="#main" data-skip', `href="#${PAGES[opens].id}" data-skip`);
  // The header's button is for the page on screen, and its link in the nav is marked.
  html = swap(html, /(<a [^>]*data-for="([^"]*)")(?: hidden)?>/g, (whole, start, pages) => `${start}${pages.split(' ').includes(opens) ? '' : ' hidden'}>`, true);
  html = html.replaceAll(`data-opens="${opens}"`, `data-opens="${opens}" aria-current="page"`);
  if (PAGES[opens].service && opens !== HUB.id) html = html.replaceAll(`data-opens="${HUB.id}"`, `data-opens="${HUB.id}" aria-current="true"`);
  return html;
}

/* ---- The previews: one file each ---- */

const b64 = (file) => fs.readFileSync(p(file)).toString('base64');
function preview(opens) {
  let html = page(['home', HUB.id, ...SERVICES.map(({ id }) => id), 'about', 'show'], opens);
  html = swap(html, '<!--__HEAD__-->\n', '');
  for (const [marker, file] of Object.entries(IMAGES)) html = swap(html, marker, `data:image/${file.endsWith('png') ? 'png' : 'jpeg'};base64,${b64(file)}`, true);
  if (fs.existsSync(p(SONG_PREVIEW))) html = swap(html, '__MUSIC__', b64(SONG_PREVIEW));
  else html = swap(html, /\n?<script type="text\/plain" id="site-music-data"[^>]*>__MUSIC__<\/script>/, '');
  html = swap(html, '/*__CSS__*/', css);
  html = swap(html, '/*__FONTS__*/', '\n' + FONTS.map((font) => face(font, `data:font/woff2;base64,${b64(font[3])}`, 'block')).join('\n') + '\n');
  html = swap(html, '/*__JS__*/', js);
  return finish(html);
}

/* ---- The live site: one page per address, with its fonts, photos and song as separate files ---- */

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

const version = createHash('sha256').update(css + liveJs).digest('hex').slice(0, 10);
function livePage(name) {
  const { title, description, address, share, form } = PAGES[name];
  let html = page([name], name, LOGIN);

  // The other pages' buttons go.
  html = swap(html, /\s*<a [^>]*data-for="[^"]*" hidden>[^<]*<\/a>/g, '', true);
  // The footer stays while the pages around it are swapped, so its links are always whole addresses.
  html = html.replace(/<footer[\s\S]*<\/footer>/, (foot) => foot.replace(/(<a\s[^>]*?)href="#([^"]*)"/g, (whole, start, id) => `${start}href="${PAGES[homeOf[id]].address}"`));
  // Links to a place on another page get that page's address.
  html = html.replace(/(<a\s[^>]*?)href="#([^"]*)"/g, (whole, start, id) => {
    if (id === 'top') return name === 'home' ? whole : `${start}href="${PAGES.home.address}"`;
    const other = homeOf[id];
    if (!other) throw new Error(`link to nowhere: #${id}`);
    if (other === name) return whole;
    return `${start}href="${PAGES[other].address}${id === PAGES[other].id ? '' : '#' + id}"`;
  });

  // Connect the form: where its answers go, and a box only robots fill in.
  if (form) {
    html = swap(html, `<form id="${form[0]}" method="post"`, `<form id="${form[0]}" method="post" data-endpoint="${form[1]}"`);
    html = swap(html, /\s*<p class="form-note"[^>]*data-form-note>[^<]*<\/p>/, '\n<noscript><p class="form-note">This form needs JavaScript. Turn it on in your browser to apply.</p></noscript>');
    html = swap(html, '</form>', '<div class="trap" aria-hidden="true"><label>Leave this empty <input type="text" name="_trap" tabindex="-1" autocomplete="off"></label></div>\n</form>');
  }

  for (const [marker, file] of Object.entries(IMAGES)) if (html.includes(marker)) html = swap(html, marker, asset(file), true);
  html = swap(html, /\n?<script type="text\/plain" id="site-music-data"[^>]*>__MUSIC__<\/script>/, '');
  if (fs.existsSync(p(SONG_LIVE))) html = swap(html, '<audio id="site-music"', `<audio id="site-music" data-src="${asset(SONG_LIVE, 'house-02.mp3')}"`);
  // The first photo of a page loads right away; the ones further down wait until they are nearly in view.
  if (name === 'show') html = swap(html, 'class="stage-img"', 'class="stage-img" fetchpriority="high"');
  let photos = name === 'home' ? 1 : 0;
  html = html.replace(/<img (?=[^>]*decoding="async"|[^>]*class="slide-logo)/g, (tag) => (photos++ ? '<img loading="lazy" ' : tag));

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
    ...FONTS.filter((font) => font[4]).map((font) => `<link rel="preload" href="${asset(font[3])}" as="font" type="font/woff2" crossorigin>`));
  // Shows Google that the site is his (Search Console, kyriacousb@gmail.com). Taking it away ends that.
  if (name === 'home') head.push('<meta name="google-site-verification" content="IIwPvcrwJQXvNTtVBhbIRcFP603j1wFxbTkdt1WYcjM">');
  const said = facts(name);
  if (said.length) head.push(`<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': said }).replace(/</g, '\\u003c')}</script>`);
  html = swap(html, '<!--__HEAD__-->', head.join('\n'));

  // Notes for whoever edits the source stay in the source.
  html = html.replace(/<!--[\s\S]*?-->/g, '').replace(/[ \t]*\n\s*/g, '\n').trim() + '\n';
  html = swap(html, '/*__CSS__*/', css);
  html = swap(html, '/*__FONTS__*/', FONTS.map((font) => face(font, asset(font[3]), font[5])).join(''));
  html = swap(html, '/*__JS__*/', liveJs);
  // Going from page to page swaps them in place (src/app.js), as long as both come from the same build.
  html = swap(html, '<html lang="en">', `<html lang="en" data-build="${version}" data-pages="${Object.values(PAGES).map((page) => page.address).filter(Boolean).join(' ')}">`);
  return finish(html);
}

/* ---- The client portal: one page that runs as an app (src/portal) ---- */

const PORTAL_IMAGES = { __IMG_PORTAL_STAVROS__: 'assets/portal-stavros.jpg', __IMG_PORTAL_GEORGIA__: 'assets/portal-georgia.jpg' };
let portalSheet = null;
const portalCss = () => (portalSheet ||= styles('portal/portal.css', 'portal.css'));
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
    head: '', sheet: portalCss(), fonts: FONTS.map((font) => face(font, `data:font/woff2;base64,${b64(font[3])}`, 'block')).join('\n'),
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
      ...FONTS.filter((font) => font[4]).map((font) => `<link rel="preload" href="${asset(font[3])}" as="font" type="font/woff2" crossorigin>`), ''].join('\n'),
    sheet: portalCss(), fonts: FONTS.map((font) => face(font, asset(font[3]), font[5])).join(''),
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
  for (const [file, opens] of [['rtul-brands-website.html', 'home'], ['about-page.html', 'about'], ['pitch-your-brand-page.html', 'show']]) {
    const html = preview(opens);
    fs.mkdirSync(p('dist'), { recursive: true });
    fs.writeFileSync(p('dist', file), html);
    console.log(`dist/${file}  ${kb(html.length)}`);
  }
  if (fs.existsSync(p('src', 'portal'))) {
    const portal = await portalPreview();
    fs.writeFileSync(p('dist', 'client-portal-preview.html'), portal);
    console.log(`dist/client-portal-preview.html  ${kb(portal.length)}`);
  }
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
console.log(`(css ${kb(css.length)}, script ${kb(liveJs.length)}, song: ${fs.existsSync(p(SONG_LIVE)) ? 'yes' : 'not yet'})`);
