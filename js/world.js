/* The island: terrain, trees, and one landmark for each part of the portfolio. */
(function () {
  'use strict';
  const { C, hash } = Vox;
  const W = 160, H = 60, MID = 80, SEA = 4, G = 5, RING = 57;
  const grid = new Uint8Array(W*W*H), lightG = new Uint8Array(W*W*H);
  const I = (x, y, z) => x + W*(z + W*y);
  const inb = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < W && z < W && y < H;
  const at = (x, y, z) => inb(x, y, z) ? grid[I(x, y, z)] : 0;
  const light = (x, y, z) => inb(x, y, z) ? lightG[I(x, y, z)] : 0;
  const set = (x, y, z, c) => { if (inb(x, y, z)) grid[I(x, y, z)] = c; };

  // seeded random so the island is the same for every visitor
  let seed = 20260923;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const sm = t => t*t*(3-2*t), lerp = (a, b, t) => a + (b-a)*t;
  const noise = (x, z, k = 0) => {
    const ix = Math.floor(x), iz = Math.floor(z), fx = sm(x-ix), fz = sm(z-iz);
    return lerp(lerp(hash(ix, k, iz), hash(ix+1, k, iz), fx), lerp(hash(ix, k, iz+1), hash(ix+1, k, iz+1), fx), fz);
  };

  // ---------- colours ----------
  const c = {
    grass: ['#8fb34f', '#86ab49', '#9abb58'].map(h => C(h, { snow: 1, jit: .035 })),
    grassD: C('#6f9a45', { snow: 1 }), dirt: C('#8a5f42', { snow: 1 }), sand: C('#ecd6a4', { snow: 1, jit: .03 }),
    path: ['#d9b98a', '#d2b081', '#e0c295'].map(h => C(h, { snow: 1, jit: .03 })),
    rock: ['#8d8a9b', '#7f7c90', '#9b98a6'].map(h => C(h, { snow: 1 })), snow: C('#f3f7ff', { jit: .015 }),
    trunk: C('#6b4a35'), birch: C('#e9e2d6'),
    maple: [['#d8402f', '#c4332f', '#e2583a'], ['#ee8a2b', '#e2772a', '#f5a03a'], ['#f2bd3f', '#e9ab33', '#f7cc58'], ['#b5273d', '#a11f3a', '#c73a49']].map(a => a.map(h => C(h, { snow: 1, jit: .07 }))),
    pine: ['#2f6b4f', '#285e47', '#387a58'].map(h => C(h, { snow: 1, jit: .06 })),
    white: C('#f4f1ea', { snow: 1, jit: .015 }), cream: C('#eadfc8', { jit: .02 }), black: C('#262a3a', { jit: .03 }), grey: C('#a9b1bd', { snow: 1, jit: .02 }), dgrey: C('#59627a', { snow: 1, jit: .03 }),
    red: C('#d0342f', { snow: 1, jit: .025 }), redD: C('#a82330', { snow: 1, jit: .03 }), navy: C('#22386b', { snow: 1, jit: .03 }), blue: C('#3f86c6', { snow: 1, jit: .03 }), sky: C('#8cc5e6', { jit: .02 }),
    yellow: C('#f6c445', { snow: 1, jit: .02 }), orange: C('#e8833a', { snow: 1, jit: .03 }), green: C('#3f7a55', { snow: 1, jit: .03 }), lime: C('#8cc63f', { jit: .04 }), pink: C('#ef8fa6', { jit: .03 }), purple: C('#7a5bb5', { snow: 1, jit: .03 }),
    wood: C('#b07d4f', { snow: 1, jit: .06 }), woodD: C('#7c5336', { snow: 1, jit: .05 }), brick: C('#a94c3d', { jit: .09 }), garnet: C('#8f1d35', { snow: 1, jit: .03 }), copper: C('#6fb39a', { snow: 1, jit: .04 }), card: C('#c99a62', { snow: 1, jit: .03 }), tape: C('#efe0bb', { jit: .01 }),
    lamp: C('#ffe2a0', { glow: 1, jit: 0 }), win: C('#ffd98a', { glow: .75, jit: 0 }), glass: C('#bfe4f0', { glow: .25, jit: .02 }), neonB: C('#6fd6ff', { glow: 1, jit: 0 }), neonP: C('#ff7fb0', { glow: 1, jit: 0 }), neonG: C('#8af0a0', { glow: 1, jit: 0 }),
    sign: C('#e23b36', { glow: .35, jit: .02, snow: 1 }), signS: C('#a01f2e', { jit: .02 }),
    tan: C('#c8553d', { jit: .03 })
  };
  const pick = (a, x, y, z) => a[Math.floor(hash(x, y+91, z)*a.length)];

  // ---------- places ----------
  // angle in degrees round the ring path (90 = front, going right decreases)
  const places = [
    { key: 'home', a: 90, r: 45, rad: 24 },
    { key: 'dnd', a: 45, r: 43, rad: 12 }, { key: 'tsb', a: 15, r: 42, rad: 10.5 }, { key: 'engine', a: -15, r: 42, rad: 10 },
    { key: 'nutrivue', a: -45, r: 42, rad: 10.5 }, { key: 'data', a: -75, r: 42, rad: 10.5 }, { key: 'camera', a: -105, r: 42, rad: 10 },
    { key: 'events', a: -135, r: 42, rad: 10.5 }, { key: 'street', a: -165, r: 42, rad: 11 }, { key: 'campus', a: -195, r: 41, rad: 11 },
    { key: 'contact', a: -225, r: 43, rad: 10 }
  ];
  const rad = d => d*Math.PI/180;
  for (const p of places) {
    p.x = Math.round(MID + Math.cos(rad(p.a))*p.r); p.z = Math.round(MID + Math.sin(rad(p.a))*p.r);
    // face the nearest of S, E, N, W
    const q = ((p.a % 360) + 360) % 360;
    p.f = q > 40 && q <= 140 ? 'S' : q > 140 && q < 230 ? 'W' : q >= 230 && q < 310 ? 'N' : 'E';
    p.yaw = { S: 0, E: Math.PI/2, N: Math.PI, W: -Math.PI/2 }[p.f];
  }
  const P = Object.fromEntries(places.map(p => [p.key, p]));
  const toWorld = (p, x, z) => p.f === 'S' ? [p.x+x, p.z+z] : p.f === 'N' ? [p.x-x, p.z-z] : p.f === 'E' ? [p.x+z, p.z-x] : [p.x-z, p.z+x];
  const brush = p => {
    const put = (x, y, z, col) => { const [a, b] = toWorld(p, x, z); set(a, y+G, b, col); };
    const fill = (x0, y0, z0, x1, y1, z1, col) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof col === 'function' ? col(x, y, z) : col); };
    return { put, fill };
  };

  // ---------- terrain ----------
  function coastAt(a) { return 67 + 3.5*(noise(Math.cos(a)*2.2+9, Math.sin(a)*2.2+9, 5)-.5)*2; }
  function lagoon(x, z) { // harbour inlet, 45 degrees
    const p = P.dnd, ca = Math.cos(rad(45)), sa = Math.sin(rad(45)), dx = x-p.x, dz = z-p.z;
    const R = dx*ca + dz*sa, T = -dx*sa + dz*ca; // radial, tangential
    if (R > 6) return Math.abs(T) < 6.5 ? -1 : 1;
    return Math.pow(Math.abs(T)/13.5, 4) + Math.pow(Math.abs(R)/8.5, 4) - 1;
  }
  function terrain() {
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
      const dx = x+.5-MID, dz = z+.5-MID, r = Math.hypot(dx, dz), a = Math.atan2(dz, dx), coast = coastAt(a);
      if (r > coast) continue;
      if (lagoon(x+.5, z+.5) < 0) continue;
      let h = G, top;
      const onPath = Math.abs(r-RING) < 2.7 + (noise(x*.5, z*.5, 3)-.5)*.9;
      if (coast-r < 3.2) h = 4;
      let plot = false;
      for (const p of places) if (Math.hypot(x-p.x, z-p.z) < p.rad) plot = true;
      const mr = Math.hypot(dx+1, dz-1);
      if (!plot && r < 52 && r > 20) h += Math.floor(Math.max(0, noise(x*.11, z*.11, 1)-.42)*5*Math.min(1, (52-r)/8));
      if (mr < 27) {
        const t = 1-mr/27, ridge = .62 + .6*Math.abs(noise(x*.13, z*.13, 2)-.5)*2 + .25*noise(x*.33, z*.33, 7);
        h = Math.max(h, Math.min(50, G + Math.floor(44*Math.pow(t, 1.35)*ridge)));
      }
      for (let y = 0; y < h; y++) {
        if (h === 4) top = c.sand;
        else if (y < h-1) top = h > 14 || y > 12 ? pick(c.rock, x>>1, y>>1, z>>1) : c.dirt;
        else if (onPath && h === G) top = pick(c.path, x, 0, z);
        else if (h > 27 + noise(x*.3, z*.3, 8)*5) top = c.snow;
        else if (h > 13 + noise(x*.25, z*.25, 9)*5) top = pick(c.rock, x>>1, y, z>>1);
        else top = noise(x*.18, z*.18, 4) > .62 ? c.grassD : pick(c.grass, x>>1, 0, z>>1);
        set(x, y, z, top);
      }
    }
    // spur from the ring path to each place
    for (const p of places) {
      if (p.key === 'dnd' || p.key === 'home') continue;
      for (let r = p.r+4; r < RING; r += .5) for (let t = -1.6; t <= 1.6; t += .5) {
        const x = Math.floor(MID + Math.cos(rad(p.a))*r - Math.sin(rad(p.a))*t), z = Math.floor(MID + Math.sin(rad(p.a))*r + Math.cos(rad(p.a))*t);
        if (at(x, G-1, z) && !at(x, G, z)) set(x, G-1, z, pick(c.path, x, 0, z));
      }
    }
    // bridge over the harbour mouth
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
      const r = Math.hypot(x+.5-MID, z+.5-MID), a = Math.atan2(z+.5-MID, x+.5-MID);
      if (Math.abs(a-rad(45)) > .16) continue;
      if (Math.abs(r-RING) < 3) { set(x, G-1, z, Math.floor(a*RING/1.5) % 2 ? c.wood : c.woodD); }
      if (Math.abs(Math.abs(r-RING)-3.2) < .5 && !at(x, G, z)) { set(x, G-1, z, c.woodD); set(x, G, z, c.woodD); if (Math.floor(a*RING) % 4 === 0) set(x, G+1, z, c.woodD); }
    }
  }

  // ---------- plants and props ----------
  const blob = (x, y, z, r, cols, sq = .8) => { const R = Math.ceil(r); for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j/sq, k); if (d <= r - hash(x+i, y+j, z+k)*.7 && !at(x+i, y+j, z+k)) set(x+i, y+j, z+k, pick(cols, x+i, y+j, z+k)); } };
  const ground = (x, z) => { for (let y = H-1; y > 0; y--) if (at(x, y, z)) return y+1; return 0; };
  function mapleTree(x, z, s, k) {
    const y = ground(x, z), h = Math.round(3+s*2), cols = c.maple[k];
    for (let i = 0; i < h+2; i++) set(x, y+i, z, c.trunk);
    blob(x, y+h+Math.round(s*1.5), z, 1.9+s*1.5, cols);
    blob(x+(rnd()<.5?1:-1)*Math.round(1+s), y+h+Math.round(s), z+(rnd()<.5?1:-1), 1.4+s, cols);
  }
  function pineTree(x, z, s) {
    const y = ground(x, z), h = Math.round(6+s*5);
    for (let i = 0; i < 3; i++) set(x, y+i, z, c.trunk);
    for (let i = 2; i <= h; i++) { const r = (1-(i-2)/(h-1))*(2+s*1.2)*((i%2)?1:.72)+.3, R = Math.ceil(r); for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) if (Math.hypot(a, b) <= r+.15) set(x+a, y+i, z+b, pick(c.pine, x+a, y+i, z+b)); }
  }
  const trees = [];
  const inView = (a, w) => places.some(p => Math.abs(Math.atan2(Math.sin(a-rad(p.a)), Math.cos(a-rad(p.a)))) < rad(w)); // keep sight lines to landmarks open
  function plant() {
    let tries = 0;
    while (trees.length < 100 && tries++ < 6000) {
      const a = rnd()*Math.PI*2, r = 20 + rnd()*25, x = Math.round(MID+Math.cos(a)*r), z = Math.round(MID+Math.sin(a)*r);
      if (places.some(p => Math.hypot(p.x-x, p.z-z) < p.rad+1.5)) continue;
      if (P.home && Math.abs(x-P.home.x) < 26 && z > P.home.z-3) continue;
      if (trees.some(t => Math.hypot(t[0]-x, t[1]-z) < 4.2)) continue;
      if (r > 34 && inView(a, 10.5)) continue;
      const y = ground(x, z); if (y < G || y > 21 || lagoon(x, z) < .5) continue;
      trees.push([x, z]);
      if (y > 10 || rnd() < .22) pineTree(x, z, rnd()); else mapleTree(x, z, .35+rnd()*.75, Math.floor(noise(x*.06, z*.06, 12)*4.99) % 4);
    }
    // lamp posts on the inside edge of the path
    for (let i = 0; i < 22; i++) {
      const a = rad(i*360/22 + 7), r = RING-4.2, x = Math.round(MID+Math.cos(a)*r), z = Math.round(MID+Math.sin(a)*r);
      if (inView(a, 8) || !at(x, G-1, z) || at(x, G, z) || (Math.abs(x-MID) < 24 && z > MID)) continue;
      for (let y = 0; y < 5; y++) set(x, G+y, z, c.black);
      set(x, G+5, z, c.lamp); set(x, G+6, z, c.black);
    }
    // small stuff: bushes, pumpkins, stones
    for (let i = 0; i < 260; i++) {
      const a = rnd()*Math.PI*2, r = 28 + rnd()*37, x = Math.round(MID+Math.cos(a)*r), z = Math.round(MID+Math.sin(a)*r);
      if (Math.abs(r-RING) < 4.5 || places.some(p => Math.hypot(p.x-x, p.z-z) < p.rad)) continue;
      const y = ground(x, z); if (y < 4 || y > 8) continue;
      const k = rnd();
      if (y === 4) { if (k < .3) set(x, y, z, pick(c.rock, x, y, z)); continue; }
      if (k < .28) set(x, y, z, c.orange); else if (k < .5) set(x, y, z, pick(c.rock, x, y, z)); else if (k < .75 && !inView(a, 11)) blob(x, y, z, 1.4, c.maple[Math.floor(rnd()*4)]); else set(x, y, z, k < .85 ? c.yellow : c.white);
    }
  }

  // ---------- landmarks ----------
  const LET = {
    J: ['...XXXX','...XXXX','.....XX','.....XX','.....XX','XX...XX','XX...XX','XXXXXXX','.XXXXX.'],
    O: ['.XXXXX.','XXXXXXX','XX...XX','XX...XX','XX...XX','XX...XX','XX...XX','XXXXXXX','.XXXXX.'],
    R: ['XXXXXX.','XXXXXXX','XX...XX','XX...XX','XXXXXXX','XXXXXX.','XX.XXX.','XX..XXX','XX...XX'],
    G: ['.XXXXX.','XXXXXXX','XX.....','XX.....','XX.XXXX','XX.XXXX','XX...XX','XXXXXXX','.XXXXX.'],
    E: ['XXXXXXX','XXXXXXX','XX.....','XX.....','XXXXXX.','XXXXXX.','XX.....','XXXXXXX','XXXXXXX']
  };
  function home() {
    const { put, fill } = brush(P.home);
    fill(-23, 0, -2, 23, 0, 3, (x, y, z) => pick(c.rock, x>>1, 1, z>>1));
    [...'JORGE'].forEach((ch, i) => LET[ch].forEach((row, j) => [...row].forEach((v, k) => {
      if (v === 'X') { const x = -22+i*9+k, y = 1+(8-j); put(x, y, 2, c.sign); put(x, y, 1, c.sign); put(x, y, 0, c.signS); }
    })));
    for (const x of [-23, 23]) { fill(x, 1, 2, x, 1, 2, c.lamp); }
    for (let i = 0; i < 14; i++) { const x = -21+i*3.2|0; put(x, 0, 5, i%3 ? c.yellow : c.orange); if (i%2) put(x+1, 0, 5, c.white); }
  }
  function dnd() { // quay with crane and containers; the ship itself is a moving model
    const p = P.dnd, ca = Math.cos(rad(45)), sa = Math.sin(rad(45));
    const q = (R, T, y, col) => set(Math.floor(p.x + ca*R - sa*T), G+y, Math.floor(p.z + sa*R + ca*T), col);
    for (let R = -13.5; R < -8; R += .5) for (let T = -13; T < 13; T += .5) { q(R, T, -1, Math.floor(T/2)%2 ? c.grey : c.dgrey); q(R, T, -2, c.dgrey); }
    const crate = (R, T, y, col) => { for (let a = 0; a < 3; a += .5) for (let b = 0; b < 5.5; b += .5) for (let j = 0; j < 3; j++) q(R-a, T+b, y+j, col); };
    crate(-11.5, -11, 0, c.navy); crate(-11.5, -4, 0, c.red); crate(-11.5, -9, 3, c.orange); crate(-11.5, 3, 0, c.copper);
    for (let y = 0; y < 16; y++) for (const [a, b] of [[0,0],[0,1],[1,0],[1,1]]) q(-10+a, 10+b, y, c.yellow);
    for (let R = -13; R < 1; R += .5) { q(R, 10, 16, c.yellow); q(R, 11, 16, c.yellow); }
    for (let y = 11; y < 16; y++) q(-1, 10.5, y, c.black);
    for (let i = 0; i < 2; i += .5) for (let j = 0; j < 2; j++) q(-1.5+i, 10.5, 9+j, c.wood);
    q(-10, 10, 17, c.lamp);
  }
  function tsb() {
    const { put, fill } = brush(P.tsb);
    // control building
    fill(-4, 0, -4, 3, 5, 0, c.white); fill(-5, 6, -5, 4, 6, 1, c.blue); fill(-3, 2, 0, 2, 3, 0, c.win); fill(-4, 2, -3, -4, 3, -1, c.win); fill(3, 2, -3, 3, 3, -1, c.win);
    fill(-1, 0, 0, 0, 2, 0, c.navy);
    fill(-1, 7, -3, 0, 10, -2, c.white); fill(-2, 11, -4, 1, 12, -1, c.glass); fill(-2, 13, -4, 1, 13, -1, c.red); put(0, 14, -2, c.lamp);
    // rail loop
    for (let a = 0; a < 360; a += 1.5) for (const [k, col, y] of [[0, c.woodD, -1], [.9, c.dgrey, -1], [-.9, c.dgrey, -1]]) {
      const x = Math.round((9.2+k)*Math.cos(rad(a))), z = Math.round((9.2+k)*Math.sin(rad(a)) - 1); if (k || Math.floor(a/5)%2) put(x, y, z, col);
    }
    // pipeline from the hills
    for (let z = -15; z < -5; z++) for (const [a, b] of [[0,0],[1,0],[0,1],[1,1]]) put(6+a, 2+b, z, c.yellow);
    for (let x = 4; x < 7; x++) for (const [a, b] of [[0,0],[0,1],[1,0],[1,1]]) put(x, 2+a, -6+b, c.yellow);
    fill(6, 0, -9, 7, 1, -9, c.dgrey); fill(6, 0, -14, 7, 1, -14, c.dgrey); fill(5, 1, -11, 8, 4, -11, c.red);
  }
  function engine() {
    const { put, fill } = brush(P.engine);
    // plinth with a glowing rim; the chunk above it is assembled live
    for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) { const d = Math.max(Math.abs(x), Math.abs(z)); if (Math.abs(x)+Math.abs(z) > 13) continue; put(x, -1, z, d > 6 ? c.dgrey : c.black); if (d < 6 && (x%3 === 0 || z%3 === 0)) put(x, -1, z, c.neonB); }
    for (const [x, z] of [[-7,-5],[7,-5],[-7,5],[7,5]]) { fill(x, 0, z, x, 3, z, c.dgrey); put(x, 4, z, c.neonB); }
  }
  function nutrivue() {
    const { put, fill } = brush(P.nutrivue);
    const disc = (cx, cz, r, y, col) => { for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) if (Math.hypot(x, z) <= r+.2) put(cx+x, y, cz+z, col); };
    // picnic cloth and plate
    fill(-10, -1, -7, 9, -1, 8, (x, y, z) => ((x+20 >> 1) + (z+20 >> 1)) % 2 ? c.red : c.white);
    disc(-1, 1, 7, 0, c.white); for (let a = 0; a < 360; a += 3) put(Math.round(-1+7*Math.cos(rad(a))), 1, Math.round(1+7*Math.sin(rad(a))), c.sky);
    // burger
    const bx = -3, bz = -1;
    disc(bx, bz, 3, 1, c.card); disc(bx, bz, 3, 2, c.trunk); fill(bx-3, 3, bz-3, bx+3, 3, bz+3, (x, y, z) => hash(x, 1, z) > .3 ? c.lime : c.green); disc(bx, bz, 3, 4, c.red); disc(bx, bz, 3, 5, c.yellow); disc(bx, bz, 3, 6, c.orange); disc(bx, bz, 3, 7, c.orange); disc(bx, bz, 2, 8, c.orange);
    for (const [x, z] of [[-1,0],[1,1],[0,-1],[1,-1]]) put(bx+x, 9, bz+z, c.cream);
    // broccoli, egg, carrots
    fill(3, 1, -1, 3, 2, -1, c.lime); for (let x = -2; x <= 2; x++) for (let y = -1; y <= 2; y++) for (let z = -2; z <= 2; z++) if (Math.hypot(x, y, z) < 2.4) put(3+x, 4+y, -1+z, hash(x, y, z) > .5 ? c.green : c.pine[2]);
    disc(1, 5, 2, 1, c.white); fill(0, 2, 4, 1, 2, 5, c.yellow);
    for (let i = 0; i < 3; i++) fill(-5+i, 1+(i===1?1:0), 4, -5+i, 1+(i===1?1:0), 6, c.orange), put(-5+i, 1+(i===1?1:0), 3, c.lime);
    // fork
    fill(-10, 0, -2, -10, 0, 5, c.grey); for (const x of [-11, -10, -9]) fill(x, 0, -5, x, 0, -3, c.grey);
  }
  function data() {
    const { put, fill } = brush(P.data);
    // base for the live bars, in the colours of the Air, Marine and Rail dashboards
    fill(-10, -1, -4, 4, -1, 6, c.white);
    fill(-10, 0, -5, 4, 0, -5, c.dgrey); fill(-10, 1, -5, -10, 13, -5, c.dgrey);
    for (let y = 4; y <= 12; y += 4) fill(-9, y, -5, 4, y, -5, c.grey);
    // balloon launch pad
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (Math.hypot(x, z) < 3.4) put(8+x-1, -1, 2+z, Math.hypot(x, z) < 1.6 ? c.yellow : c.navy);
  }
  function camera() {
    const { put, fill } = brush(P.camera);
    // round deck with a gentle ramp to it
    for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) { const d = Math.hypot(x, z); if (d < 6.4) { put(x, 0, z, d > 5.5 ? c.woodD : c.wood); } }
    fill(-1, -1, 7, 1, -1, 10, c.grey);
    // the mount: base, column, joints
    fill(-2, 1, -2, 2, 1, 2, c.black); fill(-1, 2, -1, 1, 2, 1, c.dgrey);
    fill(0, 3, 0, 0, 11, 0, c.grey); fill(-1, 6, 0, 1, 7, 0, c.black); put(0, 9, 1, c.navy); put(0, 8, 1, c.lime);
    for (const [x, z] of [[3,0],[-3,0],[0,3],[0,-3]]) { put(x, 1, z, c.dgrey); }
  }
  function events() {
    const { put, fill } = brush(P.events);
    fill(-9, 0, -7, 9, 1, -1, c.woodD); fill(-9, 1, -7, 9, 1, -1, c.wood); fill(-2, 0, 0, 2, 0, 0, c.wood);
    for (const x of [-9, 9]) fill(x, 2, -6, x, 14, -6, c.dgrey);
    fill(-9, 14, -6, 9, 14, -6, c.dgrey); for (let x = -8; x <= 8; x += 2) put(x, 13, -6, [c.neonP, c.neonB, c.lamp][((x+8)/2)%3]);
    // stage backdrop: a phone showing the app
    fill(-4, 2, -6, 4, 16, -5, c.black); fill(-3, 4, -5, 3, 14, -5, c.white);
    fill(-3, 12, -5, 3, 14, -5, c.purple); fill(-2, 13, -5, 0, 13, -5, c.white);
    fill(-2, 9, -5, 2, 10, -5, c.pink); fill(-2, 6, -5, 2, 7, -5, c.neonG); put(0, 3, -5, c.grey);
    for (const x of [-7, 7]) { fill(x-1, 2, -4, x+1, 7, -3, c.black); fill(x, 3, -3, x, 3, -3, c.grey); fill(x, 6, -3, x, 6, -3, c.grey); }
  }
  function street() {
    const { put, fill } = brush(P.street);
    // Flip N Match arcade machine
    fill(-10, 0, -5, -5, 11, -1, c.purple); fill(-9, 0, 0, -6, 3, 0, c.purple); fill(-10, 4, 0, -5, 4, 1, c.black); put(-9, 5, 1, c.red); put(-9, 6, 1, c.red); put(-7, 5, 1, c.yellow); put(-6, 5, 1, c.neonB);
    fill(-9, 6, -1, -6, 9, -1, c.black); for (const [x, y, k] of [[-9,9,c.neonG],[-7,9,c.lamp],[-8,7,c.neonP],[-6,7,c.neonB]]) put(x, y, -1, k);
    fill(-10, 11, 0, -5, 12, 0, c.lamp); fill(-10, 13, -5, -5, 13, 0, c.redD);
    // ThriftGaming shop
    fill(-3, 0, -6, 3, 6, -1, c.cream); fill(-4, 7, -7, 4, 7, 0, c.green); fill(-3, 8, -6, 3, 8, -1, c.green);
    for (let x = -3; x <= 3; x++) { put(x, 5, 0, x%2 ? c.green : c.white); put(x, 4, 1, x%2 ? c.green : c.white); }
    fill(-2, 1, -1, 0, 3, -1, c.win); fill(2, 0, -1, 2, 3, -1, c.woodD);
    fill(-2, 9, -3, 2, 11, -3, c.black); put(-1, 10, -2, c.grey); fill(-2, 10, -2, 0, 10, -2, c.grey); put(-1, 11, -2, c.grey); put(-1, 9, -2, c.grey); put(2, 11, -2, c.red); put(1, 10, -2, c.neonG);
    // Canada Courrier post office
    fill(5, 0, -6, 11, 6, -1, c.brick); fill(4, 7, -7, 11, 7, 0, c.white); fill(5, 8, -6, 11, 8, -1, c.red); fill(6, 9, -5, 10, 9, -2, c.red);
    fill(6, 1, -1, 7, 3, -1, c.win); fill(9, 0, -1, 9, 3, -1, c.white); fill(6, 5, 0, 10, 6, 0, c.white); put(7, 6, 0, c.red); put(9, 6, 0, c.red); put(8, 5, 0, c.red);
    fill(5, 0, 1, 6, 1, 2, c.card); put(5, 1, 2, c.tape); fill(7, 0, 1, 7, 0, 1, c.card); fill(5, 2, 1, 5, 2, 1, c.card); fill(10, 0, 2, 11, 2, 3, c.red);
  }
  function campus() {
    const { put, fill } = brush(P.campus);
    fill(-11, 0, -7, 10, 0, 0, c.grey); fill(-11, 1, -7, 10, 9, -2, c.brick);
    for (let x = -10; x <= 9; x += 3) for (const y of [2, 6]) if (Math.abs(x+.5) > 4) fill(x, y, -2, x+1, y+1, -2, c.win);
    for (let z = -6; z <= -3; z += 3) for (const y of [2, 6]) { fill(-11, y, z, -11, y+1, z, c.win); fill(10, y, z, 10, y+1, z, c.win); }
    fill(-12, 10, -8, 11, 10, -1, c.white); fill(-11, 11, -7, 10, 11, -2, c.garnet);
    // portico
    fill(-5, 0, -1, 4, 0, 2, c.white); fill(-4, 0, 3, 3, 0, 3, c.grey); for (const x of [-5, -2, 1, 4]) fill(x, 1, 1, x, 8, 1, c.white);
    fill(-5, 9, -1, 4, 10, 2, c.white); fill(-4, 11, -1, 3, 11, 2, c.white); fill(-3, 12, -1, 2, 12, 1, c.white); fill(-1, 13, -1, 0, 13, 1, c.white);
    fill(-1, 1, -2, 0, 5, -2, c.garnet); fill(-4, 2, -2, -3, 4, -2, c.win); fill(2, 2, -2, 3, 4, -2, c.win);
    // dome
    fill(-3, 12, -6, 2, 14, -2, c.white); for (let y = 0; y < 5; y++) { const r = [3.3, 3.2, 2.8, 2, 1][y]; for (let x = -4; x <= 3; x++) for (let z = -4; z <= 3; z++) if (Math.hypot(x+.5, z+.5) < r) put(x, 15+y, z-3.5+.5|0, c.copper); }
    fill(-1, 20, -4, -1, 23, -4, c.dgrey); fill(0, 22, -4, 2, 23, -4, c.garnet);
    for (const x of [-9, 8]) { fill(x, 0, 4, x, 2, 4, c.black); put(x, 3, 4, c.lamp); }
  }
  function contact() {
    const { put, fill } = brush(P.contact);
    const disc = (r, y, col, cx = -3, cz = -3) => { for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) if (Math.hypot(x, z) <= r) put(cx+x, y, cz+z, col); };
    disc(5.2, 0, c.rock[0]); disc(4.6, 1, c.rock[1]);
    for (let y = 2; y < 20; y++) disc(3.6 - y*.06, y, Math.floor((y-2)/4) % 2 ? c.red : c.white);
    disc(4, 20, c.black); disc(2.2, 21, c.lamp); disc(2.2, 22, c.lamp); disc(2.2, 23, c.lamp); disc(3.1, 24, c.redD); disc(2.1, 25, c.redD); disc(1, 26, c.redD); put(-3, 27, -3, c.black);
    fill(-4, 2, 0, -2, 5, 0, c.woodD); fill(-3, 9, 0, -3, 10, 0, c.win); fill(-3, 14, 0, -3, 15, 0, c.win);
    // mailbox
    fill(5, 0, 4, 5, 3, 4, c.woodD); fill(4, 4, 2, 6, 6, 6, c.navy); fill(4, 7, 3, 6, 7, 5, c.navy); fill(4, 5, 6, 6, 5, 6, c.cream); fill(7, 5, 3, 7, 8, 3, c.red); fill(7, 7, 4, 7, 8, 4, c.red);
  }

  // ---------- lamp light, spread like water through open air ----------
  function flood() {
    const q = [];
    for (let i = 0; i < grid.length; i++) if (grid[i] && Vox.PAL[grid[i]].glow > .5) { lightG[i] = Vox.PAL[grid[i]].glow > .9 ? 14 : 10; q.push(i); }
    const D = [1, -1, W, -W, W*W, -W*W];
    for (let h = 0; h < q.length; h++) { const i = q[h], l = lightG[i] - 1; if (l < 1) continue; for (const d of D) { const n = i+d; if (n < 0 || n >= grid.length || grid[n] || lightG[n] >= l) continue; lightG[n] = l; q.push(n); } }
  }
  function shoreMap() {
    const land = new Float32Array(W*W), out = new Uint8Array(W*W), R = 9;
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) land[x+W*z] = at(x, 3, z) ? 0 : 99;
    // chamfer distance
    const g = (x, z) => x < 0 || z < 0 || x >= W || z >= W ? 99 : land[x+W*z];
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) land[x+W*z] = Math.min(g(x,z), g(x-1,z)+1, g(x,z-1)+1, g(x-1,z-1)+1.4, g(x+1,z-1)+1.4);
    for (let z = W-1; z >= 0; z--) for (let x = W-1; x >= 0; x--) land[x+W*z] = Math.min(g(x,z), g(x+1,z)+1, g(x,z+1)+1, g(x+1,z+1)+1.4, g(x-1,z+1)+1.4);
    for (let i = 0; i < W*W; i++) out[i] = 255*Math.max(0, 1-land[i]/R);
    return out;
  }

  terrain(); plant();
  home(); dnd(); tsb(); engine(); nutrivue(); data(); camera(); events(); street(); campus(); contact();
  flood();

  window.World = { W, H, MID, G, SEA, RING, grid, at, light, set, I, places, P, c, rad, toWorld, noise, rnd, shore: shoreMap(), ground };
})();
