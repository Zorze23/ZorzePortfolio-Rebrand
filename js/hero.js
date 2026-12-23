/* The living picture at the top of the page: the island, drawn with js/engine.js and js/world.js.
   It is decoration. Everything a visitor needs is in index.html. Click a block to break it. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b-a)*t, smooth = t => (t = clamp(t, 0, 1), t*t*(3-2*t));
  const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k*dt));
  const angDamp = (a, b, k, dt) => a + (((b-a+Math.PI) % (2*Math.PI) + 2*Math.PI) % (2*Math.PI) - Math.PI) * (1 - Math.exp(-k*dt));

  const canvas = $('#world'), small = matchMedia('(max-width: 860px), (pointer: coarse)').matches;
  let R, dead = false;
  try { R = new Vox.Renderer(canvas, small); } catch (err) { canvas.remove(); return; } // the still picture behind it stays
  canvas.addEventListener('webglcontextlost', () => { dead = true; canvas.remove(); });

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
  const night = 0, snow = 0; let time = 0;
  const me = { x: 0, y: G, z: 0, yaw: 0, vy: 0, speed: 0, phase: 0, ground: true, path: null, wave: 0 };
  const cam = { yaw: rad(84), pitch: rad(24), dist: 110, tx: MID, ty: 10, tz: MID+30, sx: 0, sy: 0 };
  const act = places.map(() => 0);           // seconds since each landmark was triggered, counts down
  const debris = [], regrow = [], puffs = [], confetti = [];
  const barH = Array.from({ length: 12 }, (_, i) => ({ h: 0, t: 2+Vox.hash(i, 3, 3)*9 }));
  let balloon = 1, build = 0, buildT = 1, camYaw = 0, camPitch = 0, camSpin = 0;

  // ---------- breaking and building ----------
  function ray(px, py) {
    const b0 = canvas.getBoundingClientRect(), inv = R.invert(R.vp), x = (px-b0.left)/b0.width*2-1, y = 1-(py-b0.top)/b0.height*2;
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

  // ---------- geese ----------
  const geese = [[75, .3], [32, .2], [-32, .5], [-90, .1], [-150, .6], [118, .4]].map(([a, o], i) => ({ a: rad(a), r: 63.5, x: 0, y: 4, z: 0, o: o*9+i*2, yaw: 0, hop: 0 }));
  const bal = () => { const [x, z] = World.toWorld(P.data, 7, 2); return [x+.5, G+12 + (balloon-1)*16, z+.5]; };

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

  function scenery(dt) {
    const t = calm ? 0 : time;
    // ship
    const p = P.dnd, roll = act[1] > 0 ? Math.sin(time*7)*.05*Math.min(1, act[1]) : 0, ax = rad(45);
    draw(k.ship, T(p.x+.5 + Math.cos(ax)*.4, 2.35+Math.sin(t*1.1)*.16, p.z+.5, -ax + Math.PI/2, Math.sin(t*.8)*.012+roll, Math.sin(t*.9)*.012, .95), 13, 0, 3.5);
    if (!calm && Math.random() < dt*(act[1] > 0 ? 22 : 2.2)) puffs.push({ p: [p.x+Math.sin(ax)*-5.5+.5, G+10, p.z+Math.cos(ax)*5.5+.5], l: 3, s: .5+Math.random()*.5 });
    // train on its loop, plane overhead
    const q = P.tsb, tm = local(q);
    for (let i = 0; i < 4; i++) { const a = -t*(act[2] > 0 ? 1.5 : .5) + i*.62, x = 9.2*Math.cos(a), z = 9.2*Math.sin(a)-1; draw(i ? k.car : k.loco, mul(tm, T(x, 0, z, -a+Math.PI, 0, 0, .66)), 2.5, 0, 3.5); }
    { const a = -t*.16+1, rr = 34; draw(k.plane, T(MID+Math.cos(a)*(RING+rr*.2), 45+Math.sin(t*.4)*1.5, MID+Math.sin(a)*(RING+rr*.2), -a+Math.PI, 0, -.22, .62), 11.5, 4, 8.5); }
    // chunk that builds itself
    build = damp(build, buildT, calm ? 99 : 1.5, dt);
    { const e = P.engine, m = mul(local(e, 5.2 + Math.sin(t*.8)*.35), T(0, 0, 0, t*.16)); if (build > .004) for (const b of cubeBits) { const f = smooth((build*1.35 - b.d)/.45), g = 1-f; solid(m, b.x+b.o[0]*g, b.y+b.o[1]*g, b.z+b.o[2]*g, .25+.75*f, .25+.75*f, .25+.75*f, [b.c[0]*b.v, b.c[1]*b.v, b.c[2]*b.v]); }
      for (const [x, z] of [[-5.5,-5.5],[5.5,-5.5],[-5.5,5.5],[5.5,5.5]]) R.box('fx', m, x, 3.5, z, .16, 10, .16, [.45,.85,1], .75); for (const y of [-1.5, 8.5]) { for (const w of [-5.5, 5.5]) { R.box('fx', m, 0, y, w, 11, .16, .16, [.45,.85,1], .75); R.box('fx', m, w, y, 0, .16, .16, 11, [.45,.85,1], .75); } } }
    // phone scanning the plate
    { const m = local(P.nutrivue), sp = act[4] > 0 ? 3 : 1, u = calm ? .5 : (Math.sin(time*1.1*sp)*.5+.5); draw(k.phone, mul(m, T(6.5, 13.5 + Math.sin(t)*.3, 3, Math.PI-.35, -.38, 0, .72)), 4.5, 8, 1); const x = -8+u*14.5; R.box('fx', m, x, 5.5, 1, .22, 11, 14.5, [.35,1,.55], act[4] > 0 ? .5 : .3); R.box('fx', m, x, .3, 1, .5, .3, 14.8, [.6,1,.7], .9); }
    // bars and balloon
    { const m = local(P.data), cols = ['#4f8fb8', '#c43650', '#d98a34'].map(hex); barH.forEach((b, i) => { b.h = damp(b.h, b.t, 3.2, dt); const x = -8.6 + (i%4)*3.4, z = 3.6 - Math.floor(i/4)*3; solid(m, x, b.h/2, z, 2, b.h, 1.9, cols[Math.floor(i/4)], night*.25); });
      if (act[5] > 0) balloon = Math.min(1.75, balloon + dt*.5); else balloon = damp(balloon, 1, 1.4, dt); const [x, y, z] = bal(), sw3 = Math.sin(t*.7)*.04; draw(k.balloon, T(x+Math.sin(t*.5)*.4, y+Math.sin(t*.9)*.5, z, 0, sw3, sw3, .56*balloon), 7.5, 10, 7.5); solid(ID, x, (G+y-5.4*balloon)/2, z, .12, y-5.4*balloon-G, .12, [.3,.25,.25]); }
    // camera mount follows the walker
    { const c0 = P.camera, X = c0.x+.5, Z = c0.z+.5; camSpin = Math.max(0, camSpin - dt*7); const want = Math.atan2(me.x-X, me.z-Z), d = Math.hypot(me.x-X, me.z-Z); camYaw = angDamp(camYaw, want, 3, dt); camPitch = damp(camPitch, clamp((G+13-me.y-3)/d*.5, -.3, .5), 3, dt); draw(k.cradle, T(X, G+12, Z, camYaw+camSpin, camPitch, 0, .62), 5.5, 0, 2.5); if (camSpin > .1 && Math.floor(time*9)%3 === 0) R.box('fx', T(X, G+14, Z, camYaw+camSpin), 0, 0, 1.6, 4, 3, .3, [1,1,1], .9); const [cx, cz] = World.toWorld(c0, 5, 9); draw(k.chair, T(cx+.5, G, cz+.5, c0.yaw+2.6, 0, 0, .4), 4.5, 0, 4.5); }
    // crowd and stage lights
    { const m = local(P.events), live = true; for (const h of people) { const j = calm || !live ? 0 : Math.abs(Math.sin(time*(act[7] > 0 ? 9 : 5)+h.h*6))*(act[7] > 0 ? 1.4 : .6); solid(m, h.x, .7+j, h.z, .9, 1.4, .6, [.17,.19,.28]); solid(m, h.x, 2.1+j, h.z, 1.1, 1.5, .7, h.c); solid(m, h.x, 3.4+j, h.z, .95, 1, .9, h.sk); solid(m, h.x, 3.95+j, h.z+.05, 1.05, .4, 1.05, [.16,.12,.12]); if (act[7] > 0) solid(m, h.x-.75, 3.2+j, h.z, .28, 1.4, .3, h.sk); }
      [[1,.5,.7], [.45,.85,1], [1,.85,.5]].forEach((c, i) => { const a = Math.sin(t*1.3+i*2.1)*.5; R.box('fx', mul(m, T((i-1)*7, 13, -5, 0, .5, a)), 0, -6, 0, 1.6, 12, 1.6, c, .13+night*.17); }); }
    if (act[8] > 0) { const m = local(P.street); for (let i = 0; i < 5; i++) { const u = Math.max(0, Math.sin((4-act[8])*3+i*.5)); solid(mul(m, T(-7.5+i*4, 12+u*5, -2, time*2+i)), 0, 0, 0, 1.6, 1.6, 1.6, hex(['#7a5bb5', '#8af0a0', '#c99a62', '#d0342f', '#f6c445'][i])); } }
    // lighthouse beam
    { const c1 = P.contact, [x, z] = World.toWorld(c1, -3, -3), a = t*.7 + (act[10] > 0 ? time*3 : 0); if (night > .02) for (const o of [0, Math.PI]) for (let i = 0; i < 5; i++) R.box('fx', T(x+.5, G+22.5, z+.5, a+o), 0, 0, 3+5*(i+.5)*(1+i*.12), 1.6+i*.9, 1.4+i*.8, 5*(1+i*.12), [1,.88,.55], .30*night*(1-i*.17)); solid(T(x+.5, G+22.5, z+.5, a), 0, 0, 1.9, 1.7, 1.7, .9, [1,.95,.75], 1); }
    // geese on the beach
    for (const g of geese) { const w = Math.sin(t*.22+g.o), a = g.a + w*.09; const R2 = g.r + Math.sin(t*.31+g.o)*.8, x = MID+Math.cos(a)*R2, z = MID+Math.sin(a)*R2; const dx = x-g.x, dz = z-g.z; if (!calm && Math.hypot(dx, dz) > .002 && g.x) g.yaw = angDamp(g.yaw, Math.atan2(dx, dz), 4, dt); g.x = x; g.z = z; g.y = Math.max(3.1, World.ground(Math.floor(x), Math.floor(z))); if (g.y > 7) g.y = 5; g.hop = Math.max(0, g.hop-dt*1.6); draw(k.goose, T(x, g.y + Math.sin(g.hop*Math.PI)*3 + (calm ? 0 : Math.abs(Math.sin(time*6+g.o))*.07), z, g.yaw, 0, Math.sin(t*6+g.o)*.05, .3), 2.5, 0, 4); }
    const wh = [lerp(1,.25,night), lerp(1,.3,night), lerp(1,.5,night)];
    for (const c2 of clouds) { const a = c2.a+t*.006, m = T(MID+Math.cos(a)*c2.r, c2.y, MID+Math.sin(a)*c2.r, -a); solid(m, 0, 0, 0, c2.s, c2.s*.6, c2.s*3, wh, .55); solid(m, 0, c2.s*.45, c2.s*.3, c2.s*.8, c2.s*.5, c2.s*1.5, wh, .55); solid(m, 0, -.5, -c2.s*1.6, c2.s*.7, c2.s*.4, c2.s, wh, .55); }
  }
  function particles(dt) {
    for (let i = debris.length-1; i >= 0; i--) { const d = debris[i]; d.l -= dt; if (d.l <= 0) { debris.splice(i, 1); continue; } d.v[1] -= 30*dt; for (let a = 0; a < 3; a++) d.p[a] += d.v[a]*dt; const X = Math.floor(d.p[0]), Z = Math.floor(d.p[2]); if (d.v[1] < 0 && at(X, Math.floor(d.p[1]-.4), Z)) { d.p[1] = Math.floor(d.p[1]-.4)+1.4; d.v[1] *= -.4; d.v[0] *= .6; d.v[2] *= .6; d.w[0] *= .5; d.w[1] *= .5; } if (d.p[1] < 3 && !d.wet) { d.l = Math.min(d.l, .15); } d.r[0] += d.w[0]*dt; d.r[1] += d.w[1]*dt; const q = d.s*Math.min(1, d.l*2.5); solid(T(d.p[0], d.p[1], d.p[2], d.r[0], d.r[1]), 0, 0, 0, q, q, q, d.c); }
    for (let i = confetti.length-1; i >= 0; i--) { const d = confetti[i]; d.l -= dt; if (d.l <= 0) { confetti.splice(i, 1); continue; } d.v[1] = Math.max(-4, d.v[1]-18*dt); d.v[0] *= 1-dt; d.v[2] *= 1-dt; for (let a = 0; a < 3; a++) d.p[a] += d.v[a]*dt; solid(T(d.p[0], d.p[1], d.p[2], d.r+time*4, time*5+d.r), 0, 0, 0, .6, .1, .42, d.c, 1); }
    for (let i = puffs.length-1; i >= 0; i--) { const d = puffs[i]; d.l -= dt; if (d.l <= 0) { puffs.splice(i, 1); continue; } d.p[1] += dt*2.2; d.p[0] += dt*.8; const q = d.s*(1+(3-d.l)*.9)*Math.min(1, d.l); solid(ID, d.p[0], d.p[1], d.p[2], q, q, q, [.93,.94,.97].map(v => v*(1-night*.6)), .3); }
    for (let i = regrow.length-1; i >= 0; i--) { const g = regrow[i]; if (time < g.t) { const u = 1-(g.t-time)/.35; if (u > 0) solid(ID, g.x+.5, g.y+.5, g.z+.5, u, u, u, colOf(g.id)); continue; } if (Math.abs(g.x+.5-me.x) < 1.2 && Math.abs(g.z+.5-me.z) < 1.2 && g.y > me.y-1.5 && g.y < me.y+5) { g.t = time+1; continue; } regrow.splice(i, 1); if (!at(g.x, g.y, g.z)) setV(g.x, g.y, g.z, g.id); }
  }

  // ---------- frame ----------
  const project = (x, y, z) => { const p = M4.apply(R.vp, x, y, z); return p[3] > 0 ? [(p[0]+1)/2*canvas.clientWidth, (1-p[1])/2*canvas.clientHeight] : null; };
  let scale = Math.min(devicePixelRatio || 1, small ? 1.75 : 2), resized = true, seen = true, shown = false, greeted = false, slow = 0, frames = 0, last = 0, intro = calm ? 9 : .3, mx = 0, my = 0;
  new ResizeObserver(() => { resized = true; }).observe(canvas);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; if (seen) start(); }).observe(canvas); // no drawing while it is off screen
  if (!calm) addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX/innerWidth*2-1; my = e.clientY/innerHeight*2-1; } });
  canvas.addEventListener('click', e => clickAt(e.clientX, e.clientY));

  me.x = MID; me.z = MID+RING; me.yaw = .05;
  function step(dt) {
    time += dt; intro += dt;
    for (let i = 0; i < act.length; i++) if (act[i] > 0) act[i] -= dt;
    me.wave = Math.max(0, me.wave-dt); me.vy -= 34*dt; me.y = Math.max(G, me.y + me.vy*dt); me.ground = me.y === G; if (me.ground) me.vy = 0;
    if (!greeted && intro > 1.7) { greeted = true; me.wave = 3; }
    const asp = canvas.clientWidth/Math.max(1, canvas.clientHeight), t = calm ? 0 : time, u = 1-smooth(intro/3);
    const want = { yaw: rad(84) + Math.sin(t*.12)*.1 - mx*.04 + u*.7, pitch: rad(20) + my*.02 + u*.25, dist: Math.max(88, 124/asp)*(1+u*.5), tx: P.home.x, ty: G+(asp < 1.2 ? 9 : 10), tz: P.home.z+3 };
    const first = !shown; for (const q in want) cam[q] = first ? want[q] : damp(cam[q], want[q], 6, dt);
  }
  let running = false;
  const start = () => { if (!running && !dead) { running = true; requestAnimationFrame(t => { last = t; frame(t); }); } };
  function frame(now) {
    if (dead || !seen) { running = false; return; }
    requestAnimationFrame(frame); if (document.hidden) { last = now; return; }
    const raw = (now-last)/1000; last = now; const dt = clamp(raw, .001, .05);
    if (resized) { resized = false; canvas.width = Math.max(1, Math.round(canvas.clientWidth*scale)); canvas.height = Math.max(1, Math.round(canvas.clientHeight*scale)); }
    step(dt);
    if (dirty.size) { let n = 0; for (const c of dirty) { buildChunk(c); dirty.delete(c); if (++n > 5) break; } staticDirty = true; }
    for (const c of chunks) { const y = (1-smooth((intro - c.d*.011)/.9))*-46; if (c.m[13] !== y) { c.m[13] = y; staticDirty = true; } }
    models = []; person(dt); scenery(dt); particles(dt);
    if (intro < 2) { const drop = (1-smooth((intro-.75)/.9))*60; for (const m of models) m.m[13] -= drop; for (const L of Object.values(R.lists)) for (let i = 0; i < L.n; i++) L.d[i*16+7] -= drop; } // everything rises with the island
    const cp = Math.cos(cam.pitch), eye = [cam.tx + Math.cos(cam.yaw)*cp*cam.dist, cam.ty + Math.sin(cam.pitch)*cam.dist, cam.tz + Math.sin(cam.yaw)*cp*cam.dist];
    R.render({ W, chunks, models, staticDirty, focus: [cam.tx, 10, cam.tz], dynR: 42, eye, view: M4.look(eye, [cam.tx, cam.ty, cam.tz], [0, 1, 0]), proj: M4.persp(rad(30), canvas.clientWidth/canvas.clientHeight, 2, 900, 0, 0), night, snow, fogR: cam.dist + 55, fog: [.72, .88, .95], top: [.38, .66, .88], t: calm ? 0 : time });
    staticDirty = false; if (!shown) { shown = true; canvas.classList.add('on'); }
    const b = $('#bubble'); bub.t -= dt; const on = bub.t > 0; b.classList.toggle('on', on); if (on) { const q = bub.at ? project(...bub.at) : project(me.x, me.y+7, me.z); if (q) b.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-100%)`; }
    if (raw < .5) { frames++; slow += raw; if (frames === 50) { if (slow/50 > .026 && scale > .7) { scale = Math.max(.65, scale*.8); resized = true; } frames = 0; slow = 0; } } // ease off on slower devices
  }
  start();
})();
