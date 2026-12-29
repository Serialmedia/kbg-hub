// Makes the pictures that show when a link is shared (live/share*.jpg) and the site's icons, from the built live site
// and the traced wordmark. Run after `node build.mjs`, then build again so they are copied along.
import { launch } from '../qa/pw.mjs'; import { serve } from '../qa/live/server.mjs';
import { HUB, SERVICES } from '../src/services.mjs';
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), tmp = fs.mkdtempSync('/tmp/share-');
const site = await serve(path.join(root, 'dist/live'), { google: () => { throw new Error('nothing is sent here'); } });
const browser = await launch();

const shared = `.site-head{position:absolute!important;inset:0 0 auto 0!important;background:none!important;border:0!important;box-shadow:none!important;backdrop-filter:none!important}
  .site-head .nav,.site-head button,.mobile-menu,.hero .sc,.cta-row,.site-foot{display:none!important}
  .site-head .bar{height:118px!important}
  .lockup-mark{width:216px!important;height:auto!important}.lockup-rule{height:34px!important;margin-inline:22px!important}.lockup-word{font-size:19px!important}
  .hero{padding-top:118px!important}.hero .zone{margin:0!important}
  .hero-foot{display:block!important;margin-top:0!important;padding-top:24px!important}`;
const CARDS = {
  // the headline and the whole sauna
  'share.jpg': { address: '/', wait: 9000, css: shared + `
    .hero .zone--sauna{--room:200px!important;padding-top:34px!important}
    .hero .display{font-size:126px!important}
    .hero-foot,.hero .strip{display:none!important}` },
  // the title, what the winner gets with its condition, and the host
  'share-pitch-your-brand.jpg': { address: '/pitch-your-brand', wait: 6500, css: shared + `
    .hero .zone--stage{min-height:0!important;height:366px!important;padding-block:0!important}
    .hero .display{font-size:108px!important}
    .hero-foot{display:grid!important;grid-template-columns:1.62fr 1fr!important;gap:36px!important;align-items:start!important;padding-top:18px!important}
    .prize{gap:8px!important}.prize-line{font-size:41px!important}.prize-terms{font-size:21px!important}
    .hero-foot--show .host{margin-top:4px!important;padding:2px 0 6px 34px!important}
    .host-more{display:none!important}.host-name{font-size:30px!important}.host-role{font-size:20px!important}` },
};
// a service page: its headline on the glass, and who it is for (or, on /services, what there is)
for (const { id, headline } of [HUB, ...SERVICES]) {
  const longest = Math.max(...headline.map((lines) => lines.join(' ').length));
  CARDS[`share-${id}.jpg`] = { address: `/${id}`, wait: 5200, css: shared + `
    .hero--service{padding-top:128px!important;height:630px}.crumbs,.intro .btn,.intro .lead{display:none!important}
    .hero--service .zone{padding-block:46px 66px!important}
    .display--service{font-size:${Math.min(114, Math.floor(2700 / longest))}px!important}
    .intro{display:block!important;padding-top:24px!important}
    .intro-who{padding:0!important;border:0!important;font-size:33px!important;line-height:1.28!important;max-width:1000px;text-wrap:balance}` };
}
for (const [file, card] of Object.entries(CARDS)) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 }); const page = await ctx.newPage();
  await page.addInitScript((css) => { const add = () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }; document.head ? add() : new MutationObserver((_, o) => { if (document.head) { o.disconnect(); add(); } }).observe(document, { childList: true, subtree: true }); }, card.css);
  await page.goto(site.url + card.address); await page.waitForTimeout(card.wait);
  await page.screenshot({ path: path.join(tmp, file + '.png') }); await ctx.close();
}

// The R of the wordmark is its second shape; it sits in x 0–180, y 0–96.
const logo = JSON.parse(fs.readFileSync(path.join(root, 'build/rtul-wordmark.json'), 'utf8'));
const letter = logo.d.split(/(?=M)/).find((part) => part.startsWith('M0.25 0.86'));
if (!letter) throw new Error('the R was not found in the wordmark');
const icon = (radius, width) => { const k = width / 180; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radius}" fill="#0d4147"/><path transform="translate(${(512 - width) / 2} ${((512 - 96.2 * k) / 2).toFixed(1)}) scale(${k.toFixed(4)})" fill="#f1fbf8" fill-rule="evenodd" d="${letter.trim()}"/></svg>`; };
fs.writeFileSync(path.join(root, 'live/favicon.svg'), icon(112, 404) + '\n');
for (const [name, size, svg] of [['logo-512', 512, icon(0, 350)], ['icon-180', 180, icon(0, 350)], ['icon-48', 48, icon(112, 420)], ['icon-32', 32, icon(112, 432)], ['icon-16', 16, icon(96, 452)]]) {
  const ctx = await browser.newContext({ viewport: { width: size, height: size }, deviceScaleFactor: 4 }); const page = await ctx.newPage();
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`); await page.screenshot({ path: path.join(tmp, name + '.png'), omitBackground: true }); await ctx.close();
}
await browser.close(); site.close();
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
console.log(fs.readdirSync(path.join(root, 'live')).map((f) => `${f} ${fs.statSync(path.join(root, 'live', f)).size}`).join('\n'));
