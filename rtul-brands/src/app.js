// The site's behaviour: the menu, going from page to page, the fogged glass, the swipe strips, the music and the two forms.
import { clamp, fogUp, layFog, now, reduceMotion } from './glass.js';
import { heatUp } from './sauna.js';

(function () {
  var doc = document;
  var win = window;
  function nextFrame(fn) { return win.requestAnimationFrame(fn); }

  function scrollBehavior() {
    return reduceMotion.matches ? 'auto' : 'smooth';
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
      var onChange = function (event) { if (event.matches) setMenu(false); };
      var desktop = win.matchMedia('(min-width: 75rem)');
      if (desktop.addEventListener) desktop.addEventListener('change', onChange);
      else if (desktop.addListener) desktop.addListener(onChange);
    }
  }

  /* ------------------------------------------------------------------
     Pages
     Every page has its own address. Going from one to another swaps the page
     in place instead of loading a new one, so the music never stops. A page
     that has been open stays in the file, hidden: what was typed in its form
     is still there on the way back.

     A preview carries every page from the start, and its links are # links.
     ------------------------------------------------------------------ */
  var root = doc.documentElement;
  var pages = Array.prototype.slice.call(doc.querySelectorAll('[data-page]'));
  var arrival = null;        // the page shown when the file is opened
  var onOpen = [fogUp];      // things to bring up to date when a page comes on screen

  pages.forEach(function (page) { if (!arrival && !page.hidden) arrival = page; });

  function pageOf(el) {
    for (var i = 0; i < pages.length; i++) if (pages[i] === el || pages[i].contains(el)) return pages[i];
    return null;
  }

  // Runs something that scrolls without the page's smooth scrolling.
  function atOnce(move) {
    root.style.scrollBehavior = 'auto';
    if (root.offsetHeight >= 0) move();      // reading the height first makes the change above count
    root.style.scrollBehavior = '';
  }

  function onScreen(page) {
    pages.forEach(function (other) { other.hidden = other !== page; });
    onOpen.forEach(function (refresh) { refresh(page); });
  }

  // A preview: show a page that is not on screen. Returns false when it already is.
  function openPage(page) {
    if (!page || !page.hidden) return false;
    var name = page.getAttribute('data-page');
    Array.prototype.forEach.call(doc.querySelectorAll('[data-for]'), function (el) {
      el.hidden = el.getAttribute('data-for').split(' ').indexOf(name) < 0;
    });
    Array.prototype.forEach.call(doc.querySelectorAll('[data-opens]'), function (el) {
      if (el.getAttribute('data-opens') === name) el.setAttribute('aria-current', 'page');
      else if (el.getAttribute('data-opens') === page.getAttribute('data-under')) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
    });
    var skip = doc.querySelector('[data-skip]');
    if (skip) skip.setAttribute('href', '#' + page.id);
    doc.title = page.getAttribute('data-title') || doc.title;
    onScreen(page);
    atOnce(function () { win.scrollTo(0, 0); });
    return true;
  }

  /* ---- The live site ---- */

  var build = root.getAttribute('data-build');                                   // only the live site has these two
  var addresses = (root.getAttribute('data-pages') || '').split(' ');
  var known = {};            // by address: the pages that are in the file, and the header as it is on each
  var coming = {};           // by address: the pages on their way
  var here = null;
  var turn = 0;              // counts visits, so a slow page never replaces a later choice

  function tidy(path) { return path.replace(/\.html$/, '').replace(/\/index$/, '/').replace(/(.)\/$/, '$1'); }

  // The parts around a page that are different on each one. (The sound button is not among them, so it is never touched.)
  function around(from) {
    return {
      title: from.title,
      nav: from.querySelector('.nav').innerHTML,
      menu: from.querySelector('.mobile-menu').innerHTML,
      home: from.querySelector('.site-head .lockup').getAttribute('href'),
      skip: from.querySelector('[data-skip]').getAttribute('href'),
      description: from.querySelector('meta[name="description"]').content,
      canonical: (from.querySelector('link[rel="canonical"]') || { href: '' }).href
    };
  }

  function fetchPage(path) {
    if (known[path]) return Promise.resolve(known[path]);
    if (coming[path]) return coming[path];
    var stopper = win.AbortController ? new win.AbortController() : null;
    var timer = win.setTimeout(function () { if (stopper) stopper.abort(); }, 8000);
    coming[path] = win.fetch(path, { credentials: 'same-origin', signal: stopper ? stopper.signal : undefined }).then(function (reply) {
      if (!reply.ok || tidy(new URL(reply.url).pathname) !== path) throw new Error('not a page of this site');
      return reply.text();
    }).then(function (html) {
      var from = new win.DOMParser().parseFromString(html, 'text/html');
      var page = from.querySelector('[data-page]');
      // After an update, load the new site whole rather than mix it with the old one.
      if (!page || from.documentElement.getAttribute('data-build') !== build) throw new Error('the site has been updated');
      var place = around(from);
      place.path = path;
      place.page = doc.importNode(page, true);
      place.page.hidden = true;
      here.page.parentNode.insertBefore(place.page, doc.querySelector('.site-foot'));
      pages.push(place.page);
      setUpPage(place.page);
      return (known[path] = place);
    });
    coming[path].then(function () { win.clearTimeout(timer); delete coming[path]; }, function () { win.clearTimeout(timer); delete coming[path]; });
    return coming[path];
  }

  function show(place) {
    if (place === here) return;
    here = place;
    doc.title = place.title;
    doc.querySelector('.nav').innerHTML = place.nav;
    menu.innerHTML = place.menu;
    doc.querySelector('.site-head .lockup').setAttribute('href', place.home);
    doc.querySelector('[data-skip]').setAttribute('href', place.skip);
    doc.querySelector('meta[name="description"]').content = place.description;
    var canonical = doc.querySelector('link[rel="canonical"]');
    if (canonical && place.canonical) canonical.href = place.canonical;
    onScreen(place.page);
  }

  // leave() runs while the old page is still on screen, arrive() once the new one is.
  function visit(path, hash, leave, arrive) {
    var mine = ++turn;
    fetchPage(path).then(function (place) {
      if (mine !== turn) return;
      if (leave) leave();
      show(place);
      arrive(place, hash ? doc.getElementById(hash.slice(1)) : null);
    }).catch(function () {                          // no luck: go there the ordinary way
      if (mine === turn) win.location.assign(path + hash);
    });
  }

  // How far down each page was is kept with its entry in the browser's history, for the way back.
  function keepPlace() { try { history.replaceState({ y: Math.round(win.pageYOffset) }, ''); } catch (error) { /* the browser limits how often */ } }
  function placeOurselves() { if (history.scrollRestoration) history.scrollRestoration = 'manual'; }

  function siteLink(target) {
    var link = target && target.closest ? target.closest('a[href]') : null;
    if (!link || link.target || link.hasAttribute('download') || link.origin !== win.location.origin) return null;
    if (link.getAttribute('href').charAt(0) === '#' || addresses.indexOf(tidy(link.pathname)) < 0) return null;
    return { path: tidy(link.pathname), hash: link.hash };
  }

  if (build && arrival && win.fetch && win.DOMParser && win.Promise && history.pushState) {
    here = around(doc);
    here.path = tidy(win.location.pathname);
    here.page = arrival;
    known[here.path] = here;

    // A page starts loading as soon as a finger or the pointer is on its link.
    ['pointerover', 'touchstart', 'focusin'].forEach(function (kind) {
      doc.addEventListener(kind, function (event) {
        var to = siteLink(event.target);
        if (to) fetchPage(to.path).catch(function () {});
      }, { passive: true });
    });

    doc.addEventListener('click', function (event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var to = siteLink(event.target);
      if (!to) return;
      event.preventDefault();
      setMenu(false);
      visit(to.path, to.hash, keepPlace, function (place, target) {
        placeOurselves();
        history.pushState({ y: 0 }, '', to.path + to.hash);
        atOnce(function () { if (target) target.scrollIntoView({ block: 'start' }); else win.scrollTo(0, 0); });
        (target && target.hasAttribute('tabindex') ? target : place.page).focus({ preventScroll: true });
      });
    });

    win.addEventListener('popstate', function (event) {
      var path = tidy(win.location.pathname);
      if (path === here.path && history.scrollRestoration !== 'manual') return;      // the browser does this itself
      var y = event.state && event.state.y;
      setMenu(false);
      visit(path, win.location.hash, null, function (place, target) {
        placeOurselves();
        atOnce(function () { if (typeof y === 'number') win.scrollTo(0, y); else if (target) target.scrollIntoView({ block: 'start' }); else win.scrollTo(0, 0); });
      });
    });

    var resting = 0;
    win.addEventListener('scroll', function () {
      if (history.scrollRestoration !== 'manual') return;
      win.clearTimeout(resting);
      resting = win.setTimeout(keepPlace, 400);
    }, { passive: true });
    // Reloading, and coming back from another site, are the browser's to handle.
    win.addEventListener('pagehide', function () { if (history.scrollRestoration) history.scrollRestoration = 'auto'; });
  }

  /* ------------------------------------------------------------------
     Links to a place on the page: the nav, the logo, every "Apply" button
     ------------------------------------------------------------------ */
  doc.addEventListener('click', function (event) {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    var link = event.target.closest ? event.target.closest('a[href^="#"]') : null;
    if (!link) return;

    var id = link.getAttribute('href').slice(1);
    var toTop = id === '' || id === 'top';
    var target = toTop ? (here ? here.page : pages[0]) : doc.getElementById(id);
    if (!target) return;                         // unknown anchor: leave it to the browser

    event.preventDefault();
    setMenu(false);

    var page = pageOf(target);
    if (here) keepPlace();
    var opened = !here && openPage(page);        // in a preview the place may be on another page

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

  // "Apply" on a service page ticks that service on the application form, unless something is ticked there already.
  var wanted = '';
  doc.addEventListener('click', function (event) {
    var link = event.target.closest ? event.target.closest('a[data-wants]') : null;
    if (link) wanted = link.getAttribute('data-wants');
  }, true);
  onOpen.push(function (page) {
    var boxes = wanted ? Array.prototype.slice.call(page.querySelectorAll('input[name="lookingFor"]')) : [];
    if (!boxes.length) return;
    if (!boxes.some(function (box) { return box.checked; })) boxes.forEach(function (box) { box.checked = box.value === wanted; });
    wanted = '';
  });

  // A preview: an address with a # in it, and the browser's back and forward buttons, can point to another page.
  function followAddress() {
    if (here || pages.length < 2) return;
    var id = '';
    try { id = decodeURIComponent((win.location.hash || '').slice(1)); } catch (error) { /* not a place in this file */ }
    var target = id === 'top' ? pages[0] : id ? doc.getElementById(id) : arrival;
    var page = target && pageOf(target);
    if (page && openPage(page) && target !== page) atOnce(function () { target.scrollIntoView({ block: 'start' }); });
  }
  win.addEventListener('popstate', followAddress);

  /* ------------------------------------------------------------------
     The partnership panes and the brand strip start fogged over and wipe
     clear as you reach them. The fog is a layer added here, so without this
     script (or with reduced motion) they are simply clear from the start.
     ------------------------------------------------------------------ */
  var coverWatcher = null;
  var nextCoverAt = 0;

  function wipeCover(el) {
    var cover = el.querySelector('.fogcover');
    if (!cover || el.classList.contains('is-wiped')) return;
    var time = now();
    var at = Math.max(time, nextCoverAt);      // neighbours go one after another, like separate strokes
    nextCoverAt = at + 170;
    win.setTimeout(function () {
      el.classList.add('is-wiped');
      var remove = function () { if (cover.parentNode) cover.parentNode.removeChild(cover); };
      cover.addEventListener('transitionend', remove);
      win.setTimeout(remove, 1700);
    }, at - time);
  }

  function setUpCovers(page) {
    var items = page.querySelectorAll('[data-wipe]');
    var canMask = win.CSS && win.CSS.supports &&
      (win.CSS.supports('mask-image', 'linear-gradient(#000, #000)') || win.CSS.supports('-webkit-mask-image', 'linear-gradient(#000, #000)'));
    if (!items.length || reduceMotion.matches || !canMask || !('IntersectionObserver' in win)) return;

    coverWatcher = coverWatcher || new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        coverWatcher.unobserve(entry.target);
        wipeCover(entry.target);
      });
    }, { threshold: 0.4 });

    Array.prototype.forEach.call(items, function (el) {
      var inner = el.firstElementChild;
      if (!inner) return;
      var cover = doc.createElement('div');
      cover.className = 'fogcover';
      cover.setAttribute('aria-hidden', 'true');
      if (!el.getAttribute('data-wipe')) {      // "plain": fog only, no blurred copy of what is behind it
        var ghost = inner.cloneNode(true);
        ghost.classList.add('ghost');
        cover.appendChild(ghost);
      }
      el.appendChild(cover);
      el.addEventListener('pointerenter', function () { wipeCover(el); });
      coverWatcher.observe(el);
    });
  }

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
  function partnershipQuestions(value, anyChecked) {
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
  }

  /* ---- Pitch Your Brand: apply to be on the show ---- */
  function showQuestions(value) {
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
  }

  /* ------------------------------------------------------------------
     Start
     ------------------------------------------------------------------ */
  function setUpPage(page) {
    heatUp(page);
    layFog(page);
    setUpCovers(page);
    Array.prototype.forEach.call(page.querySelectorAll('[data-reel]'), setUpReel);
    setUpForm(page.querySelector('#application-form'), partnershipQuestions);
    setUpForm(page.querySelector('#show-form'), showQuestions);
  }
  pages.forEach(setUpPage);
  if (win.location.hash) followAddress();
})();
