(function () {
  'use strict';

  var doc = document;
  var win = window;
  var reduceMotion = win.matchMedia
    ? win.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

  function scrollBehavior() {
    return reduceMotion.matches ? 'auto' : 'smooth';
  }

  function now() {
    return win.performance && win.performance.now ? win.performance.now() : Date.now();
  }

  function clamp(value, low, high) {
    return value < low ? low : value > high ? high : value;
  }

  /* ------------------------------------------------------------------
     Mobile menu
     ------------------------------------------------------------------ */
  var header = doc.querySelector('[data-header]');
  var toggle = doc.getElementById('menu-toggle');
  var menu = doc.getElementById('mobile-menu');

  function menuIsOpen() {
    return !!menu && menu.classList.contains('is-open');
  }

  function setMenu(open) {
    if (!toggle || !menu) return;
    menu.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  if (toggle && menu) {
    toggle.addEventListener('click', function () {
      setMenu(!menuIsOpen());
    });

    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && menuIsOpen()) {
        setMenu(false);
        toggle.focus();
      }
    });

    // Tapping anywhere outside the header closes the menu.
    doc.addEventListener('click', function (event) {
      if (menuIsOpen() && header && !header.contains(event.target)) setMenu(false);
    });

    // Leaving the mobile layout closes it too.
    if (win.matchMedia) {
      var desktop = win.matchMedia('(min-width: 64rem)');
      var onChange = function (event) { if (event.matches) setMenu(false); };
      if (desktop.addEventListener) desktop.addEventListener('change', onChange);
      else if (desktop.addListener) desktop.addListener(onChange);
    }
  }

  /* ------------------------------------------------------------------
     Pages
     On the live site every page has its own address. A preview carries them
     all in one file and shows one at a time, so the links between them work
     there too. When the file holds a single page, none of this has anything
     to do.
     ------------------------------------------------------------------ */
  var pages = Array.prototype.slice.call(doc.querySelectorAll('[data-page]'));
  var arrival = null;        // the page shown when the file is opened
  var onOpen = [];           // things to bring up to date when a page comes on screen

  pages.forEach(function (page) { if (!arrival && !page.hidden) arrival = page; });

  function pageOf(el) {
    for (var i = 0; i < pages.length; i++) if (pages[i] === el || pages[i].contains(el)) return pages[i];
    return null;
  }

  // Runs something that scrolls without the page's smooth scrolling.
  function atOnce(move) {
    var root = doc.documentElement;
    root.style.scrollBehavior = 'auto';
    if (root.offsetHeight >= 0) move();      // reading the height first makes the change above count
    root.style.scrollBehavior = '';
  }

  // Show a page that is not on screen. Returns false when it already is.
  function openPage(page) {
    if (!page || !page.hidden) return false;
    var name = page.getAttribute('data-page');
    pages.forEach(function (other) { other.hidden = other !== page; });
    Array.prototype.forEach.call(doc.querySelectorAll('[data-for]'), function (el) {
      el.hidden = el.getAttribute('data-for').split(' ').indexOf(name) < 0;
    });
    Array.prototype.forEach.call(doc.querySelectorAll('[data-opens]'), function (el) {
      if (el.getAttribute('data-opens') === name) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
    var skip = doc.querySelector('[data-skip]');
    if (skip) skip.setAttribute('href', '#' + page.id);
    doc.title = page.getAttribute('data-title') || doc.title;
    atOnce(function () { win.scrollTo(0, 0); });
    onOpen.forEach(function (refresh) { refresh(page); });
    return true;
  }

  /* ------------------------------------------------------------------
     Links to a place in this file: the nav, the logo, every "Apply" button
     ------------------------------------------------------------------ */
  doc.addEventListener('click', function (event) {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    var link = event.target.closest ? event.target.closest('a[href^="#"]') : null;
    if (!link) return;

    var id = link.getAttribute('href').slice(1);
    var toTop = id === '' || id === 'top';
    var target = toTop ? pages[0] : doc.getElementById(id);
    if (!target) return;                         // unknown anchor: leave it to the browser

    event.preventDefault();
    setMenu(false);

    var page = pageOf(target);
    var opened = openPage(page);                 // the place may be on the other page

    if (target === page) {
      if (!opened) win.scrollTo({ top: 0, behavior: scrollBehavior() });
      if (opened || !toTop) page.focus({ preventScroll: true });
    } else if (/^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) {
      // Links in the error summary go straight to the field.
      target.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
      target.focus({ preventScroll: true });
    } else {
      if (opened) atOnce(function () { target.scrollIntoView({ block: 'start' }); });
      else target.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
      // Move keyboard focus too, so the next Tab continues from the new place.
      if (target.hasAttribute('tabindex')) target.focus({ preventScroll: true });
    }

    try { history.pushState(null, '', '#' + id); } catch (error) { /* sandboxed previews */ }
  });

  // An address with a # in it, and the browser's back and forward buttons, can point to the other page.
  function followAddress() {
    if (pages.length < 2) return;
    var id = '';
    try { id = decodeURIComponent((win.location.hash || '').slice(1)); } catch (error) { /* not a place in this file */ }
    var target = id === 'top' ? pages[0] : id ? doc.getElementById(id) : arrival;
    var page = target && pageOf(target);
    if (page && openPage(page) && target !== page) atOnce(function () { target.scrollIntoView({ block: 'start' }); });
  }
  win.addEventListener('popstate', followAddress);
  if (win.location.hash) followAddress();

  /* ------------------------------------------------------------------
     Fogged glass
     Each headline band is covered by a sheet of fog drawn on a canvas.
     A finger or the pointer wipes it away; the page also wipes it for you
     (first line on arrival, the rest when you scroll on or wait), so the
     headline is never left hidden. The headline itself is ordinary text
     underneath: assistive technology reads it, and without this script
     the band is simply clear.
     ------------------------------------------------------------------ */
  var CELL = 28;                     // size of the squares used to estimate how much has been wiped
  var GHOST = 'rgba(10,50,55,0.5)';  // the headline as seen through the fog
  var glasses = [];
  var softBrush = null;              // a hand wipe: soft edge
  var broadBrush = null;             // the page's own sweep: firmer edge
  var hazeBrush = null;              // the fog that clings to the band's edges: very soft

  var nextFrame = win.requestAnimationFrame
    ? function (fn) { return win.requestAnimationFrame(fn); }
    : function (fn) { return win.setTimeout(function () { fn(now()); }, 16); };

  function randomFrom(seed) {
    return function () {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
  }

  function newCanvas(width, height) {
    var canvas = doc.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    return canvas;
  }

  // A round brush: solid out to `core` (0 to 1), then fading to nothing at the rim.
  function makeBrush(core) {
    var size = 128;
    var canvas = newCanvas(size, size);
    var ctx = canvas.getContext('2d');
    var fade = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(core, 'rgba(0,0,0,1)');
    fade.addColorStop(core + (1 - core) * 0.55, 'rgba(0,0,0,0.4)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, size, size);
    return canvas;
  }

  // Canvas text with the page's letter-spacing, including where canvas has no letterSpacing of its own.
  function drawLine(ctx, line) {
    ctx.font = line.font;
    if ('letterSpacing' in ctx) {
      ctx.letterSpacing = line.spacing + 'px';
      ctx.fillText(line.text, line.x, line.y);
      ctx.letterSpacing = '0px';
      return;
    }
    for (var i = 0; i < line.text.length; i++) {
      var before = ctx.measureText(line.text.slice(0, i)).width + line.spacing * i;
      ctx.fillText(line.text.charAt(i), line.x + before, line.y);
    }
  }

  function Glass(zone) {
    this.zone = zone;
    this.name = zone.getAttribute('data-glass');
    this.sentences = zone.querySelectorAll('.s');
    this.beads = zone.querySelector('.zone-drops');
    this.canvas = doc.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    if (!this.ctx) throw new Error('Canvas is not available');

    this.jobs = [];            // sweeps and drips in progress
    this.swept = [];           // sentences the page has wiped (or is about to)
    this.dirty = null;         // area that needs redrawing
    this.frame = 0;
    this.revealed = false;
    this.finished = false;
    this.cleared = false;
    this.late = false;         // a wipe came due while its page was off screen
    this.armedAt = Infinity;
    this.lastHand = -1e9;
    this.travel = 0;
    this.nextDrip = 170;
    this.dripsLeft = 6;
    this.beadCount = 0;
    this.cells = {};
    this.cellCount = 0;
    this.rand = randomFrom(this.name === 'hero' ? 41 : 97);
    this.onclear = null;
    this.probe = null;

    if (this.beads) zone.insertBefore(this.canvas, this.beads);
    else zone.appendChild(this.canvas);
    this.build();
    this.bind();
    zone.classList.add('is-ready');
  }

  // Is the band on a page that is not being shown?
  Glass.prototype.away = function () {
    return !this.zone.getClientRects().length;
  };

  // (Re)create the canvases at the band's current size. Anything already wiped is kept.
  Glass.prototype.build = function () {
    if (!this.canvas.parentNode) return;
    var rect = this.zone.getBoundingClientRect();
    var w = rect.width;
    var h = rect.height;
    if (w < 1 || h < 1) return;

    // Fog is soft, so a modest resolution is enough and keeps wiping smooth on phones.
    var scale = Math.min(win.devicePixelRatio || 1, 1.5);
    var area = w * h * scale * scale;
    if (area > 1.8e6) scale *= Math.sqrt(1.8e6 / area);

    var earlier = this.wiped;
    this.w = w;
    this.h = h;
    this.canvas.width = Math.max(1, Math.round(w * scale));
    this.canvas.height = Math.max(1, Math.round(h * scale));
    this.kx = this.canvas.width / w;
    this.ky = this.canvas.height / h;

    this.wiped = newCanvas(this.canvas.width, this.canvas.height);
    this.wipedCtx = this.wiped.getContext('2d');
    if (earlier) {
      this.wipedCtx.drawImage(earlier, 0, 0, this.wiped.width, this.wiped.height);
      this.clearBeads();
    }
    this.scratch = newCanvas(this.canvas.width, this.canvas.height);
    this.scratchCtx = this.scratch.getContext('2d');
    this.limit = this.paintLimit();
    this.fog = this.paintFog();

    this.radius = clamp(w * 0.12, 44, 68);
    this.cols = Math.ceil(w / CELL);
    this.rows = Math.ceil(h / CELL);
    this.dirty = null;
    this.compose(0, 0, w, h);
  };

  // Where each line of the headline sits, so its ghost can be drawn in the fog exactly on top of it.
  Glass.prototype.lines = function () {
    var zoneBox = this.zone.getBoundingClientRect();
    var lines = [];
    Array.prototype.forEach.call(this.zone.querySelectorAll('.l'), function (el) {
      var style = win.getComputedStyle(el);
      // An empty inline-block sits on the text baseline, which gives the exact starting point of the line.
      var probe = doc.createElement('span');
      probe.style.cssText = 'display:inline-block;width:0;height:0';
      el.insertBefore(probe, el.firstChild);
      var at = probe.getBoundingClientRect();
      el.removeChild(probe);
      lines.push({
        text: el.textContent.replace(/\s+/g, ' ').replace(/^ | $/g, ''),
        x: at.left - zoneBox.left,
        y: at.bottom - zoneBox.top,
        size: parseFloat(style.fontSize) || 16,
        spacing: parseFloat(style.letterSpacing) || 0,
        font: style.fontStyle + ' ' + style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily
      });
    });
    return lines;
  };

  // The sheet of fog: page colour, a little light caught in the condensation, and the blurred headline.
  Glass.prototype.paintFog = function () {
    var W = this.canvas.width;
    var H = this.canvas.height;
    var kx = this.kx;
    var ky = this.ky;
    var canvas = newCanvas(W, H);
    var ctx = canvas.getContext('2d');

    // Exactly the colour of the page around the band, so the band has no visible edge.
    ctx.fillStyle = win.getComputedStyle(doc.body).backgroundColor || '#d6e4e1';
    ctx.fillRect(0, 0, W, H);

    // Light, kept clear of the top and bottom edges for the same reason.
    ctx.save();
    ctx.translate(W * 0.68, H * 0.45);
    ctx.scale((W * 0.62) / (H * 0.4), 1);
    var light = ctx.createRadialGradient(0, 0, 0, 0, 0, H * 0.4);
    light.addColorStop(0, 'rgba(255,255,255,0.5)');
    light.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(0, 0, H * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // The headline, out of focus. Canvas has no dependable blur, so the text is drawn in the left half
    // of a double-width sheet and only its (blurred) shadow, cast into the right half, is kept.
    var lines = this.lines();
    if (lines.length) {
      var sheet = newCanvas(W * 2, H);
      var s = sheet.getContext('2d');
      s.shadowColor = GHOST;
      s.shadowOffsetX = W;
      s.shadowOffsetY = 0;
      s.fillStyle = '#000';
      s.textBaseline = 'alphabetic';
      s.setTransform(kx, 0, 0, ky, 0, 0);
      lines.forEach(function (line) {
        s.shadowBlur = Math.pow(line.size, 0.86) * 0.18 * ky;
        drawLine(s, line);
      });
      ctx.drawImage(sheet, W, 0, W, H, 0, 0, W, H);
    }
    return canvas;
  };

  // Where wiping is allowed. Fog always clings to the top and bottom edges in an uneven line,
  // so a fully wiped band reads as a hand-cleared patch and never as a hard rectangle.
  Glass.prototype.paintLimit = function () {
    var W = this.canvas.width;
    var H = this.canvas.height;
    var k = this.ky;
    var canvas = newCanvas(W, H);
    var ctx = canvas.getContext('2d');
    var rand = randomFrom(11);
    var rim = 11 * k;
    var fade, x, r;

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'destination-out';

    fade = ctx.createLinearGradient(0, 0, 0, rim);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(0.4, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, W, rim);

    fade = ctx.createLinearGradient(0, H, 0, H - rim);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(0.4, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, H - rim, W, rim);

    for (x = -30 * k; x < W + 30 * k; x += (14 + rand() * 22) * k) {
      r = (18 + rand() * 24) * k;
      ctx.drawImage(hazeBrush, x - r, (rand() * 8 - 6) * k - r, 2 * r, 2 * r);
      r = (18 + rand() * 24) * k;
      ctx.drawImage(hazeBrush, x + 11 * k - r, H - (rand() * 8 - 6) * k - r, 2 * r, 2 * r);
    }
    return canvas;
  };

  // Redraw one patch of the glass: fog, minus whatever has been wiped there.
  Glass.prototype.compose = function (x, y, w, h) {
    if (!this.fog) return;
    var cw = this.canvas.width;
    var ch = this.canvas.height;
    var x0 = clamp(Math.floor(x * this.kx) - 2, 0, cw);
    var y0 = clamp(Math.floor(y * this.ky) - 2, 0, ch);
    var x1 = clamp(Math.ceil((x + w) * this.kx) + 2, 0, cw);
    var y1 = clamp(Math.ceil((y + h) * this.ky) + 2, 0, ch);
    var dw = x1 - x0;
    var dh = y1 - y0;
    if (dw <= 0 || dh <= 0) return;

    var s = this.scratchCtx;
    s.save();
    s.beginPath();
    s.rect(x0, y0, dw, dh);
    s.clip();
    s.globalCompositeOperation = 'source-over';
    s.clearRect(x0, y0, dw, dh);
    s.drawImage(this.wiped, x0, y0, dw, dh, x0, y0, dw, dh);
    s.globalCompositeOperation = 'destination-in';
    s.drawImage(this.limit, x0, y0, dw, dh, x0, y0, dw, dh);
    s.restore();

    var c = this.ctx;
    c.save();
    c.beginPath();
    c.rect(x0, y0, dw, dh);
    c.clip();
    c.globalCompositeOperation = 'source-over';
    c.clearRect(x0, y0, dw, dh);
    c.drawImage(this.fog, x0, y0, dw, dh, x0, y0, dw, dh);
    c.globalCompositeOperation = 'destination-out';
    c.drawImage(this.scratch, x0, y0, dw, dh, x0, y0, dw, dh);
    c.restore();
  };

  // One dab of the brush at a point (page pixels, measured from the band's top-left corner).
  Glass.prototype.stamp = function (x, y, r, brush) {
    if (!this.wipedCtx) return;
    this.wipedCtx.drawImage(brush, (x - r) * this.kx, (y - r) * this.ky, 2 * r * this.kx, 2 * r * this.ky);

    var d = this.dirty;
    if (!d) {
      this.dirty = { x0: x - r, y0: y - r, x1: x + r, y1: y + r };
    } else {
      if (x - r < d.x0) d.x0 = x - r;
      if (y - r < d.y0) d.y0 = y - r;
      if (x + r > d.x1) d.x1 = x + r;
      if (y + r > d.y1) d.y1 = y + r;
    }
    this.mark(x, y, r);
    this.schedule();
  };

  Glass.prototype.stroke = function (x0, y0, x1, y1, r, brush) {
    var dx = x1 - x0;
    var dy = y1 - y0;
    var steps = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / Math.max(1.5, r * 0.2)));
    for (var i = 1; i <= steps; i++) this.stamp(x0 + dx * i / steps, y0 + dy * i / steps, r, brush);
  };

  // Keep a rough count of how much of the band has been wiped, to know when the glass is clear.
  Glass.prototype.mark = function (x, y, r) {
    if (this.cleared || r < 20) return;
    var reach = r * 0.7;
    var cx0 = Math.max(0, Math.floor((x - reach) / CELL));
    var cx1 = Math.min(this.cols - 1, Math.floor((x + reach) / CELL));
    var cy0 = Math.max(0, Math.floor((y - reach) / CELL));
    var cy1 = Math.min(this.rows - 1, Math.floor((y + reach) / CELL));
    for (var cy = cy0; cy <= cy1; cy++) {
      for (var cx = cx0; cx <= cx1; cx++) {
        var key = cy * 1000 + cx;
        if (!this.cells[key]) { this.cells[key] = 1; this.cellCount++; }
      }
    }
    if (this.cellCount >= this.cols * this.rows * 0.6) this.done();
  };

  Glass.prototype.done = function () {
    if (this.cleared) return;
    this.cleared = true;
    this.finished = true;
    if (this.onclear) this.onclear();
  };

  Glass.prototype.schedule = function () {
    var self = this;
    if (this.frame) return;
    this.frame = nextFrame(function (time) { self.tick(time); });
  };

  Glass.prototype.tick = function (time) {
    this.frame = 0;
    for (var i = this.jobs.length - 1; i >= 0; i--) {
      if (this.jobs[i].step(time)) this.jobs.splice(i, 1);
    }
    if (this.dirty) {
      var d = this.dirty;
      this.dirty = null;
      this.compose(d.x0, d.y0, d.x1 - d.x0, d.y1 - d.y0);
    }
    if (this.probe) {
      var spot = this.probe;
      this.probe = null;
      this.confirm(spot[0], spot[1]);
    }
    if (this.jobs.length) this.schedule();
  };

  // After the page's own wipe, make sure the fog really did clear at the middle of the stroke.
  // If a browser's canvas does not behave as expected, remove the fog rather than leave the headline hidden.
  Glass.prototype.confirm = function (x, y) {
    var alpha = 0;
    try {
      alpha = this.ctx.getImageData(clamp(Math.round(x * this.kx), 0, this.canvas.width - 1), clamp(Math.round(y * this.ky), 0, this.canvas.height - 1), 1, 1).data[3];
    } catch (error) { return; }
    if (alpha > 140) this.remove();
  };

  Glass.prototype.remove = function () {
    this.jobs = [];
    this.fog = null;
    this.wipedCtx = null;
    this.clearBeads();
    if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    this.done();
  };

  // Wiping by hand.
  Glass.prototype.bind = function () {
    var self = this;
    var canvas = this.canvas;
    var last = null;
    var pressed = false;

    function point(event) {
      var box = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - box.left) * (self.w / (box.width || 1)),
        y: (event.clientY - box.top) * (self.h / (box.height || 1))
      };
    }

    function wipe(event) {
      var events = event.getCoalescedEvents ? event.getCoalescedEvents() : null;
      if (!events || !events.length) events = [event];
      for (var i = 0; i < events.length; i++) {
        var p = point(events[i]);
        if (last) {
          self.travel += Math.sqrt((p.x - last.x) * (p.x - last.x) + (p.y - last.y) * (p.y - last.y));
          self.stroke(last.x, last.y, p.x, p.y, self.radius, softBrush);
        } else {
          self.stamp(p.x, p.y, self.radius, softBrush);
        }
        last = p;
      }
      self.lastHand = now();
      self.maybeDrip(last);
    }

    function stop() {
      pressed = false;
      last = null;
    }

    // A mouse wipes as it moves across; a finger or pen wipes while it is down.
    // (Vertical drags still scroll the page: see touch-action in the stylesheet.)
    canvas.addEventListener('pointerdown', function (event) {
      if (event.pointerType === 'mouse') {
        if (event.button !== 0) return;
        event.preventDefault();
      }
      pressed = true;
      last = null;
      wipe(event);
    });
    canvas.addEventListener('pointermove', function (event) {
      if (event.pointerType === 'mouse' || pressed) wipe(event);
    });
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('pointerleave', stop);
  };

  // Now and then a wipe sends a drop running down the glass.
  Glass.prototype.maybeDrip = function (p) {
    if (this.dripsLeft <= 0 || this.travel < this.nextDrip) return;
    this.travel = 0;
    this.nextDrip = 200 + this.rand() * 260;
    this.dripsLeft--;
    var r = this.radius;
    this.drip(p.x + (this.rand() - 0.5) * r, p.y + r * 0.7, (0.5 + this.rand() * 1.4) * r, 220, false);
  };

  Glass.prototype.drip = function (x, y, length, delay, instant) {
    var self = this;
    if (x < 6 || x > this.w - 6) return;
    length = Math.min(length, this.h - 18 - y);
    if (length < 14) return;

    var r = 2.7 + this.rand() * 1.5;
    var phase = this.rand() * 6;
    var bead = null;
    var bw = Math.round(2 * r + 4);
    var bh = Math.round(bw * 1.22);
    if (this.beads && this.beadCount < 9) {
      bead = doc.createElement('span');
      bead.className = 'drop bead';
      bead.style.width = bw + 'px';
      bead.style.height = bh + 'px';
      this.beads.appendChild(bead);
      this.beadCount++;
    }

    this.jobs.push({
      start: -1,
      run: 0,
      duration: 1300 + length * 10,
      step: function (time) {
        if (this.start < 0) this.start = time + (instant ? 0 : delay);
        if (time < this.start) return false;
        var progress = instant ? 1 : clamp((time - this.start) / this.duration, 0, 1);
        var reach = length * (1 - Math.pow(1 - progress, 3));     // quick at first, then slowing to a stop
        var bx = x;
        while (this.run < reach) {
          this.run = Math.min(reach, this.run + 2);
          bx = x + Math.sin(this.run / 21 + phase) * 1.4;
          self.stamp(bx, y + this.run, r, softBrush);
        }
        if (bead) {
          bx = x + Math.sin(this.run / 21 + phase) * 1.4;
          bead.style.transform = 'translate(' + (bx - bw / 2).toFixed(1) + 'px,' + (y + this.run - bh * 0.3).toFixed(1) + 'px)';
          bead.style.opacity = '1';
        }
        return progress >= 1;
      }
    });
    this.schedule();
  };

  Glass.prototype.clearBeads = function () {
    if (!this.beads) return;
    var old = this.beads.querySelectorAll('.bead');
    for (var i = 0; i < old.length; i++) this.beads.removeChild(old[i]);
    this.beadCount = 0;
  };

  // The page's own wipe: one pass of a forearm across a sentence of the headline.
  Glass.prototype.sweep = function (index, instant, delay) {
    var self = this;
    if (this.swept[index] || !this.sentences[index]) return;
    this.swept[index] = true;
    if (delay && !instant) win.setTimeout(function () { self.runSweep(index, false); }, delay);
    else this.runSweep(index, instant);
  };

  Glass.prototype.runSweep = function (index, instant) {
    var self = this;
    var el = this.sentences[index];
    var zoneBox = this.zone.getBoundingClientRect();
    var box = el.getBoundingClientRect();
    if (!this.w || box.height < 1) {     // its page has been left meanwhile: do it on the way back
      this.swept[index] = false;
      this.finished = false;
      this.late = true;
      return;
    }

    var size = parseFloat(win.getComputedStyle(el).fontSize) || 48;
    var w = this.w;
    var isLast = index === this.sentences.length - 1;
    // Earlier lines get a tight stroke that leaves the next line fogged; the last one has room to be generous.
    var R = clamp(box.height * (isLast ? 0.66 : 0.57), 38, this.h * 0.48);
    var cy = box.top - zoneBox.top + box.height / 2 + size * (isLast ? 0.14 : 0.09);
    // In from the lower left, rising slightly, out to the right: the arc an arm makes.
    var path = [[-R, cy + 0.3 * R], [w * 0.25, cy - 0.15 * R], [w * 0.6, cy - 0.19 * R], [w + R, cy + 0.07 * R]];

    function at(u) {
      var v = 1 - u;
      var a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
      return [a * path[0][0] + b * path[1][0] + c * path[2][0] + d * path[3][0],
              a * path[0][1] + b * path[1][1] + c * path[2][1] + d * path[3][1]];
    }

    this.jobs.push({
      start: -1,
      u: 0,
      last: at(0),
      duration: clamp(650 + w * 0.4, 800, 1250),
      step: function (time) {
        if (this.start < 0) this.start = time;
        var progress = instant ? 1 : clamp((time - this.start) / this.duration, 0, 1);
        var eased = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
        while (this.u < eased) {
          this.u = Math.min(eased, this.u + 0.02);
          var p = at(this.u);
          self.stroke(this.last[0], this.last[1], p[0], p[1], R, broadBrush);
          this.last = p;
        }
        if (progress < 1) return false;

        // A few drops run down from the lower edge of the wipe.
        var spots = index === 0 ? [[0.3, 1.0], [0.62, 1.9], [0.79, 0.72]] : [[0.44, 0.8], [0.7, 0.55]];
        // (On the stage only after the last stroke, so none come to rest on the title.)
        if (self.zone.getAttribute('data-sweep') === 'all' && !isLast) spots = [];
        for (var i = 0; i < spots.length; i++) {
          var from = at(spots[i][0]);
          self.drip(from[0], from[1] + R * 0.8, spots[i][1] * R * 1.1, 100 + i * 240, instant);
        }
        var middle = at(0.5);
        self.probe = [middle[0], middle[1]];
        if (isLast) self.done();
        return true;
      }
    });
    this.schedule();
  };

  // Wipe every sentence the page has not wiped yet, one after another.
  Glass.prototype.sweepAll = function (instant) {
    var wait = 0;
    this.finished = true;
    for (var i = 0; i < this.sentences.length; i++) {
      if (this.swept[i]) continue;
      this.sweep(i, instant, wait);
      wait += 340;
    }
  };

  // Called when the band comes into view.
  Glass.prototype.reveal = function () {
    var self = this;
    if (this.revealed) return;
    this.revealed = true;
    if (reduceMotion.matches) {          // no animation: show the headline straight away
      this.sweepAll(true);
      return;
    }
    if (this.zone.getAttribute('data-sweep') === 'all') {      // stroke after stroke until the whole band is clear
      this.finished = true;
      win.setTimeout(function () { self.sweepAll(false); }, 350);
      return;
    }
    this.sweep(0, false, 350);
    this.armedAt = now() + 1300;
    win.setTimeout(function () { self.finish(); }, 5000);
  };

  // Clear the rest, unless the visitor is busy wiping it themselves right now.
  Glass.prototype.finish = function () {
    var self = this;
    if (this.finished) return;
    if (this.away()) { this.late = true; return; }
    if (now() - this.lastHand < 2200) {
      win.setTimeout(function () { self.finish(); }, 2300);
      return;
    }
    this.sweepAll(false);
  };

  function initGlass() {
    var zones = doc.querySelectorAll('[data-glass]');
    if (!zones.length) return;
    softBrush = makeBrush(0.5);
    broadBrush = makeBrush(0.8);
    hazeBrush = makeBrush(0.12);

    Array.prototype.forEach.call(zones, function (zone) {
      try {
        glasses.push(new Glass(zone));
      } catch (error) {
        // No canvas: leave the band clear.
        var canvas = zone.querySelector('canvas');
        if (canvas) zone.removeChild(canvas);
        zone.classList.add('is-ready');
      }
    });

    // The "Wipe the glass" button does it for you, which also makes the effect reachable from the keyboard.
    Array.prototype.forEach.call(doc.querySelectorAll('[data-clear]'), function (button) {
      var glass = null;
      for (var i = 0; i < glasses.length; i++) if (glasses[i].name === button.getAttribute('data-clear')) glass = glasses[i];
      if (!glass) return;                      // no fog to wipe: the button stays hidden
      button.classList.add('is-live');
      button.addEventListener('click', function () { glass.sweepAll(reduceMotion.matches); });
      glass.onclear = function () {
        if (doc.activeElement === button) {
          var neighbour = button.parentNode.querySelector('a[href]');
          if (neighbour) neighbour.focus({ preventScroll: true });
        }
        button.classList.add('is-done');
        button.disabled = true;
      };
      if (glass.cleared) glass.onclear();
    });

    if (!glasses.length) return;

    // Start each band when it comes into view.
    if ('IntersectionObserver' in win) {
      var watcher = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          watcher.unobserve(entry.target);
          for (var i = 0; i < glasses.length; i++) if (glasses[i].zone === entry.target) glasses[i].reveal();
        });
      }, { threshold: 0.4 });
      glasses.forEach(function (glass) { watcher.observe(glass.zone); });
    } else {
      glasses.forEach(function (glass) { glass.reveal(); });
    }

    // Scrolling on finishes a band that is still half fogged.
    win.addEventListener('scroll', function () {
      var time = now();
      for (var i = 0; i < glasses.length; i++) {
        if (glasses[i].revealed && !glasses[i].finished && time >= glasses[i].armedAt) glasses[i].finish();
      }
    }, { passive: true });

    // A page that has just come on screen: lay its fog before it is seen, and catch up on any wipe it missed.
    onOpen.push(function (page) {
      glasses.forEach(function (glass) {
        if (!page.contains(glass.zone)) return;
        var box = glass.zone.getBoundingClientRect();
        if (!glass.w || Math.abs(box.width - glass.w) > 0.5 || Math.abs(box.height - glass.h) > 0.5) glass.build();
        if (glass.late) { glass.late = false; glass.finish(); }
      });
    });

    // Keep the fog fitted to the band when the layout changes (rotation, resize, late fonts).
    var refit = 0;
    function fit() {
      win.clearTimeout(refit);
      refit = win.setTimeout(function () {
        glasses.forEach(function (glass) {
          var box = glass.zone.getBoundingClientRect();
          if (!glass.w || Math.abs(box.width - glass.w) > 0.5 || Math.abs(box.height - glass.h) > 0.5) glass.build();
        });
      }, 120);
    }
    if ('ResizeObserver' in win) {
      var sizes = new ResizeObserver(fit);
      glasses.forEach(function (glass) { sizes.observe(glass.zone); });
    } else {
      win.addEventListener('resize', fit);
    }
    if (doc.fonts && doc.fonts.addEventListener) {
      doc.fonts.addEventListener('loadingdone', function () {
        glasses.forEach(function (glass) { if (glass.w) glass.build(); });
      });
    }
  }

  // The ghost of the headline has to be drawn in the real typeface, so wait for it (but not for long).
  function whenTypeIsReady(start) {
    var started = false;
    function go() {
      if (started) return;
      started = true;
      try { start(); } catch (error) {
        Array.prototype.forEach.call(doc.querySelectorAll('[data-glass]'), function (zone) { zone.classList.add('is-ready'); });
      }
    }
    try {
      if (doc.fonts && doc.fonts.load && win.Promise) {
        win.Promise.all([doc.fonts.load('300 1em Fraunces'), doc.fonts.load('italic 300 1em Fraunces')]).then(go, go);
        win.setTimeout(go, 1500);
        return;
      }
    } catch (error) { /* fall through */ }
    go();
  }

  whenTypeIsReady(initGlass);

  /* ------------------------------------------------------------------
     Panes and mirrors start fogged over and wipe clear as you reach them.
     The fog is a layer added here, so without this script (or with reduced
     motion) they are simply clear from the start.
     ------------------------------------------------------------------ */
  (function () {
    var items = doc.querySelectorAll('[data-wipe]');
    var canMask = win.CSS && win.CSS.supports &&
      (win.CSS.supports('mask-image', 'linear-gradient(#000, #000)') || win.CSS.supports('-webkit-mask-image', 'linear-gradient(#000, #000)'));
    if (!items.length || reduceMotion.matches || !canMask || !('IntersectionObserver' in win)) return;

    var nextAt = 0;

    function wipe(el) {
      var cover = el.querySelector('.fogcover');
      if (!cover || el.classList.contains('is-wiped')) return;
      var time = now();
      var at = Math.max(time, nextAt);      // neighbours go one after another, like separate strokes
      nextAt = at + 170;
      win.setTimeout(function () {
        el.classList.add('is-wiped');
        var remove = function () { if (cover.parentNode) cover.parentNode.removeChild(cover); };
        cover.addEventListener('transitionend', remove);
        win.setTimeout(remove, 1700);
      }, at - time);
    }

    var watcher = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        watcher.unobserve(entry.target);
        wipe(entry.target);
      });
    }, { threshold: 0.4 });

    Array.prototype.forEach.call(items, function (el) {
      var inner = el.firstElementChild;
      if (!inner) return;
      var cover = doc.createElement('div');
      var kind = el.getAttribute('data-wipe');
      cover.className = 'fogcover' + (kind === 'page' ? ' fogcover--page' : '');
      cover.setAttribute('aria-hidden', 'true');
      if (!kind) {      // "plain" and "page": fog only, no blurred copy of what is behind it
        var ghost = inner.cloneNode(true);
        ghost.classList.add('ghost');
        cover.appendChild(ghost);
      }
      el.appendChild(cover);
      el.addEventListener('pointerenter', function () { wipe(el); });
      watcher.observe(el);
    });
  })();

  /* ------------------------------------------------------------------
     Swipe strips: the portfolio, and the three on the About page
     Things sit side by side in a scrolling strip: swipe it, drag it with a
     trackpad, use the arrow buttons, or the arrow keys when it has focus.
     Without this script it is still an ordinary sideways-scrolling strip.
     ------------------------------------------------------------------ */
  function setUpReel(reel) {
    var track = reel.querySelector('[data-reel-track]');
    var prev = reel.querySelector('[data-reel-prev]');
    var next = reel.querySelector('[data-reel-next]');
    var nowEl = reel.querySelector('[data-reel-now]');
    var dots = reel.querySelectorAll('.dots span');
    var photos = doc.getElementById(reel.getAttribute('data-reel-photos') || '');      // pictures that change with the slide
    var slides = track.children;
    var stops = [0];           // the places the strip can come to rest, from left to right
    var at = 0;                // the one it is at
    var pending = 0;

    // A slide comes to rest at the left edge. Where the strip runs out first, the last few share its end.
    function measure() {
      var end = track.scrollWidth - track.clientWidth;
      stops = [];
      for (var i = 0; i < slides.length; i++) {
        var stop = Math.min(slides[i].offsetLeft, end);
        if (!stops.length || stop > stops[stops.length - 1] + 2) stops.push(stop);
      }
    }

    function update() {
      pending = 0;
      if (!track.clientWidth) return;            // its page is off screen
      measure();
      var left = track.scrollLeft;
      at = 0;
      for (var i = 1; i < stops.length; i++) if (Math.abs(stops[i] - left) < Math.abs(stops[at] - left)) at = i;
      var last = stops.length - 1;
      if (left >= stops[last] - 2 && left > 2) at = last;
      // At the end of the strip the last slide is the current one, even if it cannot reach the left edge.
      var current = at === last && last > 0 ? slides.length - 1 : at;
      // only the brand in front wears its logo, so a neighbour peeking in at the edge never shows half of one
      for (var k = 0; k < slides.length; k++) {
        if (slides[k].classList.contains('is-current') === (k === current)) continue;
        slides[k].classList.toggle('is-current');
        if (dots[k]) dots[k].classList.toggle('is-on', k === current);
        if (photos) photos.children[k].classList.toggle('is-current', k === current);
      }
      if (nowEl && nowEl.textContent !== String(current + 1)) nowEl.textContent = String(current + 1);
      // keep keyboard focus on a live button when the one in use switches off
      if (at === 0 && doc.activeElement === prev && last > 0) next.focus();
      if (at === last && doc.activeElement === next && last > 0) prev.focus();
      prev.disabled = at === 0;
      next.disabled = at === last;
      reel.classList.toggle('is-still', last === 0);       // everything fits: nothing to step through
    }

    function go(to) {
      track.scrollTo({ left: stops[clamp(to, 0, stops.length - 1)], behavior: scrollBehavior() });
    }

    prev.addEventListener('click', function () { go(at - 1); });
    next.addEventListener('click', function () { go(at + 1); });
    track.addEventListener('keydown', function (event) {
      var to = event.key === 'ArrowRight' ? at + 1 : event.key === 'ArrowLeft' ? at - 1
        : event.key === 'Home' ? 0 : event.key === 'End' ? stops.length - 1 : null;
      if (to === null) return;
      event.preventDefault();
      go(to);
    });
    track.addEventListener('scroll', function () {
      if (!pending) pending = nextFrame(update);
    }, { passive: true });
    win.addEventListener('resize', update);
    onOpen.push(update);
    update();
    reel.classList.add('is-live');      // from here on the styles may rely on this script keeping "is-current" up to date

    /* Dragging with a mouse. (Fingers and trackpads already move the strip themselves.)
       While the mouse holds the strip, scroll snapping is paused so it follows the hand;
       on release it glides to the nearest slide, and snapping is switched back on. */
    var drag = null;
    var resting = 0;

    function rest() {
      win.clearTimeout(resting);
      track.classList.remove('is-dragging');
      track.style.scrollSnapType = '';
    }

    track.addEventListener('pointerdown', function (event) {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      drag = { id: event.pointerId, x: event.clientX, left: track.scrollLeft, from: at, moved: false };
    });

    track.addEventListener('pointermove', function (event) {
      if (!drag || event.pointerId !== drag.id) return;
      var dx = event.clientX - drag.x;
      if (!drag.moved) {
        if (Math.abs(dx) < 6) return;
        drag.moved = true;
        win.clearTimeout(resting);
        track.classList.add('is-dragging');
        track.style.scrollSnapType = 'none';
        try { track.setPointerCapture(drag.id); } catch (error) { /* the drag still works while the pointer stays over the strip */ }
        var selection = win.getSelection && win.getSelection();
        if (selection && selection.removeAllRanges) selection.removeAllRanges();
      }
      track.scrollLeft = drag.left - dx;
    });

    function release(event) {
      if (!drag || event.pointerId !== drag.id) return;
      var held = drag;
      drag = null;
      if (!held.moved) return;
      update();
      var dx = event.clientX - held.x;
      var to = at;
      // a short, deliberate drag is enough to turn to the next one
      if (to === held.from && Math.abs(dx) > 40) to = held.from + (dx < 0 ? 1 : -1);
      go(to);
      track.classList.remove('is-dragging');
      resting = win.setTimeout(rest, 900);
    }
    track.addEventListener('pointerup', release);
    track.addEventListener('pointercancel', release);
    track.addEventListener('scrollend', function () { if (!drag && track.style.scrollSnapType) rest(); });
  }
  Array.prototype.forEach.call(doc.querySelectorAll('[data-reel]'), setUpReel);

  /* ------------------------------------------------------------------
     Music
     A sound button in the header. Nothing plays until the visitor turns it on.

     On the live site the song is a file: its address is in the data-src
     attribute of the site-music audio element, and it only loads once the
     visitor turns the sound on. In a one-file preview the song travels inside
     the page instead (the site-music-data block), so it plays anywhere.
     ------------------------------------------------------------------ */
  (function () {
    var button = doc.getElementById('sound-toggle');
    if (!button) return;

    var audio = doc.getElementById('site-music');
    var held = doc.getElementById('site-music-data');
    var stateEl = button.querySelector('[data-sound-state]');
    var track = audio && audio.play ? (audio.getAttribute('data-src') || '') : '';
    var Live = win.AudioContext || win.webkitAudioContext;
    var Offline = win.OfflineAudioContext || win.webkitOfflineAudioContext;
    if (!track && (!held || !Live || !Offline || !win.atob)) return;       // nothing to play: the button stays hidden

    var LEVEL = 0.7;         // how loud, out of 1
    var wanted = false;      // the visitor has turned the sound on

    function show(on) {
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (stateEl) stateEl.textContent = on ? 'on' : 'off';
    }
    function heard() { button.classList.remove('is-waiting'); }
    function giveUp() {
      wanted = false;
      show(false);
      heard();
    }

    /* ---- A hosted track: the ordinary audio element ---- */
    function filePlayer() {
      var fade = 0;
      function ramp(to, ms, then) {
        win.clearInterval(fade);
        var from = audio.volume;
        var start = now();
        fade = win.setInterval(function () {
          var t = clamp((now() - start) / ms, 0, 1);
          try { audio.volume = from + (to - from) * t; } catch (error) { t = 1; }
          if (t >= 1) { win.clearInterval(fade); if (then) then(); }
        }, 40);
      }
      function play(ok, fail) {
        var attempt;
        try { audio.volume = 0; } catch (error) { /* some phones fix the volume */ }
        try { attempt = audio.play(); } catch (error) { fail(); return; }
        if (attempt && attempt.then) attempt.then(function () { ok(); ramp(LEVEL, 900); }, fail);
        else { ok(); ramp(LEVEL, 900); }
      }
      audio.src = track;
      return {
        unlock: function () {},
        start: play,
        stop: function () { ramp(0, 350, function () { audio.pause(); }); },
        sleep: function () { audio.pause(); },
        wake: play
      };
    }

    /* ---- The music held in the page: decoded once, then looped with Web Audio ---- */
    function heldPlayer() {
      var live = null;         // the audio output, opened by the visitor's first tap
      var gain = null;
      var source = null;
      var song = null;         // { buffer, start, end } once decoded
      var loading = false;
      var queued = null;       // a request to start that arrived before the music was ready

      // Decoding needs no permission and runs off the main thread, so it can happen before anyone taps.
      function load(done) {
        var bytes;
        var settled = false;
        function finish(buffer) {
          if (settled) return;
          settled = true;
          if (!buffer) { done(null); return; }
          // data-lead / data-loop: play exactly one loop's length, from a point inside the recording
          var lead = parseFloat(held.getAttribute('data-lead')) || 0;
          var length = parseFloat(held.getAttribute('data-loop')) || 0;
          done({ buffer: buffer, start: lead, end: length ? lead + length : buffer.duration });
        }
        function fail() { finish(null); }
        try {
          var text = win.atob(held.textContent.replace(/\s+/g, ''));
          bytes = new Uint8Array(text.length);
          for (var i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
          var decoding = new Offline(2, 1, 44100).decodeAudioData(bytes.buffer, finish, fail);
          if (decoding && decoding.then) decoding.then(finish, fail);
        } catch (error) { fail(); }
      }

      function whenRunning(ok, fail) {
        if (!live) { fail(); return; }
        var tries = 0;
        (function check() {
          if (live.state === 'running') { ok(); return; }
          if (tries++ > 14) { fail(); return; }          // about a second and a half
          try { var attempt = live.resume(); if (attempt && attempt.catch) attempt.catch(function () {}); } catch (error) { /* try again below */ }
          win.setTimeout(check, 100);
        })();
      }

      function begin(ok, fail) {
        whenRunning(function () {
          if (!wanted) return;
          if (source) { try { source.stop(); } catch (error) { /* already stopped */ } }
          var at = live.currentTime;
          gain = live.createGain();
          gain.gain.setValueAtTime(0, at);
          gain.gain.setTargetAtTime(LEVEL, at, 0.18);     // comes up quickly but without a jolt
          gain.connect(live.destination);
          source = live.createBufferSource();
          source.buffer = song.buffer;
          source.loop = true;
          source.loopStart = song.start;
          source.loopEnd = song.end;
          source.connect(gain);
          source.start(0, song.start);
          ok();
        }, fail);
      }

      function prepare() {
        if (song || loading) return;
        loading = true;
        load(function (result) {
          loading = false;
          song = result;
          var asked = queued;
          queued = null;
          if (!song) {                       // could not be read: withdraw the button
            button.hidden = true;
            giveUp();
            return;
          }
          if (asked && wanted) begin(asked.ok, asked.fail);
        });
      }

      // get it ready a moment after the page has settled, so it is there by the time anyone asks for it
      win.setTimeout(prepare, 1600);

      return {
        // Runs inside the tap itself: phones only let a page make sound in answer to a touch.
        unlock: function () {
          try { if (win.navigator.audioSession) win.navigator.audioSession.type = 'playback'; } catch (error) { /* optional */ }
          if (!live) {
            try { live = new Live({ latencyHint: 'playback' }); }
            catch (error) { try { live = new Live(); } catch (again) { live = null; } }
          }
          if (!live) return;
          try {
            var attempt = live.resume && live.resume();
            if (attempt && attempt.catch) attempt.catch(function () {});
            var blip = live.createBufferSource();            // one silent sample, which is what wakes older iPhones
            blip.buffer = live.createBuffer(1, 1, 22050);
            blip.connect(live.destination);
            blip.start(0);
          } catch (error) { /* begin() checks whether the output is running */ }
        },
        start: function (ok, fail) {
          if (!live) { fail(); return; }
          if (!song) { queued = { ok: ok, fail: fail }; prepare(); return; }
          begin(ok, fail);
        },
        stop: function () {
          queued = null;
          if (!source || !live) return;
          var ending = source;
          var fading = gain;
          var at = live.currentTime;
          source = null;
          gain = null;
          try { fading.gain.setTargetAtTime(0, at, 0.08); ending.stop(at + 0.6); }
          catch (error) { try { ending.stop(); } catch (again) { /* already stopped */ } }
          win.setTimeout(function () {
            try { fading.disconnect(); } catch (error) { /* gone */ }
            if (!source && !wanted && live.suspend) { try { live.suspend(); } catch (error) { /* stays open */ } }
          }, 700);
        },
        sleep: function () { if (live && live.suspend) { try { live.suspend(); } catch (error) { /* stays open */ } } },
        wake: function (ok, fail) {
          if (source) whenRunning(ok, fail);
          else if (song) begin(ok, fail);
          else fail();
        }
      };
    }

    var player = track ? filePlayer() : heldPlayer();

    button.hidden = false;
    button.addEventListener('click', function () {
      wanted = !wanted;
      show(wanted);
      if (!wanted) { heard(); player.stop(); return; }
      button.classList.add('is-waiting');
      player.unlock();
      player.start(heard, giveUp);
    });

    // no music from a tab nobody is looking at
    doc.addEventListener('visibilitychange', function () {
      if (!wanted) return;
      if (doc.hidden) player.sleep();
      else player.wake(heard, giveUp);
    });
  })();

  /* ------------------------------------------------------------------
     Application forms
     One engine serves both: the partnership application on the homepage and the
     application to be on the show. It checks the answers and gives feedback.

     On the live site each form carries data-endpoint, the address that files its
     answers; "received" is only shown after that address confirms it. A form
     without one is a preview: it says so, and nothing is sent, stored or logged.
     ------------------------------------------------------------------ */
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var HANDLE = /^@[A-Za-z0-9._]{1,30}$/;
  var BARE_HANDLE = /^@?[A-Za-z0-9._]{1,30}$/;
  var WEB_LINK = /^(https?:\/\/)?([A-Za-z0-9-]+\.)+[A-Za-z]{2,}(\/\S*)?$/;
  var YEAR = /^(19|20)[0-9]{2}$/;

  // describe(value, anyChecked) returns one entry per field that is checked, in page order.
  // An entry's check() returns '' when the answer is fine, or the message to show.
  function setUpForm(form, describe) {
    if (!form) return;

    // Use the messages below instead of the browser's own bubbles.
    // (Without JavaScript the browser's built-in validation still applies.)
    form.noValidate = true;

    function value(name) {
      return (form.elements[name].value || '').trim();
    }

    function anyChecked(name) {
      return !!form.querySelector('input[name="' + name + '"]:checked');
    }

    var fields = describe(value, anyChecked);

    function cellOf(field) {
      return form.querySelector('[data-field="' + field.name + '"]');
    }

    function controlsOf(field) {
      return field.group
        ? Array.prototype.slice.call(form.querySelectorAll('input[name="' + field.name + '"]'))
        : [form.elements[field.name]];
    }

    // Show or clear one field's message.
    function show(field, message) {
      var cell = cellOf(field);
      var errorEl = cell.querySelector('.field-error');
      var targets = field.invalidOn ? [doc.getElementById(field.invalidOn)] : controlsOf(field);

      cell.classList.toggle('has-error', !!message);
      errorEl.textContent = message;
      errorEl.hidden = !message;
      targets.forEach(function (el) {
        if (message) el.setAttribute('aria-invalid', 'true');
        else el.removeAttribute('aria-invalid');
      });
    }

    function collect(showInline) {
      var errors = [];
      fields.forEach(function (field) {
        var message = field.check();
        if (showInline) show(field, message);
        if (message) errors.push({ field: field, message: message });
      });
      return errors;
    }

    var summary = form.querySelector('.summary');
    var summaryTitle = form.querySelector('.summary-title');
    var summaryList = form.querySelector('.summary-list');
    var note = form.querySelector('[data-form-note]');
    var status = form.querySelector('[data-form-status]');
    var attempted = false;      // becomes true after the first press of "Submit application"

    function renderSummary(errors) {
      summaryList.textContent = '';
      errors.forEach(function (entry) {
        var item = doc.createElement('li');
        var link = doc.createElement('a');
        link.href = '#' + entry.field.focusId;
        link.textContent = entry.field.label + ': ' + entry.message;
        item.appendChild(link);
        summaryList.appendChild(item);
      });
      summaryTitle.textContent = errors.length === 1
        ? 'Fix 1 field to continue'
        : 'Fix ' + errors.length + ' fields to continue';
      summary.hidden = errors.length === 0;
    }

    function clearStatus() {
      status.textContent = '';
      if (note) note.hidden = false;
    }

    // Check a field as people work: quietly before the first submit, fully after it.
    function recheck(field, hasInput) {
      var message = field.check();
      if (!message || attempted || hasInput) show(field, message);
      if (attempted && !summary.hidden) renderSummary(collect(false));
    }

    fields.forEach(function (field) {
      controlsOf(field).forEach(function (control) {
        if (field.group || control.tagName === 'SELECT') {
          control.addEventListener('change', function () { clearStatus(); recheck(field, false); });
        } else {
          control.addEventListener('blur', function () { recheck(field, control.value.trim() !== ''); });
          control.addEventListener('input', function () {
            clearStatus();
            if (cellOf(field).classList.contains('has-error')) recheck(field, true);
          });
        }
      });
    });

    // Long answers: a box that grows with the text, and a live character count where one is shown.
    Array.prototype.forEach.call(form.querySelectorAll('textarea'), function (box) {
      var counter = doc.getElementById(box.id + '-count');
      box.addEventListener('input', function () {
        if (counter) counter.textContent = box.value.length + ' / ' + box.maxLength;
        box.style.height = 'auto';
        box.style.height = (box.scrollHeight + 2) + 'px';
      });
    });

    var endpoint = form.getAttribute('data-endpoint') || '';
    var submitButton = form.querySelector('button[type="submit"]');
    var submitLabel = submitButton ? submitButton.textContent : '';
    var sending = false;

    function report(title, message, kind) {
      var box = doc.createElement('div');
      box.className = 'status' + (kind ? ' status--' + kind : '');
      var heading = doc.createElement('p');
      heading.className = 'sc';
      heading.textContent = title;
      var text = doc.createElement('p');
      text.className = 'status-text';
      text.textContent = message;
      box.appendChild(heading);
      box.appendChild(text);
      status.textContent = '';
      status.appendChild(box);
    }

    // Everything filled in, by field name. Ticked boxes become a list.
    function answers() {
      var out = {};
      Array.prototype.forEach.call(form.elements, function (el) {
        if (!el.name || ((el.type === 'checkbox' || el.type === 'radio') && !el.checked)) return;
        if (el.type === 'checkbox') (out[el.name] = out[el.name] || []).push(el.value);
        else out[el.name] = (el.value || '').trim();
      });
      return out;
    }

    function setSending(on) {
      sending = on;
      if (!submitButton) return;
      submitButton.textContent = on ? 'Sending…' : submitLabel;
      if (on) submitButton.setAttribute('aria-disabled', 'true');
      else submitButton.removeAttribute('aria-disabled');
    }

    function send() {
      var given = answers();
      var stopper = win.AbortController ? new win.AbortController() : null;
      var timer = win.setTimeout(function () { if (stopper) stopper.abort(); }, 30000);

      setSending(true);
      win.fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(given),
        signal: stopper ? stopper.signal : undefined
      }).then(function (reply) {
        return reply.json().then(function (result) { if (!reply.ok || !result || result.ok !== true) throw new Error('not saved'); });
      }).then(function () {
        win.clearTimeout(timer);
        setSending(false);
        report('Application received', 'Thank you. We’ve received your application for ' + (given.brand || given.brandName) +
          ' and our team will review it. If there’s a fit, we may contact you at ' + given.email + '.');
        form.classList.add('is-sent');          // the questions make way for the message
        status.setAttribute('tabindex', '-1');
        form.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
        status.focus({ preventScroll: true });
      }).catch(function () {
        win.clearTimeout(timer);
        setSending(false);
        report('Not sent', 'Your application didn’t go through. Your answers are still here, so wait a minute and press “' + submitLabel + '” again.', 'error');
        status.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' });
      });
    }

    function handleSubmit() {
      if (sending) return;
      attempted = true;
      clearStatus();

      var errors = collect(true);
      if (errors.length) {
        renderSummary(errors);
        summary.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
        summary.focus({ preventScroll: true });
        return;
      }
      summary.hidden = true;

      if (endpoint && win.fetch) { send(); return; }

      // A preview: no address to send to, so nothing leaves this page.
      report('Preview only', 'Your answers pass every check, but nothing was sent. This form isn’t connected to a submission service yet.');
      if (note) note.hidden = true;
      status.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' });
    }

    // Listen on the button as well as the form: sandboxed previews can block a form
    // submission before the submit event fires. Pressing Enter in a field clicks this button too.
    if (submitButton) {
      submitButton.addEventListener('click', function (event) {
        event.preventDefault();
        handleSubmit();
      });
    }
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      handleSubmit();
    });
  }

  function emailMessage(v) {
    if (!v) return 'Enter your email address.';
    return EMAIL.test(v) ? '' : 'Enter an email address like name@brand.com.';
  }

  /* ---- The homepage: apply for a partnership ---- */
  setUpForm(doc.getElementById('application-form'), function (value, anyChecked) {
    return [
      {
        name: 'founderName', label: 'Founder name', focusId: 'founder-name',
        check: function () { return value('founderName') ? '' : 'Enter your name.'; }
      },
      {
        name: 'email', label: 'Email', focusId: 'email',
        check: function () { return emailMessage(value('email')); }
      },
      {
        name: 'brandName', label: 'Brand name', focusId: 'brand-name',
        check: function () { return value('brandName') ? '' : 'Enter your brand name.'; }
      },
      {
        name: 'link', label: 'Website or Instagram', focusId: 'link',
        check: function () {
          var v = value('link');
          if (!v) return 'Add a website or an Instagram handle.';
          return HANDLE.test(v) || WEB_LINK.test(v) ? '' : 'Use a link like brand.com or a handle like @brand.';
        }
      },
      {
        name: 'category', label: 'Category', focusId: 'category-wellness', group: true, invalidOn: 'category-group',
        check: function () { return anyChecked('category') ? '' : 'Choose a category.'; }
      },
      {
        name: 'stage', label: 'Current stage', focusId: 'stage',
        check: function () { return value('stage') ? '' : 'Choose your current stage.'; }
      },
      {
        name: 'revenue', label: 'Monthly revenue', focusId: 'revenue',
        check: function () { return value('revenue') ? '' : 'Choose your monthly revenue.'; }
      },
      {
        name: 'membershipShare', label: 'Memberships or subscriptions', focusId: 'membership-share',
        check: function () { return value('membershipShare') ? '' : 'Choose a percent range.'; }
      },
      {
        name: 'lookingFor', label: 'What you’re looking for', focusId: 'looking-capital', group: true,
        check: function () { return anyChecked('lookingFor') ? '' : 'Choose at least one option.'; }
      },
      {
        name: 'description', label: 'Your brand', focusId: 'description',
        check: function () { return value('description') ? '' : 'Describe your brand in a few sentences.'; }
      }
    ];
  });

  /* ---- Pitch Your Brand: apply to be on the show ---- */
  setUpForm(doc.getElementById('show-form'), function (value) {
    return [
      {
        name: 'name', label: 'Full name', focusId: 'show-name',
        check: function () { return value('name') ? '' : 'Enter your name.'; }
      },
      {
        name: 'email', label: 'Email', focusId: 'show-email',
        check: function () { return emailMessage(value('email')); }
      },
      {
        name: 'brand', label: 'Brand name', focusId: 'show-brand',
        check: function () { return value('brand') ? '' : 'Enter your brand name.'; }
      },
      {
        name: 'category', label: 'Category', focusId: 'show-category',
        check: function () { return value('category') ? '' : 'Choose a category.'; }
      },
      {
        name: 'website', label: 'Website', focusId: 'show-website',
        check: function () { var v = value('website'); return !v || WEB_LINK.test(v) ? '' : 'Use a link like brand.com.'; }
      },
      {
        name: 'instagram', label: 'Instagram', focusId: 'show-instagram',
        check: function () { var v = value('instagram'); return !v || BARE_HANDLE.test(v) || WEB_LINK.test(v) ? '' : 'Use a handle like @brand.'; }
      },
      {
        name: 'founded', label: 'Year founded', focusId: 'show-founded',
        check: function () { var v = value('founded'); return !v || YEAR.test(v) ? '' : 'Enter a four-digit year, like 2024.'; }
      },
      {
        name: 'about', label: 'Your business', focusId: 'show-about',
        check: function () { return value('about') ? '' : 'Tell us what your business does.'; }
      },
      {
        name: 'pitch', label: 'Why we should feature you', focusId: 'show-pitch',
        check: function () { return value('pitch') ? '' : 'Tell us why we should feature your brand.'; }
      }
    ];
  });
})();
