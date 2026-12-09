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
      el.textContent = 'WhatsApp +' + num;
      el.hidden = false;
    });
  })();
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var M = window.Motion;
  var ease = [0.22, 1, 0.36, 1];   // one easing curve for the whole page

  // Cursor: a clay knot at the pointer with a running stitch trailing behind it, like thread behind a needle.
  // It opens into a ring over anything clickable, shows a label where one is set (data-cursor), and steps aside
  // over text fields and the hero loupe. Mouse and trackpad only; touch, pens and reduced motion keep the system cursor.
  if (!reduce && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var NS = 'http://www.w3.org/2000/svg';
    var cur = document.createElement('div');
    cur.className = 'cur is-hidden'; cur.setAttribute('aria-hidden', 'true');
    cur.innerHTML = '<span class="cur-knot"></span><span class="cur-label"></span>';
    var trailSvg = document.createElementNS(NS, 'svg'), trailPath = document.createElementNS(NS, 'path');
    trailSvg.setAttribute('class', 'cur-trail is-hidden'); trailSvg.setAttribute('aria-hidden', 'true');
    trailSvg.appendChild(trailPath);
    document.body.append(trailSvg, cur);
    document.documentElement.classList.add('has-cursor');
    var curLabel = cur.querySelector('.cur-label');
    document.querySelectorAll('#sarees article > a').forEach(function (a) { a.setAttribute('data-cursor', 'View saree'); });
    var tagCardEl = document.getElementById('tagCard');
    if (tagCardEl) tagCardEl.setAttribute('data-cursor', 'Lay the thread');

    var mx = 0, my = 0, pts = [], TRAIL = 18, looping = false;
    var drawCursor = function () {
      pts.unshift([mx, my]);
      if (pts.length > TRAIL) pts.length = TRAIL;
      cur.style.transform = 'translate3d(' + mx + 'px,' + my + 'px,0)';
      var d = 'M' + Math.round(pts[0][0]) + ' ' + Math.round(pts[0][1]);
      for (var i = 1; i < pts.length - 1; i++) {   // smooth the thread through the midpoints
        d += 'Q' + Math.round(pts[i][0]) + ' ' + Math.round(pts[i][1]) + ' ' + Math.round((pts[i][0] + pts[i + 1][0]) / 2) + ' ' + Math.round((pts[i][1] + pts[i + 1][1]) / 2);
      }
      trailPath.setAttribute('d', d);
      var tail = pts[pts.length - 1];
      if (pts.length === TRAIL && Math.abs(tail[0] - mx) + Math.abs(tail[1] - my) < 0.5) { looping = false; return; }   // thread has caught up: rest
      requestAnimationFrame(drawCursor);
    };
    var showCursor = function (on) { cur.classList.toggle('is-hidden', !on); trailSvg.classList.toggle('is-hidden', !on); };
    document.addEventListener('mousemove', function (e) {
      if (!pts.length) { mx = e.clientX; my = e.clientY; pts = [[mx, my]]; }   // re-entering: start the thread where the pointer is
      mx = e.clientX; my = e.clientY;
      showCursor(true);
      if (!looping) { looping = true; requestAnimationFrame(drawCursor); }
    }, { passive: true });
    document.addEventListener('mouseout', function (e) { if (!e.relatedTarget) { showCursor(false); pts = []; } });
    document.addEventListener('mousedown', function () { cur.classList.add('is-down'); });
    document.addEventListener('mouseup', function () { cur.classList.remove('is-down'); });
    document.addEventListener('mouseover', function (e) {
      var el = e.target;
      var off = el.closest('.hero-photo, input, textarea, select');
      var lab = !off && el.closest('[data-cursor]');
      var link = !off && !lab && el.closest('a, button, summary, label, [role="button"]');
      cur.classList.toggle('is-off', !!off); trailSvg.classList.toggle('is-off', !!off);
      cur.classList.toggle('has-label', !!lab);
      cur.classList.toggle('is-link', !!link);
      if (lab) curLabel.textContent = lab.getAttribute('data-cursor');
    });
  }

  // Mobile menu (closes when a link inside it is chosen)
  var btn = document.getElementById('menuBtn'), menu = document.getElementById('menu');
  var setMenu = function (open) {
    menu.classList.toggle('hidden', !open);
    btn.setAttribute('aria-expanded', open);
    if (open && M && !reduce) {
      M.animate(menu, { opacity: [0, 1], transform: ['translateY(-4px)', 'none'] }, { duration: 0.2, ease: ease });
      M.animate(menu.querySelectorAll('.mlink'), { opacity: [0, 1], transform: ['translateX(-12px)', 'none'] }, { duration: 0.4, delay: M.stagger(0.06), ease: ease });
    }
  };
  btn.addEventListener('click', function () { setMenu(menu.classList.contains('hidden')); });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });

  // Nav: hairline once you scroll; slides away on scroll down, returns on scroll up
  var nav = document.getElementById('nav');
  var lastY = window.scrollY, ticking = false;
  var onScroll = function () {
    var y = Math.max(window.scrollY, 0), delta = y - lastY;
    nav.classList.toggle('border-ink/10', y > 8);
    var menuOpen = btn.getAttribute('aria-expanded') === 'true';
    if (y <= nav.offsetHeight || menuOpen || delta < -4) {
      nav.style.transform = '';
    } else if (delta > 4) {
      nav.style.transform = 'translateY(-100%)';
    }
    if (Math.abs(delta) > 4) lastY = y;
    ticking = false;
  };
  onScroll();
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  nav.addEventListener('focusin', function () { nav.style.transform = ''; });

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
        if (show && M && !reduce) {
          card.style.opacity = ''; card.style.transform = '';
          M.animate(card, { opacity: [0, 1], transform: ['translateY(8px)', 'none'] }, { duration: 0.3, ease: ease });
        }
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

  // Chip counts, and the middle column lifted lower among whichever cards are showing
  chips.forEach(function (chip) {
    var f = chip.getAttribute('data-filter'), out = chip.querySelector('[data-chipcount]');
    if (out) out.textContent = f === 'all' ? cards.length : document.querySelectorAll('#sarees [data-weave="' + f + '"]').length;
  });
  var liftCards = function () {
    var i = 0;
    cards.forEach(function (c) { if (c.hidden) return; c.classList.toggle('lift', i % 3 === 1); i++; });
  };
  liftCards();
  chips.forEach(function (chip) { chip.addEventListener('click', liftCards); });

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
      if (i === cur) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
    });
  };
  spyUpdate();
  window.addEventListener('scroll', function () { if (!spyTick) { spyTick = true; requestAnimationFrame(spyUpdate); } }, { passive: true });
  window.addEventListener('resize', spyUpdate);

  // Hero loupe: a round lens magnifies the weave under the pointer
  var hp = document.querySelector('.hero-photo'), lens = hp && hp.querySelector('.lens'), himg = hp && hp.querySelector('img');
  if (hp && lens && himg && window.matchMedia('(hover: hover)').matches) {
    var ZOOM = 2.6, LR = 81, lensReady = false;   // LR = lens radius inside its 3px border
    var moveLens = function (e) {
      var r = hp.getBoundingClientRect(), nw = himg.naturalWidth, nh = himg.naturalHeight;
      if (!nw) return;
      if (!lensReady) { lens.style.backgroundImage = 'url(' + himg.src + ')'; lensReady = true; }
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

  // Footer: tassels of the pallu (built once, each sways a beat after its neighbour)
  var fringe = document.getElementById('fringe');
  if (fringe) {
    var knot = '<rect x="10.5" y="0" width="7" height="9" rx="2" fill="#a9442a" stroke="none"/><path d="M10.5 4.5h7" stroke="#f2ece1" stroke-opacity=".5" stroke-width=".8"/>';
    var fans = [
      '<path d="M14 9Q9 32 6 57M14 9Q11 34 9 61M14 9Q13 30 12 55M14 9Q15 33 17 60M14 9Q19 31 20 56M14 9Q22 34 23 59"/>',
      '<path d="M14 9Q8 30 5 54M14 9Q11 33 9 58M14 9Q13 34 12 61M14 9Q15 31 17 57M14 9Q19 34 21 60M14 9Q21 30 24 55"/>',
      '<path d="M14 9Q10 33 7 59M14 9Q12 30 10 54M14 9Q13 33 13 60M14 9Q15 30 16 55M14 9Q18 34 19 61M14 9Q22 31 22 57"/>'
    ];
    var tassels = '';
    for (var i = 0; i < 90; i++) {
      tassels += '<span class="tassel" style="--i:' + i + '"><svg width="28" height="62" viewBox="0 0 28 62" fill="none" stroke="#a9442a" stroke-width="1.2" stroke-linecap="round">' + knot + fans[i % 3] + '</svg></span>';
    }
    fringe.innerHTML = tassels;
  }

  // Footer: the wordmark's lit patch follows the pointer (otherwise it drifts by itself)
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

  // Hero entrance: fades and rises a small stagger apart, as the loom intro rolls away (or at once if it was skipped)
  var heroTag = document.querySelector('.tag');
  var heroIn = function (d) {
    M.animate(document.querySelectorAll('[data-hero]'), { opacity: [0, 1], transform: ['translateY(12px)', 'none'] }, { duration: 0.5, delay: M.stagger(0.08, { startDelay: d }), ease: ease });
    if (heroTag) M.animate(heroTag, { opacity: [0, 1], transform: ['translateY(16px) rotate(-3deg)', 'translateY(0) rotate(-2deg)'] }, { duration: 0.7, delay: d + 0.5, ease: ease });
  };
  if (window.bkLoom && !window.bkLoom.done) {
    window.addEventListener('bk:loomdone', function () {
      document.querySelectorAll('[data-hero]').forEach(function (h) { h.style.opacity = '0'; });   // hidden while the cloth lifts
      if (heroTag) heroTag.style.opacity = '0';
      heroIn(0.25);
    }, { once: true });
  } else heroIn(0);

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
  document.querySelectorAll('#story .stitch-view, #story .tally, #help .stitch-view, #help .ruler, #faq .stitch-view, #collab .stitch-view, #cta .stitch-view').forEach(function (el) {
    el.classList.add('wait');
    M.inView(el, function () { el.classList.remove('wait'); }, { margin: '0px 0px -15% 0px' });
  });
  var odo = document.getElementById('odo2022');
  if (odo) {
    var year = odo.textContent.trim(), cols = [];
    odo.setAttribute('aria-label', year);
    odo.innerHTML = '<span class="odo" aria-hidden="true">' + year.split('').map(function (d) {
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

  // Hero photo is woven in: alternate strips of cloth lift away, up then down, like the warp of a plain weave
  if (hp) {
    var STRIPS = 12;
    for (var k = 0; k < STRIPS; k++) {
      (function (k) {
        var strip = document.createElement('span');
        strip.setAttribute('aria-hidden', 'true');
        strip.style.cssText = 'position:absolute;top:0;bottom:0;z-index:2;pointer-events:none;background:#f2ece1;left:' + (k * 100 / STRIPS) + '%;width:calc(' + (100 / STRIPS) + '% + 1px);transform-origin:50% ' + (k % 2 ? '100%' : '0%');
        hp.appendChild(strip);
        M.animate(strip, { transform: ['scaleY(1)', 'scaleY(0)'] }, { duration: 0.9, delay: 0.5 + (k % 2 ? 0.35 : 0) + k * 0.03, ease: ease })
          .then(function () { strip.remove(); });
      })(k);
    }
  }

  // Starting prices count up once the cloth has arrived
  document.querySelectorAll('[data-count]').forEach(function (el, n) {
    var to = +el.getAttribute('data-count');
    el.textContent = '\u20B90';
    M.animate(0, to, {
      duration: 1.5, delay: 0.9 + n * 0.12, ease: ease,
      onUpdate: function (v) { el.textContent = '\u20B9' + Math.round(v).toLocaleString('en-IN'); },
      onComplete: function () { el.textContent = '\u20B9' + to.toLocaleString('en-IN'); }
    });
  });

  // Scroll reveal: each block below the hero fades and rises once as it enters the view.
  // Grid and list children get a small stagger so a row arrives left to right.
  var heroSection = document.querySelector('[data-hero]').closest('section');
  var footer = document.querySelector('body > footer');
  var sections = Array.prototype.filter.call(document.querySelectorAll('main > section, body > footer'), function (s) { return s !== heroSection; });
  var reveals = [];
  sections.forEach(function (s) {
    var box = s.children.length === 1 && /^(DIV|UL)$/.test(s.firstElementChild.tagName) ? s.firstElementChild : s;
    Array.prototype.forEach.call(box.children, function (child) {
      if (/\bgrid\b/.test(child.className) && child.children.length > 1) {
        Array.prototype.forEach.call(child.children, function (c, i) { reveals.push({ el: c, delay: (i % 4) * 0.08 }); });
      } else {
        reveals.push({ el: child, delay: 0 });
      }
    });
  });

  // The zari rule is laid down like a thread: it draws left to right instead of fading
  reveals = reveals.filter(function (r) { return !r.el.classList.contains('zari'); });
  document.querySelectorAll('main .zari, footer .zari').forEach(function (z) {
    z.style.transformOrigin = 'left center';
    z.style.transform = 'scaleX(0)';
    M.inView(z, function () {
      M.animate(z, { transform: ['scaleX(0)', 'scaleX(1)'] }, { duration: 0.8, delay: 0.1, ease: ease })
        .then(function () { z.style.transform = ''; });
    }, { margin: '0px 0px -10% 0px' });
  });

  // Headings are drawn across like a shuttle passing: a wipe from left to right
  var HIDE_H = 'inset(-10% 100% -10% 0)', SHOW_H = 'inset(-10% -2% -10% 0)';
  sections.forEach(function (s) {
    s.querySelectorAll('h2').forEach(function (h) {
      h.style.clipPath = HIDE_H;
      M.inView(h, function () {
        M.animate(h, { clipPath: [HIDE_H, SHOW_H] }, { duration: 1, delay: 0.2, ease: ease })
          .then(function () { h.style.clipPath = ''; });
      }, { margin: '0px 0px -10% 0px' });
    });
  });

  // Photo frames unroll top to bottom, like cloth being unfolded
  var HIDE_F = 'inset(0 0 100% 0)', SHOW_F = 'inset(0 0 0% 0)';
  sections.forEach(function (s) {
    s.querySelectorAll('.overflow-hidden').forEach(function (f) {
      if (!f.querySelector('img')) return;
      var owner = reveals.filter(function (r) { return r.el === f || r.el.contains(f); })[0];
      f.style.clipPath = HIDE_F;
      M.inView(f, function () {
        M.animate(f, { clipPath: [HIDE_F, SHOW_F] }, { duration: 1, delay: (owner ? owner.delay : 0) + 0.1, ease: ease })
          .then(function () { f.style.clipPath = ''; });
      }, { margin: '0px 0px -10% 0px' });
    });
  });

  reveals.forEach(function (r) {
    r.el.style.opacity = '0';
    r.el.style.transform = 'translateY(24px)';
    M.inView(r.el, function () {
      M.animate(r.el, { opacity: [0, 1], transform: ['translateY(24px)', 'translateY(0px)'] }, { duration: 0.6, delay: r.delay, ease: ease })
        .then(function () { r.el.style.opacity = ''; r.el.style.transform = ''; });
    }, { margin: r.el.parentElement === footer ? '0px' : '0px 0px -10% 0px' });  // footer items sit at the page end, so they can't clear a 10% margin
  });

  // Photos drift slightly slower than the page inside their frames
  document.querySelectorAll('main .overflow-hidden > img').forEach(function (img) {
    if (heroSection.contains(img) || !M.scroll) return;
    M.scroll(
      M.animate(img, { transform: ['translateY(-5%) scale(1.12)', 'translateY(5%) scale(1.12)'] }, { ease: 'linear' }),
      { target: img.parentElement, offset: ['start end', 'end start'] }
    );
  });
})();
