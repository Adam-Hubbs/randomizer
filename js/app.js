/* ============================================================
   Y² Analytics · The Random Draw

   1. Sample frame: add people / X people out.
   2. Shuffle ONCE: everyone is assigned a spot in line (revealed
      from the back of the line up to #1). The result is saved the
      moment you press it, so a reload can't re-roll the order.
   3. Next: moves "now serving" down the line. Progress is saved
      in this browser (localStorage).

   The order comes from crypto.getRandomValues with an unbiased
   Fisher–Yates shuffle. Math.random is only used for visuals.
   To start over, open the page with ?reset on the end of the URL.
   ============================================================ */
(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T = (ms) => (reduced ? ms * 0.3 : ms);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);

  const KEY = 'y2draw.v1';
  const SOUND_KEY = 'y2draw.sound';
  const BASE = Array.from(new Set((window.Y2_NAMES || []).map((n) => n.trim()).filter(Boolean)));

  try {
    if (new URLSearchParams(window.location.search).has('reset')) {
      localStorage.removeItem(KEY);
      history.replaceState(null, '', window.location.pathname);
    }
  } catch (e) { /* ignore */ }

  /* ---------------- fair shuffle ---------------- */
  const buf = new Uint32Array(1);
  function randInt(n) { // uniform integer in [0, n), no modulo bias
    const lim = Math.floor(0x100000000 / n) * n;
    let x;
    do { crypto.getRandomValues(buf); x = buf[0]; } while (x >= lim);
    return x % n;
  }
  function shuffled(arr) { // Fisher–Yates
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------------- sound (Web Audio, all synthesized) ---------------- */
  const Sound = (() => {
    let ctx = null;
    let master = null;
    let enabled = true;
    try { enabled = localStorage.getItem(SOUND_KEY) !== 'off'; } catch (e) { /* ignore */ }

    function ensure() {
      if (!enabled) return false;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { enabled = false; return false; }
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.6;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    function tone(o) {
      if (!ensure()) return;
      const t0 = ctx.currentTime + (o.at || 0);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + o.t);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.v == null ? 0.2 : o.v, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.t);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + o.t + 0.03);
    }
    function noise(o) {
      if (!ensure()) return;
      const t0 = ctx.currentTime + (o.at || 0);
      const len = Math.max(1, Math.floor(ctx.sampleRate * o.t));
      const b = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = b;
      const f = ctx.createBiquadFilter();
      f.type = o.filter || 'bandpass';
      f.frequency.setValueAtTime(o.f0, t0);
      if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t0 + o.t);
      f.Q.value = o.q || 1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.v == null ? 0.2 : o.v, t0 + o.t * (o.peak || 0.35));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.t);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t0);
    }
    // a struck-bell timbre: fundamental plus inharmonic partials
    function bell(f, at, v, dec) {
      [[1, 1, 1], [2.01, 0.45, 0.7], [2.76, 0.3, 0.5], [5.4, 0.12, 0.3]].forEach((p) => {
        tone({ f: f * p[0], t: dec * p[2], v: v * p[1], at });
      });
    }
    const N = { C5: 523.25, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G6: 1568, C7: 2093 };

    return {
      get on() { return enabled; },
      set(on) {
        enabled = !!on;
        try { localStorage.setItem(SOUND_KEY, enabled ? 'on' : 'off'); } catch (e) { /* ignore */ }
        if (enabled) { ensure(); this.pop(); }
      },
      unlock() { if (enabled) ensure(); },
      pop() { tone({ f: 520, to: 820, t: 0.09, type: 'triangle', v: 0.12 }); },
      remove() { tone({ f: 320, to: 170, t: 0.12, type: 'sine', v: 0.14 }); },
      tick(i) { tone({ f: 640 + (i % 8) * 55, t: 0.045, type: 'square', v: 0.03 }); },
      riffle() {
        for (let i = 0; i < 14; i++) noise({ at: i * 0.045, t: 0.035, f0: 3500 + i * 120, filter: 'highpass', v: 0.05 });
        noise({ t: 0.6, f0: 300, f1: 3800, q: 0.9, v: 0.1, peak: 0.55 });
      },
      drum(ms) {
        const hits = Math.floor(ms / 55);
        for (let i = 0; i < hits; i++) noise({ at: i * 0.055, t: 0.05, f0: 1500, q: 0.7, v: 0.04 + (i / hits) * 0.2, peak: 0.2 });
        tone({ f: 90, to: 55, t: 0.3, type: 'sine', v: 0.3, at: hits * 0.055 });
      },
      // "you're up": whoosh, two-note service chime, then a little sparkle
      next() {
        noise({ t: 0.28, f0: 500, f1: 3600, q: 0.8, v: 0.1, peak: 0.6 });
        bell(N.A5, 0.05, 0.2, 1.2);
        bell(N.E5, 0.27, 0.2, 1.5);
        [N.E6, N.G6, N.C7].forEach((f, i) => tone({ f, t: 0.28, type: 'triangle', v: 0.06, at: 0.52 + i * 0.07 }));
      },
      // spot #1 lands after the shuffle
      ready() {
        bell(N.E5, 0, 0.2, 1.3);
        bell(N.A5, 0.18, 0.2, 1.3);
        bell(N.E6, 0.38, 0.2, 1.8);
        [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone({ f, t: 0.3, type: 'triangle', v: 0.09, at: 0.65 + i * 0.09 }));
        noise({ t: 0.7, f0: 4200, f1: 1200, filter: 'highpass', v: 0.08, at: 0.6, peak: 0.1 });
      },
      // everyone has been served
      done() {
        [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone({ f, t: 0.24, type: 'sawtooth', v: 0.09, at: i * 0.11 }));
        [N.C5, N.E5, N.G5, N.C6].forEach((f) => tone({ f, t: 1.2, type: 'sawtooth', v: 0.06, at: 0.46 }));
        bell(N.E6, 0.5, 0.18, 1.8);
        bell(N.C7, 0.7, 0.14, 1.8);
      }
    };
  })();

  /* ---------------- confetti (brand colors) ---------------- */
  const Confetti = (() => {
    const cv = $('#confetti');
    const g = cv.getContext('2d');
    const COLORS = ['#d16e26', '#e58a45', '#2f7fc7', '#8fc1ec', '#ffffff', '#165890'];
    let W = 0, H = 0, dpr = 1, parts = [], running = false, last = 0;
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    window.addEventListener('resize', resize);
    resize();
    function burst(x, y, count, power, angle, spread) {
      const n = reduced ? Math.round(count * 0.2) : count;
      for (let i = 0; i < n; i++) {
        const a = angle + rand(-spread / 2, spread / 2);
        const s = rand(power * 0.35, power);
        parts.push({
          x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, rot: rand(0, 6.28), vr: rand(-0.3, 0.3),
          w: rand(6, 12), h: rand(9, 16), c: COLORS[(Math.random() * COLORS.length) | 0],
          circle: Math.random() < 0.25, phase: rand(0, 6.28), vp: rand(0.1, 0.35), life: 0, ttl: rand(3, 4.6)
        });
      }
      if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
    }
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const k = dt * 60;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.life += dt;
        p.vx *= Math.pow(0.985, k);
        p.vy = p.vy * Math.pow(0.985, k) + 0.32 * k;
        p.x += p.vx * k; p.y += p.vy * k; p.rot += p.vr * k; p.phase += p.vp * k;
        g.globalAlpha = Math.max(0, Math.min(1, (p.ttl - p.life) / 0.8));
        g.save();
        g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.cos(p.phase));
        g.fillStyle = p.c;
        if (p.circle) { g.beginPath(); g.arc(0, 0, p.w / 2, 0, 6.283); g.fill(); }
        else g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        g.restore();
      }
      g.globalAlpha = 1;
      parts = parts.filter((p) => p.life < p.ttl && p.y < H + 60);
      if (parts.length) requestAnimationFrame(frame); else { running = false; g.clearRect(0, 0, W, H); }
    }
    return {
      fromEl(el, count) {
        const r = el.getBoundingClientRect();
        burst(r.left + r.width / 2, r.top + r.height / 2, count || 110, 16, -Math.PI / 2, Math.PI * 2);
      },
      cannons() {
        burst(-10, H + 10, 150, 30, -Math.PI / 2 + 0.55, 0.7);
        burst(W + 10, H + 10, 150, 30, -Math.PI / 2 - 0.55, 0.7);
      }
    };
  })();

  /* ---------------- state ---------------- */
  function loadSaved() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') return s; } catch (e) { /* ignore */ }
    return {};
  }
  const saved = loadSaved();
  const strings = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x.trim()) : []);
  const state = {
    removed: new Set(strings(saved.removed)),
    added: strings(saved.added),
    order: strings(saved.order).length ? strings(saved.order) : null,
    pos: Number.isInteger(saved.pos) ? saved.pos : 0
  };
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ removed: Array.from(state.removed), added: state.added, order: state.order, pos: state.pos })); } catch (e) { /* ignore */ }
  }
  const members = () => BASE.filter((n) => !state.removed.has(n)).concat(state.added);

  let N = 0;
  let WIDTH = 2;
  const setN = (n) => { N = n; WIDTH = String(Math.max(n, 1)).length; };
  const pad = (n) => String(n).padStart(WIDTH, '0');

  let phase = 'edit'; // edit | shuffling | live | done
  let busy = false;

  /* ---------------- elements ---------------- */
  const board = $('#board');
  const boardLabel = $('#board-label');
  const numEl = $('#board-num');
  const nameEl = $('#board-name');
  const progress = $('#progress');
  const barFill = $('#bar-fill');
  const progressText = $('#progress-text');
  const shuffleBtn = $('#shuffle');
  const nextBtn = $('#next');
  const nextLabel = $('#next-label');
  const fineprint = $('#fineprint');
  const chipsEl = $('#chips');
  const slotsEl = $('#slots');
  const addForm = $('#add-form');
  const addInput = $('#add-input');
  const live = $('#live');
  const toastEl = $('#toast');
  const confirmDlg = $('#confirm');

  /* ---------------- toast ---------------- */
  let toastTimer = 0;
  let toastFn = null;
  function hideToast() { toastEl.classList.remove('show'); toastFn = null; }
  function toast(msg, action) {
    $('#toast-msg').textContent = msg;
    const b = $('#toast-action');
    toastFn = action ? action.fn : null;
    b.hidden = !action;
    if (action) b.textContent = action.label;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, action ? 6000 : 2600);
  }
  $('#toast-action').addEventListener('click', () => { const fn = toastFn; hideToast(); if (fn) fn(); });

  /* ---------------- banner of data bars ---------------- */
  const barsEl = $('#bars');
  const BLUES = ['#2f7fc7', '#0e60a2', '#165890', '#4a98dc', '#8fc1ec', '#1d6fb4'];
  const barColor = () => {
    const r = Math.random();
    return r < 0.08 ? '#d16e26' : r < 0.14 ? '#e58a45' : BLUES[(Math.random() * BLUES.length) | 0];
  };
  (function buildBars() {
    const count = 64;
    for (let k = 0; k < count; k++) {
      const b = document.createElement('i');
      b.style.setProperty('--h', rand(20, 100).toFixed(0) + '%');
      b.style.setProperty('--c', barColor());
      b.style.setProperty('--d', rand(2.2, 4.6).toFixed(2) + 's');
      b.style.setProperty('--dl', '-' + rand(0, 4).toFixed(2) + 's');
      b.style.setProperty('--k', k);
      barsEl.appendChild(b);
    }
  })();
  function rerollBars() {
    $$('i', barsEl).forEach((b) => {
      b.style.setProperty('--h', rand(18, 100).toFixed(0) + '%');
      b.style.setProperty('--c', barColor());
    });
  }
  function waveBars() {
    if (reduced) return;
    $$('i', barsEl).forEach((b, i) => {
      b.animate([{ scale: '1 1', filter: 'brightness(1)' }, { scale: '1 1.3', filter: 'brightness(1.6)', offset: 0.4 }, { scale: '1 1', filter: 'brightness(1)' }],
        { duration: 650, delay: i * 9, easing: 'ease-in-out' });
    });
  }

  /* ---------------- board ---------------- */
  const CHECK_BIG = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 12.5 9.5 18 20 6"/></svg>';
  function setBoard(num, name, roll) {
    numEl.textContent = num == null ? '-'.repeat(WIDTH) : pad(num);
    nameEl.textContent = name;
    if (roll && !reduced) {
      numEl.animate([{ transform: 'translateY(0.22em)', opacity: 0.15, filter: 'blur(6px)' }, { transform: 'none', opacity: 1, filter: 'blur(0)' }],
        { duration: 220, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' });
      nameEl.animate([{ transform: 'translateY(0.45em)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'ease-out' });
    }
  }
  function updateProgress() {
    const served = Math.min(state.pos, N);
    barFill.style.width = (N ? (served / N) * 100 : 0) + '%';
    progressText.textContent = served + ' of ' + N + ' served';
  }
  function ping() {
    board.classList.remove('ping');
    void board.offsetWidth;
    board.classList.add('ping');
  }

  /* ---------------- phases ---------------- */
  function updateCounts() {
    const n = state.order ? state.order.length : members().length;
    $$('.n-total').forEach((e) => { e.textContent = n; });
    $('#panel-n').textContent = n;
    if (phase === 'edit') {
      shuffleBtn.disabled = n < 2;
      fineprint.textContent = n < 2 ? 'Add at least 2 people to shuffle.' : 'The order is final once you shuffle.';
    }
  }
  function applyPhase(p) {
    const wasNextHidden = nextBtn.hidden;
    phase = p;
    document.body.dataset.phase = p;
    const edit = p === 'edit', shuffling = p === 'shuffling', isLive = p === 'live', done = p === 'done';
    shuffleBtn.hidden = !(edit || shuffling);
    shuffleBtn.disabled = shuffling || (edit && members().length < 2);
    shuffleBtn.classList.toggle('working', shuffling);
    $('span', shuffleBtn).textContent = shuffling ? 'Shuffling…' : 'Shuffle';
    nextBtn.hidden = !(isLive || done);
    nextBtn.disabled = done;
    if (nextBtn.hidden === false && wasNextHidden && !reduced) {
      nextBtn.classList.remove('enter');
      void nextBtn.offsetWidth;
      nextBtn.classList.add('enter');
    }
    nextLabel.textContent = done ? 'Complete' : (state.pos >= N - 1 ? 'Finish' : 'Next');
    fineprint.hidden = !edit;
    progress.hidden = !(isLive || done);
    board.dataset.state = edit ? 'idle' : shuffling ? 'spinning' : isLive ? 'live' : 'done';
    if (edit) updateCounts();
  }

  /* ============================================================
     1. SAMPLE FRAME (before the shuffle)
     ============================================================ */
  const X_SVG = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="2" y1="2" x2="10" y2="10"/><line x1="10" y1="2" x2="2" y2="10"/></svg>';
  function makeChip(name, i, cls) {
    const li = document.createElement('li');
    li.className = 'chip' + (cls ? ' ' + cls : '');
    li.style.setProperty('--i', i);
    li.dataset.name = name;
    const label = document.createElement('span');
    label.textContent = name;
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'chip-x';
    x.setAttribute('aria-label', 'Remove ' + name);
    x.innerHTML = X_SVG;
    li.append(label, x);
    return li;
  }
  function renderChips(highlight, still) {
    chipsEl.textContent = '';
    members().forEach((n, i) => {
      const li = makeChip(n, i, n === highlight ? 'new' : '');
      if (still && n !== highlight) li.style.animation = 'none';
      chipsEl.appendChild(li);
    });
    updateCounts();
  }

  async function removePerson(name, li) {
    if (li.dataset.removing) return;
    li.dataset.removing = '1';
    const custom = state.added.includes(name);
    if (custom) state.added = state.added.filter((n) => n !== name);
    else state.removed.add(name);
    save();
    Sound.remove();
    updateCounts();
    if (!reduced) {
      li.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.6)' }], { duration: 180, easing: 'ease-in', fill: 'forwards' });
      await sleep(190);
    }
    li.remove();
    toast(name + ' removed', {
      label: 'Undo',
      fn() {
        if (phase !== 'edit') return;
        if (custom) state.added.push(name); else state.removed.delete(name);
        save();
        renderChips(name, true);
        Sound.pop();
      }
    });
  }
  chipsEl.addEventListener('click', (e) => {
    const x = e.target.closest('.chip-x');
    if (!x || phase !== 'edit') return;
    removePerson(x.closest('.chip').dataset.name, x.closest('.chip'));
  });

  addForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (phase !== 'edit') return;
    const name = addInput.value.replace(/\s+/g, ' ').trim();
    if (!name) return;
    const lower = name.toLowerCase();
    if (members().some((m) => m.toLowerCase() === lower)) {
      addInput.classList.remove('bad');
      void addInput.offsetWidth;
      addInput.classList.add('bad');
      toast(name + ' is already in the sample');
      return;
    }
    const removedBase = BASE.find((b) => b.toLowerCase() === lower && state.removed.has(b));
    const finalName = removedBase || name;
    if (removedBase) state.removed.delete(removedBase); else state.added.push(name);
    save();
    addInput.value = '';
    if (removedBase) renderChips(finalName, true);
    else chipsEl.appendChild(makeChip(finalName, 0, 'new'));
    updateCounts();
    Sound.pop();
    toast(finalName + ' added');
  });

  /* ============================================================
     2. THE LINE + THE ONE SHUFFLE
     ============================================================ */
  let slots = [];
  const CHECK_SM = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5"/></svg>';
  function buildSlots(n, names) {
    slotsEl.textContent = '';
    slots = [];
    for (let spot = 1; spot <= n; spot++) {
      const li = document.createElement('li');
      li.className = 'slot' + (names ? ' filled' : '');
      li.style.setProperty('--i', spot - 1);
      const mark = document.createElement('span');
      mark.className = 'mark';
      mark.innerHTML = CHECK_SM;
      const num = document.createElement('span');
      num.className = 'n';
      num.textContent = pad(spot);
      const who = document.createElement('span');
      who.className = 'who';
      who.textContent = names ? names[spot - 1] : '—';
      li.append(mark, num, who);
      slotsEl.appendChild(li);
      slots.push({ el: li, who });
    }
  }
  function showLineView() {
    $('#edit-view').hidden = true;
    $('#line-view').hidden = false;
    $('#panel-title').textContent = 'Randomized order';
  }
  function setStatuses() {
    slots.forEach((s, i) => {
      s.el.classList.toggle('done', i < state.pos);
      s.el.classList.toggle('current', i === state.pos);
      if (i === state.pos) s.el.setAttribute('aria-current', 'step'); else s.el.removeAttribute('aria-current');
    });
  }
  function fillSlot(spot, name) {
    const s = slots[spot - 1];
    s.who.textContent = name;
    s.el.classList.add('filled');
    if (reduced) return;
    s.el.animate([
      { transform: 'rotateX(-90deg)', opacity: 0 },
      { transform: 'rotateX(10deg)', opacity: 1, offset: 0.7 },
      { transform: 'none', opacity: 1 }
    ], { duration: 420, easing: 'ease-out' });
    s.el.animate([
      { boxShadow: '0 0 0 2px rgba(229,138,69,0.95), 0 0 26px rgba(209,110,38,0.7)' },
      { boxShadow: '0 0 0 0 rgba(209,110,38,0)' }
    ], { duration: 800, easing: 'ease-out' });
  }

  async function spin(ms, order) {
    const end = performance.now() + ms;
    while (performance.now() < end) {
      setBoard(1 + ((Math.random() * N) | 0), order[(Math.random() * N) | 0], false);
      await sleep(60);
    }
  }
  const pauseAfter = (spot) => (spot > 8 ? 85 : spot > 3 ? 240 : spot === 3 ? 620 : spot === 2 ? 950 : 0);

  async function reveal(order) {
    board.dataset.state = 'reveal';
    for (let spot = N; spot >= 1; spot--) {
      if (spot === 1 && N > 1) { // drumroll before the last spot lands
        board.dataset.state = 'spinning';
        Sound.drum(T(1300));
        const end = performance.now() + T(1300);
        while (performance.now() < end) {
          setBoard(1, order[(Math.random() * N) | 0], false);
          await sleep(70);
        }
        board.dataset.state = 'reveal';
      }
      fillSlot(spot, order[spot - 1]);
      setBoard(spot, order[spot - 1], true);
      Sound.tick(spot);
      await sleep(T(pauseAfter(spot)));
    }
  }

  async function doShuffle() {
    if (busy || phase !== 'edit') return;
    const list = members();
    if (list.length < 2) return;
    busy = true;
    hideToast();
    setN(list.length);
    const order = shuffled(list);
    state.order = order; // locked in the instant the button is pressed
    state.pos = 0;
    save();
    applyPhase('shuffling');
    Sound.riffle();
    rerollBars();

    const chips = $$('.chip', chipsEl);
    if (!reduced) {
      chips.forEach((c, i) => c.animate(
        [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-14px) scale(0.7)' }],
        { duration: 260, delay: i * 10, easing: 'ease-in', fill: 'forwards' }));
      await sleep(260 + chips.length * 10 + 40);
    }
    buildSlots(N, null);
    showLineView();
    await sleep(T(500));
    await spin(T(1600), order);
    await reveal(order);

    busy = false;
    enterLive(true);
  }

  /* ============================================================
     3. NOW SERVING + NEXT
     ============================================================ */
  function showCurrent(roll) {
    boardLabel.textContent = 'Now serving';
    setBoard(state.pos + 1, state.order[state.pos], roll);
    updateProgress();
  }

  function enterLive(animated) {
    applyPhase('live');
    setStatuses();
    showCurrent(false);
    live.textContent = 'Now serving number ' + (state.pos + 1) + ': ' + state.order[state.pos];
    if (animated) {
      ping();
      waveBars();
      Sound.ready();
      Confetti.fromEl(board, 110);
      nextBtn.focus({ preventScroll: true });
    }
  }

  function enterDone(animated) {
    applyPhase('done');
    setStatuses();
    boardLabel.textContent = 'Line complete';
    numEl.innerHTML = CHECK_BIG;
    nameEl.textContent = 'That’s everyone!';
    updateProgress();
    live.textContent = 'Line complete. Everyone has been served.';
    if (animated) {
      ping();
      waveBars();
      Sound.done();
      Confetti.cannons();
      Confetti.fromEl(board, 90);
    }
  }

  async function doNext() {
    if (busy || phase !== 'live') return;
    busy = true;
    state.pos += 1;
    save();
    setStatuses();
    if (state.pos >= state.order.length) {
      enterDone(true);
    } else {
      nextLabel.textContent = state.pos >= N - 1 ? 'Finish' : 'Next';
      showCurrent(true);
      ping();
      waveBars();
      Sound.next();
      live.textContent = 'Now serving number ' + (state.pos + 1) + ': ' + state.order[state.pos];
    }
    await sleep(T(550)); // brief guard against double-clicks skipping someone
    busy = false;
  }

  shuffleBtn.addEventListener('click', doShuffle);
  nextBtn.addEventListener('click', doNext);
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    if (confirmDlg.open) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { // works with presentation clickers too
      if (phase === 'live') { e.preventDefault(); doNext(); }
    }
  });

  /* ---------------- sound button ---------------- */
  const soundBtn = $('#sound');
  function paintSound() {
    soundBtn.setAttribute('aria-pressed', String(Sound.on));
    soundBtn.setAttribute('aria-label', Sound.on ? 'Mute sound effects' : 'Turn sound effects on');
  }
  soundBtn.addEventListener('click', () => { Sound.set(!Sound.on); paintSound(); });
  document.addEventListener('pointerdown', () => Sound.unlock(), { passive: true });
  paintSound();

  /* ---------------- reset everything ---------------- */
  // Clears the saved line, progress and roster edits, then reloads to a fresh start.
  // The sound on/off preference is kept.
  $('#reset').addEventListener('click', () => {
    hideToast();
    Sound.pop();
    if (typeof confirmDlg.showModal === 'function') confirmDlg.showModal();
    else if (window.confirm('Reset everything? This clears the line and all progress.')) resetEverything();
  });
  confirmDlg.addEventListener('close', () => {
    const choice = confirmDlg.returnValue;
    confirmDlg.returnValue = '';
    if (choice === 'reset') resetEverything();
  });
  function resetEverything() {
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    Sound.remove();
    window.location.reload();
  }

  /* ---------------- boot ---------------- */
  if (state.order) {
    setN(state.order.length);
    state.pos = Math.min(Math.max(state.pos, 0), N);
    buildSlots(N, state.order);
    showLineView();
    updateCounts();
    if (state.pos >= N) enterDone(false); else enterLive(false);
  } else {
    setN(members().length);
    setBoard(null, 'Ready when you are', false);
    applyPhase('edit');
    renderChips(null, false);
  }
})();
