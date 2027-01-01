// Makes the pictures that show when a link is shared (live/share*.jpg) and the site's icons (live/), from the words in
// src/services.mjs, the pictures in assets/ and the traced wordmark. Run it after changing any of those, then build.
//
//   node tools/make_share_and_icons.mjs
import { launch } from '../qa/pw.mjs';
import { HUB, SERVICES } from '../src/services.mjs';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const tmp = fs.mkdtempSync('/tmp/share-');
const data = (file, type) => `data:${type};base64,${fs.readFileSync(path.join(root, file)).toString('base64')}`;
const picture = (name) => data(`assets/${name}.webp`, 'image/webp');
const logo = JSON.parse(fs.readFileSync(path.join(root, 'build/rtul-wordmark.json'), 'utf8'));
const lines = (list) => list.flat().map((line) => `<span>${line}</span>`).join('');

const card = (inside, css = '') => `<!doctype html><style>
  @font-face { font-family: "RTUL Sans"; font-weight: 400 700; src: url(${data('fonts/rtul-sans.woff2', 'font/woff2')}) format("woff2"); }
  * { box-sizing: border-box; margin: 0; }
  body { position: relative; width: 1200px; height: 630px; overflow: hidden; background: #000; color: #fff; font: 400 27px/1.35 "RTUL Sans"; letter-spacing: -0.01em; -webkit-font-smoothing: antialiased; }
  .mark { position: absolute; left: 64px; top: 56px; display: flex; align-items: center; gap: 18px; font-size: 24px; font-weight: 500; line-height: 1; }
  .mark svg { width: 168px; height: 25px; }
  .mark span { padding-left: 18px; border-left: 2px solid currentColor; }
  h1 { font-weight: 600; font-stretch: 125%; letter-spacing: -0.045em; line-height: 1; }
  h1 span { display: block; white-space: nowrap; }
  p { text-wrap: pretty; }
  ${css}</style><div class="mark"><svg viewBox="${logo.viewBox}"><path fill="currentColor" fill-rule="evenodd" d="${logo.d}"/></svg><span>Brands</span></div>${inside}`;

const CARDS = {
  // the homepage's opening screen
  'share.jpg': card(`<h1>${lines([['Build your', 'brand.', 'Grow with', 'purpose.']])}</h1>`,
    `body { background: #fff url(${picture('hero-wide')}) right -52px bottom -34px / 1256px auto no-repeat; color: #000; } h1 { position: absolute; left: 64px; top: 142px; font-size: 90px; }`),
  // the show: its title, and what the winner gets with its condition
  'share-pitch-your-brand.jpg': card(`<h1>${lines([['Pitch', 'Your', 'Brand']])}</h1><p><b>The Season 1 winner gets a $50K investment in their business,</b> subject to due diligence once the show is over</p>`,
    `body { background: #000 url(${picture('stage-wide')}) right -318px center / auto 100% no-repeat; } h1 { position: absolute; left: 64px; top: 122px; font-size: 118px; line-height: .93; } p { position: absolute; left: 66px; top: 474px; width: 560px; color: #c9c9ce; font-size: 24px; } b { display: block; color: #fff; font-size: 30px; font-weight: 600; letter-spacing: -0.03em; line-height: 1.16; margin-bottom: 8px; }`),
  // all six services
  'share-services.jpg': card(`<h1>${lines(HUB.headline)}</h1><div class="row">${SERVICES.map(({ thing }) => `<img src="${picture(`object-${thing[0]}`)}">`).join('')}</div>`,
    'h1 { position: absolute; left: 64px; top: 126px; font-size: 82px; } .row { position: absolute; left: 20px; right: 20px; bottom: -12px; display: flex; justify-content: space-between; } img { width: 236px; margin-inline: -22px; mix-blend-mode: lighten; }'),
};
// a service: its headline beside its object, and who it is for
for (const { id, headline, span, thing, who } of SERVICES) {
  const size = Math.min(96, Math.floor(690 / span));
  CARDS[`share-${id}.jpg`] = card(`<img src="${picture(`big-${thing[0]}`)}"><h1>${lines(headline)}</h1><p>${who}</p>`,
    `img { position: absolute; right: -36px; top: 40px; width: 560px; } h1 { position: absolute; left: 64px; top: ${headline.flat().length > 3 ? 124 : 152}px; font-size: ${headline.flat().length > 3 ? Math.min(size, 88) : size}px; } p { position: absolute; left: 66px; bottom: 54px; width: 620px; color: #c9c9ce; }`);
}

const browser = await launch();
for (const [file, html] of Object.entries(CARDS)) {
  const page = await (await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 })).newPage();
  await page.setContent(html);
  await page.evaluate(() => Promise.all([document.fonts.load('600 20px "RTUL Sans"'), document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(tmp, `${file}.png`) });
  await page.context().close();
}

// The icons: the R of the wordmark, white on black. It is the wordmark's second shape, and sits in x 0–180, y 0–96.
const letter = logo.d.split(/(?=M)/).find((shape) => shape.startsWith('M0.25 0.86'));
if (!letter) throw new Error('the R was not found in the wordmark');
const icon = (radius, width) => { const k = width / 180; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radius}" fill="#000"/><path transform="translate(${(512 - width) / 2} ${((512 - 96.2 * k) / 2).toFixed(1)}) scale(${k.toFixed(4)})" fill="#fff" fill-rule="evenodd" d="${letter.trim()}"/></svg>`; };
fs.writeFileSync(path.join(root, 'live/favicon.svg'), icon(112, 404) + '\n');
for (const [name, size, svg] of [['logo-512', 512, icon(0, 350)], ['icon-180', 180, icon(0, 350)], ['icon-48', 48, icon(112, 420)], ['icon-32', 32, icon(112, 432)], ['icon-16', 16, icon(96, 452)]]) {
  const page = await (await browser.newContext({ viewport: { width: size, height: size }, deviceScaleFactor: 4 })).newPage();
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: path.join(tmp, `${name}.png`), omitBackground: true });
  await page.context().close();
}
await browser.close();
execFileSync('python3', ['-c', `
import sys
from PIL import Image
tmp, live = sys.argv[1], sys.argv[2]
for f in sys.argv[3:]:
    Image.open(f'{tmp}/{f}.png').convert('RGB').resize((1200, 630), Image.LANCZOS).save(f'{live}/{f}', quality=88, subsampling=0, progressive=True)
Image.open(f'{tmp}/logo-512.png').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{live}/logo.png', optimize=True)
Image.open(f'{tmp}/icon-180.png').convert('RGB').resize((180, 180), Image.LANCZOS).save(f'{live}/apple-touch-icon.png')
sizes = [Image.open(f'{tmp}/icon-{n}.png').convert('RGBA').resize((n, n), Image.LANCZOS) for n in (48, 32, 16)]
sizes[0].save(f'{live}/favicon.ico', sizes=[(48, 48), (32, 32), (16, 16)], append_images=sizes[1:])
`, tmp, path.join(root, 'live'), ...Object.keys(CARDS)]);
fs.rmSync(tmp, { recursive: true });
console.log(fs.readdirSync(path.join(root, 'live')).map((f) => `${f} ${fs.statSync(path.join(root, 'live', f)).size}`).join('\n'));
