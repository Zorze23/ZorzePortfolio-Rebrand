(function () {
  'use strict';
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];

  /* ---------- contact form: come back to this page after sending ---------- */
  if (/[?&]sent=1/.test(location.search)) $('#sent').hidden = false;
  if (/^http/.test(location.protocol)) $('input[name=_next]').value = location.origin + location.pathname + '?sent=1#contact';

  /* ---------- menu ---------- */
  const nav = $('#nav'), btn = $('#menuBtn');
  const toggle = open => { nav.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); btn.textContent = open ? 'Close' : 'Menu'; };
  btn.onclick = () => toggle(!nav.classList.contains('open'));
  nav.addEventListener('click', e => { if (e.target.closest('a')) toggle(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { toggle(false); btn.focus(); } });
  const links = $$('#nav a[href^="#"]'), secs = links.map(a => $(a.getAttribute('href')));
  const mark = () => {
    $('header').classList.toggle('stuck', scrollY > 8);
    let cur = -1; secs.forEach((s, i) => { if (s.getBoundingClientRect().top <= innerHeight*.4) cur = i; });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) cur = secs.length - 1;
    links.forEach((a, i) => { if (i === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  };
  addEventListener('scroll', mark, { passive: true }); mark();

  /* ---------- experience: choose a job ---------- */
  const jobs = $$('.jobs article'), narrow = matchMedia('(max-width: 760px)');
  const pick = job => jobs.forEach(a => { a.classList.toggle('on', a === job); a.querySelector('button').setAttribute('aria-expanded', String(a === job)); });
  jobs.forEach(a => { const b = a.querySelector('button'); b.onclick = () => {
    const top = b.getBoundingClientRect().top; pick(narrow.matches && a.classList.contains('on') ? null : a);
    scrollBy({ top: b.getBoundingClientRect().top - top, behavior: 'instant' }); /* keep the tapped job where it was */
  }; });
  const jobAt = hash => jobs.find(a => '#' + a.querySelector('h3').id === hash);
  const showJob = job => { pick(job); (narrow.matches ? job.querySelector('h3') : $('#experience')).scrollIntoView(); };
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'), job = a && jobAt(a.getAttribute('href')); if (job) { e.preventDefault(); showJob(job); job.querySelector('button').focus({ preventScroll: true }); } });
  if (jobAt(location.hash)) showJob(jobAt(location.hash));

  /* ---------- skills: every entry comes from the résumé ---------- */
  const USED = {
    'Python': [['dnd', 'the Monte Carlo contract forecast'], ['nutrivue', 'NutriVue’s backend']],
    'TypeScript': [['tsb', 'the Federal Pipeline Database site'], ['nutrivue', 'NutriVue']],
    'JavaScript': [['seatview', 'SeatView']],
    'Three.js': [['seatview', 'SeatView’s 3D venues']],
    'React': [['tsb', 'the Federal Pipeline Database site']],
    'C++': [['engine', 'the Minecraft-style game engine']],
    'C#': [['tsb', 'the Federal Marine site']],
    'C': [['camera', 'the 360° camera mount']],
    'SQL': [['analyst', 'extracting and analyzing safety data']],
    'Power BI': [['dashboards', 'three safety dashboards'], ['tsb', 'four query apps']],
    'Power Apps': [['analyst', 'employee feedback forms']],
    'Copilot Studio': [['dnd', 'two AI agents that draft Word documents']],
    'Gemini API': [['nutrivue', 'recognizing foods in meal photos']],
    'PostgreSQL': [['nutrivue', 'NutriVue’s database']],
    'OpenGL': [['engine', 'the Minecraft-style game engine’s graphics']],
    'WebAssembly': [['engine', 'running the engine in a browser']],
    'REST APIs': [['tsb', 'the Federal Pipeline Database site']],
    'Unit testing': [['engine', 'the Minecraft-style game engine, on Linux and Windows']],
    'SAS': [['analyst', 'extracting and analyzing safety data']]
  };
  const ALSO = $('#skillOut').textContent;
  const out = $('#skillOut'), box = $('#skills');
  for (const b of $$('#skills button')) {
    const k = b.textContent;
    b.onclick = () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      $$('#skills button').forEach(x => x.setAttribute('aria-pressed', 'false')); box.classList.toggle('on', on);
      if (!on) { out.textContent = ALSO; return; }
      b.setAttribute('aria-pressed', 'true'); out.textContent = 'I used ' + k.replace(/^Unit/, 'unit') + ' for ';
      USED[k].forEach(([id, t], i) => { if (i) out.append(' and '); const a = document.createElement('a'); a.href = '#' + id; a.textContent = t; out.append(a); });
      out.append('.');
    };
  }

  /* ---------- SeatView: recordings that play only while they are on screen ---------- */
  const film = $('#seatVid'), hold = $('#seatPlay'); let paused = matchMedia('(prefers-reduced-motion: reduce)').matches, inView = false;
  const roll = () => {
    if (inView && !paused) film.play().catch(() => {}); else film.pause();
    hold.textContent = paused ? 'Play' : 'Pause'; hold.setAttribute('aria-label', (paused ? 'Play' : 'Pause') + ' video');
  };
  const load = v => { film.poster = 'video/seatview-' + v + '.jpg'; film.src = 'video/seatview-' + v + '.mp4'; };
  hold.onclick = () => { paused = !paused; if (!film.src) load('soccer'); roll(); };
  new IntersectionObserver(es => { inView = es[es.length-1].isIntersecting; if (inView && !paused && !film.src) load('soccer'); roll(); }, { threshold: .25 }).observe(film);
  for (const b of $$('#seats button')) b.onclick = () => {
    $$('#seats button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    load(b.dataset.v); film.setAttribute('aria-label', 'Recording of SeatView: ' + b.dataset.alt); $('#seatAt').textContent = b.dataset.seat; roll();
  };

  /* ---------- Flip N Match: a three-pair memory round ---------- */
  const ART = { cat: 'card-1', dog: 'card-2', flower: 'card-3' };
  const table = $('#cards'), msg = $('#gameMsg'), again = $('#deal'); let open = [], pairs = 0, turns = 0, busy = false;
  function deal(focus) {
    const deck = Object.keys(ART).flatMap(k => [k, k]); for (let i = deck.length-1; i > 0; i--) { const r = Math.floor(Math.random()*(i+1)); [deck[i], deck[r]] = [deck[r], deck[i]]; }
    table.textContent = ''; open = []; pairs = turns = 0; busy = false; again.hidden = true; msg.textContent = 'Pick a card to start.';
    deck.forEach((k, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-label', 'Card ' + (i+1) + ', face down');
      b.innerHTML = '<span><img class="back" src="images/card-back.webp" alt=""><img class="face" src="images/' + ART[k] + '.webp" alt=""></span>'; b.onclick = () => flip(b, i); table.append(b);
    });
    if (focus) table.firstChild.focus();
  }
  function flip(b, i) {
    if (busy || b.classList.contains('up')) return;
    b.classList.add('up'); b.setAttribute('aria-label', 'Card ' + (i+1) + ', ' + b.dataset.k); open.push([b, i]); if (open.length < 2) return;
    const [p, q] = open; open = []; turns++;
    if (p[0].dataset.k === q[0].dataset.k) { pairs++; p[0].classList.add('done'); q[0].classList.add('done'); msg.textContent = pairs === 3 ? 'All matched in ' + turns + ' turns.' : 'That’s a pair!'; again.hidden = pairs < 3; return; }
    msg.textContent = 'Not a match. Try again.'; busy = true;
    setTimeout(() => { for (const [x, n] of [p, q]) { x.classList.remove('up'); x.setAttribute('aria-label', 'Card ' + (n+1) + ', face down'); } busy = false; }, 900);
  }
  again.onclick = () => deal(true); deal();

  /* ---------- page colour follows the section in the middle of the screen ---------- */
  const zones = $$('[data-bg]'), root = document.documentElement; let now = null;
  const paint = () => {
    const y = innerHeight*.55; let z = zones[0];
    for (const s of zones) if (s.getBoundingClientRect().top <= y) z = s;
    if (z === now) return; now = z;
    root.style.setProperty('--bg', z.dataset.bg); root.style.setProperty('--fg', z.dataset.fg);
  };
  addEventListener('scroll', paint, { passive: true }); addEventListener('resize', paint); paint();

  /* ---------- project pictures slide into place once ---------- */
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.remove('wait'); io.unobserve(e.target); } }), { threshold: .12 });
    $$('.shot, .boards').forEach(x => { x.classList.add('wait'); io.observe(x); });
  }
})();
