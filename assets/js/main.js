(function () {
  // Contact: WhatsApp when a number is configured, otherwise email. The markup default is already a working mailto.
  (function applyContact() {
    var c = window.BEKHOJ_CONTACT || {};
    var num = String(c.whatsapp || '').replace(/\D/g, '');
    document.querySelectorAll('[data-contact]').forEach(function (a) {
      if (num) {
        a.href = 'https://wa.me/' + num + '?text=' + encodeURIComponent(c.message || '');
        a.rel = 'noopener';
        a.textContent = 'Ask on WhatsApp';
      } else if (c.email) {
        a.href = 'mailto:' + c.email + '?subject=' + encodeURIComponent('Question about a saree');
        a.textContent = 'Ask us by email';
      }
    });
    document.querySelectorAll('[data-contact-number]').forEach(function (el) {
      if (!num) return;
      // +91 99999 99999 for an Indian mobile number, otherwise just +digits
      var shown = /^91\d{10}$/.test(num) ? '+91 ' + num.slice(2, 7) + ' ' + num.slice(7) : '+' + num;
      var a = document.createElement('a');
      a.href = 'https://wa.me/' + num + '?text=' + encodeURIComponent(c.message || '');
      a.rel = 'noopener';
      a.className = 'flink text-clay';
      a.textContent = 'WhatsApp ' + shown;
      el.textContent = '';
      el.appendChild(a);
      el.hidden = false;
    });
  })();
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var M = window.Motion;
  var ease = [0.22, 1, 0.36, 1];   // one easing curve for the whole page
  var EASE_CSS = 'cubic-bezier(.22,1,.36,1)';
  // The one entrance: a short fade-up. Plain Web Animations (no fill, no inline styles left behind), so the
  // stylesheet keeps control of the element afterwards (the weave cards' picked/unpicked states depend on it).
  // Opacity runs 160ms and the rise the full duration on purpose: the block is readable at once and settles
  // gently, so a fast scroll never shows an empty band.
  function fadeUp(el, rise, delay, ms) {
    el.animate({ opacity: [0, 1] }, { duration: Math.min(ms, 160), delay: delay, easing: EASE_CSS, fill: 'backwards' });
    el.animate({ transform: ['translateY(' + rise + 'px)', 'none'] }, { duration: ms, delay: delay, easing: EASE_CSS, fill: 'backwards' });
  }

  // Reveal one block: drop .rv, fade up unless asked not to, forget it. The only place .rv is removed.
  var pending = [], io = null;
  function reveal(el, animate) {
    el.classList.remove('rv');
    if (animate !== false && el.animate) fadeUp(el, 12, 0, 500);
    var i = pending.indexOf(el);
    if (i > -1) pending.splice(i, 1);
    if (io) io.unobserve(el);
  }

  // Mobile menu: opening moves focus to the first link; Escape (from anywhere in the header) or choosing a link closes it
  // and hands focus back to the button; Tab cycles inside the header while it is open.
  var btn = document.getElementById('menuBtn'), menu = document.getElementById('menu');
  var nav = document.getElementById('nav');
  var menuIsOpen = function () { return btn.getAttribute('aria-expanded') === 'true'; };
  var setMenu = function (open, returnFocus) {
    menu.classList.toggle('hidden', !open);
    btn.setAttribute('aria-expanded', open);
    btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (open) {
      var first = menu.querySelector('a');
      if (first) first.focus();
      if (M && !reduce) {
        M.animate(menu, { opacity: [0, 1], transform: ['translateY(-4px)', 'none'] }, { duration: 0.2, ease: ease });
        M.animate(menu.querySelectorAll('.mlink'), { opacity: [0, 1], transform: ['translateX(-12px)', 'none'] }, { duration: 0.4, delay: M.stagger(0.06), ease: ease });
      }
    } else if (returnFocus) btn.focus();
  };
  btn.addEventListener('click', function () { setMenu(!menuIsOpen(), false); });
  // Close the menu if the layout widens past the mobile breakpoint while it is open (e.g. a tablet rotating)
  var wide = window.matchMedia('(min-width: 48rem)');
  var onWide = function () { if (wide.matches && menuIsOpen()) setMenu(false, false); };
  if (wide.addEventListener) wide.addEventListener('change', onWide); else if (wide.addListener) wide.addListener(onWide);
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false, false); });
  document.addEventListener('keydown', function (e) {
    if (!menuIsOpen()) return;
    if (!btn.getClientRects().length) { setMenu(false, false); return; }
    if (e.key === 'Escape') { e.preventDefault(); setMenu(false, true); return; }
    if (e.key !== 'Tab') return;
    var items = Array.prototype.filter.call(nav.querySelectorAll('a[href], button'), function (n) { return n.getClientRects().length > 0; });
    if (!items.length) return;
    var firstEl = items[0], lastEl = items[items.length - 1], cur = document.activeElement;
    if (!nav.contains(cur)) { e.preventDefault(); (e.shiftKey ? lastEl : firstEl).focus(); }
    else if (e.shiftKey && cur === firstEl) { e.preventDefault(); lastEl.focus(); }
    else if (!e.shiftKey && cur === lastEl) { e.preventDefault(); firstEl.focus(); }
  });

  // Sticky header: stays put. It condenses (64 to 52px, logo 40 to 32px) once the hero has scrolled out of view;
  // its footprint in the page never changes (see #nav in the stylesheet), so nothing moves when it does.
  var heroEl = document.getElementById('hero');
  if (heroEl && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      nav.classList.toggle('is-condensed', !entries[entries.length - 1].isIntersecting);
    }).observe(heroEl);
  }

  // Back to top: scroll up without leaving "/#" in the address bar
  document.querySelectorAll('a[href="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      history.replaceState(null, '', location.pathname + location.search);
      var main = document.getElementById('main');
      if (main) main.focus({ preventScroll: true });
    });
  });

  // Saree filter by weave
  var chips = document.querySelectorAll('[data-filter]');
  var cards = document.querySelectorAll('#sarees [data-weave]');
  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var f = chip.getAttribute('data-filter');
      chips.forEach(function (c) { c.setAttribute('aria-pressed', c === chip); });
      cards.forEach(function (card) {
        var show = f === 'all' || card.getAttribute('data-weave') === f;
        card.hidden = !show;
        if (show) reveal(card, !reduce);
      });
    });
  });

  // Weave chooser: pick an occasion and the matching weave lifts, with its own words as the answer
  var weavesEl = document.getElementById('weaves'), occOut = document.getElementById('occResult');
  if (weavesEl && occOut) {
    var occs = weavesEl.querySelectorAll('[data-occ]');
    occs.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var on = btn.getAttribute('aria-pressed') === 'true';
        occs.forEach(function (o) { o.setAttribute('aria-pressed', 'false'); });
        occOut.textContent = '';
        if (on) { weavesEl.removeAttribute('data-pick'); return; }
        btn.setAttribute('aria-pressed', 'true');
        var w = btn.getAttribute('data-occ'), card = weavesEl.querySelector('[data-card="' + w + '"]');
        weavesEl.setAttribute('data-pick', w);
        var name = card.querySelector('h3').textContent, feels = card.querySelector('dd').textContent;
        var strong = document.createElement('span'); strong.className = 'font-medium'; strong.textContent = btn.textContent;
        var pick = document.createElement('span'); pick.className = 'font-medium text-clay'; pick.textContent = name;
        var link = card.querySelector('a').cloneNode(true);
        link.className = 'flink inline-flex items-center gap-1.5 font-medium text-clay'; link.textContent = 'Shop ' + name;
        link.insertAdjacentHTML('beforeend', '<svg class="arrow-i" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>');
        occOut.append(strong, ' points to ', pick, '. ' + feels + '. ', link);
      });
    });
  }

  // FAQ search: filters the questions as you type
  var faqSearch = document.getElementById('faqSearch'), faqNone = document.getElementById('faqNone');
  if (faqSearch) {
    faqSearch.addEventListener('input', function () {
      var q = faqSearch.value.trim().toLowerCase(), shown = 0;
      document.querySelectorAll('#faq details').forEach(function (d) {
        var hit = !q || d.textContent.toLowerCase().indexOf(q) > -1;
        d.hidden = !hit;
        if (hit) shown++;
      });
      if (faqNone) faqNone.hidden = shown > 0;
    });
  }

  // Chip counts
  chips.forEach(function (chip) {
    var f = chip.getAttribute('data-filter'), out = chip.querySelector('[data-chipcount]');
    if (out) out.textContent = f === 'all' ? cards.length : document.querySelectorAll('#sarees [data-weave="' + f + '"]').length;
  });

  // FAQ: opening one question closes the others (works even without motion)
  var faqs = document.querySelectorAll('details');
  faqs.forEach(function (d) {
    d.addEventListener('toggle', function () {
      if (!d.open) return;
      faqs.forEach(function (o) { if (o !== d) o.open = false; });
      if (M && !reduce) M.animate(d.querySelector('.faq-a'), { opacity: [0, 1], transform: ['translateY(-4px)', 'none'] }, { duration: 0.2, ease: ease });
    });
  });

  // Page-progress thread, and the nav link for the section you are in
  var tbFill = document.getElementById('tbFill'), tbShuttle = document.getElementById('tbShuttle');
  var spyLinks = Array.prototype.slice.call(document.querySelectorAll('#nav nav a[href^="#"]'));
  var spyIds = spyLinks.map(function (a) { return a.getAttribute('href').slice(1); }).concat('faq');   // the FAQ ends the last section
  var spyEls = spyIds.map(function (id) { return document.getElementById(id); });
  var spyTick = false;
  var spyUpdate = function () {
    spyTick = false;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var pr = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    if (tbFill) { tbFill.style.width = (pr * 100) + '%'; tbShuttle.style.left = (pr * 100) + '%'; tbShuttle.style.opacity = pr > 0.004 ? 1 : 0; }
    var line = window.innerHeight * 0.35, cur = -1;
    spyEls.forEach(function (el, i) { if (el && el.getBoundingClientRect().top <= line) cur = i; });
    spyLinks.forEach(function (a, i) {
      if (i === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  };
  spyUpdate();
  window.addEventListener('scroll', function () { if (!spyTick) { spyTick = true; requestAnimationFrame(spyUpdate); } }, { passive: true });
  window.addEventListener('resize', spyUpdate);

  // Hero loupe: a round lens magnifies the weave under the pointer
  var hp = document.querySelector('.hero-photo'), lens = hp && hp.querySelector('.lens'), himg = hp && hp.querySelector('img');
  if (hp && lens && himg && window.matchMedia('(hover: hover)').matches) {
    var ZOOM = 1.8, LR = 81, lensReady = false;   // LR = lens radius inside its 3px border
    var moveLens = function (e) {
      var r = hp.getBoundingClientRect(), nw = himg.naturalWidth, nh = himg.naturalHeight;
      if (!nw) return;
      if (!lensReady) { lens.style.backgroundImage = 'url(' + (himg.currentSrc || himg.src) + ')'; lensReady = true; }
      var x = e.clientX - r.left, y = e.clientY - r.top;
      var s = Math.max(r.width / nw, r.height / nh), rw = nw * s, rh = nh * s;   // the photo is object-cover, centred
      var ox = (r.width - rw) / 2, oy = (r.height - rh) / 2;
      lens.style.backgroundSize = (rw * ZOOM) + 'px ' + (rh * ZOOM) + 'px';
      lens.style.backgroundPosition = (LR - (x - ox) * ZOOM) + 'px ' + (LR - (y - oy) * ZOOM) + 'px';
      lens.style.left = x + 'px'; lens.style.top = y + 'px';
      hp.classList.add('is-looking');
    };
    hp.addEventListener('pointermove', moveLens);
    hp.addEventListener('pointerleave', function () { hp.classList.remove('is-looking'); });
  }

  // Footer: the wordmark's lit patch follows the pointer (it rests in the middle otherwise)
  var wmText = document.getElementById('wmText');
  if (wmText) {
    wmText.addEventListener('pointermove', function (e) {
      var r = wmText.getBoundingClientRect();
      wmText.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      wmText.style.setProperty('--my', (e.clientY - r.top) + 'px');
      wmText.classList.add('is-live');
    });
    ['pointerleave', 'pointercancel'].forEach(function (t) {
      wmText.addEventListener(t, function () { wmText.classList.remove('is-live'); });
    });
  }

  // Footer tag: the shuttle rests at Chanderi; with motion on, it re-lays the thread from Maheshwari
  var threadEl = document.getElementById('thread'), shuttleEl = document.getElementById('shuttle');
  var threadLen = threadEl ? threadEl.getTotalLength() : 0;
  var placeShuttle = function (t) {
    var a = threadEl.getPointAtLength(Math.max(0, t * threadLen - 1)), b = threadEl.getPointAtLength(Math.min(threadLen, t * threadLen + 1));
    var p = threadEl.getPointAtLength(t * threadLen);
    shuttleEl.setAttribute('transform', 'translate(' + p.x + ' ' + p.y + ') rotate(' + (Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI) + ')');
  };
  if (threadEl && shuttleEl) placeShuttle(1);

  if (!M || reduce) return;

  // Footer tag: the shuttle lays the thread from Maheshwari to Chanderi when the tag arrives, and again on hover
  if (threadEl && shuttleEl && M.animate) {
    var laying = false;
    var layThread = function () {
      if (laying) return;
      laying = true;
      threadEl.style.strokeDasharray = threadLen;
      M.animate(0, 1, {
        duration: 2, ease: [0.45, 0, 0.2, 1],
        onUpdate: function (t) { placeShuttle(t); threadEl.style.strokeDashoffset = threadLen * (1 - t); },
        onComplete: function () { threadEl.style.strokeDasharray = ''; threadEl.style.strokeDashoffset = ''; laying = false; }
      });
    };
    threadEl.style.strokeDasharray = threadLen;
    threadEl.style.strokeDashoffset = threadLen;
    placeShuttle(0);
    M.inView(document.getElementById('tagCard'), layThread, { margin: '0px 0px -15% 0px' });
    document.getElementById('tagCard').addEventListener('pointerenter', layThread);
  }

  // Story: the rail fills as you read, knots light, stitches draw, tally is struck, the year rolls into place
  var storyBody = document.querySelector('.story-body'), storyFill = document.getElementById('storyFill');
  if (storyBody && storyFill && M.scroll) {
    M.scroll(
      M.animate(storyFill, { transform: ['scaleY(0)', 'scaleY(1)'] }, { ease: 'linear' }),
      { target: storyBody, offset: ['start 0.75', 'end 0.55'] }
    );
    storyBody.querySelectorAll('.story-knot').forEach(function (k) {
      k.classList.add('unlit');
      M.inView(k, function () { k.classList.remove('unlit'); }, { margin: '0px 0px -30% 0px' });
    });
  }
  document.querySelectorAll('#story .stitch-view, #story .tally, #help .ruler, #cta .stitch-view').forEach(function (el) {
    el.classList.add('wait');
    M.inView(el, function () { el.classList.remove('wait'); }, { margin: '0px 0px -15% 0px' });
  });
  var odo = document.getElementById('odo2022');
  if (odo) {
    var year = odo.textContent.trim(), cols = [];
    // the rolling digits are decoration; the year stays readable as plain text (aria-label is not allowed on a <dd>)
    odo.innerHTML = '<span class="sr-only">' + year + '</span><span class="odo" aria-hidden="true">' + year.split('').map(function (d) {
      var s = ''; for (var n = 0; n < 10; n++) s += '<span>' + n + '</span>';
      return '<span class="odo-col"><span class="odo-roll" data-d="' + d + '">' + s + '</span></span>';
    }).join('') + '</span>';
    odo.querySelectorAll('.odo-roll').forEach(function (r, i) { cols.push(r); });
    M.inView(odo, function () {
      cols.forEach(function (r, i) {
        M.animate(r, { transform: ['translateY(0em)', 'translateY(' + (-1.1 * +r.getAttribute('data-d')) + 'em)'] }, { duration: 1.1 + i * 0.25, ease: ease })
          .then(function () { r.style.transform = 'translateY(' + (-1.1 * +r.getAttribute('data-d')) + 'em)'; });
      });
    }, { margin: '0px 0px -15% 0px' });
  }

  // Choose a weave: spec rows draw their hairlines as the card arrives
  document.querySelectorAll('.draw-rows').forEach(function (dl) {
    dl.classList.add('wait');
    M.inView(dl, function () { dl.classList.remove('wait'); }, { margin: '0px 0px -15% 0px' });
  });

  // Proof strip: icons become drawable, then the thread stitches knot by knot as the strip arrives
  var stepsEl = document.querySelector('.steps');
  if (stepsEl) {
    stepsEl.querySelectorAll('svg path, svg circle').forEach(function (n) { n.setAttribute('pathLength', '1'); });
    stepsEl.classList.add('drawable', 'weave-wait');
    M.inView(stepsEl, function () { stepsEl.classList.remove('weave-wait'); }, { margin: '0px 0px -15% 0px' });
  }

  // Hero choreography, one function: entrance stagger (CSS keyframes) and price count-up. It only runs when the
  // loom intro was still covering the hero when this script ran; otherwise the hero is static and never hidden.
  var heroItems = document.querySelectorAll('[data-hero]');
  var loomWaiting = !!(window.bkLoom && !window.bkLoom.done);
  var heroStarted = false;
  function startHero() {
    if (heroStarted) return; heroStarted = true;
    var root = document.documentElement;
    heroItems.forEach(function (h, n) { h.style.setProperty('--hi', n); });
    root.classList.remove('hero-wait'); root.classList.add('hero-go');
    document.querySelectorAll('[data-count]').forEach(function (el, n) {
      var to = +el.getAttribute('data-count');
      el.textContent = '\u20B90';
      M.animate(0, to, {
        duration: 1.2, delay: 0.6 + n * 0.1, ease: ease,
        onUpdate: function (v) { el.textContent = '\u20B9' + Math.round(v).toLocaleString('en-IN'); },
        onComplete: function () { el.textContent = '\u20B9' + to.toLocaleString('en-IN'); }
      });
    });
  }
  if (loomWaiting) { window.bkLoom.heroOwned = true; window.addEventListener('bk:loomdone', startHero, { once: true }); }

  // The zari rule is laid down like a thread: it draws left to right instead of fading
  document.querySelectorAll('main .zari, footer .zari').forEach(function (z) {
    if (z.getBoundingClientRect().top <= window.innerHeight) return;   // already in view: leave it drawn
    z.classList.add('zari-wait');
    M.inView(z, function () {
      z.classList.remove('zari-wait');
      z.animate({ transform: ['scaleX(0)', 'none'] }, { duration: 800, delay: 100, easing: EASE_CSS, fill: 'backwards' });
    }, { margin: '0px 0px -10% 0px' });
  });

  // Scroll reveal: one fade-up per block as it arrives. Content is visible by default; only blocks more than
  // 100px below the viewport at load are hidden (class rv), so a fast scroll or a failed script never leaves a gap.
  var heroSection = document.querySelector('[data-hero]').closest('section');
  var sections = Array.prototype.filter.call(document.querySelectorAll('main > section, body > footer'), function (s) { return s !== heroSection; });
  var revealEls = [];
  sections.forEach(function (s) {
    var box = s.children.length === 1 && /^(DIV|UL)$/.test(s.firstElementChild.tagName) ? s.firstElementChild : s;
    Array.prototype.forEach.call(box.children, function (child) {
      if (child.classList.contains('zari')) return;
      if (/\bgrid\b/.test(child.className) && child.children.length > 1) {
        Array.prototype.forEach.call(child.children, function (c) { revealEls.push({ el: c }); });
      } else {
        revealEls.push({ el: child });
      }
    });
  });
  // Blocks leave .rv as soon as any part of them is in the viewport. Two triggers share reveal():
  // the scroll check (rAF-throttled; the only path that knows about long jumps) and an IntersectionObserver
  // backstop for content that enters the viewport without scrolling (filter chips, a taller window, FAQ collapse).
  var vh = window.innerHeight, revealY = window.scrollY, ticking2 = false;
  io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) reveal(e.target, true); });
  }) : null;
  revealEls.forEach(function (r) {
    if (r.el.getBoundingClientRect().top > vh + 100) { r.el.classList.add('rv'); pending.push(r.el); if (io) io.observe(r.el); }
  });
  var revealTick = function () {
    ticking2 = false;
    // Long jumps happen on instant moves (scrollbar drag, scroll restoration, anchors without smooth scrolling): show at once.
    var jump = Math.abs(window.scrollY - revealY) > window.innerHeight * 0.6;
    revealY = window.scrollY;
    var h = window.innerHeight;
    var hit = pending.filter(function (el) {   // read every rect first ...
      var b = el.getBoundingClientRect();
      return !(b.bottom < 0 || b.top >= h || !el.getClientRects().length);
    });
    hit.forEach(function (el) { reveal(el, !jump); });   // ... then write
    if (!pending.length) window.removeEventListener('scroll', onRevealScroll);
  };
  var onRevealScroll = function () { if (!ticking2) { ticking2 = true; requestAnimationFrame(revealTick); } };
  if (pending.length) window.addEventListener('scroll', onRevealScroll, { passive: true });
})();
