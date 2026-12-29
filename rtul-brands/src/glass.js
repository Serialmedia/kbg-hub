/* ------------------------------------------------------------------
   Fogged glass
   A sheet of fog, drawn on a canvas, covers a headline band or a picture. A finger or the pointer wipes it away. The page wipes
   it for you too: one stroke as you arrive, the rest when you scroll on or wait. So nothing is ever left hidden.

   What is behind the glass is ordinary text and ordinary pictures: assistive technology reads them, and without this script (or
   without canvas) they are simply clear.

     data-glass="name"    lay fog over this element
     data-photo           it is a picture (otherwise a headline: .s is a sentence, .l a line)
     data-sweep="all"     wipe it all straight away, stroke after stroke
     data-clear="name"    a button that wipes that glass
   ------------------------------------------------------------------ */
const doc = document, win = window;
export const reduceMotion = win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
export const now = () => (win.performance && win.performance.now ? win.performance.now() : Date.now());
export const clamp = (value, low, high) => (value < low ? low : value > high ? high : value);
const nextFrame = (fn) => win.requestAnimationFrame(fn);

const CELL = 28;                             // size of the squares used to estimate how much has been wiped
const GHOST = 'rgba(10,50,55,0.5)';          // a headline as seen through the fog
const glasses = [];
let brushes = null;                          // soft: a hand; broad: the page's own sweep; haze: the fog that clings to the edges

function randomFrom(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

function newCanvas(width, height) {
  const canvas = doc.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

/** A round brush: solid out to core (0 to 1), then fading to nothing at the rim. */
function makeBrush(core) {
  const size = 128, canvas = newCanvas(size, size), ctx = canvas.getContext('2d');
  const fade = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(core, 'rgba(0,0,0,1)');
  fade.addColorStop(core + (1 - core) * 0.55, 'rgba(0,0,0,0.4)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

/** Canvas text with the page's letter-spacing, including where canvas has no letterSpacing of its own. */
function drawLine(ctx, line) {
  ctx.font = line.font;
  if ('letterSpacing' in ctx) {
    ctx.letterSpacing = line.spacing + 'px';
    ctx.fillText(line.text, line.x, line.y);
    ctx.letterSpacing = '0px';
    return;
  }
  for (let i = 0; i < line.text.length; i++) {
    const before = ctx.measureText(line.text.slice(0, i)).width + line.spacing * i;
    ctx.fillText(line.text.charAt(i), line.x + before, line.y);
  }
}

class Glass {
  constructor(zone, whole = false) {
    this.zone = zone;
    this.whole = whole;        // a whole screen of fog, wiped from top to bottom
    this.name = zone.getAttribute('data-glass');
    this.photo = zone.hasAttribute('data-photo');
    this.sentences = this.photo ? [] : [...zone.querySelectorAll('.s')];
    this.canvas = doc.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    if (!this.ctx) throw new Error('Canvas is not available');

    this.jobs = [];            // sweeps in progress
    this.swept = [];           // strokes the page has made (or is about to)
    this.dirty = null;         // area that needs redrawing
    this.frame = 0;
    this.revealed = false;
    this.finished = false;
    this.cleared = false;
    this.late = false;         // a wipe came due while its page was off screen
    this.armedAt = Infinity;
    this.lastHand = -1e9;
    this.cells = {};
    this.cellCount = 0;
    this.onclear = null;
    this.probe = null;

    zone.appendChild(this.canvas);
    this.build();
    this.bind();
    if (this.photo) {          // a faint, blurred copy of the picture belongs in the fog, once the picture is there
      zone.querySelectorAll('img').forEach((img) => { if (!img.complete || !img.naturalWidth) img.addEventListener('load', () => this.repaint(), { once: true }); });
    }
    zone.classList.add('is-ready');
  }

  /** Is it on a page that is not being shown? */
  away() { return !this.zone.getClientRects().length; }

  /** (Re)create the canvases at the current size. Anything already wiped is kept. */
  build() {
    if (!this.canvas.parentNode) return;
    const { width: w, height: h } = this.zone.getBoundingClientRect();
    if (w < 1 || h < 1) return;

    // Fog is soft, so a modest resolution is enough and keeps wiping smooth on phones.
    let scale = Math.min(win.devicePixelRatio || 1, 1.5);
    const area = w * h * scale * scale;
    if (area > 1.8e6) scale *= Math.sqrt(1.8e6 / area);

    const earlier = this.wiped;
    this.w = w;
    this.h = h;
    this.canvas.width = Math.max(1, Math.round(w * scale));
    this.canvas.height = Math.max(1, Math.round(h * scale));
    this.kx = this.canvas.width / w;
    this.ky = this.canvas.height / h;

    this.wiped = newCanvas(this.canvas.width, this.canvas.height);
    this.wipedCtx = this.wiped.getContext('2d');
    if (earlier) this.wipedCtx.drawImage(earlier, 0, 0, this.wiped.width, this.wiped.height);
    this.scratch = newCanvas(this.canvas.width, this.canvas.height);
    this.scratchCtx = this.scratch.getContext('2d');
    this.limit = this.paintLimit();
    this.fog = this.photo ? this.paintPhotoFog() : this.paintFog();

    this.radius = clamp(w * 0.12, this.photo ? 34 : 44, 68);
    this.cols = Math.ceil(w / CELL);
    this.rows = Math.ceil(h / CELL);
    this.dirty = null;
    this.compose(0, 0, w, h);
  }

  repaint() {
    if (!this.fog || !this.w || this.away()) return;
    this.fog = this.photo ? this.paintPhotoFog() : this.paintFog();
    this.compose(0, 0, this.w, this.h);
  }

  /** Where each line of the headline sits, so its ghost can be drawn in the fog exactly on top of it. */
  lines() {
    const zoneBox = this.zone.getBoundingClientRect();
    return [...this.zone.querySelectorAll('.l')].map((el) => {
      const style = win.getComputedStyle(el);
      // An empty inline-block sits on the text baseline, which gives the exact starting point of the line.
      const probe = doc.createElement('span');
      probe.style.cssText = 'display:inline-block;width:0;height:0';
      el.insertBefore(probe, el.firstChild);
      const at = probe.getBoundingClientRect();
      el.removeChild(probe);
      return {
        text: el.textContent.replace(/\s+/g, ' ').replace(/^ | $/g, ''),
        x: at.left - zoneBox.left,
        y: at.bottom - zoneBox.top,
        size: parseFloat(style.fontSize) || 16,
        spacing: parseFloat(style.letterSpacing) || 0,
        font: style.fontStyle + ' ' + style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily,
      };
    });
  }

  /** A sheet in exactly the colour of the page around it, so the glass has no visible edge. */
  sheet() {
    const canvas = newCanvas(this.canvas.width, this.canvas.height), ctx = canvas.getContext('2d');
    let around = this.zone, colour = '';
    while (around && (!colour || /^(transparent|rgba\(0, 0, 0, 0\))$/.test(colour))) { around = around.parentElement; colour = around ? win.getComputedStyle(around).backgroundColor : '#d6e4e1'; }
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return [canvas, ctx];
  }

  /** Fog over a headline: a little light caught in the condensation, and the headline out of focus. */
  paintFog() {
    const W = this.canvas.width, H = this.canvas.height;
    const [canvas, ctx] = this.sheet();

    // Light, kept clear of the top and bottom edges so they stay invisible.
    ctx.save();
    ctx.translate(W * 0.68, H * 0.45);
    ctx.scale((W * 0.62) / (H * 0.4), 1);
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, H * 0.4);
    light.addColorStop(0, 'rgba(255,255,255,0.5)');
    light.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(0, 0, H * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Lights in the room behind it, far out of focus: [x, y, radius, colour, strength].
    for (const [x, y, r, [red, green, blue], strength] of this.zone.lights ? this.zone.lights(this.w, this.h) : []) {
      const lamp = ctx.createRadialGradient(x * this.kx, y * this.ky, 0, x * this.kx, y * this.ky, r * this.kx);
      for (const [at, share] of [[0, 1], [0.45, 0.4], [1, 0]]) lamp.addColorStop(at, `rgba(${red},${green},${blue},${strength * share})`);
      ctx.fillStyle = lamp;
      ctx.fillRect(0, 0, W, H);
    }

    // Canvas has no dependable blur, so the text is drawn in the left half of a double-width sheet and only its (blurred)
    // shadow, cast into the right half, is kept.
    const lines = this.lines();
    if (lines.length) {
      const twice = newCanvas(W * 2, H), s = twice.getContext('2d');
      s.shadowColor = GHOST;
      s.shadowOffsetX = W;
      s.shadowOffsetY = 0;
      s.fillStyle = '#000';
      s.textBaseline = 'alphabetic';
      s.setTransform(this.kx, 0, 0, this.ky, 0, 0);
      lines.forEach((line) => { s.shadowBlur = Math.pow(line.size, 0.86) * 0.18 * this.ky; drawLine(s, line); });
      ctx.drawImage(twice, W, 0, W, H, 0, 0, W, H);
    }
    return canvas;
  }

  /** Fog over a picture: the picture shows faintly through it, far out of focus, and fades away before the edges. */
  paintPhotoFog() {
    const W = this.canvas.width, H = this.canvas.height;
    const [canvas, ctx] = this.sheet();
    const img = this.zone.querySelector('img.is-current') || this.zone.querySelector('img');
    if (!img || !img.complete || !img.naturalWidth) return canvas;
    try {
      // shrunk to a few dots and spread out again, which is a blur every browser can do
      const tw = 18, th = Math.max(8, Math.round((tw * H) / W)), tiny = newCanvas(tw, th), t = tiny.getContext('2d');
      const k = Math.max(tw / img.naturalWidth, th / img.naturalHeight);
      const [px, py] = win.getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
      t.imageSmoothingQuality = 'high';
      t.drawImage(img, (tw - img.naturalWidth * k) * px, (th - img.naturalHeight * k) * py, img.naturalWidth * k, img.naturalHeight * k);
      const behind = newCanvas(W, H), b = behind.getContext('2d');
      b.imageSmoothingQuality = 'high';
      const spread = W / tw / 1.6;
      for (let i = 0; i < 9; i++) {
        const turn = (i / 8) * Math.PI * 2, out = i === 8 ? 0 : spread;
        b.globalAlpha = 1 / (i + 1);
        b.drawImage(tiny, Math.cos(turn) * out - spread, Math.sin(turn) * out - spread, W + 2 * spread, H + 2 * spread);
      }
      b.globalAlpha = 1;
      b.globalCompositeOperation = 'destination-in';
      b.drawImage(this.limit, 0, 0);
      ctx.globalAlpha = 0.42;
      ctx.drawImage(behind, 0, 0);
      ctx.globalAlpha = 1;
      const light = ctx.createRadialGradient(W * 0.62, H * 0.34, 0, W * 0.62, H * 0.34, Math.min(W, H) * 0.46);
      light.addColorStop(0, 'rgba(255,255,255,0.34)');
      light.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, W, H);
    } catch (error) { /* plain fog will do */ }
    return canvas;
  }

  /** Where wiping is allowed. Fog always clings to the edges in an uneven line, so what is wiped reads as a patch cleared by hand and
      never as a hard rectangle. A headline band runs off both sides of the screen, so only its top and bottom need this. */
  paintLimit() {
    const W = this.canvas.width, H = this.canvas.height, k = this.ky;
    const canvas = newCanvas(W, H), ctx = canvas.getContext('2d'), rand = randomFrom(this.photo ? 11 + this.name.length * 7 : 11);
    const small = this.photo ? clamp(Math.min(this.w, this.h) / 380, 0.55, 1.25) : 1;
    const rim = (this.photo ? 22 * small : 11) * k;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'destination-out';

    const edge = (x0, y0, x1, y1, box) => {
      const fade = ctx.createLinearGradient(x0, y0, x1, y1);
      fade.addColorStop(0, 'rgba(0,0,0,1)');
      fade.addColorStop(0.4, 'rgba(0,0,0,1)');
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(...box);
    };
    edge(0, 0, 0, rim, [0, 0, W, rim]);
    edge(0, H, 0, H - rim, [0, H - rim, W, rim]);
    if (this.photo) {
      edge(0, 0, rim, 0, [0, 0, rim, H]);
      edge(W, 0, W - rim, 0, [W - rim, 0, rim, H]);
    }

    if (!this.photo) {
      const dab = (x, y) => { const r = (18 + rand() * 24) * k; ctx.drawImage(brushes.haze, x - r, y - r, 2 * r, 2 * r); };
      for (let x = -30 * k; x < W + 30 * k; x += (14 + rand() * 22) * k) { dab(x, (rand() * 8 - 6) * k); dab(x + 11 * k, H - (rand() * 8 - 6) * k); }
      return canvas;
    }
    // Round a picture: wide, faint dabs that reach in here and there, and rounder corners, as a hand leaves them.
    const dab = (x, y, r, strength) => { ctx.globalAlpha = strength; ctx.drawImage(brushes.haze, x - r, y - r, 2 * r, 2 * r); };
    const unit = small * k, round = 2 * (W + H);
    for (let s = 0; s < round; s += (16 + rand() * 34) * unit) {
      const r = (24 + rand() * rand() * 62) * unit, out = r * (0.18 + rand() * 0.4), strength = 0.45 + rand() * 0.4;
      if (s < W) dab(s, -out, r, strength);
      else if (s < W + H) dab(W + out, s - W, r, strength);
      else if (s < 2 * W + H) dab(2 * W + H - s, H + out, r, strength);
      else dab(-out, round - s, r, strength);
    }
    for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) { const r = (52 + rand() * 16) * unit; dab(x, y, r, 1); dab(x, y, r * 0.8, 1); }
    ctx.globalAlpha = 1;
    return canvas;
  }

  /** Redraw one patch of the glass: fog, minus whatever has been wiped there. */
  compose(x, y, w, h) {
    if (!this.fog) return;
    const cw = this.canvas.width, ch = this.canvas.height;
    const x0 = clamp(Math.floor(x * this.kx) - 2, 0, cw), y0 = clamp(Math.floor(y * this.ky) - 2, 0, ch);
    const dw = clamp(Math.ceil((x + w) * this.kx) + 2, 0, cw) - x0, dh = clamp(Math.ceil((y + h) * this.ky) + 2, 0, ch) - y0;
    if (dw <= 0 || dh <= 0) return;
    const patch = (ctx, draw) => { ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, dw, dh); ctx.clip(); ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(x0, y0, dw, dh); draw(ctx); ctx.restore(); };
    patch(this.scratchCtx, (s) => {
      s.drawImage(this.wiped, x0, y0, dw, dh, x0, y0, dw, dh);
      s.globalCompositeOperation = 'destination-in';
      s.drawImage(this.limit, x0, y0, dw, dh, x0, y0, dw, dh);
    });
    patch(this.ctx, (c) => {
      c.drawImage(this.fog, x0, y0, dw, dh, x0, y0, dw, dh);
      c.globalCompositeOperation = 'destination-out';
      c.drawImage(this.scratch, x0, y0, dw, dh, x0, y0, dw, dh);
    });
  }

  /** One dab of the brush at a point (page pixels, measured from the glass's top-left corner). */
  stamp(x, y, r, brush) {
    if (!this.wipedCtx) return;
    this.wipedCtx.drawImage(brush, (x - r) * this.kx, (y - r) * this.ky, 2 * r * this.kx, 2 * r * this.ky);
    const d = this.dirty;
    if (!d) this.dirty = { x0: x - r, y0: y - r, x1: x + r, y1: y + r };
    else { d.x0 = Math.min(d.x0, x - r); d.y0 = Math.min(d.y0, y - r); d.x1 = Math.max(d.x1, x + r); d.y1 = Math.max(d.y1, y + r); }
    this.mark(x, y, r);
    this.schedule();
  }

  stroke(x0, y0, x1, y1, r, brush) {
    const dx = x1 - x0, dy = y1 - y0;
    const steps = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / Math.max(1.5, r * 0.2)));
    for (let i = 1; i <= steps; i++) this.stamp(x0 + (dx * i) / steps, y0 + (dy * i) / steps, r, brush);
  }

  /** Keep a rough count of how much has been wiped, to know when the glass is clear. */
  mark(x, y, r) {
    if (this.cleared || r < 20) return;
    const reach = r * 0.7;
    const cx0 = Math.max(0, Math.floor((x - reach) / CELL)), cx1 = Math.min(this.cols - 1, Math.floor((x + reach) / CELL));
    const cy0 = Math.max(0, Math.floor((y - reach) / CELL)), cy1 = Math.min(this.rows - 1, Math.floor((y + reach) / CELL));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const key = cy * 1000 + cx;
      if (!this.cells[key]) { this.cells[key] = 1; this.cellCount++; }
    }
    if (this.cellCount >= this.cols * this.rows * (this.photo ? 0.92 : 0.6)) this.done();
  }

  done() {
    if (this.cleared) return;
    this.cleared = true;
    this.finished = true;
    if (this.onclear) this.onclear();
  }

  schedule() {
    if (!this.frame) this.frame = nextFrame((time) => this.tick(time));
  }

  tick(time) {
    this.frame = 0;
    for (let i = this.jobs.length - 1; i >= 0; i--) if (this.jobs[i](time)) this.jobs.splice(i, 1);
    if (this.dirty) {
      const d = this.dirty;
      this.dirty = null;
      this.compose(d.x0, d.y0, d.x1 - d.x0, d.y1 - d.y0);
    }
    if (this.probe) {
      const spot = this.probe;
      this.probe = null;
      this.confirm(spot[0], spot[1]);
    }
    if (this.jobs.length) this.schedule();
  }

  /** After the page's own wipe, make sure the fog really did clear at the middle of the stroke. If a browser's canvas does not behave
      as expected, remove the fog rather than leave what is behind it hidden. */
  confirm(x, y) {
    let alpha = 0;
    try { alpha = this.ctx.getImageData(clamp(Math.round(x * this.kx), 0, this.canvas.width - 1), clamp(Math.round(y * this.ky), 0, this.canvas.height - 1), 1, 1).data[3]; } catch (error) { return; }
    if (alpha > 140) this.remove();
  }

  remove() {
    this.jobs = [];
    this.fog = null;
    this.wipedCtx = null;
    if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    this.done();
  }

  /** Wiping by hand. A mouse wipes as it moves across; a finger or pen wipes while it is down.
      (Vertical drags still scroll the page: see touch-action in the stylesheet.) */
  bind() {
    const canvas = this.canvas;
    let last = null, pressed = false;
    const point = (event) => {
      const box = canvas.getBoundingClientRect();
      return { x: (event.clientX - box.left) * (this.w / (box.width || 1)), y: (event.clientY - box.top) * (this.h / (box.height || 1)) };
    };
    const wipe = (event) => {
      let events = event.getCoalescedEvents ? event.getCoalescedEvents() : null;
      if (!events || !events.length) events = [event];
      for (const one of events) {
        const p = point(one);
        if (last) this.stroke(last.x, last.y, p.x, p.y, this.radius, brushes.soft);
        else this.stamp(p.x, p.y, this.radius, brushes.soft);
        last = p;
      }
      this.lastHand = now();
    };
    const stop = () => { pressed = false; last = null; };
    canvas.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse') { if (event.button !== 0) return; event.preventDefault(); }
      pressed = true;
      last = null;
      wipe(event);
    });
    canvas.addEventListener('pointermove', (event) => { if (event.pointerType === 'mouse' || pressed) wipe(event); });
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('pointerleave', stop);
  }

  /* ---- The page's own wipe: passes of a forearm ---- */

  /** How many passes it takes: one a sentence, or three or four down a picture. */
  count() { return this.whole ? clamp(Math.round(this.h / 170), 4, 6) : this.photo ? (this.h < 420 ? 3 : 4) : this.sentences.length; }

  /** The middle, the reach and the direction of one pass. Null when there is nothing on screen to wipe. */
  pass(index) {
    if (!this.w || this.away()) return null;
    if (this.photo) {
      const n = this.count(), row = this.whole ? index : [1, 0, 2, 3][index], step = this.h / n;      // on a picture the first goes across the upper middle, where a face would be
      return { cy: (row + 0.5) * step, R: step * 0.74, back: index % 2 === 1 };
    }
    const el = this.sentences[index], box = el.getBoundingClientRect();
    if (box.height < 1) return null;
    const size = parseFloat(win.getComputedStyle(el).fontSize) || 48, isLast = index === this.count() - 1;
    // Earlier lines get a tight stroke that leaves the next line fogged; the last one has room to be generous.
    return {
      cy: box.top - this.zone.getBoundingClientRect().top + box.height / 2 + size * (isLast ? 0.14 : 0.09),
      R: clamp(box.height * (isLast ? 0.66 : 0.57), 38, this.h * 0.48),
    };
  }

  sweep(index, instant, delay) {
    if (this.swept[index] || index >= this.count()) return;
    this.swept[index] = true;
    if (delay && !instant) win.setTimeout(() => this.runSweep(index, false), delay);
    else this.runSweep(index, instant);
  }

  runSweep(index, instant) {
    const pass = this.pass(index);
    if (!pass) {                         // its page has been left meanwhile: do it on the way back
      this.swept[index] = false;
      this.finished = false;
      this.late = true;
      return;
    }
    const { cy, R, back } = pass, w = this.w, isLast = index === this.count() - 1;
    // In from the lower left, rising slightly, out to the right: the arc an arm makes. The way back mirrors it.
    const path = [[-R, cy + 0.3 * R], [w * 0.25, cy - 0.15 * R], [w * 0.6, cy - 0.19 * R], [w + R, cy + 0.07 * R]].map(([x, y]) => [back ? w - x : x, y]);
    const at = (u) => {
      const v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
      return [0, 1].map((k) => a * path[0][k] + b * path[1][k] + c * path[2][k] + d * path[3][k]);
    };
    const duration = this.photo ? clamp(420 + w * 0.7, 560, 900) : clamp(650 + w * 0.4, 800, 1250);
    let start = -1, u = 0, last = at(0);
    this.jobs.push((time) => {
      if (start < 0) start = time;
      const progress = instant ? 1 : clamp((time - start) / duration, 0, 1);
      const eased = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
      while (u < eased) {
        u = Math.min(eased, u + 0.02);
        const p = at(u);
        this.stroke(last[0], last[1], p[0], p[1], R, brushes.broad);
        last = p;
      }
      if (progress < 1) return false;
      this.probe = at(0.5);
      if (isLast) this.done();
      return true;
    });
    this.schedule();
  }

  /** Make every pass the page has not made yet, one after another. */
  sweepAll(instant) {
    let wait = 0;
    this.finished = true;
    for (let i = 0; i < this.count(); i++) {
      if (this.swept[i]) continue;
      this.sweep(i, instant, wait);
      wait += this.whole ? 170 : this.photo ? 300 : 340;
    }
  }

  /** Called when it comes into view. */
  reveal() {
    if (this.revealed) return;
    this.revealed = true;
    if (reduceMotion.matches) { this.sweepAll(true); return; }       // no animation: show it straight away
    if (this.zone.getAttribute('data-sweep') === 'all') {            // stroke after stroke until it is all clear
      this.finished = true;
      win.setTimeout(() => this.sweepAll(false), 350);
      return;
    }
    this.sweep(0, false, 350);
    this.armedAt = now() + 1300;
    win.setTimeout(() => this.finish(), this.photo ? 3600 : 5000);
  }

  /** Clear the rest, unless the visitor is busy wiping it themselves right now. */
  finish() {
    if (this.finished) return;
    if (this.away()) { this.late = true; return; }
    if (now() - this.lastHand < 2200) { win.setTimeout(() => this.finish(), 2300); return; }
    this.sweepAll(false);
  }

  /** Has the layout changed under it? */
  fits() {
    const box = this.zone.getBoundingClientRect();
    return !!this.w && Math.abs(box.width - this.w) <= 0.5 && Math.abs(box.height - this.h) <= 0.5;
  }
}

/* ---- Keeping them all up to date: set up once, with the first glass ---- */

let watcher = null, sizes = null, refitting = 0;
function refit() {
  win.clearTimeout(refitting);
  refitting = win.setTimeout(() => glasses.forEach((glass) => { if (!glass.fits()) glass.build(); }), 120);
}
function watchOver(glass) {
  if (!brushes.watched) {
    brushes.watched = true;
    if ('IntersectionObserver' in win) {
      watcher = new IntersectionObserver((entries) => entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        watcher.unobserve(entry.target);
        glasses.forEach((one) => { if (one.zone === entry.target) one.reveal(); });
      }), { threshold: 0.4 });
    }
    // Scrolling on finishes a glass that is still half fogged.
    win.addEventListener('scroll', () => {
      const time = now();
      glasses.forEach((one) => { if (one.revealed && !one.finished && time >= one.armedAt) one.finish(); });
    }, { passive: true });
    // Keep the fog fitted when the layout changes (rotation, resize, late fonts).
    if ('ResizeObserver' in win) sizes = new ResizeObserver(refit);
    else win.addEventListener('resize', refit);
    if (doc.fonts && doc.fonts.addEventListener) doc.fonts.addEventListener('loadingdone', () => glasses.forEach((one) => { if (one.w && !one.photo) one.build(); }));
  }
  if (watcher) watcher.observe(glass.zone); else glass.reveal();
  if (sizes) sizes.observe(glass.zone);
}

function getBrushes() {
  if (!brushes) brushes = { soft: makeBrush(0.5), broad: makeBrush(0.8), haze: makeBrush(0.12), watched: false };
}

/** Fill an element with fog and wipe it all away at once, pass after pass. done() is called when it is clear. */
export function wipeAway(zone, done) {
  if (reduceMotion.matches) { done(); return; }
  try {
    getBrushes();
    const glass = new Glass(zone, true);
    if (!glass.w) { done(); return; }
    glass.onclear = done;
    glass.sweepAll(false);
  } catch (error) { done(); }
}

function lay(root) {
  const zones = [...root.querySelectorAll('[data-glass]')].filter((zone) => !zone.classList.contains('is-ready'));
  if (!zones.length) return;
  getBrushes();
  zones.forEach((zone) => {
    try {
      const glass = new Glass(zone);
      glasses.push(glass);
      watchOver(glass);
    } catch (error) {                    // no canvas: leave it clear
      const canvas = zone.querySelector(':scope > canvas');
      if (canvas) zone.removeChild(canvas);
      zone.classList.add('is-ready');
    }
  });

  // The "Wipe the glass" button does it for you, which also makes the effect reachable from the keyboard.
  root.querySelectorAll('[data-clear]').forEach((button) => {
    const glass = glasses.find((one) => one.name === button.getAttribute('data-clear') && root.contains(one.zone));
    if (!glass) return;                  // no fog to wipe: the button stays hidden
    button.classList.add('is-live');
    button.addEventListener('click', () => glass.sweepAll(reduceMotion.matches));
    glass.onclear = () => {
      if (doc.activeElement === button) {
        const neighbour = button.parentNode.querySelector('a[href]');
        if (neighbour) neighbour.focus({ preventScroll: true });
      }
      button.classList.add('is-done');
      button.disabled = true;
    };
    if (glass.cleared) glass.onclear();
  });
}

/** Lay fog over every [data-glass] in root. The ghost of a headline has to be drawn in the real typeface, so wait for it (but not for long). */
export function layFog(root) {
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    try { lay(root); } catch (error) { root.querySelectorAll('[data-glass]').forEach((zone) => zone.classList.add('is-ready')); }
  };
  try {
    if (doc.fonts && doc.fonts.load) {
      Promise.all([doc.fonts.load('300 1em Fraunces'), doc.fonts.load('italic 300 1em Fraunces')]).then(start, start);
      win.setTimeout(start, 1500);
      return;
    }
  } catch (error) { /* fall through */ }
  start();
}

/** A page has just come on screen: lay its fog before it is seen, and catch up on any wipe it missed. */
export function fogUp(page) {
  glasses.forEach((glass) => {
    if (!page.contains(glass.zone)) return;
    if (!glass.fits()) glass.build();
    if (glass.late) { glass.late = false; glass.finish(); }
  });
}
