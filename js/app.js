/* Ties the page to the island: scrolling walks the path, explore mode hands over the controls. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const body = document.body, stops = $$('.stop'), names = stops.map(s => s.dataset.name);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b-a)*t, smooth = t => (t = clamp(t, 0, 1), t*t*(3-2*t));
  const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k*dt));
  const angDamp = (a, b, k, dt) => a + (((b-a+Math.PI) % (2*Math.PI) + 2*Math.PI) % (2*Math.PI) - Math.PI) * (1 - Math.exp(-k*dt));

  // ================= things that work without 3D =================
  if (/[?&]sent=1/.test(location.search)) $('#sent').hidden = false;
  if (/^http/.test(location.protocol)) $('input[name=_next]').value = location.origin + location.pathname + '?sent=1#contact';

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
    'Power BI': [['tsb', 'three dashboards and four query apps'], ['data', 'the dashboard snapshots']],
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
  const menu = $('#menu');
  stops.forEach((s, i) => { const li = document.createElement('li'), a = document.createElement('a'); a.href = '#'+s.id; a.textContent = names[i]; li.append(a); $('#menuList').append(li); });
  $('#menuBtn').onclick = () => menu.showModal(); $('#menuClose').onclick = () => menu.close();
  menu.addEventListener('click', e => { if (e.target === menu || e.target.closest('a, .js-explore')) menu.close(); });

  const flows = (sec = stops[0]) => innerWidth < 861 || sec.classList.contains('tall');
  const fit = () => stops.forEach(x => x.classList.toggle('tall', $('.panel', x).offsetHeight > innerHeight-104)); // too tall to rest on screen: scroll past instead
  const stopY = i => { const s = stops[i], p = $('.panel', s); const vh = innerHeight;
    if (i === 0) return 0;
    if (flows(s)) return s.offsetTop + parseFloat(getComputedStyle(s).paddingTop) - (innerWidth < 861 ? vh*.46 : 84);
    return s.offsetTop + (s.offsetHeight - vh)/2; };
  const goTo = (i, instant) => scrollTo({ top: stopY(i), behavior: calm || instant ? 'instant' : 'smooth' });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    const i = stops.findIndex(s => '#'+s.id === a.getAttribute('href')); if (i < 0) return;
    e.preventDefault();
    if (mode === 'explore') { teleport(i); openPlace(i); } else { goTo(i); if (a.classList.contains('skip')) { stops[i].tabIndex = -1; stops[i].focus({ preventScroll: true }); } }
    try { history.replaceState(null, '', '#'+stops[i].id); } catch (_) {}
  });
  if (matchMedia('(pointer: coarse)').matches) $$('.hint.js-3d').forEach(h => { h.textContent = h.textContent.replace('Click', 'Tap'); });
  let mode = 'tour';
  const startAt = () => { fit(); const i = stops.findIndex(s => '#'+s.id === location.hash); if (i > 0) goTo(i, true); };
  if ('scrollRestoration' in history && location.hash) history.scrollRestoration = 'manual';
  document.fonts.ready.then(startAt); addEventListener('load', startAt);

  // ================= the island =================
  const canvas = $('#world'), small = matchMedia('(max-width: 860px), (pointer: coarse)').matches;
  let R;
  try { R = new Vox.Renderer(canvas, small); } catch (err) { console.warn('3D is unavailable, showing the plain page.', err); body.classList.add('flat'); return; }
  canvas.addEventListener('webglcontextlost', () => { if (mode === 'explore') leave(); body.classList.add('flat'); dead = true; });
  let dead = false;

  const { M4, C } = Vox, { W, H, MID, G, RING, grid, at, light, places, P, rad } = World;
  R.shore(World.shore, W);
  const T = M4.trs, mul = M4.mul;
  const hex = h => { const n = parseInt(h.slice(1), 16); return [(n>>16)/255, ((n>>8)&255)/255, (n&255)/255]; };

  // ---------- chunks ----------
  const CH = 16, chunks = [], NC = W/CH;
  for (let z = 0; z < NC; z++) for (let x = 0; x < NC; x++) {
    const m = M4.ident(), ch = { x, z, m, mesh: null, c: [x*CH+8, 16, z*CH+8], r: 26, d: Math.hypot(x*CH+8-MID, z*CH+8-MID) };
    chunks.push(ch);
  }
  const buildChunk = ch => { ch.mesh = R.upload(Vox.mesh(at, light, ch.x*CH, 0, ch.z*CH, ch.x*CH+CH, H, ch.z*CH+CH, 2), ch.mesh); };
  chunks.forEach(buildChunk);
  const dirty = new Set(); let staticDirty = true;
  const touch = (x, z) => { for (const [a, b] of [[x, z], [x-1, z], [x+1, z], [x, z-1], [x, z+1]]) { const i = (a >> 4) + NC*(b >> 4); if (chunks[i]) dirty.add(chunks[i]); } };
  const setV = (x, y, z, c) => { World.set(x, y, z, c); touch(x, z); };

  // ---------- moving models ----------
  const k = {};
  { // Jorge
    const skin = C('#7a4a35', { jit: .02 }), hair = C('#1d1a20', { jit: .25 }), fleece = C('#26335c', { jit: .04 }), fleeceD = C('#1b2546', { jit: .04 }), zip = C('#c5cbd8', { jit: 0 }), pants = C('#2d3040', { jit: .05 }), shoe = C('#f5f5f0', { jit: 0 }), eye = C('#fdfdfd', { jit: 0 }), pupil = C('#17131a', { jit: 0 }), lip = C('#5d3227', { jit: 0 });
    k.head = R.model(12, 14, 12, (put, fill) => {
      fill(2, 0, 2, 9, 8, 9, skin); fill(1, 8, 1, 10, 11, 10, hair); fill(1, 4, 1, 10, 8, 4, hair); fill(1, 5, 1, 1, 8, 7, hair); fill(10, 5, 1, 10, 8, 7, hair);
      for (let x = 1; x <= 10; x++) { if (Vox.hash(x, 1, 2) > .35) put(x, 7, 10, hair); put(x, 8, 10, hair); if (Vox.hash(x, 5, 2) > .5) put(x, 12, 3+x%6, hair); if (Vox.hash(x, 8, 1) > .4) put(x, 12, 8-x%4, hair); }
      for (let i = 0; i < 12; i += 2) { put(0, 7+i%3, 2+i%8, hair); put(11, 7+i%3, 3+i%7, hair); }
      for (const y of [5, 6]) { put(4, y, 9, pupil); put(7, y, 9, pupil); } fill(4, 2, 9, 7, 2, 9, eye); put(3, 3, 9, eye); put(8, 3, 9, eye);
    });
    k.torso = R.model(8, 10, 5, (put, fill) => { fill(0, 0, 0, 7, 9, 4, fleece); fill(0, 0, 0, 7, 0, 4, fleeceD); fill(2, 9, 0, 5, 9, 4, fleeceD); fill(3, 9, 4, 4, 9, 4, skin); for (let y = 1; y < 9; y++) put(y % 2 ? 3 : 3, y, 4, zip); });
    k.arm = R.model(3, 10, 4, (put, fill) => { fill(0, 2, 0, 2, 9, 3, fleece); fill(0, 0, 0, 2, 1, 3, skin); });
    k.leg = R.model(4, 9, 5, (put, fill) => { fill(0, 2, 0, 3, 8, 3, pants); fill(0, 0, 0, 3, 1, 4, shoe); });
  }
  { // patrol ship
    const hull = C('#8f9bab', { snow: 1, jit: .02 }), dark = C('#6f7b8e', { jit: .02 }), deck = C('#5b6478', { snow: 1, jit: .02 }), red = C('#9c2f35'), white = C('#eef1f5', { snow: 1, jit: .01 }), win = C('#ffd98a', { glow: .75, jit: 0 }), black = C('#262a3a'), flag = C('#d0342f');
    k.ship = R.model(26, 20, 7, (put, fill) => {
      for (let y = 0; y < 5; y++) for (let x = 0; x < 26; x++) { const bow = Math.max(0, x - (17 + y)), hw = clamp(3 - Math.floor(bow/1.6) + (x < 1 ? -1 : 0), -1, 3); if (hw < 0) continue; for (let z = 3-hw; z <= 3+hw; z++) put(x, y, z, y < 1 ? red : y === 4 ? deck : hull); }
      for (let x = 2; x < 24; x += 2) { const hw = clamp(3 - Math.floor(Math.max(0, x-21)/1.6), 0, 3); put(x, 5, 3-hw, dark); put(x, 5, 3+hw, dark); }
      fill(6, 5, 1, 15, 8, 5, white); fill(9, 9, 1, 14, 11, 5, white); fill(14, 10, 1, 14, 10, 5, win); fill(10, 10, 1, 13, 10, 1, win); fill(10, 10, 5, 13, 10, 5, win);
      for (let x = 7; x < 14; x += 2) { put(x, 7, 1, win); put(x, 7, 5, win); }
      fill(6, 9, 2, 8, 12, 4, dark); fill(6, 12, 2, 8, 12, 4, black); fill(11, 12, 3, 11, 18, 3, dark); fill(9, 15, 3, 13, 15, 3, dark); put(11, 19, 3, win); fill(10, 17, 1, 12, 17, 5, dark);
      fill(18, 5, 2, 19, 6, 4, dark); fill(20, 6, 3, 22, 6, 3, dark); fill(0, 5, 3, 0, 9, 3, white); fill(0, 8, 1, 0, 9, 2, flag);
      fill(1, 5, 1, 4, 5, 5, deck); put(2, 5, 3, white); put(3, 5, 3, white);
    });
  }
  { const b = C('#3f86c6', { jit: .02 }), w = C('#f7f8fb', { jit: .01 }), r = C('#d0342f'), g = C('#26304f'), win = C('#ffd98a', { glow: .75, jit: 0 }), bl = C('#262a3a'), o = C('#e8833a'), y = C('#f6c445');
    k.plane = R.model(23, 9, 17, (put, fill) => { fill(7, 3, 1, 15, 5, 1, w); // body along z
      for (let z = 0; z < 17; z++) { const r0 = z < 2 ? 1 : z > 14 ? 1 : 2; for (let x = -2; x <= 2; x++) for (let yy = -2; yy <= 2; yy++) if (Math.abs(x)+Math.abs(yy) <= r0+1 && Math.max(Math.abs(x), Math.abs(yy)) <= r0) put(11+x, 4+yy, z, yy === 0 ? b : w); }
      fill(1, 4, 7, 21, 4, 10, w); fill(0, 4, 7, 1, 5, 10, r); fill(21, 4, 7, 22, 5, 10, r); fill(11, 6, 0, 11, 8, 2, r); fill(10, 5, 14, 12, 5, 14, g); fill(5, 3, 9, 6, 3, 11, bl); fill(16, 3, 9, 17, 3, 11, bl);
      for (let z = 5; z < 13; z += 2) { put(9, 5, z, win); put(13, 5, z, win); } });
    k.loco = R.model(5, 7, 8, (put, fill) => { fill(0, 1, 0, 4, 3, 7, o); fill(0, 4, 0, 4, 5, 3, o); fill(0, 6, 0, 4, 6, 4, bl); fill(1, 4, 4, 3, 4, 7, bl); put(2, 5, 6, y); fill(0, 5, 3, 4, 5, 3, win); fill(0, 5, 1, 0, 5, 2, win); fill(4, 5, 1, 4, 5, 2, win); fill(0, 0, 1, 4, 0, 2, bl); fill(0, 0, 5, 4, 0, 6, bl); put(1, 2, 7, win); put(3, 2, 7, win); });
    k.car = R.model(5, 5, 7, (put, fill) => { fill(0, 1, 0, 4, 3, 6, r); fill(1, 2, 0, 3, 3, 6, bl); fill(1, 4, 1, 3, 4, 5, y); fill(0, 0, 1, 4, 0, 2, bl); fill(0, 0, 4, 4, 0, 5, bl); });
    const s = [r, C('#f6c445', { snow: 1 }), w, C('#ef8a3c')];
    k.balloon = R.model(15, 24, 15, (put, fill) => {
      for (let yy = 0; yy < 17; yy++) { const t = yy/16, rr = yy < 7 ? 1.6 + 5.6*Math.sin(t*1.9*Math.PI/2*1.18) : 7.2*Math.sqrt(Math.max(0, 1-Math.pow((yy-8)/8.7, 2))); for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) { const d = Math.hypot(x, z); if (d <= rr) put(7+x, 7+yy, 7+z, s[Math.floor(((Math.atan2(z, x)/Math.PI+1)*4)+.01) % 4]); } }
      fill(5, 0, 5, 9, 2, 9, C('#b07d4f')); fill(6, 2, 6, 8, 2, 8, bl); for (const [x, z] of [[5,5],[9,5],[5,9],[9,9]]) fill(x, 3, z, x, 7, z, bl); put(7, 4, 7, C('#ffb347', { glow: 1, jit: 0 })); });
    k.cradle = R.model(11, 9, 5, (put, fill) => { fill(0, 0, 1, 10, 1, 3, bl); fill(0, 1, 1, 0, 6, 3, bl); fill(10, 1, 1, 10, 6, 3, bl); fill(1, 2, 2, 9, 7, 2, g); fill(2, 3, 3, 8, 6, 3, C('#bfe4f0', { glow: .3 })); fill(4, 4, 4, 6, 5, 4, bl); put(8, 6, 3, r); });
    k.phone = R.model(9, 16, 2, (put, fill) => { fill(0, 0, 0, 8, 15, 1, bl); fill(1, 2, 0, 7, 14, 0, C('#dff5e4', { glow: .5, jit: 0 })); fill(2, 4, 0, 6, 4, 0, C('#2f8f5b', { glow: .4 })); fill(2, 6, 0, 5, 6, 0, o); fill(2, 8, 0, 6, 12, 0, C('#8cc63f', { glow: .4 })); fill(3, 9, 0, 5, 11, 0, o); });
    k.goose = R.model(5, 9, 9, (put, fill) => { const br = C('#8b7355'), ch = C('#d9cdb8'); fill(1, 1, 1, 3, 3, 6, br); fill(1, 1, 6, 3, 2, 6, ch); put(2, 3, 0, bl); fill(0, 2, 2, 0, 3, 5, br); fill(4, 2, 2, 4, 3, 5, br); fill(2, 4, 6, 2, 7, 6, bl); fill(2, 7, 6, 2, 7, 7, bl); put(2, 6, 6, w); put(2, 7, 8, bl); put(1, 0, 3, bl); put(3, 0, 3, bl); });
    k.chair = R.model(9, 11, 9, (put, fill) => { fill(2, 4, 1, 6, 4, 6, g); fill(2, 5, 1, 6, 9, 1, g); fill(1, 10, 0, 1, 10, 1, bl); fill(7, 10, 0, 7, 10, 1, bl); for (let a = 0; a < 24; a++) { const q = a*Math.PI/12; for (const x of [0, 8]) put(x, Math.round(3+3*Math.sin(q)), Math.round(3+3*Math.cos(q)), bl); } fill(1, 6, 2, 1, 6, 6, C('#a9b1bd')); fill(7, 6, 2, 7, 6, 6, C('#a9b1bd')); fill(2, 0, 7, 2, 3, 7, bl); fill(6, 0, 7, 6, 3, 7, bl); fill(2, 1, 8, 6, 1, 8, C('#a9b1bd')); put(7, 7, 6, r); });
  }
  let models = [];
  const draw = (mesh, m, px, py, pz) => models.push({ mesh, m: mul(m, T(-px, -py, -pz)) });
  const solid = (m, x, y, z, sx, sy, sz, c, g) => R.box('solid', m, x, y, z, sx, sy, sz, c, g);
  const ID = M4.ident();

  // ---------- the live-assembled chunk for the engine stop ----------
  const cubeBits = [];
  { const n = 5, cols = { g: hex('#8fb34f'), d: hex('#8a5f42'), s: hex('#8d8a9b'), l: hex('#e2583a'), t: hex('#6b4a35'), w: hex('#5ab6d6') };
    const top = (x, z) => 3 + Math.floor(World.noise(x*.35+3, z*.35+8, 44)*3.4);
    for (let x = -n; x <= n; x++) for (let z = -n; z <= n; z++) { const t = top(x, z), low = Math.floor(Math.max(0, Math.hypot(x, z)-3.4)*.9); for (let y = low; y <= Math.max(t, 4); y++) { const edge = Math.abs(x) === n || Math.abs(z) === n || y >= t || y === low; if (!edge) continue; cubeBits.push({ x, y, z, c: y > t ? cols.w : y === t ? cols.g : y > t-2 ? cols.d : cols.s }); } }
    for (let y = 0; y < 4; y++) cubeBits.push({ x: 1, y: top(1, 0)+1+y, z: 0, c: cols.t });
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) for (let y = 0; y < 4; y++) if (Math.hypot(x, y-1.4, z) < 2.4) cubeBits.push({ x: 1+x, y: top(1, 0)+4+y, z, c: cols.l });
    for (const b of cubeBits) { const h = Vox.hash(b.x+9, b.y, b.z+9), a = h*40; b.d = (b.y*.06 + h*.25); b.o = [Math.cos(a)*(9+h*7), 3+Vox.hash(b.x, b.y+50, b.z)*13, Math.sin(a)*(9+h*7)]; b.v = .93+Vox.hash(b.x, b.y, b.z)*.14; }
  }

  // ---------- state ----------
  let night = 0, nightT = 0, snow = 0, snowT = 0, time = 0, s = 0, vs = 0, tourAct = 0;
  const me = { x: 0, y: G, z: 0, yaw: 0, vy: 0, speed: 0, phase: 0, ground: true, path: null, wave: 0 };
  const cam = { yaw: rad(84), pitch: rad(24), dist: 110, tx: MID, ty: 10, tz: MID+30, sx: 0, sy: 0 };
  const orbit = { yaw: 0, pitch: 0, zoom: 1, idle: 9 };
  const act = places.map(() => 0);           // seconds since each landmark was triggered, counts down
  const seen = new Set(); let near = -1, openI = -1, tool = 'walk', exploredAll = false;
  const debris = [], regrow = [], puffs = [], confetti = [];
  const barH = Array.from({ length: 12 }, (_, i) => ({ h: 0, t: 2+Vox.hash(i, 3, 3)*9 }));
  let balloon = 1, build = 0, buildT = 1, camYaw = 0, camPitch = 0, camSpin = 0;

  const VIEW = { // camera for each stop: yaw offset (deg), pitch, distance, height, share of target on the landmark
    home: [-7, 19, 92, 9, .75], dnd: [-24, 25, 66, 8, .62], tsb: [20, 28, 60, 8, .6], engine: [-14, 22, 58, 11, .7], nutrivue: [16, 33, 54, 7, .75], data: [-12, 20, 64, 11, .7],
    camera: [18, 24, 48, 9, .72], events: [-14, 22, 58, 10, .7], street: [14, 24, 58, 8, .74], campus: [-14, 21, 66, 12, .75], contact: [16, 18, 74, 14, .6]
  };
  const views = places.map(p => { const v = VIEW[p.key]; return { yaw: rad(p.a + v[0]), pitch: rad(v[1]), dist: v[2], ty: G+v[3], mix: v[4] }; });
  const ringPos = a => [MID + Math.cos(a)*RING, MID + Math.sin(a)*RING];

  let centers = [];
  const measure = () => { if (mode === 'explore') return; fit(); centers = stops.map((_, i) => stopY(i)); };
  const scrollStop = () => { // scroll position as a fractional stop, resting around each one
    const y = scrollY; let i = 0; while (i < centers.length-2 && y > centers[i+1]) i++;
    const f = clamp((y-centers[i])/Math.max(1, centers[i+1]-centers[i]), 0, 1);
    return i + smooth((f-.24)/.52);
  };

  // ---------- breaking and building ----------
  function ray(px, py) {
    const inv = R.invert(R.vp), x = px/innerWidth*2-1, y = 1-py/innerHeight*2;
    const a = M4.apply(inv, x, y, -1), b = M4.apply(inv, x, y, 1); const d = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], l = Math.hypot(...d);
    return { o: a, d: d.map(v => v/l) };
  }
  function hit(r) {
    let [x, y, z] = r.o.map(Math.floor); const st = r.d.map(v => v > 0 ? 1 : -1), dt = r.d.map(v => Math.abs(1/v));
    const t = r.o.map((o, i) => (r.d[i] > 0 ? Math.floor(o)+1-o : o-Math.floor(o))*dt[i]); let n = [0, 1, 0];
    for (let i = 0; i < 900; i++) {
      if (at(x, y, z)) return { x, y, z, n, t: Math.min(...t) };
      if (y < 3 && r.d[1] < 0) return { water: true, x, y, z };
      const a = t[0] < t[1] ? (t[0] < t[2] ? 0 : 2) : (t[1] < t[2] ? 1 : 2); t[a] += dt[a]; n = [0, 0, 0]; n[a] = -st[a]; if (a === 0) x += st[0]; else if (a === 1) y += st[1]; else z += st[2];
    }
    return null;
  }
  const colOf = id => { const p = Vox.PAL[id]; return [p.r/255, p.g/255, p.b/255]; };
  function blast(h, rr) {
    const R0 = Math.ceil(rr); let n = 0;
    for (let y = -R0; y <= R0; y++) for (let z = -R0; z <= R0; z++) for (let x = -R0; x <= R0; x++) {
      if (Math.hypot(x, y, z) > rr) continue; const X = h.x+x, Y = h.y+y, Z = h.z+z, id = at(X, Y, Z); if (!id || Y < 3) continue;
      setV(X, Y, Z, 0); regrow.push({ x: X, y: Y, z: Z, id, t: time + 4.5 + Math.random()*1.6 + (Y-h.y)*.12 });
      if (debris.length < 380) debris.push({ p: [X+.5, Y+.5, Z+.5], v: [h.n[0]*5 + x*2.4 + (Math.random()-.5)*5, 7 + Math.random()*7 + h.n[1]*3, h.n[2]*5 + z*2.4 + (Math.random()-.5)*5], r: [Math.random()*6, Math.random()*6], w: [(Math.random()-.5)*12, (Math.random()-.5)*12], c: colOf(id), l: 2.2+Math.random(), s: .8 });
      n++;
    }
    return n;
  }
  const burst = (x, y, z, n = 90) => { const cs = ['#e23b36', '#f6c445', '#6fd6ff', '#8af0a0', '#ff7fb0', '#ffffff'].map(hex); for (let i = 0; i < n && confetti.length < 700; i++) { const a = Math.random()*6.28, u = Math.random()*9; confetti.push({ p: [x, y, z], v: [Math.cos(a)*u, 9+Math.random()*13, Math.sin(a)*u], c: cs[i % cs.length], l: 3+Math.random()*1.5, r: Math.random()*6 }); } };
  const say = (t, sec = 2.4) => { bub.t = sec; $('#bubble').textContent = t; };
  const bub = { t: 0, at: null };

  function trigger(i) { // something happens at every landmark
    const p = places[i], key = p.key; act[i] = 4;
    if (key === 'home') { me.wave = 2.5; bub.at = null; say('Hi there!'); }
    if (key === 'engine') { buildT = 0; setTimeout(() => { buildT = 1; }, 1300); }
    if (key === 'data') { barH.forEach(b => { b.t = 1.5+Math.random()*10; }); balloon = 1.01; act[i] = 5; }
    if (key === 'camera') camSpin += Math.PI*4;
    if (key === 'events') burst(p.x, G+12, p.z, 160);
    if (key === 'campus') burst(p.x, G+20, p.z, 60);
    if (key === 'dnd') { bub.at = [p.x, G+16, p.z]; say('Hooonk'); }
  }
  function clickAt(px, py) {
    const r = ray(px, py);
    for (const g of geese) { const d = distToRay(r, g.x, g.y+1, g.z); if (d < 1.6) { g.hop = 1; bub.at = [g.x, g.y+4, g.z]; say('Honk.'); return; } }
    const h = hit(r); // big moving things first
    const big = [[P.dnd.x, G+4, P.dnd.z, 9, 1], [...bal(), 7, 5], [P.engine.x, G+11, P.engine.z, 7, 3]];
    for (const [x, y, z, rr, i] of big) if (distToRay(r, x, y, z) < rr*.8 && (!h || h.water || Math.hypot(x-r.o[0], y-r.o[1], z-r.o[2]) < Math.hypot(h.x-r.o[0], h.y-r.o[1], h.z-r.o[2])+4)) { trigger(i); return; }
    if (Math.hypot(...[me.x, me.y+2, me.z].map((v, i) => v-r.o[i])) && distToRay(r, me.x, me.y+2.3, me.z) < 1.8) { me.wave = 2.2; if (me.ground) me.vy = 11; bub.at = null; say(['Hey!', 'Careful, I’m made of cubes.', 'Hire me?'][hey++ % 3]); return; }
    if (!h) return; if (h.water) { splash(r); return; }
    const i = places.findIndex(p => Math.hypot(p.x-h.x, p.z-h.z) < p.rad+1);
    blast(h, 2.3); if (i > 0 && h.y >= G) trigger(i);
  }
  let hey = 0;
  const distToRay = (r, x, y, z) => { const v = [x-r.o[0], y-r.o[1], z-r.o[2]], t = Math.max(0, v[0]*r.d[0]+v[1]*r.d[1]+v[2]*r.d[2]); return Math.hypot(v[0]-r.d[0]*t, v[1]-r.d[1]*t, v[2]-r.d[2]*t); };
  function splash(r) { const t = (3.4-r.o[1])/r.d[1], x = r.o[0]+r.d[0]*t, z = r.o[2]+r.d[2]*t; for (let i = 0; i < 16; i++) debris.push({ p: [x, 3.5, z], v: [(Math.random()-.5)*7, 5+Math.random()*6, (Math.random()-.5)*7], r: [0, 0], w: [3, 3], c: [.8, .95, 1], l: 1, s: .4, wet: true }); }

  // ---------- walking ----------
  const PR = .55;
  function stand(x, z, yref) { const X = Math.floor(x), Z = Math.floor(z); for (let y = Math.floor(yref)+1; y >= 4; y--) if (at(X, y-1, Z)) { for (let k2 = 0; k2 < 4; k2++) if (at(X, y+k2, Z)) return 99; return y; } return -1; }
  function floorAt(x, z, y) { let m = -1; for (const a of [-PR, PR]) for (const b of [-PR, PR]) { const v = stand(x+a, z+b, y+.05); if (v < 0) return -1; if (v > m) m = v; } return m; }
  function tryMove(dx, dz) {
    let ok = false;
    for (const [ax, az] of [[dx, 0], [0, dz]]) { if (!ax && !az) continue; const f = floorAt(me.x+ax, me.z+az, me.y); if (f < 0 || f > me.y+1.05) continue; me.x += ax; me.z += az; ok = true; }
    return ok;
  }
  function findPath(tx, tz) {
    const sx = Math.floor(me.x), sz = Math.floor(me.z), key = (x, z) => x+W*z, goal = [Math.floor(tx), Math.floor(tz)];
    const ys = new Map([[key(sx, sz), Math.round(me.y)]]), from = new Map(), g = new Map([[key(sx, sz), 0]]), open = [[0, sx, sz]]; let best = [1e9, sx, sz], it = 0;
    while (open.length && it++ < 9000) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [, x, z] = open.splice(bi, 1)[0], kk = key(x, z), hh = Math.hypot(x-goal[0], z-goal[1]); if (hh < best[0]) best = [hh, x, z]; if (hh < 1) break;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const X = x+a, Z = z+b, n = key(X, Z), y = ys.get(kk), f = floorAt(X+.5, Z+.5, y); if (f < 0 || f > y+1) continue; const c = g.get(kk)+Math.hypot(a, b); if (c >= (g.get(n) ?? 1e9)) continue; g.set(n, c); ys.set(n, f); from.set(n, kk); open.push([c+Math.hypot(X-goal[0], Z-goal[1])*1.15, X, Z]); }
    }
    const path = []; let q = key(best[1], best[2]); while (from.has(q)) { path.unshift([q % W + .5, Math.floor(q/W) + .5]); q = from.get(q); }
    return path;
  }
  const keys = new Set();

  // ---------- geese ----------
  const geese = [[75, .3], [32, .2], [-32, .5], [-90, .1], [-150, .6], [118, .4]].map(([a, o], i) => ({ a: rad(a), r: 63.5, x: 0, y: 4, z: 0, o: o*9+i*2, yaw: 0, hop: 0 }));
  const bal = () => { const [x, z] = World.toWorld(P.data, 7, 2); return [x+.5, G+12 + (balloon-1)*16, z+.5]; };

  // ---------- explore mode ----------
  const hud = $('#hud'), hudText = $('#hudText'), prompt = $('#prompt'), closeBtn = $('#closePanel');
  const labels = places.map((p, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = names[i]; b.hidden = true; b.onclick = () => { walkTo(i); }; $('#labels').append(b); return b; });
  let walkGoal = -1, lastScroll = 0;
  function doorOf(i) { const a = rad(places[i].a); return ringPos(a); }
  function walkTo(i) { const [x, z] = doorOf(i); me.path = findPath(x, z); walkGoal = i; }
  function explore() {
    if (mode === 'explore') return; lastScroll = scrollY; mode = 'explore'; body.classList.add('exploring'); hud.hidden = false; orbit.yaw = orbit.pitch = 0; orbit.zoom = 1; me.y = G; me.vy = 0; me.path = null; setTool('walk');
    hudText.textContent = matchMedia('(pointer: coarse)').matches ? 'Tap the ground to walk. Drag to look around.' : 'Click to walk, or use W A S D and Space. Drag to look around.'; hintT = 9; canvas.tabIndex = 0; canvas.focus({ preventScroll: true });
  }
  function leave() {
    if (mode !== 'explore') return; closePlace(); mode = 'tour'; body.classList.remove('exploring'); hud.hidden = prompt.hidden = true; labels.forEach(l => { l.hidden = true; }); canvas.removeAttribute('tabindex');
    const a = Math.atan2(me.z-MID, me.x-MID); let b = 0, bd = 9; places.forEach((p, i) => { const d = Math.abs(Math.atan2(Math.sin(a-rad(p.a)), Math.cos(a-rad(p.a)))); if (d < bd) { bd = d; b = i; } });
    measure(); goTo(b, true); s = b; vs = 0;
  }
  function teleport(i) { [me.x, me.z] = doorOf(i); me.y = G; me.path = null; }
  function openPlace(i) { closePlace(); openI = i; stops[i].classList.add('open'); closeBtn.hidden = false; prompt.hidden = true; const pn = $('.panel', stops[i]); pn.scrollTop = 0; trigger(i); closeBtn.focus({ preventScroll: true }); visit(i); }
  function closePlace() { if (openI < 0) return; stops[openI].classList.remove('open'); openI = -1; closeBtn.hidden = true; if (mode === 'explore') canvas.focus({ preventScroll: true }); }
  function visit(i) { if (seen.has(i)) return; seen.add(i); labels[i].classList.add('seen'); if (exploredAll) return; if (seen.size === places.length) { exploredAll = true; hudText.textContent = 'You found all ' + places.length + ' places. Thanks for walking the whole island!'; hintT = 12; for (let j = 0; j < 5; j++) setTimeout(() => burst(me.x+(Math.random()-.5)*16, me.y+3, me.z+(Math.random()-.5)*16, 120), j*450); } else { hudText.textContent = seen.size + ' of ' + places.length + ' places found'; hintT = 4; } }
  let hintT = 0;
  $$('.js-explore').forEach(b => b.addEventListener('click', explore)); $('#leave').onclick = leave; closeBtn.onclick = closePlace; prompt.onclick = () => openPlace(near);

  const swatch = ['#e23b36', '#f6c445', '#8fb34f', '#3f86c6', '#f4f1ea'], swIds = swatch.map(h => C(h, { snow: 1, jit: .02 })); let sw = 0;
  swatch.forEach((h, i) => { const b = document.createElement('button'); b.type = 'button'; b.style.setProperty('--c', h); b.setAttribute('aria-label', ['Red', 'Yellow', 'Green', 'Blue', 'White'][i]); b.setAttribute('aria-pressed', String(!i)); b.onclick = () => { sw = i; $$('#swatches button').forEach((x, j) => x.setAttribute('aria-pressed', String(j === i))); }; $('#swatches').append(b); });
  function setTool(t) { tool = t; $$('.tools [data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === t))); $('#swatches').hidden = t !== 'build'; }
  $$('.tools [data-tool]').forEach(b => { b.onclick = () => { setTool(b.dataset.tool); hudText.textContent = { walk: 'Click the ground to walk there', break: 'Click a block to smash it. It grows back.', build: 'Click any surface to place a block' }[tool]; hintT = 4; }; });
  const flip = (cls, fn) => $$(cls).forEach(b => b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; $$(cls).forEach(x => x.setAttribute('aria-pressed', String(on))); fn(on); }));
  flip('.js-night', on => { nightT = on ? 1 : 0; body.classList.toggle('night', on); }); flip('.js-snow', on => { snowT = on ? 1 : 0; });

  addEventListener('keydown', e => {
    if (mode !== 'explore' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') { if (openI >= 0) closePlace(); else leave(); return; }
    if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const kk = e.key.toLowerCase(), onBtn = e.target.tagName === 'BUTTON' || e.target.tagName === 'A';
    if (/^(w|a|s|d|arrow(up|down|left|right))$/.test(kk) && openI < 0) { keys.add(kk); me.path = null; e.preventDefault(); }
    else if (kk === ' ' && !onBtn) { if (me.ground) me.vy = 13; e.preventDefault(); }
    else if ((kk === 'e' || (kk === 'enter' && !onBtn)) && near >= 0 && openI < 0) { e.preventDefault(); openPlace(near); }
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());

  let down = null, mx = 0, my = 0;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, m: 0 }; if (mode === 'explore') canvas.setPointerCapture(e.pointerId); });
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { mx = e.clientX/innerWidth*2-1; my = e.clientY/innerHeight*2-1; }
    if (!down) return; const dx = e.clientX-down.x, dy = e.clientY-down.y; down.m += Math.abs(dx)+Math.abs(dy); down.x = e.clientX; down.y = e.clientY;
    if (mode === 'explore' && down.m > 6) { orbit.yaw += dx*.006; orbit.pitch = clamp(orbit.pitch + dy*.004, -.38, .55); orbit.idle = 0; }
  });
  canvas.addEventListener('pointercancel', () => { down = null; });
  addEventListener('pointerup', e => {
    if (!down) return; const click = down.m < 8 && e.target === canvas; down = null; if (!click) return;
    if (mode === 'tour' || tool === 'break') { clickAt(e.clientX, e.clientY); return; }
    const h = hit(ray(e.clientX, e.clientY)); if (!h) return;
    if (tool === 'build') { if (h.water) return; const x = h.x+h.n[0], y = h.y+h.n[1], z = h.z+h.n[2]; if (x < 1 || z < 1 || x > W-2 || z > W-2 || y > H-2 || (Math.abs(x+.5-me.x) < 1.1 && Math.abs(z+.5-me.z) < 1.1 && y >= me.y-1 && y < me.y+5)) return; setV(x, y, z, swIds[sw]); return; }
    if (h.water) { splash(ray(e.clientX, e.clientY)); return; }
    const i = places.findIndex(p => Math.hypot(p.x-h.x, p.z-h.z) < p.rad); if (i >= 0 && h.y > G) { walkTo(i); return; }
    me.path = findPath(h.x+.5, h.z+.5); walkGoal = -1; mark = { x: h.x+.5, y: h.y+1, z: h.z+.5, t: 1 };
  });
  let mark = null;
  canvas.addEventListener('wheel', e => { if (mode !== 'explore') return; e.preventDefault(); orbit.zoom = clamp(orbit.zoom*Math.exp(e.deltaY*.001), .55, 2.2); }, { passive: false });

  // ---------- map ----------
  { const cv = $('#map canvas'), g = cv.getContext('2d'), im = g.createImageData(W, W);
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) { const y = World.ground(x, z), o = (x+W*z)*4; if (y < 4) continue; const p = Vox.PAL[at(x, y-1, z)], sh = .82 + Math.min(y, 40)*.008 + (World.ground(x-1, z) < y ? .1 : 0); im.data[o] = p.r*sh; im.data[o+1] = p.g*sh; im.data[o+2] = p.b*sh; im.data[o+3] = 255; }
    g.putImageData(im, 0, 0);
    places.forEach((p, i) => { const a = document.createElement('a'); a.href = '#'+p.key; a.setAttribute('aria-label', names[i]); const q = rad(p.a); a.style.left = (MID+Math.cos(q)*RING)/W*100+'%'; a.style.top = (MID+Math.sin(q)*RING)/W*100+'%'; const tip = $('#mapTip'); a.onmouseenter = a.onfocus = () => { tip.textContent = names[i]; tip.classList.add('on'); }; a.onmouseleave = a.onblur = () => tip.classList.remove('on'); $('#map').insertBefore(a, $('#youAreHere')); }); }
  const dots = $$('#map a'), here = $('#youAreHere');

  // ---------- drawing the moving things ----------
  function person(dt) {
    const run = clamp(me.speed/9, 0, 1), sw2 = Math.sin(me.phase)*run*.95, bob = Math.abs(Math.cos(me.phase))*run*.22 + (run < .1 && !calm ? Math.sin(time*2)*.04 : 0), sc = .185;
    const b = T(me.x, me.y + bob, me.z, me.yaw, run*.08, 0, sc);
    draw(k.leg, mul(b, T(-2, 9, 0, 0, sw2)), 2, 9, 2); draw(k.leg, mul(b, T(2, 9, 0, 0, -sw2)), 2, 9, 2);
    draw(k.torso, mul(b, T(0, 9, 0)), 4, 0, 2.5);
    const w = me.wave > 0 ? smooth(Math.min(me.wave*3, 1)) : 0;
    draw(k.arm, mul(b, T(-5.6, 18, 0, 0, sw2*.9, -.06)), 1.5, 9, 2);
    draw(k.arm, mul(b, T(5.6, 18, 0, 0, -sw2*.9*(1-w), .06 + w*(2.7 + Math.sin(time*11)*.3))), 1.5, 9, 2);
    draw(k.head, mul(b, T(0, 19, 0, me.look || 0, run < .1 && !calm ? Math.sin(time*1.1)*.05 : 0)), 6, 0, 6);
  }
  const people = Array.from({ length: 16 }, (_, i) => ({ x: -8+(i%8)*2.2+(i>7?.9:0)+Vox.hash(i,1,1)*.7, z: 3.2+Math.floor(i/8)*2.4+Vox.hash(i,2,1)*.6, c: ['#e23b36', '#f6c445', '#3f86c6', '#f4f1ea', '#7a5bb5', '#3f7a55'].map(hex)[i%6], sk: ['#7a4a35', '#c98f6b', '#efc3a0', '#a06a48'].map(hex)[(i*7)%4], h: Vox.hash(i, 3, 1) }));
  const local = (p, y = 0) => T(p.x+.5, G+y, p.z+.5, p.yaw);
  const clouds = Array.from({ length: 11 }, (_, i) => ({ a: i*.571+Vox.hash(i,9,9)*.3, r: 150+Vox.hash(i,8,1)*70, y: 26+Vox.hash(i,7,3)*24, s: 5+Vox.hash(i,6,2)*5 }));
  const flakes = Array.from({ length: 700 }, (_, i) => [Vox.hash(i,1,0), Vox.hash(i,2,0), Vox.hash(i,3,0), Vox.hash(i,4,0)]);
  const lit = [1, .85, .4];

  function scenery(dt, at0) {
    const t = calm ? 0 : time, on = i => Math.abs(at0-i) < 1.6;
    // ship
    const p = P.dnd, roll = act[1] > 0 ? Math.sin(time*7)*.05*Math.min(1, act[1]) : 0, ax = rad(45);
    draw(k.ship, T(p.x+.5 + Math.cos(ax)*.4, 2.35+Math.sin(t*1.1)*.16, p.z+.5, -ax + Math.PI/2, Math.sin(t*.8)*.012+roll, Math.sin(t*.9)*.012, .95), 13, 0, 3.5);
    if (!calm && Math.random() < dt*(act[1] > 0 ? 22 : 2.2)) puffs.push({ p: [p.x+Math.sin(ax)*-5.5+.5, G+10, p.z+Math.cos(ax)*5.5+.5], l: 3, s: .5+Math.random()*.5 });
    // train on its loop, plane overhead
    const q = P.tsb, tm = local(q);
    for (let i = 0; i < 4; i++) { const a = -t*(act[2] > 0 ? 1.5 : .5) + i*.62, x = 9.2*Math.cos(a), z = 9.2*Math.sin(a)-1; draw(i ? k.car : k.loco, mul(tm, T(x, 0, z, -a+Math.PI, 0, 0, .66)), 2.5, 0, 3.5); }
    { const a = -t*.16+1, rr = 34; draw(k.plane, T(MID+Math.cos(a)*(RING+rr*.2), 45+Math.sin(t*.4)*1.5, MID+Math.sin(a)*(RING+rr*.2), -a+Math.PI, 0, -.22, .62), 11.5, 4, 8.5); }
    // chunk that builds itself
    build = damp(build, buildT * (on(3) || mode === 'explore' || calm ? 1 : 0), calm ? 99 : 1.5, dt);
    { const e = P.engine, m = mul(local(e, 5.2 + Math.sin(t*.8)*.35), T(0, 0, 0, t*.16)); if (build > .004) for (const b of cubeBits) { const f = smooth((build*1.35 - b.d)/.45), g = 1-f; solid(m, b.x+b.o[0]*g, b.y+b.o[1]*g, b.z+b.o[2]*g, .25+.75*f, .25+.75*f, .25+.75*f, [b.c[0]*b.v, b.c[1]*b.v, b.c[2]*b.v]); }
      for (const [x, z] of [[-5.5,-5.5],[5.5,-5.5],[-5.5,5.5],[5.5,5.5]]) R.box('fx', m, x, 3.5, z, .16, 10, .16, [.45,.85,1], .75); for (const y of [-1.5, 8.5]) { for (const w of [-5.5, 5.5]) { R.box('fx', m, 0, y, w, 11, .16, .16, [.45,.85,1], .75); R.box('fx', m, w, y, 0, .16, .16, 11, [.45,.85,1], .75); } } }
    // phone scanning the plate
    { const m = local(P.nutrivue), sp = act[4] > 0 ? 3 : 1, u = calm ? .5 : (Math.sin(time*1.1*sp)*.5+.5); draw(k.phone, mul(m, T(6.5, 13.5 + Math.sin(t)*.3, 3, Math.PI-.35, -.38, 0, .72)), 4.5, 8, 1); const x = -8+u*14.5; R.box('fx', m, x, 5.5, 1, .22, 11, 14.5, [.35,1,.55], act[4] > 0 ? .5 : .3); R.box('fx', m, x, .3, 1, .5, .3, 14.8, [.6,1,.7], .9); }
    // bars and balloon
    { const m = local(P.data), cols = ['#4f8fb8', '#c43650', '#d98a34'].map(hex); barH.forEach((b, i) => { b.h = damp(b.h, (on(5) || mode === 'explore' ? b.t : .4), 3.2, dt); const x = -8.6 + (i%4)*3.4, z = 3.6 - Math.floor(i/4)*3; solid(m, x, b.h/2, z, 2, b.h, 1.9, cols[Math.floor(i/4)], night*.25); });
      if (act[5] > 0) balloon = Math.min(1.75, balloon + dt*.5); else balloon = damp(balloon, 1, 1.4, dt); const [x, y, z] = bal(), sw3 = Math.sin(t*.7)*.04; draw(k.balloon, T(x+Math.sin(t*.5)*.4, y+Math.sin(t*.9)*.5, z, 0, sw3, sw3, .56*balloon), 7.5, 10, 7.5); solid(ID, x, (G+y-5.4*balloon)/2, z, .12, y-5.4*balloon-G, .12, [.3,.25,.25]); }
    // camera mount follows the walker
    { const c0 = P.camera, X = c0.x+.5, Z = c0.z+.5; camSpin = Math.max(0, camSpin - dt*7); const want = Math.atan2(me.x-X, me.z-Z), d = Math.hypot(me.x-X, me.z-Z); camYaw = angDamp(camYaw, want, 3, dt); camPitch = damp(camPitch, clamp((G+13-me.y-3)/d*.5, -.3, .5), 3, dt); draw(k.cradle, T(X, G+12, Z, camYaw+camSpin, camPitch, 0, .62), 5.5, 0, 2.5); if (camSpin > .1 && Math.floor(time*9)%3 === 0) R.box('fx', T(X, G+14, Z, camYaw+camSpin), 0, 0, 1.6, 4, 3, .3, [1,1,1], .9); const [cx, cz] = World.toWorld(c0, 5, 9); draw(k.chair, T(cx+.5, G, cz+.5, c0.yaw+2.6, 0, 0, .4), 4.5, 0, 4.5); }
    // crowd and stage lights
    { const m = local(P.events), live = on(7) || mode === 'explore'; for (const h of people) { const j = calm || !live ? 0 : Math.abs(Math.sin(time*(act[7] > 0 ? 9 : 5)+h.h*6))*(act[7] > 0 ? 1.4 : .6); solid(m, h.x, .7+j, h.z, .9, 1.4, .6, [.17,.19,.28]); solid(m, h.x, 2.1+j, h.z, 1.1, 1.5, .7, h.c); solid(m, h.x, 3.4+j, h.z, .95, 1, .9, h.sk); solid(m, h.x, 3.95+j, h.z+.05, 1.05, .4, 1.05, [.16,.12,.12]); if (act[7] > 0) solid(m, h.x-.75, 3.2+j, h.z, .28, 1.4, .3, h.sk); }
      [[1,.5,.7], [.45,.85,1], [1,.85,.5]].forEach((c, i) => { const a = Math.sin(t*1.3+i*2.1)*.5; R.box('fx', mul(m, T((i-1)*7, 13, -5, 0, .5, a)), 0, -6, 0, 1.6, 12, 1.6, c, .13+night*.17); }); }
    if (act[8] > 0) { const m = local(P.street); for (let i = 0; i < 5; i++) { const u = Math.max(0, Math.sin((4-act[8])*3+i*.5)); solid(mul(m, T(-7.5+i*4, 12+u*5, -2, time*2+i)), 0, 0, 0, 1.6, 1.6, 1.6, hex(['#7a5bb5', '#8af0a0', '#c99a62', '#d0342f', '#f6c445'][i])); } }
    // lighthouse beam
    { const c1 = P.contact, [x, z] = World.toWorld(c1, -3, -3), a = t*.7 + (act[10] > 0 ? time*3 : 0); if (night > .02) for (const o of [0, Math.PI]) for (let i = 0; i < 5; i++) R.box('fx', T(x+.5, G+22.5, z+.5, a+o), 0, 0, 3+5*(i+.5)*(1+i*.12), 1.6+i*.9, 1.4+i*.8, 5*(1+i*.12), [1,.88,.55], .30*night*(1-i*.17)); solid(T(x+.5, G+22.5, z+.5, a), 0, 0, 1.9, 1.7, 1.7, .9, [1,.95,.75], 1); }
    // geese on the beach
    for (const g of geese) { const w = Math.sin(t*.22+g.o), a = g.a + w*.09; const R2 = g.r + Math.sin(t*.31+g.o)*.8, x = MID+Math.cos(a)*R2, z = MID+Math.sin(a)*R2; const dx = x-g.x, dz = z-g.z; if (!calm && Math.hypot(dx, dz) > .002 && g.x) g.yaw = angDamp(g.yaw, Math.atan2(dx, dz), 4, dt); g.x = x; g.z = z; g.y = Math.max(3.1, World.ground(Math.floor(x), Math.floor(z))); if (g.y > 7) g.y = 5; g.hop = Math.max(0, g.hop-dt*1.6); draw(k.goose, T(x, g.y + Math.sin(g.hop*Math.PI)*3 + (calm ? 0 : Math.abs(Math.sin(time*6+g.o))*.07), z, g.yaw, 0, Math.sin(t*6+g.o)*.05, .3), 2.5, 0, 4); }
    const wh = [lerp(1,.25,night), lerp(1,.3,night), lerp(1,.5,night)];
    for (const c2 of clouds) { const a = c2.a+t*.006, m = T(MID+Math.cos(a)*c2.r, c2.y, MID+Math.sin(a)*c2.r, -a); solid(m, 0, 0, 0, c2.s, c2.s*.6, c2.s*3, wh, .55); solid(m, 0, c2.s*.45, c2.s*.3, c2.s*.8, c2.s*.5, c2.s*1.5, wh, .55); solid(m, 0, -.5, -c2.s*1.6, c2.s*.7, c2.s*.4, c2.s, wh, .55); }
    if (snow > .02) { const n = Math.floor(flakes.length*snow), S = 90; for (let i = 0; i < n; i++) { const f = flakes[i], m = (v, o) => ((v*S + o) % S + S) % S - S/2; const x = cam.tx + m(f[0], time*(1.5+f[3]*2) - cam.tx), z = cam.tz + m(f[2], Math.sin(time*.6+i)*1.2 - cam.tz), y = 3 + ((f[1]*44 - time*(5+f[3]*4)) % 44 + 44) % 44; solid(ID, x, y, z, .22+f[3]*.2, .22+f[3]*.2, .22+f[3]*.2, [1,1,1], .8); } }
    if (mark && mark.t > 0) { mark.t -= dt*1.4; const u = 1+ (1-mark.t)*1.2; R.box('fx', ID, mark.x, mark.y+.1, mark.z, u, .1, u, [1,1,1], mark.t*.8); }
  }
  function particles(dt) {
    for (let i = debris.length-1; i >= 0; i--) { const d = debris[i]; d.l -= dt; if (d.l <= 0) { debris.splice(i, 1); continue; } d.v[1] -= 30*dt; for (let a = 0; a < 3; a++) d.p[a] += d.v[a]*dt; const X = Math.floor(d.p[0]), Z = Math.floor(d.p[2]); if (d.v[1] < 0 && at(X, Math.floor(d.p[1]-.4), Z)) { d.p[1] = Math.floor(d.p[1]-.4)+1.4; d.v[1] *= -.4; d.v[0] *= .6; d.v[2] *= .6; d.w[0] *= .5; d.w[1] *= .5; } if (d.p[1] < 3 && !d.wet) { d.l = Math.min(d.l, .15); } d.r[0] += d.w[0]*dt; d.r[1] += d.w[1]*dt; const q = d.s*Math.min(1, d.l*2.5); solid(T(d.p[0], d.p[1], d.p[2], d.r[0], d.r[1]), 0, 0, 0, q, q, q, d.c); }
    for (let i = confetti.length-1; i >= 0; i--) { const d = confetti[i]; d.l -= dt; if (d.l <= 0) { confetti.splice(i, 1); continue; } d.v[1] = Math.max(-4, d.v[1]-18*dt); d.v[0] *= 1-dt; d.v[2] *= 1-dt; for (let a = 0; a < 3; a++) d.p[a] += d.v[a]*dt; solid(T(d.p[0], d.p[1], d.p[2], d.r+time*4, time*5+d.r), 0, 0, 0, .6, .1, .42, d.c, 1); }
    for (let i = puffs.length-1; i >= 0; i--) { const d = puffs[i]; d.l -= dt; if (d.l <= 0) { puffs.splice(i, 1); continue; } d.p[1] += dt*2.2; d.p[0] += dt*.8; const q = d.s*(1+(3-d.l)*.9)*Math.min(1, d.l); solid(ID, d.p[0], d.p[1], d.p[2], q, q, q, [.93,.94,.97].map(v => v*(1-night*.6)), .3); }
    for (let i = regrow.length-1; i >= 0; i--) { const g = regrow[i]; if (time < g.t) { const u = 1-(g.t-time)/.35; if (u > 0) solid(ID, g.x+.5, g.y+.5, g.z+.5, u, u, u, colOf(g.id)); continue; } if (mode === 'explore' && Math.abs(g.x+.5-me.x) < 1.2 && Math.abs(g.z+.5-me.z) < 1.2 && g.y > me.y-1.5 && g.y < me.y+5) { g.t = time+1; continue; } regrow.splice(i, 1); if (!at(g.x, g.y, g.z)) setV(g.x, g.y, g.z, g.id); }
  }

  // ---------- frame ----------
  const hex3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  const project = (x, y, z) => { const p = M4.apply(R.vp, x, y, z); return p[3] > 0 ? [(p[0]+1)/2*innerWidth, (1-p[1])/2*innerHeight, p[3]] : null; };
  let resized = false, scale = Math.min(devicePixelRatio || 1, small ? 1.75 : 2), slow = 0, frames = 0, last = 0, intro = calm ? 9 : 0, tourYaw = 0;
  const size = () => { canvas.width = Math.round(innerWidth*scale); canvas.height = Math.round(innerHeight*scale); measure(); };
  addEventListener('resize', () => { resized = true; }); new ResizeObserver(measure).observe($('#tour')); size();
  s = scrollStop();

  function step(dt) {
    time += dt; intro += dt;
    night = damp(night, nightT, calm ? 99 : 2.2, dt); snow = damp(snow, snowT, calm ? 99 : 1.4, dt);
    for (let i = 0; i < act.length; i++) if (act[i] > 0) act[i] -= dt;
    me.wave = Math.max(0, me.wave-dt);
    const ox = me.x, oz = me.z, asp = innerWidth/innerHeight, narrow = innerWidth < 861; let tgt;
    if (mode === 'tour') {
      const want = scrollStop(), prev = s; s = calm ? Math.round(want) : damp(s, want, 5, dt); if (Math.abs(s-want) < .0005) s = want;
      const i = Math.floor(clamp(s, 0, places.length-1)), j = Math.min(i+1, places.length-1), f = s-i, a = rad(lerp(places[i].a, places[j].a, f));
      [me.x, me.z] = ringPos(a); me.y = damp(me.y, G, 9, dt); me.vy = Math.max(0, me.vy-34*dt); me.y += me.vy*dt;
      const sp = Math.hypot(me.x-ox, me.z-oz)/Math.max(dt, .001); me.speed = damp(me.speed, Math.min(sp, 16), 10, dt); me.phase += Math.min(sp, 24)*dt*.95;
      const dir = s >= prev ? 1 : -1; const moveYaw = Math.atan2(Math.sin(a)*dir, -Math.cos(a)*dir), idle = Math.atan2(Math.cos(cam.yaw), Math.sin(cam.yaw)); me.yaw = angDamp(me.yaw, sp > .6 ? moveYaw : idle + .25, 8, dt);
      const V = views[i], U = views[j], A = places[i], B = places[j], e = f, l = (x, y) => lerp(x, y, e);
      const px = l(A.x, B.x), pz = l(A.z, B.z), mix = l(V.mix, U.mix), swoop = Math.sin(e*Math.PI)*7;
      tgt = { yaw: l(V.yaw, U.yaw), pitch: l(V.pitch, U.pitch) + Math.sin(e*Math.PI)*.05, dist: l(V.dist, U.dist)+swoop, tx: lerp(me.x, px, mix), ty: l(V.ty, U.ty), tz: lerp(me.z, pz, mix) };
      const pr = clamp(stops[0].firstElementChild.offsetWidth/innerWidth + 24/innerWidth, .2, .48);
      const need = narrow ? .98/asp : 1.09/(asp*(1-pr)); if (need > 1) tgt.dist *= narrow ? Math.min(need, lerp(2.15, 1.75, clamp(s, 0, 1))) : need;
      tgt.sx = narrow ? 0 : pr*.92; tgt.sy = narrow ? .38 : 0;
      if (!calm) { tgt.yaw -= mx*.05; tgt.pitch += my*.025; if (intro < 3) { const u = 1-smooth(intro/3); tgt.yaw += u*.7; tgt.dist *= 1+u*.5; tgt.pitch += u*.25; } }
      if (s < .15 && intro > 1.6 && !greeted) { greeted = true; me.wave = 3; }
      near = -1;
    } else {
      let fx = 0, fz = 0; const cy = cam.yaw, F = [-Math.cos(cy), -Math.sin(cy)], Rr = [Math.sin(cy), -Math.cos(cy)], K = (...q) => q.some(x => keys.has(x)) ? 1 : 0;
      const fw = K('w', 'arrowup')-K('s', 'arrowdown'), rt = K('d', 'arrowright')-K('a', 'arrowleft'); fx = F[0]*fw + Rr[0]*rt; fz = F[1]*fw + Rr[1]*rt;
      if (me.path && me.path.length) { const [x, z] = me.path[0]; if (Math.hypot(x-me.x, z-me.z) < .55) me.path.shift(); else { fx = x-me.x; fz = z-me.z; } if (!me.path.length && walkGoal >= 0) { const g = walkGoal; walkGoal = -1; openPlace(g); } }
      const m = Math.hypot(fx, fz), sp = 11.5; if (m > .01) { const mv = tryMove(fx/m*sp*dt, fz/m*sp*dt); me.yaw = angDamp(me.yaw, Math.atan2(fx, fz), 12, dt); if (!mv && me.path && me.path.length && (me.stuck = (me.stuck||0)+dt) > .8) { me.path = null; me.stuck = 0; } if (mv) me.stuck = 0; }
      const f = floorAt(me.x, me.z, me.y); me.vy -= 34*dt; me.y += me.vy*dt; const fl = f < 0 || f === 99 ? G : f; if (me.y <= fl) { me.y = me.y < fl-.02 && me.vy > -14 && fl-me.y <= 1.2 ? Math.min(fl, me.y + dt*14 - me.vy*dt) : fl; me.vy = 0; me.ground = true; } else me.ground = me.y-fl < .15;
      const v = Math.hypot(me.x-ox, me.z-oz)/Math.max(dt, .001); me.speed = damp(me.speed, v, 12, dt); me.phase += v*dt*.95;
      orbit.idle += dt; const out2 = Math.atan2(me.z-MID, me.x-MID); if (orbit.idle > 2.5 && me.speed > 2) orbit.yaw *= Math.exp(-dt*.5);
      const inside = Math.hypot(me.x-MID, me.z-MID) < 30; tgt = { yaw: (inside ? tourYaw : (tourYaw = out2)) + orbit.yaw, pitch: rad(33)+orbit.pitch, dist: 56*orbit.zoom*(narrow ? 1.25 : 1), tx: me.x, ty: me.y+3.5, tz: me.z, sx: openI >= 0 && !narrow ? .3 : 0, sy: openI >= 0 && narrow ? .55 : 0 };
      let bd = 13, b = -1; places.forEach((p, i) => { const [x, z] = doorOf(i), d = Math.min(Math.hypot(x-me.x, z-me.z), Math.hypot(p.x-me.x, p.z-me.z)); if (d < bd) { bd = d; b = i; } }); near = b;
      hintT -= dt; if (hintT < 0 && hudText.textContent) hudText.textContent = '';
    }
    const kx = calm ? 999 : mode === 'tour' ? 7 : 6;
    cam.yaw = angDamp(cam.yaw, tgt.yaw, kx, dt); for (const q of ['pitch', 'dist', 'tx', 'ty', 'tz', 'sx', 'sy']) cam[q] = damp(cam[q], tgt[q], kx, dt);
  }
  let shown = false, greeted = false, first = true;

  function frame(now) {
    if (dead) return; requestAnimationFrame(frame); if (document.hidden) { last = now; return; }
    const raw = (now-last)/1000; last = now; const dt = clamp(raw, .001, .05);
    if (first) { first = false; step(.016); const v = cam; intro = calm ? 9 : 0; for (let i = 0; i < 60; i++) step(.05); time = 0; intro = calm ? 9 : .3; greeted = false; step(.016); return; }
    if (resized) { resized = false; size(); }
    step(dt);
    if (dirty.size) { let n = 0; for (const c of dirty) { buildChunk(c); dirty.delete(c); if (++n > 5) break; } staticDirty = true; }
    for (const c of chunks) { const u = smooth((intro - c.d*.011)/.9), y = (1-u)*-46; if (c.m[13] !== y) { c.m[13] = y; staticDirty = true; } }
    models = []; person(dt); scenery(dt, mode === 'tour' ? s : -9); particles(dt);
    if (intro < 2) { const drop = (1-smooth((intro-.75)/.9))*60; for (const m of models) m.m[13] -= drop; for (const L of Object.values(R.lists)) for (let i = 0; i < L.n; i++) L.d[i*16+7] -= drop; } // everything rises with the island
    const cp = Math.cos(cam.pitch), eye = [cam.tx + Math.cos(cam.yaw)*cp*cam.dist, cam.ty + Math.sin(cam.pitch)*cam.dist, cam.tz + Math.sin(cam.yaw)*cp*cam.dist];
    { const g = World.ground(clamp(Math.floor(eye[0]), 0, W-1), clamp(Math.floor(eye[2]), 0, W-1)); if (mode === 'explore' && eye[1] < g+2) eye[1] = g+2; }
    R.render({ W, chunks, models, staticDirty, focus: [cam.tx, 10, cam.tz], dynR: 42, eye, view: M4.look(eye, [cam.tx, cam.ty, cam.tz], [0, 1, 0]), proj: M4.persp(rad(30), innerWidth/innerHeight, 2, 900, cam.sx, cam.sy), night, snow, fogR: cam.dist + 55, fog: hex3([.72, .88, .95], [.085, .11, .26], night), top: hex3([.38, .66, .88], [.03, .045, .14], night), t: calm ? 0 : time });
    staticDirty = false; overlay(dt); if (!shown) { shown = true; canvas.style.opacity = 1; }
    // drop resolution if the device is struggling
    if (raw < .5) { frames++; slow += raw; if (frames === 50) { const avg = slow/50; if (avg > .026 && scale > .7) { scale = Math.max(.65, scale*.8); resized = true; } frames = 0; slow = 0; } }
  }
  function overlay(dt) {
    const cur = mode === 'tour' ? Math.round(s) : near; dots.forEach((d, i) => { if (i === cur) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    here.style.left = me.x/W*100+'%'; here.style.top = me.z/W*100+'%';
    if (mode === 'explore') {
      places.forEach((p, i) => { const h = { home: 14, engine: 24, dnd: 20, contact: 32, campus: 28, data: 24 }[p.key] || 20, q = project(p.x, G+h, p.z), l = labels[i], show = q && q[2] < 150 && q[0] > 40 && q[0] < innerWidth-40 && q[1] > 66 && q[1] < innerHeight-120 && openI < 0; if (l.hidden === !!show) l.hidden = !show; if (show) l.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-50%)`; });
      const show = near >= 0 && openI < 0 && !(me.path && me.path.length && walkGoal >= 0); if (prompt.hidden === show) prompt.hidden = !show; if (show) { const t = near ? 'Look inside: ' + names[near] : 'Read my intro'; if (prompt.textContent !== t) prompt.textContent = t; const q = project(me.x, me.y+7.4, me.z); if (q) prompt.style.transform = `translate(${clamp(q[0], 130, innerWidth-130).toFixed(1)}px,${Math.max(100, q[1]).toFixed(1)}px) translate(-50%,-50%)`; }
    }
    const b = $('#bubble'); bub.t -= dt; const on = bub.t > 0; b.classList.toggle('on', on); if (on) { const q = bub.at ? project(...bub.at) : project(me.x, me.y+7, me.z); if (q) b.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-100%)`; }
  }
  requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
})();
