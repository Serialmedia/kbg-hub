// Every page at every width: nothing wider than the screen, headlines break where they should, the header fits.
import { launch } from '../pw.mjs'; import { serve } from '../live/server.mjs';
const site = await serve('dist/live', { google: () => { throw new Error('nothing is sent'); } }), browser = await launch();
const pages = ['', 'services', 'salon-coach', 'salon-marketing', 'spa-marketing', 'salon-content-creation', 'wellness-consultant', 'fitness-consultant'];
for (const [w, h] of [[320, 568], [344, 882], [360, 740], [375, 667], [390, 844], [430, 932], [600, 900], [640, 900], [768, 1024], [834, 1112], [1023, 768], [1024, 768], [1199, 800], [1200, 800], [1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1300]]) {
  const phone = w < 700, ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce' }), p = await ctx.newPage(), bad = [];
  for (const name of pages) {
    await p.goto(`${site.url}/${name}`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(120);
    const r = await p.evaluate(() => {
      const vw = document.documentElement.clientWidth, out = [];
      if (document.documentElement.scrollWidth > vw) out.push('page wider: ' + document.documentElement.scrollWidth);
      for (const el of document.querySelectorAll('main *, header *, footer *')) { if (el.closest('.reel-track, .sr-only, .zone canvas, .sauna, .patch-in, .fogcover, .trap, [hidden], svg') || !el.getClientRects().length) continue; const b = el.getBoundingClientRect(); if (b.width && (b.right > vw + 0.6 || b.left < -0.6) && getComputedStyle(el).position !== 'fixed' && !el.matches('.stage-img, .sauna-floor, canvas')) out.push(`${el.tagName}.${el.className} ${Math.round(b.left)}–${Math.round(b.right)}`); }
      const lines = matchMedia('(min-width: 40rem)').matches ? '.s' : '.l';
      for (const el of document.querySelectorAll(`.display--service ${lines}, .join .display ${lines}`)) { const range = document.createRange(); range.selectNodeContents(el); const rows = new Set([...range.getClientRects()].filter((q) => q.width > 1).map((q) => Math.round(q.top / 8))); if (rows.size > 1) out.push(`wraps: “${el.textContent.trim()}”`); }
      const bar = document.querySelector('.bar'), items = [...bar.querySelectorAll('.lockup, .nav > *, .sound, .menu-toggle')].filter((el) => el.getClientRects().length).map((el) => el.getBoundingClientRect());
      const gaps = items.slice(1).map((b, i) => Math.round(b.left - items[i].right)); const tight = Math.min(...gaps); if (tight < 6) out.push('header tight ' + gaps.join(','));
      const wrapped = [...bar.querySelectorAll('.nav-link, .btn')].filter((el) => el.getClientRects().length && el.getBoundingClientRect().height > 60).length; if (wrapped) out.push('header wraps');
      return { out, gaps: gaps.join(','), nav: !!document.querySelector('.nav').getClientRects().length };
    });
    if (r.out.length) bad.push(`${name || 'home'}: ${[...new Set(r.out)].slice(0, 5).join(' | ')}`); if (name === 'salon-coach') bad.info = `${r.nav ? 'links' : 'menu'} gaps ${r.gaps}`;
  }
  console.log(`${w}×${h}`, bad.info, bad.length ? '\n   ' + bad.join('\n   ') : 'ok'); await ctx.close();
}
await browser.close(); site.close();
