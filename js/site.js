/* Menu, skill finder and contact form. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // after FormSubmit sends someone back here
  if (/[?&]sent=1/.test(location.search)) $('#sent').hidden = false;
  if (/^http/.test(location.protocol)) $('input[name=_next]').value = location.origin + location.pathname + '?sent=1#contact';

  // small-screen menu
  const nav = $('#nav'), btn = $('#menuBtn');
  const toggle = open => { nav.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); btn.textContent = open ? 'Close' : 'Menu'; };
  btn.onclick = () => toggle(!nav.classList.contains('open'));
  nav.addEventListener('click', e => { if (e.target.closest('a')) toggle(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { toggle(false); btn.focus(); } });

  // underline the section being read
  const links = $$('#nav a[href^="#"]'), secs = links.map(a => $(a.getAttribute('href')));
  const mark = () => { const y = innerHeight*.35; let cur = -1; secs.forEach((x, i) => { if (x.getBoundingClientRect().top <= y) cur = i; }); if (innerHeight + scrollY >= document.documentElement.scrollHeight-4) cur = secs.length-1; links.forEach((a, i) => { if (i === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); };
  addEventListener('scroll', mark, { passive: true }); mark();

  // every entry below comes straight from the résumé
  const USED = {
    'Python': [['dnd', 'the Monte Carlo contract forecast'], ['nutrivue', 'NutriVue’s backend']],
    'TypeScript': [['tsb', 'the Federal Pipeline Database site'], ['nutrivue', 'NutriVue']],
    'React': [['tsb', 'the Federal Pipeline Database site']],
    'C++': [['engine', 'the voxel engine']],
    'C#': [['tsb', 'the Federal Marine site']],
    'C': [['camera', 'the 360° camera mount']],
    'Java': [['events', 'the Android event app']],
    'SQL': [['tsb', 'safety data analysis']],
    'Power BI': [['tsb', 'three dashboards and four query apps'], ['dashboards', 'the dashboard snapshots']],
    'Power Apps': [['tsb', 'employee feedback forms']],
    'Copilot Studio': [['dnd', 'two AI agents that draft Word documents']],
    'Gemini API': [['nutrivue', 'spotting foods in meal photos']],
    'PostgreSQL': [['nutrivue', 'NutriVue’s database']],
    'Firebase': [['events', 'accounts and live updates in the event app']],
    'OpenGL': [['engine', 'drawing the voxel engine’s world']],
    'WebAssembly': [['engine', 'running the engine in a browser']],
    'REST APIs': [['tsb', 'the Federal Pipeline Database site']],
    'Unit testing and CI': [['engine', 'the voxel engine, on Linux and Windows']],
    'SAS and Excel': [['tsb', 'safety data analysis']],
    'Acceptance testing': [['tsb', 'the Power BI query apps']]
  };
  const ALSO = 'I also work with JavaScript, Angular, Node.js, Express, ASP.NET Core, FastAPI, Pandas, NumPy, DAX, SQL Server, MySQL, MongoDB, Docker, Azure and Azure DevOps.';
  const out = $('#skillOut'); out.textContent = ALSO;
  for (const k in USED) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = k; b.setAttribute('aria-pressed', 'false');
    b.onclick = () => {
      const on = b.getAttribute('aria-pressed') === 'true';
      $$('#skills button').forEach(x => x.setAttribute('aria-pressed', 'false'));
      if (on) { out.textContent = ALSO; return; }
      b.setAttribute('aria-pressed', 'true'); out.textContent = 'I used ' + k.replace(/^(Unit|Acceptance)/, x => x.toLowerCase()) + ' for ';
      USED[k].forEach(([id, t], i) => { if (i) out.append(i === USED[k].length-1 ? ' and ' : ', '); const a = document.createElement('a'); a.href = '#'+id; a.textContent = t; out.append(a); });
      out.append('.');
    };
    $('#skills').append(b);
  }
})();
