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

  /* ---------- skills: every entry comes from the résumé ---------- */
  const USED = {
    'Python': [['dnd', 'the Monte Carlo contract forecast'], ['nutrivue', 'NutriVue’s backend']],
    'TypeScript': [['tsb', 'the Federal Pipeline Database site'], ['nutrivue', 'NutriVue']],
    'React': [['tsb', 'the Federal Pipeline Database site']],
    'C++': [['engine', 'the voxel engine']],
    'C#': [['tsb', 'the Federal Marine site']],
    'C': [['camera', 'the 360° camera mount']],
    'SQL': [['analyst', 'safety data analysis']],
    'Power BI': [['dashboards', 'three safety dashboards'], ['tsb', 'four query apps']],
    'Power Apps': [['analyst', 'employee feedback forms']],
    'Copilot Studio': [['dnd', 'two AI agents that draft Word documents']],
    'Gemini API': [['nutrivue', 'recognizing foods in meal photos']],
    'PostgreSQL': [['nutrivue', 'NutriVue’s database']],
    'OpenGL': [['engine', 'the voxel engine’s graphics']],
    'WebAssembly': [['engine', 'running the engine in a browser']],
    'REST APIs': [['tsb', 'the Federal Pipeline Database site']],
    'Unit testing': [['engine', 'the voxel engine, on Linux and Windows']],
    'SAS': [['analyst', 'safety data analysis']]
  };
  const ALSO = 'I also work with Java, JavaScript, Angular, Node.js, Express, ASP.NET Core, FastAPI, Android, Firebase, Pandas, NumPy, DAX, SQL Server, MySQL, MongoDB, Docker, Azure and Azure DevOps.';
  const out = $('#skillOut'), box = $('#skills'); out.textContent = ALSO;
  for (const k in USED) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = k; b.setAttribute('aria-pressed', 'false');
    b.onclick = () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      $$('#skills button').forEach(x => x.setAttribute('aria-pressed', 'false')); box.classList.toggle('on', on);
      if (!on) { out.textContent = ALSO; return; }
      b.setAttribute('aria-pressed', 'true'); out.textContent = 'I used ' + k.replace(/^Unit/, 'unit') + ' for ';
      USED[k].forEach(([id, t], i) => { if (i) out.append(' and '); const a = document.createElement('a'); a.href = '#' + id; a.textContent = t; out.append(a); });
      out.append('.');
    };
    box.append(b);
  }

  /* ---------- Flip N Match: a three-pair memory round ---------- */
  const ART = {
    circle: '<circle cx="50" cy="50" r="38" fill="#c43650"/>',
    triangle: '<path d="M50 10 92 86H8z" fill="#1f7a4d"/>',
    square: '<path d="M50 6 94 50 50 94 6 50z" fill="#2242d0"/>'
  };
  const table = $('#cards'), msg = $('#gameMsg'), again = $('#deal'); let open = [], pairs = 0, turns = 0, busy = false;
  function deal(focus) {
    const deck = Object.keys(ART).flatMap(k => [k, k]); for (let i = deck.length-1; i > 0; i--) { const r = Math.floor(Math.random()*(i+1)); [deck[i], deck[r]] = [deck[r], deck[i]]; }
    table.textContent = ''; open = []; pairs = turns = 0; busy = false; again.hidden = true; msg.textContent = 'Pick a card to start.';
    deck.forEach((k, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-label', 'Card ' + (i+1) + ', face down');
      b.innerHTML = '<span><i class="back"></i><i class="face"><svg viewBox="0 0 100 100" aria-hidden="true">' + ART[k] + '</svg></i></span>'; b.onclick = () => flip(b, i); table.append(b);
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
