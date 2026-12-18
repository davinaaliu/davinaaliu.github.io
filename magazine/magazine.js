/* DAVINA — flip-through magazine
   Pages are authored in order as <section class="page">. This script pairs them
   into leaves (front = right-hand page, back = left-hand page) and turns them in 3D. */
(function () {
  'use strict';

  var book = document.getElementById('book');
  if (!book) return;

  var root = document.documentElement;
  var viewport = document.querySelector('.viewport');
  var scaler = document.querySelector('.scaler');
  var prevBtn = document.querySelector('.nav-btn.prev');
  var nextBtn = document.querySelector('.nav-btn.next');
  var rail = document.querySelector('.rail');
  var wherePP = document.querySelector('.where-pp');
  var whereTitle = document.querySelector('.where-title');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var pages = Array.prototype.slice.call(book.querySelectorAll(':scope > .page'));
  if (pages.length % 2) {
    var filler = document.createElement('section');
    filler.className = 'page blank';
    filler.setAttribute('data-nofolio', '');
    book.appendChild(filler);
    pages.push(filler);
  }

  var N = pages.length;
  var L = N / 2;
  var cs = getComputedStyle(root);
  var PW = parseFloat(cs.getPropertyValue('--pw')) || 420;
  var PH = parseFloat(cs.getPropertyValue('--ph')) || 594;
  var FLIP_MS = parseFloat(cs.getPropertyValue('--flip-ms')) || 900;
  var STAGGER = 110;

  /* ---------- build leaves ---------- */
  var leaves = [];
  pages.forEach(function (pg, i) {
    pg.dataset.index = i;
    pg.classList.add('face', i % 2 ? 'back' : 'front');
    pg.setAttribute('aria-label', 'Page ' + i + (pg.dataset.title ? ': ' + pg.dataset.title : ''));
    if (!pg.hasAttribute('data-nofolio')) {
      var folio = document.createElement('footer');
      folio.className = 'folio';
      folio.innerHTML = '<span class="folio-n">' + String(i).padStart(2, '0') +
        '</span><span class="folio-t">Davina &middot; The Data Issue &middot; Winter 2026</span>';
      pg.appendChild(folio);
    }
    var curl = document.createElement('span');
    curl.className = 'curl';
    curl.setAttribute('aria-hidden', 'true');
    pg.appendChild(curl);
    var shade = document.createElement('span');
    shade.className = 'shade';
    shade.setAttribute('aria-hidden', 'true');
    pg.appendChild(shade);
  });

  for (var l = 0; l < L; l++) {
    var leaf = document.createElement('div');
    leaf.className = 'leaf';
    leaf.dataset.leaf = l;
    leaf.appendChild(pages[2 * l]);
    leaf.appendChild(pages[2 * l + 1]);
    book.appendChild(leaf);
    leaves.push({ el: leaf, flipped: false, timer: null });
  }

  /* ---------- rail ---------- */
  var ticks = pages.map(function (pg, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'tick';
    b.dataset.goto = i;
    b.setAttribute('aria-label', 'Go to page ' + i + (pg.dataset.title ? ', ' + pg.dataset.title : ''));
    if (i === 0 || i === 5 || i === 11 || i === 13 || i === N - 1) b.classList.add('major');
    rail.appendChild(b);
    return b;
  });

  /* ---------- state ---------- */
  var page = 0;          // focus page
  var single = false;    // one page at a time (narrow screens)
  var flippedCount = 0;  // leaves currently turned

  function leavesForPage(p) { return Math.ceil(p / 2); }

  function visiblePages() {
    if (single) return [page];
    var f = leavesForPage(page), out = [];
    if (f > 0) out.push(2 * f - 1);
    if (f < L) out.push(2 * f);
    return out;
  }

  function staticZ(i, flipped) { return flipped ? i + 1 : L - i; }

  function setLeaf(i, flip, delay, order, animate) {
    var lf = leaves[i];
    if (lf.flipped === flip) return;
    lf.flipped = flip;
    clearTimeout(lf.timer);
    clearTimeout(lf.startTimer);
    var el = lf.el;
    if (!animate) {
      el.classList.toggle('flipped', flip);
      el.style.zIndex = staticZ(i, flip);
      return;
    }
    el.style.zIndex = 200 + order;
    lf.startTimer = setTimeout(function () {
      el.classList.remove('turn-fwd', 'turn-back');
      void el.offsetWidth; // restart shading animation
      el.classList.add(flip ? 'turn-fwd' : 'turn-back');
      el.classList.toggle('flipped', flip);
    }, delay);
    lf.timer = setTimeout(function () {
      el.classList.remove('turn-fwd', 'turn-back');
      el.style.zIndex = staticZ(i, flip);
    }, delay + FLIP_MS + 40);
  }

  function render(animate) {
    var f = leavesForPage(page);
    var anim = animate && !reduceMotion.matches;
    if (f > flippedCount) {
      for (var i = flippedCount, k = 0; i < f; i++, k++) setLeaf(i, true, k * STAGGER, k, anim);
    } else if (f < flippedCount) {
      for (var j = flippedCount - 1, m = 0; j >= f; j--, m++) setLeaf(j, false, m * STAGGER, m, anim);
    }
    flippedCount = f;

    // horizontal position of the book inside the viewport
    var shift = 0;
    if (single) shift = page % 2 === 0 ? -PW : 0;
    else if (f === 0) shift = -PW / 2;
    else if (f === L) shift = PW / 2;
    book.style.transform = 'translateX(' + shift + 'px)';
    book.classList.toggle('closed-front', f === 0);
    book.classList.toggle('closed-back', f === L);

    // only the pages you can see are reachable by keyboard / screen readers
    var vis = visiblePages();
    pages.forEach(function (pg, i) {
      var on = vis.indexOf(i) !== -1;
      pg.inert = !on;
      pg.classList.toggle('is-visible', on);
      if (on) pg.removeAttribute('aria-hidden'); else pg.setAttribute('aria-hidden', 'true');
    });

    // chrome
    var titles = vis.map(function (i) { return pages[i].dataset.title; }).filter(Boolean);
    var label = vis.length > 1 ? 'pp. ' + vis[0] + '–' + vis[1] : (vis[0] === 0 ? 'Cover' : vis[0] === N - 1 ? 'Back cover' : 'p. ' + vis[0]);
    wherePP.textContent = label;
    whereTitle.textContent = titles.join(' / ');
    ticks.forEach(function (t, i) {
      var on = vis.indexOf(i) !== -1;
      t.classList.toggle('on', on);
      if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    prevBtn.disabled = page === 0;
    nextBtn.disabled = single ? page >= N - 1 : f >= L;

    if (history.replaceState) history.replaceState(null, '', '#p' + page);
  }

  function goTo(p, animate) {
    p = Math.max(0, Math.min(N - 1, p | 0));
    if (!single) {
      var f = leavesForPage(p);
      p = f === 0 ? 0 : 2 * f - 1; // focus on the left page of the spread
    }
    if (p === page) return;
    page = p;
    render(animate !== false);
  }

  function next() {
    if (single) goTo(page + 1);
    else goTo(2 * (leavesForPage(page) + 1) - 1);
  }
  function prev() {
    if (single) goTo(page - 1);
    else goTo(2 * (leavesForPage(page) - 1) - 1);
  }

  /* ---------- fit to screen ---------- */
  function layout() {
    var vw = document.documentElement.clientWidth || window.innerWidth;
    var vh = window.innerHeight;
    var top = document.querySelector('.chrome-top').offsetHeight;
    var bottom = document.querySelector('.chrome-bottom').offsetHeight;
    var wasSingle = single;
    single = vw < 900 || vw < vh * 1.08;
    root.classList.toggle('single', single);
    var availW = vw - (single ? 20 : 64);
    var availH = vh - top - bottom - (single ? 16 : 36);
    var s = Math.min(availW / (single ? PW : 2 * PW), availH / PH);
    s = Math.max(0.3, Math.min(s, 1.9));
    scaler.style.transform = 'scale(' + s + ')';
    viewport.style.width = (single ? PW : 2 * PW) * s + 'px';
    viewport.style.height = PH * s + 'px';
    if (wasSingle !== single) {
      if (!single) { var f = leavesForPage(page); page = f === 0 ? 0 : 2 * f - 1; }
      root.classList.add('no-anim');
      render(false);
      requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.remove('no-anim'); }); });
    }
  }

  /* ---------- input ---------- */
  var INTERACTIVE = 'a, button, input, textarea, select, label, form, [data-noflip]';
  var suppressClick = false;

  book.addEventListener('click', function (e) {
    if (suppressClick) { suppressClick = false; return; }
    var goto = e.target.closest('[data-goto]');
    if (goto) { goTo(+goto.dataset.goto); return; }
    if (e.target.closest(INTERACTIVE)) return;
    var face = e.target.closest('.face');
    if (!face) return;
    if (single) {
      var r = face.getBoundingClientRect();
      if (e.clientX - r.left > r.width / 2) next(); else prev();
    } else {
      if (face.classList.contains('front')) next(); else prev();
    }
  });

  document.addEventListener('click', function (e) {
    var goto = e.target.closest('[data-goto]');
    if (goto && !book.contains(goto)) { e.preventDefault(); goTo(+goto.dataset.goto); }
  });

  prevBtn.addEventListener('click', prev);
  nextBtn.addEventListener('click', next);

  document.addEventListener('keydown', function (e) {
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    switch (e.key) {
      case 'ArrowRight': case 'PageDown': next(); e.preventDefault(); break;
      case 'ArrowLeft': case 'PageUp': prev(); e.preventDefault(); break;
      case 'Home': goTo(0); e.preventDefault(); break;
      case 'End': goTo(N - 1); e.preventDefault(); break;
    }
  });

  // swipe
  var sx = 0, sy = 0, tracking = false;
  var stage = document.querySelector('.stage');
  stage.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse') return;
    if (e.target.closest('input, textarea, select')) return;
    tracking = true; sx = e.clientX; sy = e.clientY;
  });
  stage.addEventListener('pointerup', function (e) {
    if (!tracking) return;
    tracking = false;
    var dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      suppressClick = true;
      setTimeout(function () { suppressClick = false; }, 400);
      if (dx < 0) next(); else prev();
    }
  });
  stage.addEventListener('pointercancel', function () { tracking = false; });

  window.addEventListener('resize', layout);
  window.addEventListener('hashchange', function () {
    var m = /^#p(\d+)$/.exec(location.hash);
    if (m && +m[1] !== page) goTo(+m[1]);
  });

  /* ---------- letters form (Formspree) ---------- */
  var form = book.querySelector('form.letter');
  if (form) {
    var status = form.querySelector('.form-status');
    var sent = book.querySelector('.letter-sent');
    var send = form.querySelector('.send');

    function check(field) {
      var err = form.querySelector('.err[data-for="' + field.id + '"]');
      var ok = field.value.trim() !== '' && field.checkValidity();
      field.classList.toggle('invalid', !ok);
      field.setAttribute('aria-invalid', ok ? 'false' : 'true');
      if (err) err.classList.toggle('show', !ok);
      return ok;
    }
    Array.prototype.forEach.call(form.elements, function (el) {
      if (el.matches('input, textarea')) {
        el.addEventListener('blur', function () { if (el.value) check(el); });
        el.addEventListener('input', function () { if (el.classList.contains('invalid')) check(el); });
      }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var fields = form.querySelectorAll('input, textarea');
      var allOk = true, firstBad = null;
      Array.prototype.forEach.call(fields, function (f) {
        if (!check(f)) { allOk = false; firstBad = firstBad || f; }
      });
      if (!allOk) { firstBad.focus(); status.textContent = ''; return; }

      send.disabled = true;
      form.classList.add('sending');
      status.textContent = 'Sealing the envelope…';
      fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } })
        .then(function (res) {
          if (!res.ok) throw new Error('bad status');
          form.reset();
          form.hidden = true;
          sent.hidden = false;
          status.textContent = '';
        })
        .catch(function () {
          status.textContent = 'That letter didn\u2019t send. Check your connection and try again, or email me directly.';
          status.classList.add('error');
        })
        .then(function () { send.disabled = false; form.classList.remove('sending'); });
    });

    var again = book.querySelector('[data-reset-form]');
    if (again) again.addEventListener('click', function () {
      sent.hidden = true; form.hidden = false; status.classList.remove('error');
      form.querySelector('input').focus();
    });
  }

  /* ---------- start ---------- */
  leaves.forEach(function (lf, i) { lf.el.style.zIndex = staticZ(i, false); });
  var m0 = /^#p(\d+)$/.exec(location.hash);
  root.classList.add('no-anim');
  layout();
  page = -1;
  goTo(m0 ? +m0[1] : 0, false);
  if (page === -1) { page = 0; render(false); }
  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      root.classList.remove('no-anim');
      root.classList.add('ready');
    });
  });
})();
