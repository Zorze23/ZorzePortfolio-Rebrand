/* Voxel renderer for the island. Plain WebGL2, no libraries.
   Chunked meshes with hidden-face culling, per-vertex ambient occlusion,
   flood-filled lamp light and one crisp shadow map for the whole island. */
(function () {
  'use strict';

  // ---------- small maths ----------
  const M4 = {
    ident: () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]),
    mul(a, b, o = new Float32Array(16)) {
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
        o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
      return o;
    },
    persp(fov, asp, n, f, sx, sy) {
      const t = 1 / Math.tan(fov / 2), o = new Float32Array(16);
      o[0] = t/asp; o[5] = t; o[8] = -sx; o[9] = -sy; o[10] = (f+n)/(n-f); o[11] = -1; o[14] = 2*f*n/(n-f);
      return o;
    },
    ortho(r, n, f) {
      const o = M4.ident(); o[0] = 1/r; o[5] = 1/r; o[10] = -2/(f-n); o[14] = -(f+n)/(f-n); return o;
    },
    look(e, t, up) {
      let zx = e[0]-t[0], zy = e[1]-t[1], zz = e[2]-t[2], l = Math.hypot(zx, zy, zz); zx/=l; zy/=l; zz/=l;
      let xx = up[1]*zz-up[2]*zy, xy = up[2]*zx-up[0]*zz, xz = up[0]*zy-up[1]*zx; l = Math.hypot(xx, xy, xz); xx/=l; xy/=l; xz/=l;
      const yx = zy*xz-zz*xy, yy = zz*xx-zx*xz, yz = zx*xy-zy*xx;
      return new Float32Array([xx,yx,zx,0, xy,yy,zy,0, xz,yz,zz,0,
        -(xx*e[0]+xy*e[1]+xz*e[2]), -(yx*e[0]+yy*e[1]+yz*e[2]), -(zx*e[0]+zy*e[1]+zz*e[2]), 1]);
    },
    // translate * rotY * rotX * rotZ * scale
    trs(x, y, z, ry = 0, rx = 0, rz = 0, s = 1) {
      const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz);
      return new Float32Array([
        (cy*cz+sy*sx*sz)*s, cx*sz*s, (-sy*cz+cy*sx*sz)*s, 0,
        (-cy*sz+sy*sx*cz)*s, cx*cz*s, (sy*sz+cy*sx*cz)*s, 0,
        sy*cx*s, -sx*s, cy*cx*s, 0, x, y, z, 1]);
    },
    apply(m, x, y, z) {
      const w = m[3]*x+m[7]*y+m[11]*z+m[15];
      return [(m[0]*x+m[4]*y+m[8]*z+m[12])/w, (m[1]*x+m[5]*y+m[9]*z+m[13])/w, (m[2]*x+m[6]*y+m[10]*z+m[14])/w, w];
    }
  };

  // ---------- palette ----------
  const PAL = [null], palIndex = new Map();
  function C(hex, o = {}) {
    const k = hex + (o.glow || 0) + (o.snow ? 's' : '') + (o.jit ?? '');
    if (palIndex.has(k)) return palIndex.get(k);
    const n = parseInt(hex.slice(1), 16);
    if (PAL.length > 255) throw new Error('palette full');
    PAL.push({ r: n >> 16, g: (n >> 8) & 255, b: n & 255, glow: o.glow || 0, snow: o.snow ? 255 : 0, jit: o.jit ?? 0.05 });
    palIndex.set(k, PAL.length - 1);
    return PAL.length - 1;
  }
  const hash = (x, y, z) => {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  // ---------- mesher ----------
  // at(x,y,z) -> palette id or 0; light(x,y,z) -> 0..15
  const buf = { v: new Uint8Array(1 << 20), i: new Uint32Array(1 << 18) };
  function mesh(at, light, x0, y0, z0, x1, y1, z1, minY) {
    let nv = 0, ni = 0, V = buf.v, I = buf.i;
    const p = [0, 0, 0], ao = [0, 0, 0, 0], li = [0, 0, 0, 0];
    for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      const id = at(x, y, z);
      if (!id) continue;
      const c = PAL[id], j = 1 + (hash(x, y, z) - 0.5) * 2 * c.jit;
      const r = Math.min(255, c.r*j), g = Math.min(255, c.g*j), b = Math.min(255, c.b*j);
      for (let d = 0; d < 6; d++) {
        const a = d >> 1, s = d & 1 ? -1 : 1, u = (a+1)%3, v = (a+2)%3;
        const nx = x + (a === 0 ? s : 0), ny = y + (a === 1 ? s : 0), nz = z + (a === 2 ? s : 0);
        if (ny < minY || at(nx, ny, nz)) continue;
        if ((nv + 4) * 12 > V.length) { const t = new Uint8Array(V.length*2); t.set(V); V = buf.v = t; }
        if (ni + 6 > I.length) { const t = new Uint32Array(I.length*2); t.set(I); I = buf.i = t; }
        const l0 = light(nx, ny, nz);
        for (let k = 0; k < 4; k++) {
          const cu = (k === 1 || k === 2) ? 1 : 0, cv = k >= 2 ? 1 : 0, du = cu*2-1, dv = cv*2-1;
          const ux = u === 0 ? du : 0, uy = u === 1 ? du : 0, uz = u === 2 ? du : 0;
          const vx = v === 0 ? dv : 0, vy = v === 1 ? dv : 0, vz = v === 2 ? dv : 0;
          const s1 = at(nx+ux, ny+uy, nz+uz) ? 1 : 0, s2 = at(nx+vx, ny+vy, nz+vz) ? 1 : 0;
          const cc = at(nx+ux+vx, ny+uy+vy, nz+uz+vz) ? 1 : 0;
          ao[k] = s1 && s2 ? 0 : 3 - (s1+s2+cc);
          li[k] = (l0 + (s1 ? l0*.6 : light(nx+ux, ny+uy, nz+uz)) + (s2 ? l0*.6 : light(nx+vx, ny+vy, nz+vz)) + (cc ? l0*.6 : light(nx+ux+vx, ny+uy+vy, nz+uz+vz))) / 4;
          p[0] = x; p[1] = y; p[2] = z; if (s > 0) p[a]++; p[u] += cu; p[v] += cv;
          const o = (nv + k) * 12;
          V[o] = p[0]; V[o+1] = p[1]; V[o+2] = p[2]; V[o+3] = d;
          V[o+4] = r; V[o+5] = g; V[o+6] = b; V[o+7] = c.glow*255;
          V[o+8] = ao[k]*85; V[o+9] = li[k]*17; V[o+10] = c.snow; V[o+11] = 0;
        }
        const flip = ao[0]+ao[2] < ao[1]+ao[3];
        const q = flip ? [1,2,3,1,3,0] : [0,1,2,0,2,3];
        for (let k = 0; k < 6; k++) I[ni++] = nv + q[s > 0 ? k : 5-k];
        nv += 4;
      }
    }
    return { v: V.slice(0, nv*12), i: nv < 65536 ? new Uint16Array(I.subarray(0, ni)) : I.slice(0, ni), n: ni };
  }

  // ---------- shaders ----------
  const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW; in vec3 vN; in vec4 vC; in vec3 vL; in vec3 vCell;
uniform vec3 uEye, uSun, uFog; uniform float uNight, uSnow, uFx; uniform mat4 uSM, uDM;
uniform sampler2DShadow uS, uD; uniform float uSt, uFogR;
out vec4 o;
float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float sh(sampler2DShadow t, vec3 p, float st){
  if (any(lessThan(p, vec3(0.))) || any(greaterThan(p, vec3(1.)))) return 1.;
  float s = 0.;
  s += texture(t, p + vec3(-.75,-.25,0.)*st); s += texture(t, p + vec3(.25,-.75,0.)*st);
  s += texture(t, p + vec3(.75,.25,0.)*st);  s += texture(t, p + vec3(-.25,.75,0.)*st);
  return s*.25;
}
void main(){
  if (uFx > .5) { o = vec4(vC.rgb*vC.a, vC.a); return; }
  vec3 N = normalize(vN);
  vec3 alb = vC.rgb;
  if (uSnow > 0. && N.y > .5) {
    float k = hsh(floor(vW.xz + .001)); alb = mix(alb, vec3(.86,.91,.99), smoothstep(k*.8, k*.8+.2, uSnow)*vL.z);
  }
  alb = pow(alb, vec3(2.2));
  // soft bevel so each block reads as a block up close
  vec3 f = abs(fract(vCell) - .5); f = mix(f, vec3(0.), abs(N));
  float edge = smoothstep(.44, .5, max(f.x, max(f.y, f.z)));
  float dist = length(uEye - vW);
  alb *= 1. - .10*edge*smoothstep(110., 40., dist);
  vec3 p = vW + N*.09;
  float ndl = dot(N, uSun), sun = 0.;
  if (ndl > 0.) {
    vec4 a = uSM*vec4(p,1.), b = uDM*vec4(p,1.);
    sun = ndl*min(sh(uS, a.xyz*.5+.5, uSt), sh(uD, b.xyz*.5+.5, 1./1024.));
  }
  float ao = mix(.42, 1., vL.x);
  vec3 sky = mix(vec3(.50,.62,.86), vec3(.085,.11,.26), uNight), gnd = mix(vec3(.42,.36,.33), vec3(.03,.035,.08), uNight);
  vec3 amb = mix(gnd, sky, N.y*.5+.5) * ao;
  amb *= 1. + .12*N.x - .06*N.z;
  vec3 key = mix(vec3(1.14,1.02,.84), vec3(.16,.22,.44), uNight) * sun;
  float l = vL.y; vec3 lamp = vec3(1.5,.80,.30) * l*l * uNight * mix(.7,1.,ao);
  vec3 c = alb*(amb + key + lamp);
  c = mix(c, alb*mix(1.05, 2.1, uNight), vC.a);
  float fog = smoothstep(uFogR, uFogR+210., dist);
  c = mix(pow(c, vec3(1./2.2)), uFog, fog);
  o = vec4(c, 1.);
}`;
  const NORMALS = `const vec3 NN[6]=vec3[6](vec3(1,0,0),vec3(-1,0,0),vec3(0,1,0),vec3(0,-1,0),vec3(0,0,1),vec3(0,0,-1));`;
  const VS = `#version 300 es
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; layout(location=2) in vec4 aL;
uniform mat4 uVP, uM; ${NORMALS}
out vec3 vW; out vec3 vN; out vec4 vC; out vec3 vL; out vec3 vCell;
void main(){ vec4 w = uM*vec4(aP.xyz,1.); vW = w.xyz; vN = mat3(uM)*NN[int(aP.w)]; vC = aC; vL = aL.xyz; vCell = aP.xyz; gl_Position = uVP*w; }`;
  const VSI = `#version 300 es
layout(location=0) in vec4 aP; layout(location=3) in vec4 r0; layout(location=4) in vec4 r1; layout(location=5) in vec4 r2; layout(location=6) in vec4 iC;
uniform mat4 uVP; ${NORMALS}
out vec3 vW; out vec3 vN; out vec4 vC; out vec3 vL; out vec3 vCell;
void main(){ vec4 q = vec4(aP.xyz-.5,1.); vW = vec3(dot(r0,q),dot(r1,q),dot(r2,q));
  vec3 n = NN[int(aP.w)]; vN = vec3(dot(r0.xyz,n),dot(r1.xyz,n),dot(r2.xyz,n)); vC = iC; vL = vec3(1.,0.,0.); vCell = aP.xyz; gl_Position = uVP*vec4(vW,1.); }`;
  const FSD = `#version 300 es
precision mediump float; void main(){}`;
  const VSW = `#version 300 es
layout(location=0) in vec2 aP; uniform mat4 uVP; uniform vec3 uC; out vec3 vW;
void main(){ vW = vec3(uC.x + aP.x*420., 3.35, uC.z + aP.y*420.); gl_Position = uVP*vec4(vW,1.); }`;
  const FSW = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW; out vec4 o;
uniform vec3 uEye, uFog, uSun; uniform float uT, uNight, uFogR, uW; uniform sampler2D uShore; uniform sampler2DShadow uS; uniform mat4 uSM;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*43758.5453); }
void main(){
  vec2 c = floor(vW.xz), q = c + .5;
  float d = texture(uShore, q/uW).r;               // 1 at the shore, 0 in open water
  if (any(lessThan(q, vec2(1.))) || any(greaterThan(q, vec2(uW-1.)))) d = 0.;
  float w = sin(q.x*.21 + uT*.9) + sin(q.y*.27 - uT*.7) + sin((q.x+q.y)*.13 + uT*.5);
  vec3 deep = mix(vec3(.10,.42,.60), vec3(.035,.07,.17), uNight), mid = mix(vec3(.16,.56,.70), vec3(.05,.12,.25), uNight), shal = mix(vec3(.42,.80,.80), vec3(.09,.21,.34), uNight);
  vec3 col = mix(deep, mid, smoothstep(.0,.45,d + w*.05));
  col = mix(col, shal, smoothstep(.45,.95,d + w*.03));
  col += .025*step(1.1, w);
  float band = sin(d*24. - uT*1.6 + h(c)*1.2);
  float foam = step(.72, d)*step(.82, band + (d-.72)*1.7);
  col = mix(col, mix(vec3(.95,.99,1.), vec3(.32,.42,.60), uNight), foam*.85);
  float gl = step(.985, h(c + floor(uT*1.4 + h(c)*9.)));
  col += gl*mix(.22,.10,uNight);
  vec4 s = uSM*vec4(vW,1.); vec3 p = s.xyz*.5+.5; float lit = 1.;
  if (all(greaterThan(p, vec3(0.))) && all(lessThan(p, vec3(1.)))) lit = texture(uS, p);
  col *= mix(1., mix(.68,1.,lit), 1.-uNight*.7);
  float dist = length(uEye-vW);
  o = vec4(mix(col, uFog, smoothstep(uFogR,uFogR+210.,dist)), 1.);
}`;
  const VSB = `#version 300 es
layout(location=0) in vec2 aP; out vec2 v; void main(){ v = aP; gl_Position = vec4(aP, .9999, 1.); }`;
  const FSB = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform vec3 uFog, uTop; uniform mat4 uInv; uniform float uNight, uT;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9,78.2)))*43758.5); }
void main(){
  vec4 a = uInv*vec4(v,1.,1.), b = uInv*vec4(v,-1.,1.); vec3 d = normalize(a.xyz/a.w - b.xyz/b.w);
  vec3 c = mix(uFog, uTop, smoothstep(0.,.55,d.y));
  if (uNight > .01 && d.y > 0.) { vec2 g = vec2(atan(d.z,d.x)*70., d.y*90.), i = floor(g); float r = h(i);
    vec2 f = abs(fract(g)-.5); c += uNight*step(.975,r)*step(max(f.x,f.y), .10+.10*h(i+7.))*(.6+.4*sin(uT*2.+r*90.)); }
  o = vec4(c,1.);
}`;

  class Renderer {
    constructor(canvas, small) {
      const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('no webgl2');
      this.canvas = canvas; this.small = small;
      this.pWorld = this.prog(VS, FS); this.pInst = this.prog(VSI, FS);
      this.pWorldD = this.prog(VS, FSD); this.pInstD = this.prog(VSI, FSD);
      this.pWater = this.prog(VSW, FSW); this.pSky = this.prog(VSB, FSB);
      this.sSize = Math.min(small ? 2048 : 4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
      this.sTex = this.depthTarget(this.sSize); this.dTex = this.depthTarget(1024);
      const quad = gl.createBuffer(); this.quad = gl.createVertexArray();
      gl.bindVertexArray(this.quad); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const cube = mesh((x, y, z) => x === 0 && y === 0 && z === 0 ? 1 : 0, () => 0, 0, 0, 0, 1, 1, 1, -9);
      this.cube = this.upload(cube);
      this.lists = { solid: this.instList(6000), fx: this.instList(400) };
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
      this.sun = [.50, .78, .38]; const l = Math.hypot(...this.sun); this.sun = this.sun.map(v => v/l);
    }
    prog(v, f) {
      const gl = this.gl, p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
        const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
        if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h));
        gl.attachShader(p, h);
      }
      gl.linkProgram(p);
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
      return { p, u };
    }
    depthTarget(n) {
      const gl = this.gl, t = gl.createTexture(), f = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
      gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { t, f, n, m: M4.ident() };
    }
    upload(m, old) {
      const gl = this.gl;
      if (old) { gl.deleteBuffer(old.vb); gl.deleteBuffer(old.ib); gl.deleteVertexArray(old.vao); }
      const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.UNSIGNED_BYTE, false, 12, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 12, 4);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 12, 8);
      gl.bindVertexArray(null);
      return { vao, vb, ib, n: m.n, t: m.i.BYTES_PER_ELEMENT === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT };
    }
    instList(max) {
      const gl = this.gl, vao = gl.createVertexArray(), b = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cube.vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.UNSIGNED_BYTE, false, 12, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.cube.ib);
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, max*64, gl.DYNAMIC_DRAW);
      for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(3+i); gl.vertexAttribPointer(3+i, 4, gl.FLOAT, false, 64, i*16); gl.vertexAttribDivisor(3+i, 1); }
      gl.bindVertexArray(null);
      return { vao, b, d: new Float32Array(max*16), n: 0, max };
    }
    // one box: matrix m, centre c, size s, colour [r,g,b] 0..1, a = glow (solid) or alpha (fx)
    box(list, m, cx, cy, cz, sx, sy, sz, col, a = 0) {
      const L = this.lists[list]; if (L.n >= L.max) return;
      const d = L.d, o = L.n++ * 16;
      for (let r = 0; r < 3; r++) {
        d[o+r*4] = m[r]*sx; d[o+r*4+1] = m[4+r]*sy; d[o+r*4+2] = m[8+r]*sz;
        d[o+r*4+3] = m[r]*cx + m[4+r]*cy + m[8+r]*cz + m[12+r];
      }
      d[o+12] = col[0]; d[o+13] = col[1]; d[o+14] = col[2]; d[o+15] = a;
    }
    model(w, h, d, fn) {
      const g = new Uint8Array(w*h*d), at = (x, y, z) => x < 0 || y < 0 || z < 0 || x >= w || y >= h || z >= d ? 0 : g[x + w*(z + d*y)];
      const put = (x, y, z, c) => { if (x >= 0 && y >= 0 && z >= 0 && x < w && y < h && z < d) g[x + w*(z + d*y)] = c; };
      const fill = (x0, y0, z0, x1, y1, z1, c) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, c); };
      fn(put, fill, at);
      const m = this.upload(mesh(at, () => 0, 0, 0, 0, w, h, d, -9));
      m.w = w; m.h = h; m.d = d; return m;
    }
    shore(data, w) {
      const gl = this.gl, t = this.shoreTex = gl.createTexture(); this.W = w;
      gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, w, 0, gl.RED, gl.UNSIGNED_BYTE, data);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    lightMatrix(c, r) {
      const s = this.sun, e = [c[0]+s[0]*150, c[1]+s[1]*150, c[2]+s[2]*150];
      return M4.mul(M4.ortho(r, 10, 300), M4.look(e, c, [0, 1, 0]));
    }
    upInst() {
      const gl = this.gl;
      for (const k in this.lists) { const L = this.lists[k]; if (!L.n) continue; gl.bindBuffer(gl.ARRAY_BUFFER, L.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, L.d, 0, L.n*16); }
    }
    drawInst(k) { const L = this.lists[k], gl = this.gl; if (!L.n) return; gl.bindVertexArray(L.vao); gl.drawElementsInstanced(gl.TRIANGLES, 36, this.cube.t, 0, L.n); }
    // s: scene { chunks:[{mesh,m}], models:[{mesh,m}], staticDirty, focus, eye, view, proj, night, snow, fog, top, t, dynR }
    render(s) {
      const gl = this.gl; this.upInst();
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      const pass = (T, chunks, models, inst) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, T.f); gl.viewport(0, 0, T.n, T.n); gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(this.pWorldD.p); gl.uniformMatrix4fv(this.pWorldD.u.uVP, false, T.m);
        for (const L of [chunks, models]) for (const c of L) { if (!c.mesh.n) continue; gl.uniformMatrix4fv(this.pWorldD.u.uM, false, c.m); gl.bindVertexArray(c.mesh.vao); gl.drawElements(gl.TRIANGLES, c.mesh.n, c.mesh.t, 0); }
        if (inst) { gl.useProgram(this.pInstD.p); gl.uniformMatrix4fv(this.pInstD.u.uVP, false, T.m); this.drawInst('solid'); }
      };
      if (s.staticDirty) { this.sTex.m = this.lightMatrix([s.W/2, 12, s.W/2], 86); pass(this.sTex, s.chunks, [], false); }
      this.dTex.m = this.lightMatrix(s.focus, s.dynR); pass(this.dTex, [], s.models, true);
      gl.disable(gl.POLYGON_OFFSET_FILL);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const vp = this.vp = M4.mul(s.proj, s.view);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sTex.t);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.dTex.t);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.shoreTex);
      const common = P => { const u = P.u; gl.useProgram(P.p);
        gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform3fv(u.uEye, s.eye); gl.uniform3fv(u.uFog, s.fog);
        if (u.uSun) gl.uniform3fv(u.uSun, this.sun); gl.uniform1f(u.uNight, s.night); gl.uniform1f(u.uFogR, s.fogR); if (u.uSnow) gl.uniform1f(u.uSnow, s.snow);
        gl.uniformMatrix4fv(u.uSM, false, this.sTex.m); gl.uniform1i(u.uS, 0); if (u.uSt) gl.uniform1f(u.uSt, 1/this.sSize);
        if (u.uD) { gl.uniform1i(u.uD, 1); gl.uniformMatrix4fv(u.uDM, false, this.dTex.m); } };
      common(this.pWorld);
      gl.uniform1f(this.pWorld.u.uFx, 0);
      for (const c of s.chunks) { if (!c.mesh.n || !this.visible(vp, c)) continue; gl.uniformMatrix4fv(this.pWorld.u.uM, false, c.m); gl.bindVertexArray(c.mesh.vao); gl.drawElements(gl.TRIANGLES, c.mesh.n, c.mesh.t, 0); }
      for (const c of s.models) { gl.uniformMatrix4fv(this.pWorld.u.uM, false, c.m); gl.bindVertexArray(c.mesh.vao); gl.drawElements(gl.TRIANGLES, c.mesh.n, c.mesh.t, 0); }
      common(this.pInst); gl.uniform1f(this.pInst.u.uFx, 0); this.drawInst('solid');

      gl.disable(gl.CULL_FACE);
      common(this.pWater); const w = this.pWater.u;
      gl.uniform1i(w.uShore, 2); gl.uniform1f(w.uT, s.t); gl.uniform1f(w.uW, this.W); gl.uniform3f(w.uC, s.W/2, 0, s.W/2);
      gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.depthFunc(gl.LEQUAL); gl.useProgram(this.pSky.p); const k = this.pSky.u;
      gl.uniform3fv(k.uFog, s.fog); gl.uniform3fv(k.uTop, s.top); gl.uniformMatrix4fv(k.uInv, false, this.invert(vp)); gl.uniform1f(k.uNight, s.night); gl.uniform1f(k.uT, s.t);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthFunc(gl.LESS);

      if (this.lists.fx.n) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.CULL_FACE);
        common(this.pInst); gl.uniform1f(this.pInst.u.uFx, 1); this.drawInst('fx');
        gl.disable(gl.BLEND); gl.depthMask(true);
      }
      gl.enable(gl.CULL_FACE); gl.bindVertexArray(null);
      this.lists.solid.n = 0; this.lists.fx.n = 0;
    }
    visible(vp, c) {
      if (!c.r) return true;
      const x = c.c[0], y = c.c[1] + c.m[13], z = c.c[2], r = c.r;
      for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
        const a = vp[3]+s*vp[i], b = vp[7]+s*vp[4+i], d = vp[11]+s*vp[8+i], e = vp[15]+s*vp[12+i];
        if ((a*x+b*y+d*z+e)/Math.hypot(a, b, d) < -r) return false;
      }
      return true;
    }
    invert(m) {
      const o = new Float32Array(16), a = Array.from(m), e = Array.from(M4.ident());
      for (let i = 0; i < 4; i++) {
        let p = i; for (let r = i+1; r < 4; r++) if (Math.abs(a[i*4+r]) > Math.abs(a[i*4+p])) p = r;
        if (p !== i) for (let c = 0; c < 4; c++) { let t = a[c*4+i]; a[c*4+i] = a[c*4+p]; a[c*4+p] = t; t = e[c*4+i]; e[c*4+i] = e[c*4+p]; e[c*4+p] = t; }
        const d = a[i*4+i]; for (let c = 0; c < 4; c++) { a[c*4+i] /= d; e[c*4+i] /= d; }
        for (let r = 0; r < 4; r++) if (r !== i) { const f = a[i*4+r]; for (let c = 0; c < 4; c++) { a[c*4+r] -= f*a[c*4+i]; e[c*4+r] -= f*e[c*4+i]; } }
      }
      o.set(e); return o;
    }
  }
  window.Vox = { M4, C, PAL, hash, mesh, Renderer };
})();
