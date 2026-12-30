// World: road spline, terrain, trees, signs, snow, sky and post-processing.
'use strict';
const T = THREE;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
let seed = 80; const srnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  return lerp(lerp(hash(i, j), hash(i + 1, j), f), lerp(hash(i, j + 1), hash(i + 1, j + 1), f), g);
};

// ---- Forecast locked in: Donner Summit, Tue night Dec 29 2026 ----
const WX = { tempF: 26, windMs: 10, gustMs: 27.7, rho: 1.05 };

const at = (A, s) => { const f = clamp(s / ROAD.step, 0, N - 1.001), i = f | 0; return lerp(A[i], A[i + 1], f - i); };
// World position of a road coordinate. Right of travel is (-cos h, sin h).
function roadPos(s, lat, out) {
  const h = at(PH, s); out.x = at(PX, s) - Math.cos(h) * lat; out.z = at(PZ, s) + Math.sin(h) * lat; out.y = at(PY, s); out.h = h; return out;
}
function project(x, z, hint) {
  let i = clamp(Math.round(hint / ROAD.step), 1, N - 2);
  const d = k => (PX[k] - x) ** 2 + (PZ[k] - z) ** 2;
  while (i < N - 2 && d(i + 1) < d(i)) i++; while (i > 1 && d(i - 1) < d(i)) i--;
  const h = PH[i], dx = x - PX[i], dz = z - PZ[i];
  return { s: i * ROAD.step + dx * Math.sin(h) + dz * Math.cos(h), lat: -dx * Math.cos(h) + dz * Math.sin(h) };
}
function iceAt(s, x) { return sstep(.3, .65, Math.sin(s * .013 + 1.7) * Math.sin(s * .0057 + .4) + .35 * Math.sin(x * .6 + s * .05) + at(BR, s) * .5); }
// Wind-packed drifts lying across the lanes: heavy drag, a little less grip.
function driftAt(s, x) { return sstep(.55, .85, Math.sin(s * .021 + x * .11 + 2.1) * Math.sin(s * .0083 + .9) + .12 * Math.sin(x * .9 + s * .09)); }
// Hillside or drop-off beyond the plowed berm, following which side the canyon is really on.
function slope(s, e, up, n1, n2) {
  const cliff = sstep(.38, .72, noise(s * .0065 + n1, 9)); if (up > 0) return e * lerp(.22, 1.5, cliff * up) * (e > 45 ? .5 + 22.5 / e : 1) * (.75 + .5 * noise(s * .02, n2));
  return e * .62 * up * (.8 + .4 * noise(s * .015 + n1, 4));
}
// Truckee sits on level ground: 0 on the highway, 1 in town.
const flatK = (s, lat) => s < ROAD.ta - 16 ? 0 : sstep(ROAD.ta - 16, ROAD.ta - 2, s) * (1 - sstep(ROAD.ta + 432, ROAD.ta + 452, s)) * (1 - sstep(59, 74, lat)) * (1 - sstep(63, 78, -lat));
function terrainH(s, lat) {
  const right = lat > 8.3; if (!right && lat > -25) return 0; const fl = flatK(s, lat); if (fl > .999) return 0;
  const d = right ? lat - 8.3 : -25 - lat, br = at(BR, s), e = Math.max(0, d - (right ? 6 : 5)), up = at(right ? RU : LU, s), q = right ? 0 : 40;
  let h = (right ? 2 : 1.7) * sstep(0, 1.6, d) * (.85 + .4 * noise(s * .11, 3 + q)) + slope(s, e, up, q, lat * .03) + (noise(s * .06, lat * .09 + q) - .5) * Math.min(7, e * .35) + (noise(s * .2, lat * .22) - .5) * Math.min(1.8, e * .14);
  // American River canyon under the Foresthill Bridge
  if (right) { const c = sstep(ROAD.start + 470 * ROAD.k, ROAD.start + 340 * ROAD.k, s); h = lerp(h, .8 * sstep(0, 1.2, d) - 62 * sstep(2.5, 40, d) + Math.min(5, d * .12) * noise(s * .05, lat * .06), c * sstep(ROAD.start + 15, ROAD.start + 85, s)); }
  h *= 1 - fl; return lerp(h, -13 * sstep(.1, .6, d) + (noise(s * .1, lat * .1) - .5) * 2 + Math.max(0, d - 24) * .1, br);
}

// ---- Shared GLSL ----
// Height of the plowed ridge between the two directions of I-80. It drifts sideways, varies from knee-high to hood-high, and has gaps.
function bermH(s, lat) {
  if (lat > -4.6 || lat < -11.6 || s > ROAD.ta - 6) return 0; const c = -8.05 + (noise(s * .021, 61) - .5) * 1.5, w = .85 + 1.7 * noise(s * .034, 47), d = Math.abs(lat - c) / w; if (d >= 1) return 0;
  const big = noise(s * .017, 83), H = .82 * (.25 + 1.45 * Math.pow(noise(s * .047, 29), 1.4) + .5 * noise(s * .21, 13)) * sstep(.2, .42, big); return H * Math.pow(1 - d * d, 1.15) * (.72 + .56 * noise(s * .55, lat * 1.3 + 9)) * (1 - at(BR, s)) * lerp(.4, 1, sstep(ROAD.start + 60, ROAD.start + 260, s));
}
const GN = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
// Smooth noise is read from one small tiling texture: far cheaper than computing it for every pixel.
uniform sampler2D uN; float vn(vec2 p){return texture2D(uN,p*.0625).g;} float fb(vec2 p){return texture2D(uN,p*.0625).r;}
// Around the starting line it is still raining: 1 where the ground is bare and wet, 0 where snow has settled.
uniform vec4 uBare; float bareK(vec2 p){return uBare.w>0.?1.-smoothstep(uBare.z,uBare.w,distance(p,uBare.xy)+(vn(p*.11)-.5)*46.):0.;}
`;
const U = { time: { value: 0 }, gust: { value: 0 }, br: { value: new T.Vector4() }, bare: { value: new T.Vector4(0, 0, 0, 0) }, noise: { value: null } };
{ // Red: four octaves. Green: one octave. Tiles every 16 units.
  const n = 512, px = new Uint16Array(n * n * 4), P0 = 16, lat = (x, y, p, k) => hash(((x % p) + p) % p + k * 31, ((y % p) + p) % p + k * 57), v = (x, y, p, k) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return lerp(lerp(lat(i, j, p, k), lat(i + 1, j, p, k), f), lerp(lat(i, j + 1, p, k), lat(i + 1, j + 1, p, k), f), g); }, hf = T.DataUtils.toHalfFloat;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n * P0, y = j / n * P0, a = v(x, y, 16, 0), k = (j * n + i) * 4; px[k] = hf(a * .5 + v(x * 2, y * 2, 32, 1) * .28 + v(x * 4, y * 4, 64, 2) * .15 + v(x * 8, y * 8, 128, 3) * .07); px[k + 1] = hf(a); px[k + 3] = hf(1); }
  const t = new T.DataTexture(px, n, n, T.RGBAFormat, T.HalfFloatType); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; U.noise.value = t;
}

function patch(mat, vert, color, rough, norm, decl = '', glowx = '') {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uT = U.time; sh.uniforms.uG = U.gust; sh.uniforms.uBr = U.br; sh.uniforms.uBare = U.bare; sh.uniforms.uN = U.noise;
    sh.vertexShader = 'attribute vec2 rc;varying vec2 vRC;varying vec3 vWN;varying vec3 vWP;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vert);
    sh.fragmentShader = 'uniform float uT,uG;uniform vec4 uBr;varying vec2 vRC;varying vec3 vWN;varying vec3 vWP;\n' + GN + decl + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + color)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + norm).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + glowx);
  };
  return mat;
}
const V_STATIC = 'vRC=rc;vWN=normal;vWP=position;';

const roadMat = patch(new T.MeshStandardMaterial({ color: 0xffffff, roughness: .8, envMapIntensity: .7 }), V_STATIC, `
  float s=vRC.x,x=vRC.y; float brg=max(step(uBr.x,s)*step(s,uBr.y),step(uBr.z,s)*step(s,uBr.w));
  float big=fb(vec2(s*.035,x*.22)),fine=fb(vec2(s*.6,x*2.4)),grit=vn(vec2(s*7.,x*9.));
  float lane=mod(x+5.55,3.7)-1.85, inl=step(abs(x),5.6);
  float rut=(exp(-pow((abs(lane)-.82)/.27,2.)))*inl;
  float pile=smoothstep(.55,.85,sin(s*.021+x*.11+2.1)*sin(s*.0083+.9)+.12*sin(x*.9+s*.09));
  float wear=rut*smoothstep(.34,.8,big+.12*sin(s*.02))*(.4+.5*fine)*(1.-pile);
  float ice=smoothstep(.3,.65,sin(s*.013+1.7)*sin(s*.0057+.4)+.35*sin(x*.6+s*.05)+brg*.5)*inl;
  vec3 snow=mix(vec3(.60,.66,.73),vec3(.86,.9,.95),fine*.7+big*.4);
  vec3 asph=mix(vec3(.045,.05,.058),vec3(.13,.14,.155),grit);
  vec3 c=mix(snow,asph,clamp(wear*1.15,0.,.9));
  c=mix(c,vec3(.17,.24,.31),ice*.72);
  float dash=step(mod(s,14.6),3.8)*(1.-smoothstep(.06,.09,abs(abs(x)-1.85)));
  float edgeL=1.-smoothstep(.06,.1,abs(x-5.62)),edgeY=1.-smoothstep(.06,.1,abs(x+5.62));
  float vis=smoothstep(.36,.62,fine+wear*.5+ice*.2);
  c=mix(c,vec3(.95),dash*vis*.8);c=mix(c,vec3(.92),edgeL*vis*.6);c=mix(c,vec3(.95,.62,.08),edgeY*vis*.8);
  float dr=fb(vec2(s*.16+uT*(1.1+uG*2.6),x*.75-uT*(1.5+uG*2.)+2.*vn(vec2(s*.05,x*.1+uT*.3))));
  float drift=smoothstep(.44,.7,dr)*(.55+.45*uG);
  c=mix(c,vec3(.86,.91,.97),drift*.85); c=mix(c,vec3(.80,.86,.93)*(.86+.22*fb(vec2(s*.9+x*.6,x*1.1))),pile*.95);
  c=mix(c,snow,smoothstep(5.8,7.4,abs(x))*.95);
  float jt=brg*(1.-smoothstep(.10,.16,abs(mod(s,18.)-9.))); c=mix(c,mix(vec3(.24,.25,.26),vec3(.5,.52,.54),fine),brg*.4); c=mix(c,vec3(.03),jt*.9);
  float wet=bareK(vWP.xz); if(wet>0.){ vec3 w=mix(vec3(.022,.026,.032),vec3(.06,.066,.074),grit*.7+big*.3); w=mix(w,vec3(.72),dash*.85); w=mix(w,vec3(.7),edgeL*.8); w=mix(w,vec3(.72,.46,.05),edgeY*.85); w=mix(w,vec3(.05,.047,.04),smoothstep(6.4,7.6,abs(x))*.7); c=mix(c,w,wet); }
  diffuseColor.rgb=c;`,
  'roughnessFactor=mix(mix(mix(.92,.42,clamp(wear,0.,1.)),.1,ice*(1.-drift)),mix(.12,.5,smoothstep(.4,.7,big+.25*fine)),wet);',
  `{float e=.12;float a=fb(vec2(s*.6,x*2.4)),b=fb(vec2((s+e)*.6,x*2.4)),d=fb(vec2(s*.6,(x+e)*2.4));
   float amt=((1.-ice)*1.1+pile*1.6)*(1.-wet*.88); normal=normalize(normal+mat3(viewMatrix)*vec3((a-b),0.,(a-d))*amt);}`);

const snowMat = patch(new T.MeshLambertMaterial({ color: 0xffffff }), V_STATIC, `
  float n=fb(vWP.xz*.35),n2=fb(vWP.xz*2.2);
  float st=1.-normalize(vWN).y; float rock=smoothstep(.27,.40,st+(n-.5)*.28)*smoothstep(13.,20.,abs(vRC.y+(vRC.y<0.?8.:0.)));
  vec3 c=mix(vec3(.66,.72,.80),vec3(.90,.94,.98),n*.7+n2*.35);
  float dirt=(1.-smoothstep(8.3,10.2,abs(vRC.y)))*smoothstep(.35,.7,n2)*.45; c=mix(c,vec3(.33,.34,.35),dirt);
  vec3 g=mix(vec3(.14,.145,.155),vec3(.36,.36,.37),fb(vWP.xy*vec2(1.3,2.6)+vWP.z)); 
  c=mix(c,g,rock*.92); float wet=bareK(vWP.xz); if(wet>0.)c=mix(c,mix(mix(vec3(.075,.062,.042),vec3(.055,.085,.035),smoothstep(.35,.65,n)),vec3(.12,.11,.075),n2*.6),wet*(1.-rock*.8)); diffuseColor.rgb=c;`,
  '',
  `{float e=.15;float a=fb(vWP.xz*1.3),b=fb((vWP.xz+vec2(e,0.))*1.3),d=fb((vWP.xz+vec2(0.,e))*1.3);
   normal=normalize(normal+mat3(viewMatrix)*vec3(a-b,0.,a-d)*(1.4+rock*3.));}`, '', 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.115,.145,.185);');

// Props that collect snow on whatever faces up.
function snowcap(opts, amt = 1, stepA = .35, stepB = .7) {
  const m = new T.MeshStandardMaterial(opts);
  m.onBeforeCompile = sh => {
    sh.uniforms.uSn = m.userData.sn = { value: amt }; sh.uniforms.uN = U.noise; sh.uniforms.uBare = U.bare;
    sh.vertexShader = 'varying vec3 vWN2;varying vec3 vOP;varying vec2 vBP;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vOP=position; vec3 wn2=normal; vec4 bp=vec4(position,1.);
      #ifdef USE_INSTANCING
      wn2=mat3(instanceMatrix)*wn2; bp=instanceMatrix*bp;
      #endif
      vBP=(modelMatrix*bp).xz; vWN2=normalize(mat3(modelMatrix)*wn2);`);
    sh.fragmentShader = 'uniform float uSn;varying vec3 vWN2;varying vec3 vOP;varying vec2 vBP;\n' + GN + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      float cap=smoothstep(${stepA.toFixed(2)},${stepB.toFixed(2)},normalize(vWN2).y+(fb(vOP.xz*3.+vOP.y)-.5)*.6)*uSn*(1.-bareK(vBP));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.91,.97),cap);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.95,cap);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-cap;');
  };
  return m;
}

function geo(pos, idx, extra) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  if (extra) for (const k in extra) g.setAttribute(k, new T.Float32BufferAttribute(extra[k][0], extra[k][1]));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function mergeGeos(list) { // [geometry, hexColour]
  const pos = [], nor = [], col = [], c = new T.Color();
  for (let [g, hex] of list) {
    g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = g.attributes.normal; c.set(hex);
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(c.r, c.g, c.b); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}
const box = (w, h, d, x = 0, y = 0, z = 0) => new T.BoxGeometry(w, h, d).translate(x, y, z);

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
const glowTex = canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
function glow(color, size, op = 1) {
  const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: op, fog: true }));
  s.scale.setScalar(size); return s;
}
const SIGNFONT = 'Overpass, "Highway Gothic", "Arial Narrow", Arial, sans-serif';
function signTex(kind, lines, w = 1024, h = 512) {
  const pal = { green: ['#00633c', '#fff'], chain: ['#f2b705', '#111'], brown: ['#5b3416', '#fff'], led: ['#0b0b0a', '#ffb02e'] }[kind];
  return canvasTex(w, h, x => {
    x.fillStyle = pal[0]; x.fillRect(0, 0, w, h);
    if (kind !== 'led') { x.strokeStyle = pal[1]; x.lineWidth = 12; x.beginPath(); x.roundRect(16, 16, w - 32, h - 32, 40); x.stroke(); }
    x.fillStyle = pal[1]; x.textAlign = 'center'; x.textBaseline = 'middle';
    lines.forEach((l, i) => { let f = Math.min(h / lines.length * .72, 190); do { x.font = `800 ${f}px ${kind === 'led' ? '"Courier New",monospace' : SIGNFONT}`; f -= 4; } while (x.measureText(l).width > w * .88); x.fillText(l, w / 2, h * (i + .5) / lines.length + (kind === 'led' ? 0 : 10)); });
    if (kind === 'led') { x.fillStyle = 'rgba(0,0,0,.5)'; for (let i = 0; i < w; i += 8) x.fillRect(i, 0, 2, h); for (let i = 0; i < h; i += 8) x.fillRect(0, i, w, 2); }
  });
}

const FOGC = new T.Color(0x4d6277);
function buildWorld(scene) {
  const world = { chunks: [] };
  scene.fog = new T.FogExp2(FOGC.getHex(), .0075); scene.background = null;
  // Sky dome: storm cloud base glowing faintly.
  const sky = new T.Mesh(new T.SphereGeometry(900, 24, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: { uT: U.time, uN: U.noise, c: { value: scene.fog.color } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: GN + 'uniform float uT;uniform vec3 c;varying vec3 d;void main(){vec3 n=normalize(d);float y=max(n.y,0.);float k=fb(n.xz/(y+.22)*1.3+uT*.05);vec3 a=mix(c,c*vec3(.7,.73,.79)*(0.7+k*.75),smoothstep(.05,.75,y));gl_FragColor=vec4(a,1.);}'
  })); sky.frustumCulled = false; sky.renderOrder = 3; scene.add(sky); world.sky = sky;

  const hemi = new T.HemisphereLight(0x8fa9c6, 0x4a5868, 1.12), dir = new T.DirectionalLight(0xa9bfd8, .6); dir.position.set(40, 80, -30); scene.add(hemi, dir); world.hemi = hemi;

  world.build = () => buildRoute(scene, world);
  // Draw only what the camera can see through the fog. back = looking behind, for the mirror.
  world.update = (s, ahead, full, back) => {
    const lo = back ? s - 95 : s > ROAD.ta - 30 ? s - Math.max(60, ahead) : s - 34, hi = back ? s + 4 : s + ahead; for (const g of world.chunks) g.visible = g.userData.s + 100 > lo && g.userData.s - 100 < hi;
    for (const c of world.cells) { const on = c.b > lo && c.a < hi, near = on && !back && c.a < s + full; c.full.visible = near; if (c.lite) c.lite.visible = on && !near; if (c.far) c.far.visible = on; }
  };
  return world;
}
// Highway signs and lamps that have been knocked over
const FELLED = []; const fellStep = dt => { for (const o of FELLED) if (o.t < 1.45) { o.v += dt * 5 * (.25 + Math.sin(o.t)); o.t = Math.min(1.45, o.t + o.v * dt); o.g.quaternion.setFromAxisAngle(o.ax, o.t).multiply(o.q0); o.g.updateMatrix(); o.g.updateMatrixWorld(true); } }, fellReset = () => { for (const o of FELLED) { o.g.quaternion.copy(o.q0); o.g.updateMatrix(); o.g.updateMatrixWorld(true); o.hit.down = 0; } FELLED.length = 0; };
let kit; // geometry and materials reused each time the road is rebuilt
function buildRoute(scene, world) {
  for (const g of world.chunks) { scene.remove(g); g.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.material?.map && !o.geometry.userData.keep && o.material.map !== glowTex) { o.material.map.dispose(); o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); }); }
  world.chunks = []; world.cells = []; HITS.clear(); FELLED.length = 0; seed = 80; const P = {};
  // --- Ground ribbons, in chunks ---
  const CH = 200, latR = [], latE = [], latT1 = [], latT2 = [];
  for (let x = -7.9; x <= 8.41; x += 1.358) latR.push(x);
  for (let x = -25; x <= -7.9; x += 1.9) latE.push(x); latE[latE.length - 1] = -7.9;
  for (let i = 0, x = 8.3; x < ROAD.reach; i++) { latT1.push(x); x += .5 + i * .55; }
  for (let i = 0, x = -25; x > -ROAD.reach; i++) { latT2.push(x); x -= .5 + i * .6; } latT2.reverse();
  if (!kit) {
  
  const rockG = new T.IcosahedronGeometry(1, 2); { const p = rockG.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = .72 + .5 * noise(a * 1.7 + 9, b * 1.7 + c * 1.3 + 5); p.setXYZ(i, a * k, b * k * .8, c * k); } rockG.computeVertexNormals(); }
  const rockMat = snowcap({ color: 0x63656a, roughness: .95, flatShading: true }, 1, .3, .6);
  const railMat = snowcap({ color: 0x7b8085, roughness: .9 }, .95, .1, .5), poleMat = new T.MeshStandardMaterial({ color: 0xd2571a, roughness: .7 }), refl = new T.MeshBasicMaterial({ color: new T.Color(3, 1.6, .5) });
    rockG.userData.keep = 1;
    kit = { rockG, rockMat, railMat, poleMat, refl };
  }
  const { rockG, rockMat, railMat, poleMat, refl } = kit;
  const blocked = (s, l) => (s > ROAD.ta - 12 && s < ROAD.ta + 440 && l < 66 && l > -70) || (l > 0 && l < 22 && s > ROAD.start - 30 && s < ROAD.start + 40) || (l > 0 && l < 15 && Math.abs(s - ROAD.bay) < 14) || at(BR, s) > .001 || ROAD.over.some(o => Math.abs(o.s - s) < 17 && l < 50 && l > -66) || (l > 0 && s < ROAD.start + 430 * ROAD.k && s > ROAD.start + 34 && l > 10) || towns.some(t => Math.abs(t.s - s) < 60 && (l > 0 ? l > 19 && l < 48 : l < -33 && l > -60));
  const towns = ROAD.towns.filter(t => ['Auburn', 'Colfax', 'Gold Run', 'Nyack', 'Cisco Grove', 'Kingvale', 'Soda Springs', 'Truckee'].includes(t.town)).map(t => ({ ...t, s: t.s + (t.town === 'Auburn' ? -30 : 70) }));
  const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3(), V = new T.Vector3();
  const strip = (s0, s1, lats, hf, mat, ds, g) => {
    const pos = [], rc = [], idx = [], n = Math.round((s1 - s0) / ds), m = lats.length;
    for (let i = 0; i <= n; i++) { const s = s0 + i * ds; for (const l of lats) { roadPos(s, l, P); pos.push(P.x, P.y + hf(s, l), P.z); rc.push(s, l); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, c = a + m, d = c + 1; idx.push(a, b, c, b, d, c); }
    const me = new T.Mesh(geo(pos, idx, { rc: [rc, 2] }), mat); g.add(me); return me;
  };
  for (let s0 = 0; s0 < ROAD.len - CH; s0 += CH) {
    const g = new T.Group(), s1 = s0 + CH; g.userData.s = s0 + CH / 2;
    strip(s0, s1, latR, () => 0, roadMat, 5, g); strip(s0, s1, latE, () => 0, eastMat, 5, g);
    strip(s0, s1, latT1, terrainH, snowMat, 4, g); strip(s0, s1, latT2, terrainH, snowMat, 4, g);
    // The median: a ridge of plowed snow that wanders, swells and thins out. Close together so its lumps read.
    { const lats = []; for (let l = -11.6; l <= -4.6; l += .5) lats.push(l); strip(s0, s1, lats, (s, l) => { const h = bermH(s, l); return h > .02 ? h + .02 : -.12; }, snowMat, 2, g); }
    for (let q = 0; q < CH; q += 50) world.cells.push(plant(g, s0 + q, 50, blocked, P));
    { const n = 20, im = new T.InstancedMesh(rockG, rockMat, n);
      for (let i = 0; i < n; i++) { const right = srnd() < .75, s = s0 + srnd() * CH, l = right ? 14 + srnd() * srnd() * 70 : -32 - srnd() * 50, r = blocked(s, l) ? .001 : .8 + srnd() * srnd() * 6; if (r > .5) { const y = terrainH(s, l); solid(s, l, r * .75, r * .75, y + r * .7, {}, y - 1); } roadPos(s, l, P); Q.setFromEuler(E.set(srnd(), srnd() * 6, srnd())); M.compose(V.set(P.x, P.y + terrainH(s, l) + r * .1, P.z), Q, S.set(r, r * (.7 + srnd() * .6), r)); im.setMatrixAt(i, M); }
      im.computeBoundingSphere(); g.add(im); }
    { const n = 10, im = new T.InstancedMesh(new T.CylinderGeometry(.05, .05, 4.2, 6), poleMat, n), im2 = new T.InstancedMesh(new T.BoxGeometry(.14, .3, .14), refl, n);
      for (let i = 0; i < n; i++) { const s = s0 + (i >> 1) * 40, l = i % 2 ? 9 : -25.4, k = at(BR, s) > .01 || s > ROAD.ta - 6 ? .001 : 1; roadPos(s, l, P); if (k === 1) HITS.add({ kind: 'pole', s, lat: l, x: P.x, z: P.z, hl: .1, hw: .1, y0: 0, y1: 4.2, im, im2, i }); Q.identity(); M.compose(V.set(P.x, P.y + 2.1, P.z), Q, S.set(k, k, k)); im.setMatrixAt(i, M); M.compose(V.set(P.x, P.y + 3.4, P.z), Q, S); im2.setMatrixAt(i, M); }
      im.computeBoundingSphere(); im2.computeBoundingSphere(); g.add(im, im2); }
    scene.add(g); world.chunks.push(g);
  }
  const chunkOf = s => world.chunks[clamp(Math.floor(s / CH), 0, world.chunks.length - 1)];

  // --- Signs ---
  const steel = snowcap({ color: 0x737b82, roughness: .6, metalness: .5 }, 1, .6, .85);
  const face = (tex, w, h, em) => new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: em, roughness: .5 }));
  const knock = (g, s, lat, y1) => HITS.add({ kind: 'top', g, s, lat, x: g.position.x, z: g.position.z, hl: .3, hw: .3, y0: 0, y1 }), place = (g, s, lat) => { roadPos(s, lat, P); g.position.set(P.x, P.y, P.z); g.rotation.y = P.h + Math.PI; chunkOf(s).add(g); };
  const side = (s, tex, w = 3.6, h = 1.8, lat = 10.6) => { const g = new T.Group(); for (const x of [-w * .3, w * .3]) { const p = new T.Mesh(new T.BoxGeometry(.14, 5.4, .14), steel); p.position.set(x, 2.7, -.1); g.add(p); } const f = face(tex, w, h, .33); f.position.y = 4.9; const b = new T.Mesh(new T.BoxGeometry(w, h, .08), steel); b.position.set(0, 4.9, -.06); g.add(f, b); place(g, s, lat); knock(g, s, lat, 5.8).hw = w / 2; };
  const lamp = (g, x, y, z, col, sz) => { const l = new T.Mesh(new T.BoxGeometry(.5, .12, .3), new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(5) })); l.position.set(x, y, z); const k = glow(col, sz, .75); k.position.set(x, y, z + .2); g.add(l, k); };
  const gantry = (s, faces, col = 0xffc27a) => {
    const g = new T.Group();
    for (const x of [-9.4, 9]) { const p = new T.Mesh(new T.BoxGeometry(.42, 8.2, .42), steel); p.position.set(x, 4.1, 0); g.add(p); }
    for (const y of [7.2, 8.1]) { const b = new T.Mesh(new T.BoxGeometry(18.6, .22, .22), steel); b.position.set(-.2, y, 0); g.add(b); }
    for (let i = 0; i < 12; i++) { const b = new T.Mesh(new T.BoxGeometry(.09, 1.15, .09), steel); b.position.set(-9 + i * 1.55, 7.65, 0); b.rotation.z = i % 2 ? .75 : -.75; g.add(b); }
    for (const [tex, x, w, h, em] of faces) { const f = face(tex, w, h, em); f.position.set(x, 7.1, .32); const b = new T.Mesh(new T.BoxGeometry(w + .1, h + .1, .16), steel); b.position.set(x, 7.1, .2); g.add(f, b); }
    for (const x of [-7, -2.4, 2.4, 7]) lamp(g, x, 5.35, .9, col, 3.2);
    place(g, s, 0); solid(s, 0, .35, 9.6, 8.8, {}, 5.3); for (const x of [-9.4, 9]) solid(s, x, .25, .25, 8.3); return g;
  };
  // Town signs in their real order, thinned out when the road is short.
  const busy = []; const clear = (s, d) => busy.every(b => Math.abs(b - s) > d);
  const led = (s, ...l) => { gantry(s, [[signTex('led', l, 1024, 330), 0, 9.6, 3.1, 2.1]]); busy.push(s); };
  led(ROAD.start + 205 * ROAD.k, 'BLIZZARD WARNING', 'I-80 EAST TO TRUCKEE', 'CHAINS REQUIRED');
  gantry(ROAD.colfax, [[signTex('green', ['Colfax', 'EXIT 135']), 4.2, 5.6, 2.8, .6], [signTex('green', ['EAST 80', 'Reno']), -4, 5.6, 2.8, .6]]); busy.push(ROAD.colfax);
  gantry(ROAD.nyack, [[signTex('chain', ['CHAIN CONTROL R-2'], 1024, 260), -4, 7, 1.8, .6], [signTex('led', ['2WD: CHAINS ON', 'MAX 30 MPH'], 1024, 330), 4.3, 7, 2.3, 2.1]]); busy.push(ROAD.nyack);
  // Pit bay: painted box on the right-hand side, floodlit, with its own sign
  side(ROAD.bay - 14, signTex('chain', ['CHAIN CREW', 'PIT BAY']), 3.8, 2); busy.push(ROAD.bay - 14, ROAD.bay);
  { const g = new T.Group(), m = new T.MeshBasicMaterial({ color: new T.Color(2.6, 1.5, .2), transparent: true, opacity: .85 }), pz = [[box(.16, .02, 15, -2.2, .06, 0), 0xffffff], [box(.16, .02, 15, 2.2, .06, 0), 0xffffff], [box(4.5, .02, .16, 0, .06, 7.5), 0xffffff], [box(4.5, .02, .16, 0, .06, -7.5), 0xffffff]]; for (let i = -3; i < 4; i++) pz.push([new T.BoxGeometry(.3, .02, 1.5).rotateY(.7).translate(3, .06, i * 2.1), 0xffffff]); g.add(new T.Mesh(mergeGeos(pz), m));
    for (const z of [-7, 7]) { g.add(new T.Mesh(box(.12, 5, .12, 4.9, 2.5, z), steel)); lamp(g, 4.6, 5, z, 0xe6f1ff, 4.5); } const pool = new T.Mesh(new T.PlaneGeometry(16, 24), new T.MeshBasicMaterial({ map: glowTex, color: 0xbfd8ff, transparent: true, opacity: .32, blending: T.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.y = .1; g.add(pool); place(g, ROAD.bay, 4.9); g.rotation.order = 'YXZ'; g.rotation.x = Math.atan(at(PG, ROAD.bay)); }
  gantry(ROAD.summit, [[signTex('green', ['DONNER SUMMIT', 'ELEV 7227 FT'], 1024, 360), 0, 9, 3.2, .8]], 0xbfe0ff); busy.push(ROAD.summit);
  gantry(ROAD.end, [[signTex('green', ['TRUCKEE', 'EXIT 186'], 1024, 360), 0, 9, 3.2, .8]], 0xffc27a); busy.push(ROAD.end);
  for (const o of ROAD.over) busy.push(o.s);
  for (const d of ROAD.deck) { if (clear(d.a - 45, 25)) { side(d.a - 45, signTex('chain', ['ICY', 'BRIDGE'])); busy.push(d.a - 45); } }
  for (const t of ROAD.towns) if (clear(t.s, 48)) { side(t.s, signTex('green', [t.town, `ELEV ${t.elev}`, `EXIT ${t.exit}`]), 4.3, 2.5); busy.push(t.s); }
  if (clear(ROAD.summit + 130, 30)) side(ROAD.summit + 130, signTex('chain', ['6% GRADE', 'TRUCKS USE', 'LOW GEAR']), 3.4, 2.3);

  const concrete = snowcap({ color: 0x73767a, roughness: .9 }, 1, .45, .8), steelG = snowcap({ color: 0x4d6b5c, roughness: .6, metalness: .3 }, 1, .5, .8), bank = snowcap({ color: 0x8b98a5, roughness: 1, flatShading: true }, 1, -.1, .25);
  const add = (g, list, mat) => g.add(new T.Mesh(mergeGeos(list.map(x => [x, 0xffffff])), mat));
  // Roads that cross over I-80: girder, columns in the median, sloped abutments.
  for (const o of ROAD.over) {
    const g = new T.Group(), c = [box(56, 1.25, 9.5, -8, 6.15, 0), box(56, .25, 11, -8, 6.85, 0)]; for (const z of [-5.3, 5.3]) c.push(box(56, .95, .28, -8, 7.4, z)); for (const z of [-3, 0, 3]) c.push(new T.CylinderGeometry(.5, .5, 6, 14).translate(-8.05, 2.8, z)); solid(o.s, -8.05, 3.6, .5, 5.4); c.push(box(1.3, 1, 9, -8.05, 5.2, 0)); add(g, c, concrete);
    for (const z of [-5.3, 5.3]) { const f = []; for (let x = -34; x <= 20; x += 2.6) f.push(box(.06, 1.5, .06, x, 8.5, z)); for (const y of [8.4, 9.2]) f.push(box(56, .05, .05, -8, y, z)); add(g, f, steel); }
    for (const q of [1, -1]) { const x0 = q > 0 ? 9.6 : -26.4, v = [[0, -1, -13], [0, -1, 13], [4.8, 5.9, -5.6], [4.8, 5.9, 5.6], [70, -9, -26], [70, -9, 26], [44, 5.9, -5.6], [44, 5.9, 5.6]].map(p => [x0 + p[0] * q, p[1], p[2]]), t = [[0, 1, 3], [0, 3, 2], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]], pos = [], idx = []; for (const f of t) { const w = q > 0 ? f : [f[0], f[2], f[1]]; for (const i of w) { idx.push(pos.length / 3); pos.push(...v[i]); } } g.add(new T.Mesh(geo(pos, idx), bank)); }
    const f = face(signTex('green', [o.name], 1024, 190), 6.4, 1.15, .5); f.position.set(0, 6.15, 4.85); g.add(f); lamp(g, -3.7, 5.42, 0, 0xffc27a, 3); lamp(g, 3.7, 5.42, 0, 0xffc27a, 3); place(g, o.s, 0);
  }
  // I-80 on a bridge: parapets, steel rail, deck edge and piers.
  for (const d of ROAD.deck) {
    const L = d.b - d.a, n = Math.ceil(L / 6), pr = [], pi = [], rail = [];
    for (let i = 0; i < n; i++) { const s = d.a + (i + .5) * L / n; for (const l of [8.72, -25.1]) { roadPos(s, l, P); const m = (y, w, h, len) => new T.BoxGeometry(w, h, len).rotateX(-Math.atan(at(PG, s))).rotateY(P.h).translate(P.x, P.y + y, P.z); pr.push(m(-.35, .42, 2.5, L / n + .15)); rail.push(m(1.25, .09, .12, L / n + .15), m(1.05, .09, .45, .12)); } if (i % 4 === 2) for (const l of [4, -4, -12, -21]) { roadPos(s, l, P); pi.push(new T.CylinderGeometry(.8, .8, 14, 12).translate(P.x, P.y - 8.3, P.z)); } }
    const g = new T.Group(); add(g, pr, concrete); add(g, rail, steel); if (pi.length) add(g, pi, concrete); chunkOf(d.s).add(g); const g2 = new T.Group(); const f = face(signTex('green', [d.name, 'Bridge'], 1024, 340), 4, 1.35, .5); f.position.set(0, 2.6, 0); g2.add(f, new T.Mesh(box(.14, 3.4, .14, -1.2, .9, -.08), steel), new T.Mesh(box(.14, 3.4, .14, 1.2, .9, -.08), steel)); place(g2, d.a + 3, 10.4);
  }
  // Foresthill Bridge: haunched steel deck truss on tall piers, spanning the canyon beside Auburn.
  { const g = new T.Group(), st = [], cn = [], LN = 300, V1 = new T.Vector3(), V2 = new T.Vector3(), beam = (x1, y1, x2, y2, z, w) => { const l = Math.hypot(x2 - x1, y2 - y1); st.push(new T.BoxGeometry(l, w, w).rotateZ(Math.atan2(y2 - y1, x2 - x1)).translate((x1 + x2) / 2, (y1 + y2) / 2, z)); };
    const pier = [90, 210], dep = x => { const q = Math.min(...pier.map(p => Math.abs(p - x))); return 7 + 13 * Math.pow(Math.max(0, 1 - q / 60), 1.7); }, st0 = 10;
    for (let x = 0; x < LN; x += st0) for (const z of [-4.6, 4.6]) { beam(x, -1, x + st0, -1, z, .7); beam(x, -dep(x), x + st0, -dep(x + st0), z, .75); beam(x, -1, x, -dep(x), z, .45); (x / st0) % 2 ? beam(x, -dep(x), x + st0, -1, z, .45) : beam(x, -1, x + st0, -dep(x + st0), z, .45); }
    for (let x = 0; x <= LN; x += st0) st.push(box(.35, .35, 9.2, x, -dep(x), 0)); cn.push(box(LN, .6, 13.4, LN / 2, 0, 0)); for (const z of [-6.5, 6.5]) cn.push(box(LN, .9, .25, LN / 2, .7, z)); for (const p of pier) for (const z of [-4.6, 4.6]) cn.push(new T.CylinderGeometry(1.5, 2.6, 70, 4).rotateY(Math.PI / 4).translate(p, -55, z)), cn.push(box(3, 2, 12, p, -21, 0));
    add(g, st, steelG); add(g, cn, concrete); for (let x = 15; x < LN; x += 45) { lamp(g, x, 5, 6, 0xffc27a, 6); g.add(new T.Mesh(box(.14, 5, .14, x, 2.5, 6), steel)); }
    const s = ROAD.start + 90 * ROAD.k; roadPos(s, 52, P); const E2 = roadPos(ROAD.start + 350 * ROAD.k, 58, {}), dx = E2.x - P.x, dz = E2.z - P.z; g.position.set(P.x, (P.y + E2.y) / 2 + 8, P.z); g.rotation.y = Math.atan2(-dz, dx); g.scale.x = Math.hypot(dx, dz) / LN; g.traverse(o => { o.frustumCulled = false; }); chunkOf(s).add(g);
    side(ROAD.start + 38, signTex('green', ['Foresthill Bridge', '730 FT HIGH']), 4.2, 1.9); }
  // Town buildings, with lit windows through the snow.
  const lit = new T.MeshBasicMaterial({ color: new T.Color(3.2, 1.9, .8) });
  for (const t of towns) { const g = new T.Group(), wall = [], roof = [], win = [], cols = [0x6b4a36, 0x7c7f82, 0x5a2f28, 0x8a7a5e], many = ['Auburn', 'Colfax', 'Truckee'].includes(t.town) ? 9 : 4; const list = [];
    for (let i = 0; i < many; i++) { const right = i % 3 === 1 && t.town !== 'Auburn', s = t.s - 52 + i * (104 / many) + srnd() * 5; if (s < 6 || s > ROAD.ta - 24 || ROAD.over.some(o => Math.abs(o.s - s) < 22) || at(BR, s) > .001 || at(BR, clamp(s + 8, 0, 1e5)) > .001) continue; const l = right ? 24 + srnd() * 16 : -40 - srnd() * 12; if (Math.abs(at(right ? RU : LU, s)) > .85) continue; roadPos(s, l, P); const y = P.y + terrainH(s, l) - .6, w = 7 + srnd() * 6, d = 7 + srnd() * 4, h = 3.6 + (srnd() < .4 ? 3 : 0), hs = solid(s, l, d / 2, w / 2, y - P.y + h + w * .3, { wood: 1 }, y - P.y), a = P.h + (srnd() - .5) * .5, T1 = q => q.rotateY(a).translate(P.x, y, P.z); list.push([T1(box(w, h + 3, d, 0, h / 2 - 1, 0)), cols[i % 4]]);
      const sh = new T.Shape(); sh.moveTo(-w / 2 - .7, 0); sh.lineTo(0, w * .36); sh.lineTo(w / 2 + .7, 0); roof.push(T1(new T.ExtrudeGeometry(sh, { depth: d + 1.4, bevelEnabled: false }).translate(0, h + .45, -d / 2 - .7))); for (const y1 of h > 5 ? [1.7, 4.8] : [1.7]) for (let k = 0; k < 3; k++) if (srnd() < .75) for (const q of [1, -1]) { win.push(T1(box(1.1, 1.2, .1, (k - 1) * w * .29, y1, q * (d / 2 + .02)))); win.push(T1(box(.1, 1.2, 1.1, q * (w / 2 + .02), y1, (k - 1) * d * .29))); } }
    if (!list.length) continue; g.add(new T.Mesh(mergeGeos(list), snowcap({ vertexColors: true, roughness: .9 }, .8, .5, .8))); add(g, roof, snowcap({ color: 0x3b3d42, roughness: 1 }, 1, .1, .4)); if (win.length) add(g, win, lit); chunkOf(t.s).add(g); }
  // Sodium lamps at the start, checkpoints and finish
  for (const c of [ROAD.start - 20, ROAD.colfax - 50, ROAD.nyack - 50, ROAD.summit - 50, ROAD.end - 90]) for (let i = -1; i < 4; i++) {
    if (at(BR, c + i * 46) > 0 || ROAD.over.some(o => Math.abs(o.s - c - i * 46) < 14)) continue;
    const g = new T.Group(), p = new T.Mesh(new T.CylinderGeometry(.09, .14, 10.5, 8), steel); p.position.y = 5.25; const a = new T.Mesh(new T.BoxGeometry(2.6, .12, .12), steel); a.position.set(-1.2, 10.4, 0); g.add(p, a);
    lamp(g, -2.4, 10.3, 0, 0xffa24d, 7);
    const pool = new T.Mesh(new T.PlaneGeometry(24, 24), new T.MeshBasicMaterial({ map: glowTex, color: 0xff9a45, transparent: true, opacity: .2, blending: T.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2 + Math.atan(at(PG, c + i * 46)); pool.position.set(-6, .12, 0); /* lie along the slope */ g.add(pool);
    place(g, c + i * 46, 9.4); knock(g, c + i * 46, 9.4, 10.4);
  }
  // Freeze everything static
  for (const g of world.chunks) g.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; });
  buildTown(scene);
}
const eastMat = patch(new T.MeshStandardMaterial({ color: 0xffffff, roughness: .9, envMapIntensity: .6 }), V_STATIC, `
  float s=vRC.x,x=vRC.y+16.4; float n=fb(vec2(s*.05,x*.3)),f=fb(vec2(s*.6,x*2.4)); float lane=mod(x+5.55,3.7)-1.85;
  float rut=exp(-pow((abs(lane)-.82)/.3,2.))*step(abs(x),5.6)*smoothstep(.25,.6,n);
  float wet=bareK(vWP.xz); diffuseColor.rgb=mix(mix(mix(vec3(.62,.68,.75),vec3(.86,.9,.95),f),vec3(.1,.11,.12),rut*.8),mix(vec3(.03,.034,.04),vec3(.07,.075,.08),f),wet);`, 'roughnessFactor=mix(mix(.92,.45,rut),.25,wet);', '');

// ---- Falling / blowing snow: camera-following GPU box, streaked by relative velocity ----
function buildSnow(scene, count) {
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const r = new Float32Array(count * 4); for (let i = 0; i < r.length; i++) r[i] = Math.random(); g.setAttribute('r', new T.InstancedBufferAttribute(r, 4)); g.instanceCount = count;
  const u = { cam: { value: new T.Vector3() }, vel: { value: new T.Vector3() }, off: { value: new T.Vector3() }, box: { value: new T.Vector3(56, 26, 56) }, base: { value: new T.Color(.52, .62, .74) }, hp: { value: new T.Vector3() }, hd: { value: new T.Vector3(0, 0, 1) }, hc: { value: 1 }, pp: { value: new T.Vector3(0, -99, 0) }, pc: { value: new T.Color(0, 0, 0) }, uT: U.time, shut: { value: .02 }, rn: { value: 0 } };
  const m = new T.Mesh(g, new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: `
    attribute vec4 r;uniform vec3 cam,vel,off,box,hp,hd,pp;uniform vec3 base,pc;uniform float uT,hc,shut,rn;varying vec2 q;varying vec4 c;
    void main(){ vec3 p=r.xyz*box+off*(.75+r.w*.5); p.x+=sin(uT*1.7+r.w*40.)*.35*(1.-rn); p.z+=cos(uT*1.3+r.x*40.)*.35*(1.-rn);
      p=mod(p-cam,box)-box*.5; float d=length(p); vec3 w=p+cam;
      vec4 v=viewMatrix*vec4(w,1.); vec3 rv=(viewMatrix*vec4(vel,0.)).xyz*shut; 
      vec2 dir=rv.xy-v.xy/min(v.z,-.5)*rv.z; float L=length(dir); vec2 n=L>1e-4?dir/L:vec2(0.,1.); 
      float drop=step(r.y,rn); float sz=mix(.016+.03*r.w*r.w,.0055,drop); float len=min(sz+L*.5,1.1); vec2 o=n*position.y*len+vec2(-n.y,n.x)*position.x*sz; v.xy+=o;
      vec3 t=w-hp; float tl=length(t); float cone=smoothstep(.8,.97,dot(t/tl,hd))*exp(-tl*.045)*hc*5.;
      vec3 e=w-pp; float pl=9./(1.+dot(e,e)*.05);
      float fade=smoothstep(28.,16.,d)*smoothstep(.7,2.2,d); q=position.xy;
      c=vec4(base+vec3(1.,.93,.8)*cone+pc*pl, fade*mix(mix(1.,.34,smoothstep(.02,.6,L)),.44,drop));
      gl_Position=projectionMatrix*v; }`,
    fragmentShader: 'varying vec2 q;varying vec4 c;void main(){float a=smoothstep(1.,.15,length(q));gl_FragColor=vec4(c.rgb,c.a*a);}'
  })); m.frustumCulled = false; m.renderOrder = 5; scene.add(m); return { mesh: m, u };
}

// ---- Soft particles: wheel spray, exhaust of snow, sparks ----
function buildPuffs(scene, n, al = .19, drag = 2.2) {
  const pos = new Float32Array(n * 3), dat = new Float32Array(n * 4), st = Array.from({ length: n }, () => ({ l: 0 })); let k = 0;
  const g = new T.BufferGeometry(), aP = new T.BufferAttribute(pos, 3), aD = new T.BufferAttribute(dat, 4); g.setAttribute('position', aP); g.setAttribute('d', aD);
  const u = { uN: U.noise, h: { value: 700 }, pc: { value: new T.Color(0, 0, 0) } };
  const m = new T.Points(g, new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, vertexShader: 'attribute vec4 d;uniform float h;varying vec2 v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);v=d.yz;gl_Position=projectionMatrix*p;gl_PointSize=d.w>0.?min(d.x*h/max(-p.z,.3),h*.3):0.;}',
    fragmentShader: GN + `uniform vec3 pc;varying vec2 v;void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q);float a=smoothstep(1.,.1,r);if(a*v.x<.02)discard;if(v.y<.5){a*=.35+.65*vn(gl_PointCoord*5.+v.x*9.);gl_FragColor=v.y>.1?vec4(vec3(.035,.037,.042),a*v.x*.62):vec4(vec3(.50,.58,.68)+pc*.5,a*v.x*${al});}else gl_FragColor=vec4(vec3(6.,3.,1.),smoothstep(.6,.1,r)*v.x);}`
  })); m.frustumCulled = false; m.renderOrder = 4; scene.add(m);
  return {
    u, add(x, y, z, vx, vy, vz, size, life, spark = 0) { const p = st[k]; Object.assign(p, { x, y, z, vx, vy, vz, size, l: life, m: life, spark }); k = (k + 1) % n; },
    update(dt, w) {
      for (let i = 0; i < n; i++) { const p = st[i]; if (p.l <= 0) { dat[i * 4 + 3] = 0; continue; } p.l -= dt; const sm = p.spark === .3, dr = sm ? 1.1 : p.spark ? .5 : drag; if (sm) { p.vx += (w.x * .5 - p.vx) * dr * dt; p.vz += (w.z * .5 - p.vz) * dr * dt; p.vy += 1.2 * dt; } else if (!p.spark) { p.vx += (w.x - p.vx) * dr * dt; p.vz += (w.z - p.vz) * dr * dt; p.vy -= 1.5 * dt; } else p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const t = p.l / p.m; pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; dat[i * 4] = p.spark && !sm ? p.size : p.size * (1.9 - t); dat[i * 4 + 1] = p.spark && !sm ? t : t * (sm ? 1 : t) * Math.min(1, (1 - t) * (sm ? 14 : 3.2)); dat[i * 4 + 2] = p.spark; dat[i * 4 + 3] = 1; }
      aP.needsUpdate = aD.needsUpdate = true;
    }
  };
}

// ---- Tyre tracks ----
function buildTrack(scene) {
  const n = 260, pos = new Float32Array(n * 6), al = new Float32Array(n * 2), idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('a', new T.BufferAttribute(al, 1)); g.setIndex(idx);
  const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'attribute float a;varying float v;void main(){v=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v;void main(){gl_FragColor=vec4(.05,.065,.085,v);}' }));
  m.frustumCulled = false; m.renderOrder = 1; scene.add(m); let lx = 0, lz = 0;
  return { clear() { al.fill(0); g.attributes.a.needsUpdate = true; lx = 1e9; }, push(x, y, z, rx, rz, w, a) { if (lx === 1e9) { for (let i = 0; i < n; i++) pos.set([x, y, z, x, y, z], i * 6); lx = x; lz = z; } if ((x - lx) ** 2 + (z - lz) ** 2 > .5) { pos.copyWithin(0, 6); al.copyWithin(0, 2); lx = x; lz = z; } pos.set([x - rx * w, y, z - rz * w, x + rx * w, y, z + rz * w], (n - 1) * 6); al[n * 2 - 1] = al[n * 2 - 2] = a; for (let i = 0; i < 24; i++) al[i] *= .9; g.attributes.position.needsUpdate = g.attributes.a.needsUpdate = true; } };
}

// ---- Post: HDR scene -> bloom -> radial speed blur -> filmic grade ----
function buildPost(R) {
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)), sc = new T.Scene(); quad.frustumCulled = false; sc.add(quad);
  const vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', rt = (s = 0, d = false) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: s, depthBuffer: d });
  const main = rt(0, true), lv = [0, 1, 2].map(() => [rt(), rt()]), mirror = new T.WebGLRenderTarget(560, 150, { type: T.HalfFloatType });
  const sh = (u, f) => new T.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: 'varying vec2 v;' + f, depthTest: false, depthWrite: false });
  const bright = sh({ t: { value: null }, p: { value: new T.Vector2() } }, 'uniform sampler2D t;uniform vec2 p;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==2?-1.:1.,i<2?-1.:1.);c+=min(texture2D(t,v+o*p).rgb,vec3(14.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.85,1.7,l),1.);}');
  const blur = sh({ t: { value: null }, d: { value: new T.Vector2() } }, 'uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+d*1.385).rgb+texture2D(t,v-d*1.385).rgb)*.316;c+=(texture2D(t,v+d*3.23).rgb+texture2D(t,v-d*3.23).rgb)*.0703;gl_FragColor=vec4(c,1.);}');
  const fin = sh({ t: { value: null }, a: { value: lv[0][0].texture }, b: { value: lv[1][0].texture }, c: { value: lv[2][0].texture }, m: { value: mirror.texture }, mo: { value: 0 }, asp: { value: 1.6 }, sp: { value: 0 }, bo: { value: 0 }, hit: { value: 0 }, cop: { value: 0 }, snw: { value: 0 }, sd: { value: 0 }, px: { value: new T.Vector2() }, uT: U.time },
    `uniform sampler2D t,a,b,c,m;uniform float sp,bo,hit,uT,mo,asp,cop,snw,sd;
    vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);} uniform vec2 px; float lu(vec3 c){return sqrt(max(dot(c,vec3(.3,.59,.11)),0.));}
    // Edge smoothing on the finished picture (FXAA): a few reads per pixel instead of drawing everything two to four times.
    vec3 fx(vec2 p){vec3 m=texture2D(t,p).rgb;float a=lu(texture2D(t,p+px*vec2(-1.,-1.)).rgb),b=lu(texture2D(t,p+px*vec2(1.,-1.)).rgb),c=lu(texture2D(t,p+px*vec2(-1.,1.)).rgb),d=lu(texture2D(t,p+px).rgb),l=lu(m),lo=min(l,min(min(a,b),min(c,d))),hi=max(l,max(max(a,b),max(c,d))); if(hi-lo<max(.04,hi*.12))return m;
      vec2 q=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); q=clamp(q/(min(abs(q.x),abs(q.y))+max((a+b+c+d)*.03,.008)),-6.,6.)*px; vec3 u=.5*(texture2D(t,p-q/6.).rgb+texture2D(t,p+q/6.).rgb),w=u*.5+.25*(texture2D(t,p-q*.5).rgb+texture2D(t,p+q*.5).rgb);float z=lu(w);return z<lo||z>hi?u:w;}
    float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    float vq(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1.,0.)),f.x),mix(hh(i+vec2(0.,1.)),hh(i+vec2(1.,1.)),f.x),f.y);}
    float fb(vec2 p){return vq(p)*.5+vq(p*2.1+3.7)*.28+vq(p*4.7+9.1)*.15+vq(p*11.+1.3)*.07;}
    void main(){ vec2 d=v-vec2(.5,.47);float r=length(d*vec2(1.25,1.)); float k=sp*smoothstep(.16,.75,r)*.13; float j=hh(gl_FragCoord.xy)*.125; vec3 col=vec3(0.); float bl=length(d)*k/px.x;
      if(bl<1.5)col=fx(v); else {for(int i=0;i<8;i++)col+=texture2D(t,v-d*k*(float(i)/8.+j)).rgb; col*=.125;}
      float ca=(.0012+bo*.004+hit*.008)*r*2.; col.r=mix(col.r,texture2D(t,v-d*k*.5+d*ca).r,.5);col.b=mix(col.b,texture2D(t,v-d*k*.5-d*ca).b,.5);
      col+=texture2D(a,v).rgb*.32+texture2D(b,v).rgb*.36+texture2D(c,v).rgb*.42;
      col*=1.18; col+=vec3(.5,.18,.02)*bo*smoothstep(.45,.9,r)*.55; col=mix(col,col*vec3(1.05,1.0,.93),.4);
      {float fr=smoothstep(.42,.78,length(d*vec2(1.05,1.25))+.10*sin(v.x*41.+sin(v.y*29.)*2.)*sin(v.y*37.+v.x*13.));col=mix(col,vec3(.42,.5,.6),fr*cop*.8);}
      col=aces(col*.92); col=pow(col,vec3(1./2.2)); float g=dot(col,vec3(.3,.59,.11)); col=mix(vec3(g),col,1.16); col=mix(col,col*col*(3.-2.*col),.35);
      col*=1.-smoothstep(.45,1.05,r)*.5; col+=(hh(gl_FragCoord.xy+uT)-.5)*.028; col=mix(col,vec3(1.),hit*.35);
      // Snow thrown over the lens: clumps that fill in, then thin out and slide down.
      if(snw>.005){vec2 s=vec2(v.x*asp,v.y+(1.-snw)*.35)*4.2+sd;float n=fb(s),f=n+r*.16,k=mix(.98,.33,snw),a=smoothstep(k,k+.09,f),sh=clamp((n-fb(s+vec2(-.12,.16)))*2.4+.5,0.,1.);col=mix(col,mix(vec3(.55,.65,.77),vec3(.93,.96,1.),sh),a*mix(.62,.8,smoothstep(k+.06,k+.34,f)));}
      vec2 mp=(v-vec2(.5,.895))/vec2(.15,.15*asp*150./560.); if(mo>.01&&abs(mp.x)<1.&&abs(mp.y)<1.){vec2 u=vec2(.5-mp.x*.5,mp.y*.5+.5);vec3 q=pow(aces(texture2D(m,u).rgb*1.1),vec3(1./2.2));float e=smoothstep(1.,.985,abs(mp.x))*smoothstep(1.,.94,abs(mp.y));col=mix(col,mix(vec3(.015),q,e),mo);}
      gl_FragColor=vec4(col,1.);}`);
  const pass = (mat, target) => { quad.material = mat; R.setRenderTarget(target); R.render(sc, cam); };
  return {
    main, mirror, u: fin.uniforms, size(w, h) { main.setSize(w, h); [4, 8, 20].forEach((k, i) => lv[i].forEach(q => q.setSize(Math.max(2, w / k | 0), Math.max(2, h / k | 0)))); fin.uniforms.asp.value = w / h; fin.uniforms.px.value.set(1 / w, 1 / h); },
    render() {
      const w = main.width, h = main.height; bright.uniforms.t.value = main.texture; bright.uniforms.p.value.set(1.5 / w, 1.5 / h); pass(bright, lv[0][0]);
      lv.forEach(([A, B], i) => { if (i) { blur.uniforms.t.value = lv[i - 1][0].texture; blur.uniforms.d.value.set(0, 0); pass(blur, A); } for (let n = 0; n < 2; n++) { blur.uniforms.t.value = A.texture; blur.uniforms.d.value.set(1 / A.width, 0); pass(blur, B); blur.uniforms.t.value = B.texture; blur.uniforms.d.value.set(0, 1 / A.height); pass(blur, A); } });
      fin.uniforms.t.value = main.texture; pass(fin, null);
    }
  };
}
