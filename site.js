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
    'Java': [['events', 'the Android event planner']],
    'SQL': [['analyst', 'safety data analysis']],
    'Power BI': [['dashboards', 'three safety dashboards'], ['tsb', 'four query apps']],
    'Power Apps': [['analyst', 'employee feedback forms']],
    'Copilot Studio': [['dnd', 'two AI agents that draft Word documents']],
    'Gemini API': [['nutrivue', 'recognizing foods in meal photos']],
    'PostgreSQL': [['nutrivue', 'NutriVue’s database']],
    'Firebase': [['events', 'accounts and live updates in the event planner']],
    'OpenGL': [['engine', 'the voxel engine’s graphics']],
    'WebAssembly': [['engine', 'running the engine in a browser']],
    'REST APIs': [['tsb', 'the Federal Pipeline Database site']],
    'Unit testing': [['engine', 'the voxel engine, on Linux and Windows']],
    'SAS': [['analyst', 'safety data analysis']]
  };
  const ALSO = 'I also work with JavaScript, Angular, Node.js, Express, ASP.NET Core, FastAPI, Pandas, NumPy, DAX, SQL Server, MySQL, MongoDB, Docker, Azure and Azure DevOps.';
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

  /* ---------- the Monte Carlo chart ----------
     Each path is a random walk with a slight upward drift. The band is the 5th to 95th percentile. */
  const cv = $('#sim'), g = cv.getContext('2d'), read = $('#readout'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const N = 220, STEPS = 150, ACTUAL = .16; // paths, time steps, share of the chart before paths split
  let paths, lo, mid, hi, min, max, w = 0, h = 0, t0 = 0, hover = null, raf = 0;
  const normal = () => Math.sqrt(-2*Math.log(1 - Math.random()))*Math.cos(2*Math.PI*Math.random());
  function run() {
    const split = Math.round(STEPS*ACTUAL), past = [100];
    for (let i = 1; i <= split; i++) past.push(past[i-1]*(1 + .0022 + normal()*.006));
    paths = Array.from({ length: N }, () => { const p = past.slice(); for (let i = split+1; i <= STEPS; i++) p.push(p[i-1]*(1 + .0022 + normal()*.0155)); return p; });
    lo = []; mid = []; hi = [];
    for (let i = 0; i <= STEPS; i++) { const c = paths.map(p => p[i]).sort((a, b) => a-b), q = f => c[Math.round(f*(N-1))]; lo.push(q(.05)); mid.push(q(.5)); hi.push(q(.95)); }
    min = Math.min(...paths.map(p => Math.min(...p))); max = Math.max(...paths.map(p => Math.max(...p)));
    max = Math.min(max, hi[STEPS]*1.16); hover = null; read.classList.remove('on');
    t0 = performance.now(); loop();
  }
  const X = i => i/STEPS*w, Y = v => h - 8 - (v-min)/(max-min)*(h-20);
  function draw(k) { // k: how far through time the chart has been revealed, 0 to 1
    g.clearRect(0, 0, w, h);
    const end = k*STEPS, n = Math.floor(end), fr = end-n;
    const at = (a, i) => i <= n ? a[i] : lerp(a[n], a[Math.min(n+1, STEPS)], fr);
    const trace = a => { g.moveTo(0, Y(a[0])); for (let i = 1; i <= n; i++) g.lineTo(X(i), Y(a[i])); if (fr) g.lineTo(X(end), Y(at(a, n+1))); };
    g.beginPath(); trace(hi); for (let i = n + (fr ? 1 : 0); i >= 0; i--) g.lineTo(X(Math.min(i, end)), Y(at(lo, i))); g.closePath(); g.fillStyle = 'rgba(34,66,208,.085)'; g.fill();
    g.lineWidth = 1; g.strokeStyle = 'rgba(20,23,28,.11)'; for (const p of paths) { g.beginPath(); trace(p); g.stroke(); }
    g.lineWidth = 2; g.strokeStyle = '#2242d0'; g.lineJoin = 'round'; g.beginPath(); trace(mid); g.stroke();
    if (hover !== null && k === 1) {
      const x = X(hover); g.lineWidth = 1; g.strokeStyle = '#14171c'; g.beginPath(); g.moveTo(x, Y(hi[hover])); g.lineTo(x, Y(lo[hover])); g.stroke();
      g.fillStyle = '#2242d0'; g.beginPath(); g.arc(x, Y(mid[hover]), 4, 0, 7); g.fill();
    }
  }
  const lerp = (a, b, t) => a + (b-a)*t;
  function loop() {
    cancelAnimationFrame(raf);
    const k = calm ? 1 : Math.min(1, (performance.now()-t0)/2600), e = k < 1 ? 1 - Math.pow(1-k, 2.2) : 1;
    draw(e); if (e < 1) raf = requestAnimationFrame(loop);
  }
  const size = () => { const d = Math.min(devicePixelRatio || 1, 2); w = cv.clientWidth; h = cv.clientHeight; cv.width = w*d; cv.height = h*d; g.setTransform(d, 0, 0, d, 0, 0); if (paths) loop(); };
  new ResizeObserver(size).observe(cv); size(); run();
  $('#again').onclick = run;
  cv.addEventListener('pointermove', e => {
    if (performance.now()-t0 < 2600 && !calm) return;
    hover = Math.max(0, Math.min(STEPS, Math.round(e.offsetX/w*STEPS))); draw(1);
    read.textContent = Math.round(lo[hover]) === Math.round(hi[hover]) ? 'Starting value ' + Math.round(mid[hover]) : '90% land between ' + Math.round(lo[hover]) + ' and ' + Math.round(hi[hover]);
    read.classList.add('on'); const rw = read.offsetWidth, x = X(hover);
    read.style.transform = `translate(${Math.max(8, Math.min(w-rw-8, x - rw/2))}px, ${Math.max(0, Y(hi[hover])-40)}px)`;
  });
  cv.addEventListener('pointerleave', () => { hover = null; read.classList.remove('on'); draw(1); });
})();
