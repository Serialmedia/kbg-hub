// Pictures of the service pages, whole, in the sizes people have. node qa/services/look.mjs [page ...]
import { launch } from '../pw.mjs'; import { serve } from '../live/server.mjs';
const site = await serve('dist/live', { google: () => { throw new Error('nothing is sent'); } }), browser = await launch();
const pages = process.argv.slice(2).length ? process.argv.slice(2) : ['services', 'salon-coach', 'salon-marketing', 'spa-marketing', 'salon-content-creation', 'wellness-consultant', 'fitness-consultant'];
for (const [size, w, h, phone] of [['phone', 390, 844, true], ['desk', 1440, 900, false]]) for (const name of pages) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce' }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log(name, size, 'ERROR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(name, size, m.text()));
  await p.goto(`${site.url}/${name === 'home' ? '' : name}`); await p.evaluate(() => document.fonts.ready);
  const height = await p.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < height; y += h * 0.6) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(110); }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300); await p.screenshot({ path: `qa/services/${name}-${size}.png`, fullPage: true });
  console.log(name, size, height, 'wide:', await p.evaluate(() => document.documentElement.scrollWidth)); await ctx.close();
}
await browser.close(); site.close();
