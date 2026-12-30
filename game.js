// Game: tyre physics, collisions, Officer Bird, traffic, camera, HUD, sound.
'use strict';
{
const $ = id => document.getElementById(id), MPH = 2.23694, g0 = 9.81;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('i80:' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('i80:' + k, JSON.stringify(v)); } catch { } } };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
// grip multiplies the real snow friction figures; assist is how much the car helps you hold a line.
const MODES = {
  real: { name: 'Real', grip: 1, assist: .06, power: 1, boost: 0, top: 1, wind: 1, crash: 8, leg: 250, bird: 3.6, wear: 14, traffic: 8.5, tip: 'Four-wheel tire simulation, no help, no boost. Fast is 35 mph.' },
  blend: { name: 'Blend', grip: 1.9, assist: .36, power: 1.5, boost: 5, top: 1.2, wind: .6, crash: 14, leg: 108, bird: 7.5, wear: 40, traffic: 15, tip: 'Real weight, some extra grip, plus boost.' },
  burnout: { name: 'Arcade', grip: 4.1, assist: .68, power: 2.4, boost: 11, top: 1.55, wind: .3, crash: 21, leg: 68, bird: 14, wear: 75, traffic: 23, tip: 'Big slides and big boost. Aim for the traffic.' },
};
const RUNS = { long: { t: 300, name: 'Five', pen: 25, real: 3100, blend: 5600, burnout: 8800 }, short: { t: 120, name: 'Two', pen: 10, real: 1200, blend: 2120, burnout: 3500 } }, FT = 3.28084; // five-minute clock; road length per handling mode
let LEGS = []; const LEGN = ['Colfax', 'Nyack chain control', 'Donner Summit', 'Truckee'];
const opts = Object.assign({ car: 'roadster', mode: 'blend', chains: false, bird: true }, store.get('opts', {})); opts.car = CARS[0].id; /* always open on the first vehicle */ if (!MODES[opts.mode]) opts.mode = 'blend';
const G = window.G80 = { state: 'menu', keys: {}, auto: false, t: 0, t0: 0, slow: 1, slowT: 0 };

// ---- Renderer ----
const cv = $('view'); let R;
try { R = new T.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); } catch (e) { $('fail').hidden = false; throw e; }
R.outputColorSpace = T.LinearSRGBColorSpace; R.toneMapping = T.NoToneMapping; R.info.autoReset = false;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(62, 1.6, .15, 1200), mcam = new T.PerspectiveCamera(34, 560 / 150, .3, 400);
let built = ''; if (!RUNS[opts.len]) opts.len = 'long'; makeRoad(RUNS[opts.len][opts.mode], opts.len === 'short'); const post = buildPost(R), world = buildWorld(scene), snow = buildSnow(scene, 34000), puffs = buildPuffs(scene, 420), tracks = [buildTrack(scene), buildTrack(scene)];
makeForest(R, scene); makeCrew(scene); makeCruiser(scene); makeBlower(scene); makeDrones(scene);
function route() { const k = opts.len + opts.mode; if (built === k) return; built = k; makeRoad(RUNS[opts.len][opts.mode], opts.len === 'short'); world.build(); crewIdle(true); LEGS = [ROAD.colfax, ROAD.nyack, ROAD.summit, ROAD.end, ROAD.ta + TOWN.FIN]; profile(); }
{ // Reflection environment: grey storm light with a warm band near the horizon.
  const s = new T.Scene(); s.add(new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=mix(vec3(.28,.36,.46),vec3(.10,.14,.2),smoothstep(0.,.5,n.y));c=mix(c,vec3(.34,.40,.47),smoothstep(.02,-.25,n.y));float tl=.10+.07*abs(sin(atan(n.x,n.z)*23.))+.05*abs(sin(atan(n.x,n.z)*57.));c=mix(c,vec3(.035,.05,.055),smoothstep(tl+.02,tl-.02,n.y)*step(-.01,n.y));c=mix(c,vec3(.55,.62,.70),smoothstep(0.,-.12,n.y));c+=vec3(.9,.95,1.05)*smoothstep(.90,.99,n.y)*1.5;c+=vec3(.5,.56,.65)*smoothstep(.05,0.,abs(n.y-.42))*.5;c+=vec3(.9,.55,.25)*exp(-pow((n.y-.12)*14.,2.))*smoothstep(.6,1.,n.x);gl_FragColor=vec4(c,1.);}' })));
  const pm = new T.PMREMGenerator(R); scene.environment = pm.fromScene(s, .03).texture;
}
const spot = new T.SpotLight(0xffecd0, 95, 150, .46, .9, 1); scene.add(spot, spot.target);
const plR = new T.PointLight(0xff1515, 0, 45, 1.2), plB = new T.PointLight(0x2050ff, 0, 45, 1.2); scene.add(plR, plB);
// Graphics levels. full: metres ahead with modelled trees. mir: mirror refresh, every n frames.
const GFX = { low: { px: .72, aa: 0, snow: 9000, full: 45, range: 135, mir: 3 }, medium: { px: 1, aa: 0, snow: 16000, full: 60, range: 180, mir: 2 }, high: { px: 1.25, aa: 2, snow: 34000, full: 100, range: 240, mir: 1 } };
// Auto starts at medium and steps down this ladder until it runs smoothly: detail goes first, sharpness last.
const LADDER = [GFX.medium, { ...GFX.medium, snow: 12000, full: 50, range: 150, mir: 3 }, { ...GFX.low, px: .85 }, GFX.low, { ...GFX.low, px: .58, snow: 6000, full: 25, range: 115, mir: 4 }];
let step0 = 0, q = LADDER[0], scale = 1; if (!['auto', ...Object.keys(GFX)].includes(opts.gfx)) opts.gfx = 'auto';
function setGfx() { q = opts.gfx === 'auto' ? LADDER[step0] : GFX[opts.gfx]; snow.mesh.geometry.instanceCount = q.snow; if (post.main.samples !== q.aa) { post.main.dispose(); post.main.samples = q.aa; } scale = q.px > 1 ? Math.min(q.px, Math.max(1, devicePixelRatio || 1)) : q.px; resize(); }
function resize() { const w = innerWidth, h = innerHeight; R.setPixelRatio(1); R.setSize(Math.max(2, w * scale | 0), Math.max(2, h * scale | 0), false); post.size(Math.max(2, w * scale | 0), Math.max(2, h * scale | 0)); cam.aspect = w / h; cam.updateProjectionMatrix(); puffs.u.h.value = h * scale * .9; }
addEventListener('resize', resize); setGfx();

// ---- Player ----
const P = { hl: 2.4, hw: .9 }; let car, spec, mode = MODES[opts.mode];
function setCar(id) {
  if (car) for (const o of [car, car.trailer]) if (o) { scene.remove(o); o.traverse(c => { if (c.isMesh && !c.geometry.userData.keep) c.geometry.dispose(); }); }
  spec = CARS.find(c => c.id === id); car = buildVehicle(id, { player: true }); scene.add(car); if (car.trailer) scene.add(car.trailer);
  P.hl = spec.L / 2; P.hw = spec.W / 2; P.m = spec.m; P.I = spec.m * (spec.L ** 2 + spec.W ** 2) / 12 * 1.05; car.setChains(P.chains); placePlayer(ROAD.start, 0, 0);
}
const tmp = {}; const elev = s => at(PE, s) * FT;
function placePlayer(s, lat, v) {
  roadPos(s, lat, tmp); Object.assign(P, { x: tmp.x, z: tmp.z, yaw: tmp.h, vx: Math.sin(tmp.h) * v, vz: Math.cos(tmp.h) * v, w: 0, s, lat, alt: 0, va: 0, steer: 0, thr: 0, brk: 0, u: v, vr: 0, spin: 0, roll: 0, pitch: 0, crash: 0, tum: null, slip: 0, ax: 0, ay: 0, fly: 0, pods: 0, pit: 0, hand: 0 });
  if (car.trailer) { const T0 = 10.6; P.tx = P.x + Math.sin(P.yaw) * (car.hitch - T0); P.tz = P.z + Math.cos(P.yaw) * (car.hitch - T0); }
  if (car.trailer) { P.hx = P.x + Math.sin(P.yaw) * car.hitch; P.hz = P.z + Math.cos(P.yaw) * car.hitch; P.ty = P.yaw; } else P.hx = undefined;
  P.pd = [0, 0, 0, 0]; tracks.forEach(t => t.clear());
}
const key = (...k) => k.some(x => G.keys[x]);
function gustAt(t) { const n = noise(t * .23, 1) * .65 + noise(t * .9, 5) * .35; return Math.pow(clamp((n - .24) / .5, 0, 1), 1.15); }
const wind = { x: 0, z: 0, g: 0, v: 0 };
// The run starts in the rain. Ten seconds in it turns to snow; the ground turns white over the same stretch of road.
const RAIN = 10, BARE = [0, 0], wetAt = s => BARE[1] ? 1 - sstep(BARE[0], BARE[1], s - ROAD.start) : 0, rainK = () => G.state === 'menu' || !BARE[1] ? 0 : 1 - sstep(RAIN, RAIN + 2, G.run);
function setBare(on) { const v = RUNS[opts.len][opts.mode] / RUNS[opts.len].t * RAIN; BARE[0] = on ? v * .6 : 0; BARE[1] = on ? v * 1.4 : 0; roadPos(ROAD.start, 0, tmp); U.bare.value.set(tmp.x, tmp.z, BARE[0], BARE[1]); }

// Real mode steering: a driver turning a wheel through a rack, against self-aligning torque.
// Left alone, caster swings the front wheels toward the direction of travel, so the car starts to countersteer by itself.
function wheelSteer(st, u, v, sp, mu, pad, dt) {
  const a = spec.wb * (1 - spec.wf), big = spec.m > 9000, lock = big ? .7 : .6, travel = u > 1 ? Math.atan2(v - a * P.w, Math.max(u, 2)) : 0, bite = sstep(1.5, 9, sp) * Math.min(1, mu / .2);
  // Keys can only say "all the way", so they ask for a sensible angle; the stick asks for exactly what you give it.
  const reach = Math.min(lock, (pad ? 2.6 : 1.7) * mu * g0 * spec.wb / Math.max(u * u, 1) + (pad ? .16 : .09)), want = clamp(st * reach + travel * bite * (st ? .45 : .8), -lock, lock);
  const rate = (st ? big ? .42 : .78 : .35 + 1.1 * bite) * (1 - .35 * bite * (spec.id === 'trail' ? 1 : .5)); P.hand = damp(P.hand ?? 0, clamp((want - P.steer) * 14, -rate, rate), 26, dt); P.steer = clamp(P.steer + P.hand * dt, -lock, lock);
}
// Four separate tyres: load moves front to back and side to side, each wheel finds its own ice, and side grip takes distance to build.
const WH = [0, 0, 0, 0].map(() => ({ fy: 0 }));
function fourWheel(dt, u, v, want, brk, hb, rev, Ff, Fr) {
  const m = spec.m, L = spec.wb, a = L * (1 - spec.wf), b = L - a, tw = P.hw * .84, h = spec.cg, lon = P.ax * h / L * m, latF = P.ay * h / (2 * tw) * m, base = P.mu / Math.max(.02, P.chains ? lerp(.35, .29, P.ice) : lerp(.18, .07, P.ice)); let X = 0, Y = 0, Q = 0, over = 0, sf = 0, sr = 0; const drv = [], N = [], MU = [];
  for (let i = 0; i < 4; i++) { const f = i < 2, s = i % 2 ? -1 : 1; N[i] = Math.max(m * g0 * .02, (m * g0 * (f ? b : a) / L + (f ? -lon : lon)) / 2 - s * latF * (f ? .56 : .44)); const x = P.lat + s * tw, ic = Math.abs(x) < 5.6 ? iceAt(P.s + (f ? a : -b), x) * (1 - P.pile * .6) : 0; MU[i] = base * (P.chains ? lerp(.35, .29, ic) : lerp(.18, .07, ic)) * Math.pow(N[i] / (m * g0 / 4), -.08); drv[i] = brk && !rev ? 0 : (f ? Ff : Fr) / 2; }
  if (spec.lock) for (const [p, q] of [[0, 1], [2, 3]]) { const t = drv[p] + drv[q], c = MU[p] * N[p] + MU[q] * N[q]; drv[p] = t * MU[p] * N[p] / c; drv[q] = t - drv[p]; }
  for (let i = 0; i < 4; i++) {
    const f = i < 2, s = i % 2 ? -1 : 1, lx = f ? a : -b, ly = s * tw, uw = u + P.w * ly, vw = v - lx * P.w, ack = f ? P.steer * (1 + (s > 0 ? 1 : -1) * P.steer * tw / L) : 0, cd = Math.cos(ack), sd = Math.sin(ack), ul = uw * cd + vw * sd, vl = vw * cd - uw * sd, cap = MU[i] * N[i]; let F = drv[i];
    if (brk && !rev) F = -Math.sign(u) * Math.min(1, Math.abs(u) * 1.5) * cap * .94 * brk; const locked = hb && !f; if (locked) F = -Math.sign(u) * Math.min(1, Math.abs(u)) * cap * .78;
    const ov = brk || locked ? 0 : Math.max(0, Math.abs(F) / cap - 1); over = Math.max(over, ov * (spec.lock ? .5 : 1)); const fx = clamp(F, -cap, cap) * (ov > .02 ? .9 : 1), al = Math.atan2(vl, Math.max(Math.abs(ul), 2.2)), rem = locked ? .32 : Math.sqrt(Math.max(ov > .02 ? .13 : .2, 1 - (fx / cap) ** 2));
    // Peak near 9 degrees, then grip falls away gently as the tyre plows
    const k = Math.abs(al) * 6.4, shape = Math.sin(1.55 * Math.atan(k)), fyT = -Math.sign(al) * cap * rem * shape; WH[i].fy += (fyT - WH[i].fy) * Math.min(1, dt * Math.max(Math.abs(ul), 3) / .55); const fy = WH[i].fy, bx = fx * cd - fy * sd, by = fy * cd + fx * sd;
    X += bx; Y += by; Q += -lx * by + ly * bx; if (f) sf = Math.max(sf, Math.abs(al)); else sr = Math.max(sr, Math.abs(al));
  }
  P.spin = damp(P.spin, Math.min(1, over * .6), 8, dt); P.sf = sf; P.sr = sr; return [X, Y, Q];
}

function physics(dt) {
  const M = mode, f = [Math.sin(P.yaw), Math.cos(P.yaw)], r = [-f[1], f[0]]; let u = P.vx * f[0] + P.vz * f[1], v = P.vx * r[0] + P.vz * r[1]; const sp = Math.hypot(u, v);
  const live = G.state === 'play' && !P.crash && !P.fit, pad = PAD.used && live && !PAD.hold; let st = 0, thr = 0, brk = 0, hb = 0;
  if (live) { st = (key('KeyD', 'ArrowRight') ? 1 : 0) - (key('KeyA', 'ArrowLeft') ? 1 : 0); thr = key('KeyW', 'ArrowUp') ? 1 : 0; brk = key('KeyS', 'ArrowDown') ? 1 : 0; hb = key('Space') || (pad && PAD.b.b) ? 1 : 0;
    // Triggers are proportional. Drive power follows a curve so the first third of travel covers the grip snow can give.
    if (pad) { if (!st) st = PAD.steer; thr = Math.max(thr, P.fly ? PAD.rt : Math.pow(PAD.rt, M === MODES.real ? 2.4 : M === MODES.blend ? 1.9 : 1.4)); brk = Math.max(brk, PAD.lt); }
    if (G.auto) { const h = at(PH, P.s + 8 + sp * .7); let e = h - P.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); st = clamp(-e * 3 - (P.lat - (G.autoLat || 0)) * .08, -1, 1); thr = sp < (G.autoV || 30) ? 1 : 0; }
  } else if (G.state !== 'play' || P.fit) { brk = 1; }
  if (G.state === 'done') { thr = 0; brk = .5; }
  const boosting = live && M.boost && (key('ShiftLeft', 'ShiftRight') || (pad && PAD.b.a)) && G.boost > 0 && (thr || P.fly); P.boosting = boosting; if (boosting) G.boost = Math.max(0, G.boost - 17 * dt);
  P.thr = damp(P.thr, thr, pad ? 16 : 6, dt); P.brk = brk;
  // Surface
  const wet = wetAt(P.s), berm = P.lat < -3.5 && P.lat > -12.8 && P.alt < 1 ? (bermH(P.s, P.lat) * 2 + bermH(P.s, P.lat - P.hw) + bermH(P.s, P.lat + P.hw)) / 4 : 0, pile = Math.abs(P.lat) < 7 ? driftAt(P.s, P.lat) * (1 - wet) : 0; P.wet = wet; P.pile = pile; const ice = Math.abs(P.lat) < 5.6 ? iceAt(P.s, P.lat) * (1 - pile * .6) * (1 - wet) : 0, deep = (P.lat < -5 ? (P.lat < -10.6 ? sstep(7, 8.4, Math.abs(P.lat + 16.4)) : 0) : sstep(5.9, 8, P.lat)) * (inTown(P.s) ? .2 : 1) * (1 - wet * .7); P.ice = ice;
  let mu = P.chains ? lerp(.35, .29, ice) : lerp(.18, .07, ice); mu = lerp(mu, .36, wet); mu = mu * lerp(1, .85, deep) * M.grip * (P.chains ? 1 : spec.tyre || 1); P.mu = mu;
  const wx = wind.x * M.wind, wz = wind.z * M.wind, rx = wx - P.vx, rz = wz - P.vz, rs = Math.hypot(rx, rz);
  if (P.alt < .02 && !P.fly) {
    if (M === MODES.real) wheelSteer(st, u, v, sp, mu, pad, dt); else {
      const lim = Math.min(.62, spec.wb * mu * g0 * 1.35 / Math.max(u * u, 1) + .045 + Math.min(.45, Math.abs(Math.atan2(v, Math.max(Math.abs(u), 4))) * .9));
    P.steer = damp(P.steer, st * lim, st ? 6.5 : 9, dt);
    }
    const L = spec.wb, b = L * spec.wf, a = L - b, load = P.ax * spec.cg / L * spec.m, Nf = clamp(spec.m * g0 * spec.wf - load, spec.m * g0 * .12, spec.m * g0 * .9), Nr = spec.m * g0 - Nf;
    // Longitudinal demand per axle
    const topv = spec.top * M.top * (P.chains ? .86 : 1), want = P.thr * Math.min(spec.P * M.power / Math.max(Math.abs(u), 5), spec.m * 9.5 * (spec.m > 9000 ? .35 : 1)) * sstep(topv, topv * .9, u); const rev = brk > .05 && u < 1 && !P.fit && G.state === 'play';
    let Ff = want * spec.front, Fr = want * (1 - spec.front);
    if (rev) { const q = -spec.m * 1.8 * brk * sstep(-7, -5, u); Ff = q * spec.front; Fr = q * (1 - spec.front); }
    else if (brk) { const q = -brk * Math.sign(u) * Math.min(1, Math.abs(u) * 1.5) * mu * .96; Ff += q * Nf; Fr += q * Nr; }
    if (hb) Fr = -Math.sign(u) * Math.min(1, Math.abs(u)) * mu * Nr * .75;
    const axle = (F, N, lv, dl, lock) => { const cap = mu * N, over = Math.max(0, Math.abs(F) / cap - 1); const Fx = clamp(F, -cap, cap) * (over > .02 && !brk ? .88 : 1), al = Math.atan2(lv, Math.max(Math.abs(u), 3)) - dl * (u < -1 ? -1 : 1);
      const rem = lock ? .3 : Math.max(over > .02 ? .45 : .5, Math.sqrt(Math.max(0, 1 - (Fx / cap) ** 2))); return [Fx, -cap * rem * Math.sin(1.45 * Math.atan(7.5 * al)), over, al]; };
    const A = axle(Ff, Nf, v - a * P.w, P.steer, 0), B = axle(Fr, Nr, v + b * P.w, 0, hb); P.spin = damp(P.spin, Math.min(1, Math.max(A[2], B[2]) * .6), 8, dt); P.slip = Math.atan2(v, Math.max(Math.abs(u), 3)); P.sf = Math.abs(A[3]); P.sr = Math.abs(B[3]);
    const sim = M === MODES.real && fourWheel(dt, u, v, want, brk, hb, rev, Ff, Fr); const cs = Math.cos(P.steer), sn = Math.sin(P.steer); let X = A[0] * cs - A[1] * sn + B[0], Y = A[1] * cs + A[0] * sn + B[1];
    let tq = -(a * (A[1] * cs + A[0] * sn) - b * B[1]);
    if (sim) { X = sim[0]; Y = sim[1]; tq = sim[2]; }
    // Aero, rolling and snow drag, grade
    const kd = .5 * WX.rho * spec.cda; X += kd * rs * (rx * f[0] + rz * f[1]); const side = .5 * WX.rho * spec.L * (spec.id === 'semi' ? 7 : 1.35) * rs * (rx * r[0] + rz * r[1]) * .8; Y += side; tq += side * spec.wb * .06;
    X -= Math.sign(u) * Math.min(1, Math.abs(u)) * spec.m * g0 * (.018 + (P.chains ? .012 : 0) + (deep * .11 + pile * .03) * (spec.float || 1) + G.depth * .0015);
    const hr = at(PH, P.s), gr = at(PG, P.s); let axw = -g0 * gr * Math.sin(hr), azw = -g0 * gr * Math.cos(hr);
    if (sp < .4 && !thr && !rev) { axw = azw = 0; P.vx *= .9; P.vz *= .9; }
    const bo = boosting ? M.boost * (spec.m > 9000 ? .5 : 1) * sstep(topv * 1.25, topv * 1.05, u) : 0;
    P.ax = damp(P.ax, X / spec.m + bo, 10, dt); P.ay = damp(P.ay, Y / spec.m, 10, dt);
    P.vx += ((X / spec.m + bo) * f[0] + Y / spec.m * r[0] + axw) * dt; P.vz += ((X / spec.m + bo) * f[1] + Y / spec.m * r[1] + azw) * dt; P.w += tq / P.I * dt;
    // Driver aids: pull yaw rate and slip toward the steered line, weaker while Bird has you loose.
    const as = (M === MODES.real ? 0 : M.assist) * (P.pit > 0 ? .22 : 1) * (hb ? .35 : 1);
    if (u > 4 && as) { const wt = clamp(-u * P.steer / L, -mu * g0 / u * 1.15, mu * g0 / u * 1.15); P.w = damp(P.w, wt, as * 7, dt); const k = 1 - Math.exp(-as * 2.2 * dt), v2 = P.vx * r[0] + P.vz * r[1]; P.vx -= r[0] * v2 * k; P.vz -= r[1] * v2 * k; }
    // Plowing through the median: thick snow drags on all four wheels, more the faster and deeper you hit it.
    if (berm > .04) { const k = Math.exp(-berm * .62 * clamp(1900 / spec.m, .45, 1.25) * dt); P.vx *= k; P.vz *= k; P.w += (noise(P.s * .9, 3) - .5) * berm * Math.min(1, sp / 8) * 3.2 * dt; if (P.berm < .12 && berm >= .12 && sp > 5) { snd.hit(clamp(berm * sp * .035, .15, .6)); G.shake = Math.max(G.shake, clamp(berm * sp * .03, 0, .5)); } } P.berm = berm;
    P.w *= 1 - .25 * dt; if (sp < 1) P.w *= 1 - 5 * dt;
    if (P.chains && u * MPH > (M === MODES.real ? 32 : M === MODES.blend ? 78 : 140)) { P.cw = Math.min(1, P.cw + dt / M.wear * .9); if (P.cw >= 1) { P.chains = false; car.setChains(false); msg('Chains snapped', 'Too fast for steel links', 'bad'); snd.hit(.6); } }
    P.icing = Math.max(0, P.icing - dt * .05); G.charge = Math.min(100, G.charge + 3.2 * dt);
  } else if (P.fly) { // Rotor lift
    P.steer = damp(P.steer, st, 5, dt); const up = live ? (key('KeyE') || (pad && PAD.b.rb) ? 1 : 0) - (key('KeyQ') || (pad && PAD.b.lb) ? 1 : 0) : 0, lift = (1 - P.icing * .75) * rotors(), hurtK = 1 - rotors(), out = G.charge <= 0; if (G.auto) P.alt = Math.max(P.alt, G.autoAlt || 0);
    const vt = out ? -5 : up * 8 * lift - (P.icing > .7 ? (P.icing - .7) * 14 : 0) - hurtK * 6.5; P.va = damp(P.va, vt + (noise(G.t * 1.3, 8) - .5) * wind.g * 3.4 * M.wind, 2.2, dt);
    const acc = (P.thr * 9 * (1 - hurtK * .6) * Math.sqrt(M.power) + (boosting ? M.boost : 0)) - brk * 9 * sstep(0, 3, u); P.vx += f[0] * acc * dt; P.vz += f[1] * acc * dt;
    const cd = .012 / Math.sqrt(M.power); P.vx += (rx * rs * cd * .35 - P.vx * sp * cd * .4) * dt; P.vz += (rz * rs * cd * .35 - P.vz * sp * cd * .4) * dt;
    const k = 1 - Math.exp(-1.5 * dt), v2 = P.vx * r[0] + P.vz * r[1]; P.vx -= r[0] * v2 * k; P.vz -= r[1] * v2 * k; P.w = damp(P.w, -P.steer * .95 + tiltK() * .55, 4, dt); P.ay = damp(P.ay, P.steer * u * .28 - tiltK() * 5, 4, dt); P.ax = damp(P.ax, acc * .8, 4, dt);
    P.icing = Math.min(1, P.icing + dt / 48); G.charge = Math.max(0, G.charge - 2.1 * dt); P.spin = 0; P.slip = 0;
    const LL = inTown(P.s) ? TOWN.L + 3 : -28, LR = inTown(P.s) ? TOWN.R - 3 : 16; if (P.lat < LL || P.lat > LR) { const h = at(PH, P.s), q = P.lat < LL ? 1 : -1, p = Math.min(22, Math.abs(P.lat - (q > 0 ? LL : LR)) * 1.3); P.vx += -Math.cos(h) * q * p * dt; P.vz += Math.sin(h) * q * p * dt; }
  } else { P.vy = (P.vy || 0); }
  P.x += P.vx * dt; P.z += P.vz * dt; P.yaw += P.w * dt;
  const q = project(P.x, P.z, P.s); P.s = q.s; P.lat = q.lat; P.u = u; P.vr = v;
  if (P.fly) {
    P.alt += P.va * dt; P.alt = Math.min(P.alt, 42 * (1 - P.icing * .5)); const over = P.lat > wallL(P.s) && P.lat < wallR(P.s), floor = over ? roofAt(P.s, P.lat, P.alt) : Math.max(0, terrainH(P.s, P.lat)) + 1.6;
    if (P.alt < floor) { if (!over && P.va < -6) crash(P.vx, P.vz); P.alt = floor; P.va = Math.max(0, P.va); if (over && !floor && !key('KeyE') && !PAD.b.rb && G.t - P.off > 1.5) { P.fly = 0; P.alt = 0; msg('Wheels down', 'Rotors thawing', ''); snd.hit(.3); } }
  }
  if (P.fly && P.alt > 3.6 && P.alt < 8.6 && ROAD.over.some(o => Math.abs(o.s - P.s) < 6.5 + P.hl)) crash(P.vx, P.vz);
  if (P.alt < 1.7) walls(P, true, dt); if (P.fly || inTown(P.s) || P.lat < -4.5) { hitWorld(P, true); if (P.tb && car.trailer && inTown(P.s)) { const t = P.tb, q = project(t.x, t.z, P.s - 8); t.s = q.s; t.lat = q.lat; hitWorld(t, true, true); } }
  if (car.trailer) { const hx = P.x + f[0] * car.hitch, hz = P.z + f[1] * car.hitch; let dx = P.tx - hx, dz = P.tz - hz; const l = Math.hypot(dx, dz) || 1; P.tx = hx + dx / l * 10.6; P.tz = hz + dz / l * 10.6; P.hx = hx; P.hz = hz; P.ty = Math.atan2(hx - P.tx, hz - P.tz); }
  P.pit = Math.max(0, P.pit - dt); for (let i = 0; i < 4; i++) P.pd[i] = Math.max(0, P.pd[i] - dt);
  if (!isFinite(P.x + P.vx + P.yaw)) placePlayer(P.s || ROAD.start, 0, 10);
}
// How well the propellers are pulling, 0 to 1, and which way the weak ones tip the car.
const strength = i => 1 - .8 * Math.min(1, P.pd[i] / 1.6), rotors = () => (strength(0) + strength(1) + strength(2) + strength(3)) / 4, tiltK = () => { if (!car.pods) return 0; let k = 0; car.pods.forEach((p, i) => k += (1 - strength(i)) * Math.sign(p.a.position.x)); return k * .5; };
const roofAt = (s, lat, y) => { let r = 0; if (y > 2) HITS.near(s, 2, o => { if (o.kind === 'solid' && !o.y0 && y > o.y1 - 1.3 && Math.abs(o.s - s) < o.hl && Math.abs(o.lat - lat) < o.hw) r = Math.max(r, o.y1 + .2); }); return r; };
const hk = { puff: (x, y, z, vx, vz, sz, vy = rnd(.5, 3)) => puffs.add(x, y, z, vx + rnd(-2, 2), vy, vz + rnd(-2, 2), sz, rnd(.5, 1.2)), spark: (x, y, z, vx, vz) => puffs.add(x, y, z, vx * .5 + rnd(-4, 4), rnd(1, 5), vz * .5 + rnd(-4, 4), rnd(.06, .12), rnd(.3, .9), 1), chips: (x, y, z, vx, vz, n) => debris(x, y, z, vx * .7, vz * .7, n) };
let sm = 0, smT = 0, smN = 0, holeT = 0; // smashed points waiting to be shown as one line
function smash(pts) { if (G.state !== 'play') return; G.smash++; smN++; sm += Math.round(pts * (mode === MODES.real ? 2 : 1)); smT = .7; if (mode.boost) G.boost = Math.min(100, G.boost + 1.5); }
const smashStep = dt => { holeT -= dt; if (sm && (smT -= dt) <= 0) { add(sm, smN > 1 ? `Smashed ${smN}` : 'Smashed'); sm = smN = 0; } };
// Everything solid or breakable near a vehicle. Only the few objects filed beside it are looked at.
function hitWorld(b, me, tow) {
  const y = me ? P.alt : 0, sp = Math.hypot(b.vx, b.vz), a0 = b.yaw - at(PH, b.s), sn = Math.abs(Math.sin(a0)), cs = Math.abs(Math.cos(a0)), ez = cs * b.hl + sn * b.hw, ex = sn * b.hl + cs * b.hw, Y = at(PY, b.s), thud = (v, k) => { if (me) { snd.hit(v); G.shake = Math.max(G.shake, k); } };
  HITS.near(b.s, b.hl + 1.2, o => {
    if (y > o.y1 || y + 1.4 < o.y0) return;
    if (tow && o.kind !== 'prop') return;
    if (o.kind === 'solid') {
      const hit = collide(o, b, true); if (hit < 1) return; thud(Math.min(1, hit / 11), Math.min(1, hit / 11)); if (o.wood && hit > 4) debris(b.x, Y + 1.2, b.z, b.vx * .3, b.vz * .3, 6);
      if (o.shop !== undefined && hit > 2.5 && b.lat < 13.4 && holeT <= 0) { holeT = .5; townHole(b.s - ROAD.ta); for (let i = 0; i < 12; i++) hk.spark(b.x, Y + 1.4, b.z, b.vx, b.vz); snd.glass(); if (me) smash(120); } if (me && b.dv > mode.crash) crash(b.vx, b.vz); return;
    }
    if (o.kind === 'prop') {
      if (o.gone || sp < (o.st ? .8 : 1.4) || (o.st && o.vy > 0)) return; const long = !o.st && (o.type === 'awning' || o.type === 'fence' || o.type === 'lights'); if (long ? Math.abs(b.s - o.s) > ez + o.hl || Math.abs(b.lat - o.lat) > ex + o.hw : !touches(b, o.wx, o.wz, o.r)) return;
      const first = !o.st; propHit(o, b.vx, b.vz, hk); const k = 1 - o.m / (o.m + b.m) * .55; b.vx *= k; b.vz *= k; if (first) { if (me) smash(o.pts); thud(clamp(o.m / 260 + sp * .008, .12, .55), Math.min(.45, o.m / 300)); if (me && (o.type === 'lamp' || o.type === 'lights')) snd.glass(); } return;
    }
    if (o.down) return;
    if (o.kind === 'tree') {
      if (touches(b, o.x, o.z, o.small ? .9 : .35)) { for (let i = 0; i < 16; i++) puffs.add(o.x + rnd(-1.5, 1.5), Y + y + rnd(-1, 3), o.z + rnd(-1.5, 1.5), b.vx * .3 + rnd(-3, 3), rnd(-2, 2), b.vz * .3 + rnd(-3, 3), rnd(1.4, 3), rnd(.8, 1.6)); if (o.small) { fell(o, o.ims); b.vx *= .82; b.vz *= .82; if (me) smash(50); thud(.45, .4); } else if (me) crash(b.vx, b.vz); }
      else if (touches(b, o.x, o.z, o.br)) { if (Math.random() < .25) puffs.add((o.x + b.x) / 2, Y + y + 1, (o.z + b.z) / 2, b.vx * .4, rnd(-2, 1), b.vz * .4, rnd(1.2, 2.4), rnd(.6, 1.2)); b.vx *= .996; b.vz *= .996; } return;
    }
    if (o.kind === 'pole') { if (touches(b, o.x, o.z, .1)) { fell(o, [o.im, o.im2]); debris(o.x, Y + 1.5, o.z, b.vx, b.vz, 5); if (me) smash(15); thud(.2, .15); } return; }
    if (o.kind === 'top' && Math.abs(b.s - o.s) < ez + .3 && Math.abs(b.lat - o.lat) < ex + o.hw && sp > 1.5) { o.down = 1; FELLED.push({ g: o.g, q0: o.g.quaternion.clone(), ax: new T.Vector3(b.vz / sp, 0, -b.vx / sp), t: .02, v: .6 + sp * .06, hit: o }); b.vx *= .93; b.vz *= .93; for (let i = 0; i < 8; i++) hk.spark(o.x, Y + 1, o.z, b.vx, b.vz); if (me) smash(75); thud(.5, .4); }
  });
}
// Hide one tree or marker pole that has been knocked down, and stand them all back up for the next run
const M4 = new T.Matrix4(), DOWNED = [], fell = (o, ims) => { o.down = 1; o.m0 = ims.map(im => { im.getMatrixAt(o.i, M4); const m = M4.clone(); im.setMatrixAt(o.i, M4.makeScale(0, 0, 0)); im.instanceMatrix.needsUpdate = true; return m; }); DOWNED.push([o, ims]); }, standUp = () => { for (const [o, ims] of DOWNED) { o.down = 0; ims.forEach((im, k) => { im.setMatrixAt(o.i, o.m0[k]); im.instanceMatrix.needsUpdate = true; }); } DOWNED.length = 0; fellReset(); };
// Median barrier (hard) and plowed berm (soft)
function walls(b, me, dt) {
  const h = at(PH, b.s), rel = b.yaw - h, ex = Math.abs(Math.cos(rel)) * b.hw + Math.abs(Math.sin(rel)) * b.hl, nx = -Math.cos(h), nz = Math.sin(h); let pen = 0, sg = 0;
  const WR = wallR(b.s), WL = wallL(b.s); if (b.lat + ex > WR) { pen = b.lat + ex - WR; sg = -1; } else if (b.lat - ex < WL) { pen = WL - b.lat + ex; sg = 1; } if (!sg) return;
  b.x += nx * sg * pen; b.z += nz * sg * pen; b.lat += sg * pen; const vn = (b.vx * nx + b.vz * nz) * sg; if (vn >= 0) return; const hit = -vn, soft = at(BR, b.s) < .5 || inTown(b.s);
  const front = Math.sin(rel) * (soft ? -1 : 1) > 0 ? 1 : -1; b.vx += nx * sg * hit * (soft ? 1.1 : 1.3); b.vz += nz * sg * hit * (soft ? 1.1 : 1.3); const fr = Math.min(.3, hit * (soft ? .02 : .012)); b.vx *= 1 - fr; b.vz *= 1 - fr;
  b.w += clamp(sg * front * hit * .05, -.8, .8) * -1 * (me ? 1 - mode.assist * .5 : 1);
  if (hit > 1) { const px = b.x - nx * sg * b.hw, pz = b.z - nz * sg * b.hw, y = at(PY, b.s) + .5; for (let i = 0; i < Math.min(12, hit * 2); i++) soft ? puffs.add(px, y, pz, b.vx * .5 + rnd(-3, 3), rnd(1, 5), b.vz * .5 + rnd(-3, 3), rnd(1, 2.4), rnd(.5, 1.2)) : puffs.add(px, y, pz, b.vx * .7 + rnd(-4, 4), rnd(1, 5), b.vz * .7 + rnd(-4, 4), .1, rnd(.3, .7), 1); if (me) { snd.hit(Math.min(1, hit / 12)); G.shake = Math.max(G.shake, Math.min(1, hit / 12)); } }
  if (me && hit > mode.crash * (soft ? 1.25 : .95)) crash(b.vx, b.vz); if (b.onWall) b.onWall(hit);
}
// Oriented-box collision with impulse and spin. Returns closing speed.
const ax2 = (b) => { const s = Math.sin(b.yaw), c = Math.cos(b.yaw); return [s, c, -c, s]; };
function collide(A, B, fixedA) {
  const dx = A.x - B.x, dz = A.z - B.z; if (dx * dx + dz * dz > (Math.max(A.hl, A.hw) + Math.max(B.hl, B.hw) + 1) ** 2) return 0; const a = ax2(A), b = ax2(B); let best = 1e9, nx = 0, nz = 0;
  for (const [x, z] of [[a[0], a[1]], [a[2], a[3]], [b[0], b[1]], [b[2], b[3]]]) { const ra = A.hl * Math.abs(a[0] * x + a[1] * z) + A.hw * Math.abs(a[2] * x + a[3] * z), rb = B.hl * Math.abs(b[0] * x + b[1] * z) + B.hw * Math.abs(b[2] * x + b[3] * z), d = dx * x + dz * z, o = ra + rb - Math.abs(d); if (o <= 0) return 0; if (o < best) { best = o; const s = d < 0 ? -1 : 1; nx = x * s; nz = z * s; } }
  // Contact: average of corners found inside the other box
  let cx = 0, cz = 0, n = 0; const test = (P1, p, Q, q) => { for (const i of [-1, 1]) for (const j of [-1, 1]) { const x = P1.x + p[0] * P1.hl * i + p[2] * P1.hw * j, z = P1.z + p[1] * P1.hl * i + p[3] * P1.hw * j, ex = x - Q.x, ez = z - Q.z; if (Math.abs(ex * q[0] + ez * q[1]) <= Q.hl + .05 && Math.abs(ex * q[2] + ez * q[3]) <= Q.hw + .05) { cx += x; cz += z; n++; } } }; test(A, a, B, b); test(B, b, A, a); if (n) { cx /= n; cz /= n; } else { cx = (A.x + B.x) / 2; cz = (A.z + B.z) / 2; }
  const ia = fixedA ? 0 : 1 / A.m, ib = 1 / B.m, t = ia + ib; A.x += nx * best * ia / t; A.z += nz * best * ia / t; B.x -= nx * best * ib / t; B.z -= nz * best * ib / t;
  const r1 = [cx - A.x, cz - A.z], r2 = [cx - B.x, cz - B.z], va = [A.vx + A.w * r1[1], A.vz - A.w * r1[0]], vb = [B.vx + B.w * r2[1], B.vz - B.w * r2[0]], vn = (va[0] - vb[0]) * nx + (va[1] - vb[1]) * nz; if (vn >= 0) return .01;
  const c1 = r1[1] * nx - r1[0] * nz, c2 = r2[1] * nx - r2[0] * nz, Ia = fixedA ? 0 : 1 / A.I, Ib = 1 / B.I, j = -1.25 * vn / (ia + ib + c1 * c1 * Ia + c2 * c2 * Ib);
  A.vx += nx * j * ia; A.vz += nz * j * ia; A.w += c1 * j * Ia; B.vx -= nx * j * ib; B.vz -= nz * j * ib; B.w -= c2 * j * Ib; A.w = clamp(A.w, -6, 6); B.w = clamp(B.w, -6, 6); A.dv = j * ia; B.dv = j * ib; A.cx = cx; A.cz = cz;
  if (-vn > 1.5) { const y = at(PY, B.s) + .6; for (let i = 0; i < Math.min(18, -vn * 2); i++) puffs.add(cx, y, cz, (A.vx + B.vx) * .5 + rnd(-6, 6), rnd(1, 7), (A.vz + B.vz) * .5 + rnd(-6, 6), rnd(.06, .13), rnd(.3, .9), 1); for (let i = 0; i < 6; i++) puffs.add(cx, y, cz, A.vx * .4 + rnd(-3, 3), rnd(1, 4), A.vz * .4 + rnd(-3, 3), rnd(1, 2.5), rnd(.6, 1.2)); if (-vn > 5) debris(cx, y, cz, (A.vx + B.vx) / 2, (A.vz + B.vz) / 2, -vn); }
  return -vn;
}
// Debris
const DN = 70, dm = new T.InstancedMesh(new T.BoxGeometry(.32, .05, .2), new T.MeshStandardMaterial({ color: 0x3b4046, roughness: .5, metalness: .4 }), DN), ds = Array.from({ length: DN }, () => ({ l: 0 })); let dk = 0; dm.frustumCulled = false; scene.add(dm); const dO = new T.Object3D();
function debris(x, y, z, vx, vz, k) { for (let i = 0; i < Math.min(14, k); i++) { Object.assign(ds[dk], { x, y, z, vx: vx + rnd(-6, 6), vy: rnd(2, 8), vz: vz + rnd(-6, 6), a: rnd(6), b: rnd(6), w: rnd(-12, 12), g: y - .6, l: 5, k: rnd(.5, 1.7) }); dk = (dk + 1) % DN; } }
function updDebris(dt) { ds.forEach((d, i) => { if (d.l > 0) { d.l -= dt; d.vy -= g0 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.y < d.g + .05) { d.y = d.g + .05; d.vy *= -.35; d.vx *= .75; d.vz *= .75; d.w *= .7; } d.a += d.w * dt; d.b += d.w * .7 * dt; dO.position.set(d.x, d.y, d.z); dO.rotation.set(d.a, d.b, 0); dO.scale.setScalar(d.k); } else dO.scale.setScalar(0); dO.updateMatrix(); dm.setMatrixAt(i, dO.matrix); }); dm.instanceMatrix.needsUpdate = true; }

function crash(vx, vz) {
  if (P.crash || G.state !== 'play' || G.safe > 0) return; P.crash = 2.6; P.fit = 0; const sp = Math.hypot(P.vx, P.vz); P.tum = { r: 0, p: 0, wr: rnd(3, 6) * (Math.random() < .5 ? -1 : 1) * (spec.m > 9000 ? .3 : 1), wp: rnd(-1.5, 2.5) * (spec.m > 9000 ? .1 : 1), y: P.alt, vy: Math.min(7, sp * .16) * (spec.m > 9000 ? .25 : 1) }; P.w += rnd(-3, 3); P.fly = 0; car.tumble(true); P.pods = 0;
  G.slow = calm ? .7 : .28; G.slowT = 1.1; G.hit = 1; G.shake = 1; G.crashes++; G.boost = Math.max(0, G.boost - 25); snd.hit(1); debris(P.x, at(PY, P.s) + .8 + P.alt, P.z, vx, vz, 14); msg('Wrecked', G.bird.on ? 'Officer Bird is taking notes' : 'Back on the road in a moment', 'bad'); if (G.bird.on) G.bird.wins++;
}
function crashStep(dt) {
  P.crash -= dt; const t = P.tum; t.vy -= g0 * dt; t.y += t.vy * dt; if (t.y < 0) { t.y = 0; if (Math.abs(t.vy) > 1.5) { for (let i = 0; i < 8; i++) puffs.add(P.x, at(PY, P.s) + .3, P.z, P.vx * .5 + rnd(-4, 4), rnd(1, 4), P.vz * .5 + rnd(-4, 4), rnd(1.5, 3.5), rnd(.6, 1.4)); G.shake = Math.max(G.shake, .5); snd.hit(.4); } t.vy *= -.35; t.wr *= .6; t.wp *= .5; P.vx *= .85; P.vz *= .85; }
  t.r += t.wr * dt; t.p += t.wp * dt; const k = Math.exp(-.7 * dt); P.vx *= k; P.vz *= k; P.w *= k;
  P.x += P.vx * dt; P.z += P.vz * dt; P.yaw += P.w * dt; const q = project(P.x, P.z, P.s); P.s = q.s; P.lat = q.lat; walls(P, false, dt); P.u *= k;
  if (P.crash <= 0) respawn();
}
function respawn() { car.tumble(false); if (P.fit) { P.fit = 0; crewIdle(true); }  const s = P.s, ch = P.chains, cw = P.cw, ic = P.icing; const tn = inTown(s); placePlayer(clamp(s, ROAD.start, ROAD.ta + 330), 0, tn ? 5 : mode === MODES.real ? 8 : 18); P.chains = ch; P.cw = cw; P.icing = ic; P.crash = 0; G.safe = 2.2; for (const t of traffic) if (!t.parked && Math.abs(t.s - s) < 30) resetTraffic(t, P.s + rnd(180, 420)); }

// ---- Traffic ----
const traffic = [], onc = [];
const TT = [['suv', 0x5a6068], ['rwd', 0x8b1c1c], ['rwd', 0xc7ccd1], ['suv', 0x20302a], ['rwd', 0xb9bec4], ['box'], ['tsemi', 0x23405f], ['suv', 0xd3d8dc], ['suv', 0x3c4d69], ['plow'], ['rwd', 0x1d1f23], ['box'], ['suv', 0x7a4a22], ['tsemi', 0xb23a22]];
const MASS = { suv: 2100, rwd: 1600, hybrid: 1430, box: 7000, plow: 15000, tsemi: 16000 };
for (const [k, c] of TT) { const m = buildVehicle(k, { color: c, snow: .95 }); scene.add(m); if (m.trailer) scene.add(m.trailer); const M = MASS[k], b = { k, mesh: m, m: M, hl: m.dim.L / 2, hw: m.dim.W / 2 }; b.I = M * (4 * b.hl ** 2 + 4 * b.hw ** 2) / 12; if (m.trailer) { b.tr = { m: 1e5, hl: 6.6, hw: 1.28, I: 1e7, w: 0 }; } traffic.push(b); }
for (const [k, c] of [['suv', 0x555], ['rwd', 0x888888], ['suv', 0x334455], ['tsemi', 0x6b6f74], ['suv', 0x993311], ['box'], ['rwd', 0x222222], ['tsemi', 0x31566b]]) { const m = buildVehicle(k, { color: c, snow: .95, onc: true }); scene.add(m); if (m.trailer) scene.add(m.trailer); onc.push({ mesh: m, s: 0, v: rnd(13, 19), lat: Math.random() < .5 ? -14.6 : -18.3 }); }
// Once the road ahead reaches Truckee, traffic turns into the parked cars around town. [along, across, angle]
const LOT = [[26, 7.4], [48, -7.3], [70, 7.4], [98, -7.3], [164, -7.3], [100, 16, 1.57], [36, 20], [188, 7.4], [216, -7.3], [372, 16, 1.2], [300, 13], [84, 16, 1.57], [336, -7.3], [330, 20]];
function park(t, i) { const [z, x, a = 0] = LOT[i]; t.parked = true; t.s = ROAD.ta + z; t.lat = -x; roadPos(t.s, t.lat, tmp); Object.assign(t, { x: tmp.x, z: tmp.z, yaw: tmp.h + a, vx: 0, vz: 0, cv: 0, v: 0, w: 0, loose: 0, wreck: false, near: 1, cd: 0, roll: 0 }); if (t.tr) t.tr.x = 0; }
// Westbound traffic, for anyone who crosses the median
for (const o of onc) { const m = o.mesh, k = m.trailer ? 'tsemi' : m.dim.H > 2.5 ? 'box' : m.dim.L > 4.7 ? 'suv' : 'rwd'; Object.assign(o, { m: MASS[k], hl: m.dim.L / 2, hw: m.dim.W / 2, loose: 0, w: 0, vx: 0, vz: 0, x: 0, z: -900, yaw: 0, near: 0, off: 0, home: o.lat }); o.I = o.m * (4 * o.hl ** 2 + 4 * o.hw ** 2) / 12; }
function resetOnc(o, s) { Object.assign(o, { s, loose: 0, wreck: false, w: 0, near: 0, horn: 0, off: 0, home: [-12.7, -16.4, -20.1][Math.random() * 3 | 0] + rnd(-.25, .25), v: rnd(13, 19) }); o.lat = o.home; }
function oncStep(dt) {
  const there = P.lat < -7 && P.alt < 1.7; G.wrong = there && !P.crash && P.u > 6 && !inTown(P.s) && Math.cos(P.yaw - at(PH, P.s)) > .3;
  for (const o of onc) {
    if (!o.s || o.s < P.s - 80 || o.s > P.s + 760) { let s = P.s + rnd(260, 720); for (let i = 0; i < 5 && onc.some(q => q !== o && Math.abs(q.s - s) < 34); i++) s += 38; resetOnc(o, s); }
    if (o.loose) { o.loose += dt; looseStep(o, dt); } else {
      const d = o.s - P.s, close = there && d > 0 && d < 85 && Math.abs(P.lat - o.lat) < 2.6; if (close && !o.horn) { o.horn = 1; snd.horn(o.m > 5000); } o.off = damp(o.off, close && d < 60 ? (P.lat > o.home ? -1.7 : 1.7) : 0, 1.6, dt); o.cv = damp(o.cv ?? o.v, close ? o.v * .55 : o.v, 1.4, dt); o.s -= o.cv * dt; o.lat = clamp(o.home + o.off, -22.6, -10.9); roadPos(o.s, o.lat, tmp); o.x = tmp.x; o.z = tmp.z; o.yaw = tmp.h + Math.PI; o.vx = Math.sin(o.yaw) * o.cv; o.vz = Math.cos(o.yaw) * o.cv; o.w = 0;
    }
    if (P.lat < -5 && P.alt < 1.7 && !P.crash && G.state === 'play' && Math.abs(o.s - P.s) < 40 && o.s < ROAD.ta - 14) {
      const hit = G.safe > 0 ? 0 : collide(P, o); if (hit > .5) struck(o, hit); if (o.mesh.trailer && !(G.safe > 0)) { const tb = G.ob ||= { m: 1e5, I: 1e7, hl: 6.4, hw: 1.28, w: 0 }, c = Math.cos(o.yaw), s = Math.sin(o.yaw); Object.assign(tb, { yaw: o.yaw, x: o.x - s * 8.4, z: o.z - c * 8.4, vx: o.vx, vz: o.vz, s: o.s + 8 }); if (collide(tb, P, true) > 1 && P.dv > mode.crash) crash(P.vx, P.vz); }
      const ds = P.s - o.s, gap = Math.abs(P.lat - o.lat) - P.hw - o.hw; if (!o.near && ds > 0 && ds < 6 && gap < 1.5 && gap > -.2 && !o.loose && P.u > 5) { o.near = 1; G.boost = Math.min(100, G.boost + 20); add(250, 'Wrong-way near miss'); }
    }
  }
}
function resetTraffic(t, s) {
  t.parked = false; if (s > ROAD.ta - 60 && G.state !== 'menu') return park(t, traffic.indexOf(t));
  const slow = t.k === 'plow' ? .55 : t.m > 5000 ? .75 : 1; t.lane = t.k === 'plow' || t.k === 'tsemi' ? (Math.random() < .75 ? 2 : 1) : (Math.random() * 3 | 0); t.s = s; for (let i = 0; i < 6 && traffic.some(o => o !== t && Math.abs(o.s - t.s) < 26 && o.lane === t.lane); i++) t.s += 27;
  t.lat = ROAD.lanes[t.lane] + rnd(-.25, .25); t.v = mode.traffic * slow * rnd(.8, 1.05); t.loose = 0; t.wreck = false; t.w = 0; t.roll = 0; t.near = 0; t.cd = 0; roadPos(t.s, t.lat, tmp); t.x = tmp.x; t.z = tmp.z; t.yaw = tmp.h; t.vx = Math.sin(t.yaw) * t.v; t.vz = Math.cos(t.yaw) * t.v;
}
function looseStep(t, dt) {
  const sp = Math.hypot(t.vx, t.vz), rel = Math.abs(Math.sin(t.yaw - Math.atan2(t.vx, t.vz))), dec = (t.wreck ? 3.2 : 1.4) * (.4 + rel) * dt; if (sp > .01) { const k = Math.max(0, 1 - dec / sp); t.vx *= k; t.vz *= k; } t.w *= Math.exp(-(sp < 2 ? 3 : .8) * dt);
  t.x += t.vx * dt; t.z += t.vz * dt; t.yaw += t.w * dt; const q = project(t.x, t.z, t.s); t.s = q.s; t.lat = q.lat; walls(t, false, dt); if (sp > 6 && Math.random() < dt * 40) puffs.add(t.x, at(PY, t.s) + .3, t.z, t.vx * .5, rnd(.5, 2), t.vz * .5, rnd(1.4, 2.6), rnd(.5, 1.1));
}
function trafficStep(dt) {
  if (G.state === 'arrest' && BUST.staged) return;
  for (const t of traffic) {
    if (!t.parked && (t.s < P.s - 90 || t.s > P.s + 620 || (t.s > ROAD.ta - 60 && t.s - P.s > 170))) { resetTraffic(t, P.s + rnd(250, 580)); }
    if (t.loose) { t.loose += dt; looseStep(t, dt); if (inTown(t.s) && Math.hypot(t.vx, t.vz) > .5) hitWorld(t, false); if (!t.wreck && !inTown(t.s) && t.loose > 3 && Math.abs(Math.sin(t.yaw - at(PH, t.s))) < .3) { t.loose = 0; t.v = Math.hypot(t.vx, t.vz); t.lane = ROAD.lanes.reduce((b, l, i) => Math.abs(l - t.lat) < Math.abs(ROAD.lanes[b] - t.lat) ? i : b, 0); } }
    else if (t.parked) t.cv = 0;
    else { let v = inTown(t.s) ? Math.min(t.v, Math.max(0, (ROAD.ta + 330 - t.s) * .2)) : t.v; for (const o of traffic) if (o !== t && o.s > t.s && o.s - t.s < 20 + t.hl + o.hl && Math.abs(o.lat - t.lat) < 2.2) v = Math.min(v, Math.max(0, Math.hypot(o.vx, o.vz) - 1)); if (CREW.guard && t.s < P.s && P.s - t.s < 105) { const gap = P.s - t.s - CREW.tail - 19 - t.hl; if (gap > 0) v = Math.min(v, gap * .55); else t.lane = P.lat > 0 ? 0 : 2; } t.cv = damp(t.cv ?? v, v, CREW.guard ? 4 : 1.2, dt); t.s += t.cv * dt; t.lat = damp(t.lat, ROAD.lanes[t.lane], .8, dt); roadPos(t.s, t.lat, tmp); t.x = tmp.x; t.z = tmp.z; t.yaw = tmp.h; t.vx = Math.sin(t.yaw) * t.cv; t.vz = Math.cos(t.yaw) * t.cv; t.w = 0; }
    if (t.tr) { const sx = t.mesh.hitch, hx = t.x + Math.sin(t.yaw) * sx, hz = t.z + Math.cos(t.yaw) * sx; if (!t.tr.x || Math.hypot(t.tr.ax - hx, t.tr.az - hz) > 30) { t.tr.ax = hx - Math.sin(t.yaw) * 10.6; t.tr.az = hz - Math.cos(t.yaw) * 10.6; } let dx = t.tr.ax - hx, dz = t.tr.az - hz; const l = Math.hypot(dx, dz) || 1; t.tr.ax = hx + dx / l * 10.6; t.tr.az = hz + dz / l * 10.6; t.tr.yaw = Math.atan2(-dx, -dz); t.tr.x = hx - Math.sin(t.tr.yaw) * 5.6; t.tr.z = hz - Math.cos(t.tr.yaw) * 5.6; t.tr.hx = hx; t.tr.hz = hz; t.tr.vx = t.vx; t.tr.vz = t.vz; t.tr.s = t.s - 7; }
    t.cd = Math.max(0, t.cd - dt);
    if (P.alt < 1.7 && !P.crash && G.state === 'play') {
      const hit = G.safe > 0 ? 0 : collide(P, t); if (hit > .5) struck(t, hit); if (t.tr && !(G.safe > 0)) { const h2 = collide(t.tr, P, true); if (h2 > 1) { G.shake = Math.max(G.shake, .4); snd.hit(Math.min(1, h2 / 12)); if (P.dv > mode.crash) crash(P.vx, P.vz); } }
      const ds = P.s - t.s, gap = Math.abs(P.lat - t.lat) - P.hw - t.hw; if (!t.near && ds > 0 && ds < 4 && gap < 1.15 && gap > -.2 && P.u - Math.hypot(t.vx, t.vz) > 5 && !t.loose) { t.near = 1; G.boost = Math.min(100, G.boost + 14); add(100, 'Near miss'); }
    }
    if (t === traffic[0] && !CREW.park && !inTown(P.s) && P.alt < 1.7 && !P.crash && Math.abs(CREW.car.s - P.s) < 9 && !(G.safe > 0)) { const c = CREW.car, o = c.body0; o.x = c.p.x; o.z = c.p.z; o.yaw = c.yaw; o.s = c.s; const h = collide(o, P, true); if (h > 1) { snd.hit(Math.min(1, h / 12)); G.shake = Math.max(G.shake, .4); if (P.dv > mode.crash) crash(P.vx, P.vz); } }
    if (t === traffic[1] && BLOW.s > 0 && P.alt < 3 && !P.crash && Math.abs(BLOW.s - P.s) < 12 && !(G.safe > 0)) { const h = collide(BLOW.body, P, true); if (h > 1) { snd.hit(Math.min(1, h / 12)); G.shake = Math.max(G.shake, .4); if (P.dv > mode.crash) crash(P.vx, P.vz); } }
    if (car.trailer && !P.crash) { const tb = P.tb ||= { m: 1e5, I: 1e7, hl: 6.6, hw: 1.28, w: 0 }; tb.yaw = P.ty; tb.x = P.hx - Math.sin(P.ty) * 5.6; tb.z = P.hz - Math.cos(P.ty) * 5.6; tb.vx = P.vx; tb.vz = P.vz; if (collide(tb, t, true) > 2 && !t.loose) t.loose = .01; }
    if (t.loose) for (const o of traffic) if (o !== t) { const h = collide(t, o); if (h > 2) { if (!o.loose) o.loose = .01; if (h > 6 && !o.wreck) { o.wreck = true; if (G.t - G.lastHit < 6) add(200, 'Pile-up'); } } }
  }
  oncStep(dt);
}
function struck(t, hit) {
  t.loose ||= .01; G.lastHit = G.t; G.shake = Math.max(G.shake, Math.min(1, hit / 14)); snd.hit(Math.min(1, hit / 14));
  if (P.dv > mode.crash || (t.m > 5000 && hit > mode.crash * 1.4 && spec.m < 9000)) { crash(P.vx, P.vz); t.wreck = true; return; }
  if (hit > 5 && !t.wreck && !t.cd) { t.wreck = true; t.cd = 1; if (mode !== MODES.real) { add(250, 'Traffic check'); G.boost = Math.min(100, G.boost + 10); G.slow = .55; G.slowT = .25; } }
}

// ---- Officer Bird ----
const LINES = { in: ['License, registration and traction, please.', 'You are doing fifty in a flurry.', 'Dispatch, I have eyes on the snowbird.', 'Nobody outflies the Bird.'], pit: ['Tapping your tail feathers.', 'Lights out, hotshot.', 'This is for your own safety.'], hurt: ['That is coming out of your registration.', 'Assaulting a bird is a federal matter.'], down: ['Bird is down. Repeat, Bird is down.', 'Tell my cruiser I loved her.'], lost: ['Lost visual. Everything out here is white.', 'I will see you at the next exit.'], fly: ['Dispatch, the vehicle has left the road. Upward.', 'That lane is not for you. That is sky.'], again: ['Miss me?', 'The Bird always comes back.'], wrong: ['Other left, genius.', 'That side is for people leaving.', 'I am not following you over there. Fine. I am.'], drone: ['Release the pigeons.', 'Air support is me. I am air support.', 'Fly this.'], swat: ['That was a rental!', 'Do you know what those cost?'], local: ['This is a road, not a driveway!', 'Go back to the Bay Area!', 'Chains? Now? I have milk in the car!', 'I have lived here forty years!', 'You brought THAT to Donner?', 'Some of us have to get to work!', 'It is called a weather report!'], final: ['Last exit before cuffs.', 'Truckee is mine. So are you.'], bust: ['You have the right to remain frosty.', 'Anything you say can and will be snowed on.'], head: ['Watch your head. The Bird cares.', 'Mind the door, snowbird.'], away: ['He made the county line. I hate that line.'] };
const bird = G.bird = { on: false, st: 'off', next: 18, m: 2450, hl: 2.55, hw: .98, w: 0, hp: 60, n: 0, wins: 0, visits: 0, s: 0, x: 0, z: -500, vx: 0, vz: 0, yaw: 0 }; bird.I = bird.m * (26 + 3.8) / 12;
bird.mesh = buildVehicle('suv', { color: 0x10141a, police: true, snow: .35 }); bird.mesh.visible = false; scene.add(bird.mesh); makeBust(scene, bird.mesh);
bird.onWall = h => { if (bird.on && h > 3 && G.t - (bird.touch || -9) < 3) hurt(h * 5); };
const say = (k, who = 'Radio') => { const l = LINES[k]; $('radio').previousElementSibling.textContent = who + ':'; $('radio').textContent = l[Math.random() * l.length | 0]; $('radio').parentNode.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => $('radio').parentNode.classList.remove('on'), 4200); snd.squelch(); };
function hurt(d) { if (bird.st === 'wreck' || !bird.on) return; bird.hp -= d; if (bird.hp <= 0) { bird.st = 'wreck'; bird.t = 0; bird.mesh.tumble(true); bird.w += rnd(-4, 4); bird.tum = { r: 0, y: 0, vy: 5, wr: rnd(3, 6) * (Math.random() < .5 ? 1 : -1) }; G.take++; add(1500, 'Officer Bird taken down'); G.boost = 100; msg('Takedown', 'Officer Bird is in the berm', 'good'); say('down'); if (!calm) { G.slow = .25; G.slowT = 1.3; } G.cine = 1.9; snd.hit(1); debris(bird.x, at(PY, bird.s) + 1, bird.z, bird.vx, bird.vz, 14); } else if (d > 8 && G.t - (hurt.t || 0) > 5) { hurt.t = G.t; say('hurt'); } }
function spawnBird() { dronesClear(); const s = Math.max(12, P.s - 62), v = Math.max(10, Math.hypot(P.vx, P.vz) + 6); roadPos(s, P.lat > 0 ? -2 : 2, tmp); Object.assign(bird, { on: true, st: 'chase', t: 0, hp: 90, tries: 0, far: 0, tum: null, x: tmp.x, z: tmp.z, yaw: tmp.h, vx: Math.sin(tmp.h) * v, vz: Math.cos(tmp.h) * v, w: 0, s, lat: 0, max: 3 + (Math.random() * 2 | 0) }); bird.mesh.tumble(false); bird.mesh.visible = true; msg('Officer Bird', 'He wants your rear bumper', 'cop'); say(bird.visits++ ? 'again' : 'in'); }
function endBird(why) { bird.on = false; bird.st = 'off'; bird.mesh.visible = false; bird.next = rnd(18, 42); if (why === 'lost') { add(750, 'Shook off Officer Bird'); G.boost = Math.min(100, G.boost + 40); say('lost'); } if (why === 'gone') { add(500, 'Survived Officer Bird'); say('lost'); } }
// The last chase: from here to Truckee he does not give up, and if you spin, wreck or stop near him, he has you.
const lastLeg = () => ROAD.end - clamp(ROAD.run * .13, 330, 900);
function finalStep(dt) {
  const b = bird; if (!opts.bird || G.state !== 'play') return;
  if (!G.final) { if (P.s < lastLeg() || P.crash || P.fit || (b.on && b.st === 'wreck')) return; G.final = 1; G.nab = 0; if (!b.on) spawnBird(); Object.assign(b, { hp: 90, max: 1e9, tries: 0, far: 0 }); if (b.st === 'leave') { b.st = 'chase'; b.t = 0; } msg('Last chase', 'Reach Truckee or take the perp walk', 'cop'); say('final'); return; }
  if (!b.on || b.st === 'wreck' || P.fly || P.fit || CREW.guard || Math.hypot(b.x - P.x, b.z - P.z) > 70) { G.nab = 0; return; }
  const c = Math.cos(P.yaw - at(PH, P.s)), v = Math.hypot(P.vx, P.vz), need = P.crash ? (P.crash < 1.5 ? 0 : 9) : c < -.1 ? .25 : v < 2.5 ? 1.2 : 0; if (!P.crash && !need) { G.nab = 0; return; } G.nab += dt; if (G.nab > need) bust();
}
function bust() { G.keys = {}; G.slow = 1; G.slowT = 0; G.cine = 0; G.drift = 0; $('drift').textContent = ''; setState('arrest'); Object.assign(BUST, { on: true, staged: false, t: 0, snapped: false }); msg('Busted', '', 'cop'); snd.whoop(); $('fade').classList.add('on'); }
// Behind the fade: set the car upright on the road, park the cruiser, clear the traffic.
function arrest(dt) {
  if (!BUST.on) return false; if (!BUST.staged) { BUST.t += dt; if (BUST.t < .75) return false; const ch = P.chains, cw = P.cw; car.tumble(false); placePlayer(clamp(P.s, ROAD.start + 40, ROAD.end + 60), 3.5, 0); Object.assign(P, { chains: ch, cw, crash: 0 }); bird.mesh.tumble(false); bird.st = 'arrest'; for (const t of traffic) t.s = P.s + 1e3; blowerClear(); bustStage(P, bird, car.trailer ? 1 : -1); tracks.forEach(t => t.clear()); say('bust'); $('fade').classList.remove('on'); }
  return true;
}
function birdStep(dt) {
  const b = bird; if (G.state === 'arrest' && b.st === 'arrest') return; finalStep(dt); if (!b.on) { if (!opts.bird || G.final) return; if (P.fly && P.alt > 4) b.next = Math.min(b.next, 4); if (!P.crash) b.next -= dt; if (b.next <= 0 && G.state === 'play' && P.s > ROAD.start + 150 && P.s < ROAD.end - 260 * ROAD.k && !P.fit) spawnBird(); return; }
  b.t += dt; if (b.st === 'wreck') { looseStep(Object.assign(b, { wreck: true }), dt); const t = b.tum; t.vy -= g0 * dt; t.y += t.vy * dt; if (t.y < 0) { t.y = 0; t.vy *= -.3; t.wr *= .55; } t.r += t.wr * dt; if (b.t > 5 || b.s < P.s - 120) endBird(); return; }
  if (b.st === 'loose') { looseStep(b, dt); if (b.t > 1.3) { b.st = 'chase'; b.t = 0; } }
  else {
    const h = at(PH, b.s), tv = P.vx * Math.sin(h) + P.vz * Math.cos(h); let ts, tl, vl = 3.5, amax = mode.bird; const air = P.alt > 1.7;
    if (!b.side || b.st === 'chase') b.side = P.lat > 1.8 ? -1 : P.lat < -1.4 ? 1 : (b.lat > P.lat ? 1 : -1); const gapL = P.hw + b.hw + .5;
    if (b.st === 'chase' || air) { ts = P.s - P.hl - b.hl - 4; tl = P.lat + b.side * gapL * .9; if (!air && Math.abs(ts - b.s) < 5 && b.t > 1.4 && !P.crash) { b.st = 'align'; b.t = 0; } }
    else if (b.st === 'align') { ts = P.s - (P.hl + b.hl) * .72; tl = P.lat + b.side * gapL; if (b.t > 1.5 && Math.abs(b.s - ts) < 1.8 && Math.abs(b.lat - tl) < 1) { b.st = 'strike'; b.t = 0; if (Math.random() < .7) say('pit'); } if (b.t > 6) { b.st = 'chase'; b.t = 0; } }
    else if (b.st === 'strike') { ts = P.s - (P.hl + b.hl) * .66; tl = P.lat - b.side * 1.6; vl = 7; amax *= 1.6; if (b.t > 1.1) { b.st = 'back'; b.t = 0; } }
    else { ts = P.s - P.hl - b.hl - 11; tl = P.lat + b.side * 2.5; if (b.t > (G.final ? 1.9 : 3.2)) { b.st = 'chase'; b.t = 0; if (++b.tries >= b.max) b.st = 'leave'; } if (b.st === 'leave') b.t = 0; }
    if (CREW.guard) { b.st = 'chase'; b.t = 0; b.far = 0; amax = 14; ts = P.s - CREW.tail - 24; tl = b.lat; }
    if (b.st === 'leave') { ts = P.s - 140; tl = 2; if (b.t > 4) return endBird('gone'); }
    for (const t of traffic) if (Math.abs(t.lat - b.lat) < 2.3 && t.s > b.s && t.s - b.s < 22 && !t.loose && b.st !== 'strike') tl += (b.lat > t.lat ? 1 : -1) * 3;
    tl = clamp(tl, P.lat < -9 ? ROAD.wallL + 1.2 : -7.2, ROAD.wallR - 1.2); const vs = clamp(tv + (ts - b.s) * 1.3, CREW.guard ? -14 : 0, Math.max(tv + 15, 14)), lv = clamp((tl - b.lat) * 2.4, -vl, vl), ch = Math.cos(h), sh = Math.sin(h), dx = sh * vs - ch * lv - b.vx, dz = ch * vs + sh * lv - b.vz, dl = Math.hypot(dx, dz) || 1, a = Math.min(amax, dl / dt * .2) * dt; b.vx += dx / dl * a; b.vz += dz / dl * a;
    let e = h - Math.atan2(clamp(lv, -4, 4), Math.max(vs, 8)) * .9 - b.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); b.w = damp(b.w, e * 6, 7, dt); b.x += b.vx * dt; b.z += b.vz * dt; b.yaw += b.w * dt; const q = project(b.x, b.z, b.s); b.s = q.s; b.lat = q.lat; walls(b, false, dt);
    if (air && !P.crash && P.alt > 3 && P.s - b.s < 120 && !DRONES.active && DRONES.cd <= 0 && DRONES.waves < 3) { DRONES.waves++; DRONES.cd = 5; droneLaunch(b.x, at(PY, b.s) + 2, b.z, b.vx, b.vz, DRONES.waves > 1 ? 3 : 2); say('drone'); snd.whoop(); if (DRONES.waves === 1) msg('Drones', 'They want your propellers. Swerve when they dive.', 'cop'); }
    if (P.s - b.s > 130 || (air && DRONES.waves > 2 && !DRONES.active)) { b.far += dt; if (b.far > 5) { b.fq = 0; return endBird('lost'); } } else b.far = Math.max(0, b.far - dt);
  }
  if (!P.crash && P.alt < 1.7 && !(G.safe > 0)) {
    const st = b.st, hit = collide(P, b); if (hit > .4) {
      b.touch = G.t; G.shake = Math.max(G.shake, Math.min(.9, .2 + hit / 12)); snd.hit(Math.min(1, .2 + hit / 12));
      if (st === 'strike') { const k = ({ real: .65, blend: 1, burnout: 1.5 })[opts.mode] * Math.min(1, Math.sqrt(1900 / spec.m)); P.w += -b.side * k; const f = [Math.sin(P.yaw), Math.cos(P.yaw)]; P.vx += -f[1] * -b.side * 1.6 * k; P.vz += f[0] * -b.side * 1.6 * k; P.pit = 1.5; G.pitT = G.t; G.pitOpen = true; G.pits++; b.st = 'back'; b.t = 0; msg('PIT hit', 'Steer into the slide', 'bad'); }
      else { const push = Math.sign(b.lat - P.lat) === Math.sign(P.steer) && Math.abs(P.steer) > .01; hurt(hit * (push ? 7 : 3.5)); if (b.st !== 'wreck' && hit > 5) { b.st = 'loose'; b.t = 0; } }
      if (P.dv > mode.crash * 1.2) crash(P.vx, P.vz);
    }
  }
  if (car.trailer && P.tb && collide(P.tb, b, true) > 1.5) { b.touch = G.t; hurt(14); if (b.st !== 'wreck') { b.st = 'loose'; b.t = 0; } }
  for (const t of traffic) { const h = collide(b, t); if (h > 2) { t.loose ||= .01; if (h > 6) { t.wreck = true; hurt(h * 1.5); } } }
}

// ---- Scoring, messages ----
function add(n, why) { G.score += n; const d = document.createElement('div'); d.textContent = `${why}  +${n}`; $('feed').prepend(d); while ($('feed').children.length > 4) $('feed').lastChild.remove(); setTimeout(() => d.remove(), 3200); }
function msg(a, b, c) { const m = $('msg'); m.className = ''; void m.offsetWidth; m.className = 'on ' + (c || ''); m.firstElementChild.textContent = a; m.lastElementChild.textContent = b || ''; clearTimeout(msg.t); msg.t = setTimeout(() => m.className = '', 2300); }
function rules(dt) {
  if (G.state !== 'play') return; G.run += dt; G.time -= dt; G.depth = 2 + 7 * clamp((elev(P.s) - 1300) / 5900, 0, 1);
  if (P.thr > .7 && P.u < 1.6 && !P.crash && !P.fit && !P.fly && !P.brk) { G.bog += dt; if (G.bog > 2.5) { G.bog = -6; msg('No traction', P.chains ? PAD.used ? 'Ease off, or View to reset' : 'Ease off, or R to reset' : `Stop and press ${PAD.used ? 'X' : 'C'} for chains`, 'bad'); } } else G.bog = Math.min(G.bog, 0); G.safe = Math.max(0, G.safe - dt);
  if (LEGS[G.leg] && P.s >= LEGS[G.leg]) {
    if (G.leg === 3) return arrive(); if (G.leg === 4) return finishLine(); const two = !/AWD|4WD/.test(spec.drive);
    if (G.leg === 1 && two && !P.chains) { const n = RUNS[opts.len].pen; G.time -= n; msg('Chain control', `Two-wheel drive, no chains: ${n} s penalty`, 'bad'); } else msg(LEGN[G.leg], `${Math.round(elev(P.s)).toLocaleString()} ft, ${fmt(G.run)}`, 'good');
    add([500, 750, 1500][G.leg], G.leg === 2 ? 'Over the summit' : 'Checkpoint'); G.leg++; snd.chime();
  }
  if (G.time <= 0) return finish(!!G.roam); smashStep(dt);
  // Drift: a slide you hold and keep moving
  const sl = Math.abs(P.slip) * 57.3; if (!P.crash && !P.fly && sl > 11 && P.u > 9) { G.drift += dt * sl * P.u * .09; G.boost = Math.min(100, G.boost + dt * 13); $('drift').textContent = `Drift ${Math.round(G.drift)}`; G.driftT = .5; } else if (G.drift) { G.driftT -= dt; if (P.crash) G.drift = 0; if (G.driftT <= 0) { if (G.drift > 40) add(Math.round(G.drift), 'Drift'); G.drift = 0; } if (!G.drift) $('drift').textContent = ''; }
  if (G.wrong) { if (!G.wrongT) { msg('Wrong way', mode.boost ? 'Extra points and boost while you dare' : 'Extra points while you dare', 'bad'); if (bird.on && bird.st !== 'wreck') say('wrong'); } G.wrongT += dt; G.wrongP += dt * P.u * 3.2; if (mode.boost) G.boost = Math.min(100, G.boost + dt * 7); G.wrongG = 1; } else if (G.wrongP && (G.wrongG -= dt) <= 0) { if (G.wrongP > 60) add(Math.round(G.wrongP), 'Wrong way'); G.wrongP = 0; G.wrongT = 0; }
  if (G.pitOpen && G.t - G.pitT > 1.6) { G.pitOpen = false; if (!P.crash && Math.abs(Math.sin(P.yaw - at(PH, P.s))) < .35 && P.u > 4) { G.saves++; add(600, 'Saved the fishtail'); G.boost = Math.min(100, G.boost + 25); } }
  if (CREW.guard) G.safe = Math.max(G.safe, .3); if (!G.bayTip && !P.chains && !/AWD|4WD/.test(spec.drive) && P.s > ROAD.bay - 130 && P.s < ROAD.bay) { G.bayTip = true; msg('Pit bay ahead', `Stop in the box and press ${PAD.used ? 'X' : 'C'} for chains`, ''); }
  if (P.alt > 3) G.air += dt; if (P.fit) { P.fit -= dt; if (P.fit <= 0) { P.fit = 0; P.chains = !P.chains; P.cw = 0; car.setChains(P.chains); msg('Go, go, go!', P.chains ? 'Chains on' : 'Chains off', 'good'); snd.chime(); } }
  if (!P.crash && !P.fit && !P.fly && Math.hypot(P.vx, P.vz) < 3 && Math.cos(P.yaw - at(PH, P.s)) < .45 && !inTown(P.s)) { G.stuck += dt; if (G.stuck > 2.2) { respawn(); msg('Turned around', 'Facing Truckee again', ''); G.stuck = 0; } } else G.stuck = 0;
}
// Into town: more time on the clock, and the county line ends the chase.
function arrive() {
  const v = RUNS[opts.len][opts.mode] / RUNS[opts.len].t, more = Math.round((110 + TOWN.FIN) / v * 1.15 + 10); G.leg = 4; G.time += more; if (G.final && bird.on && bird.st !== 'wreck') { add(1500, 'Outran Officer Bird'); say('away'); } if (bird.on) endBird(); bird.next = 1e9; G.final = 2; add(1500, 'Checkpoint'); msg('Welcome to Truckee', `${more} more seconds to reach the finish`, 'good'); snd.chime();
}
function finishLine() {
  G.leg = 5; G.runT = G.run; const tb = Math.round(G.time * 40); if (tb) add(tb, 'Time left'); add(3000, 'Finished'); G.roam = opts.len === 'short' ? 30 : 45; G.time = G.roam; msg('Finish!', `${G.roam} seconds to smash up town`, 'good'); snd.chime(); for (let i = 0; i < 40; i++) puffs.add(P.x + rnd(-8, 8), at(PY, P.s) + rnd(3, 8), P.z + rnd(-8, 8), P.vx + rnd(-3, 3), rnd(0, 4), P.vz + rnd(-3, 3), rnd(.06, .14), rnd(.8, 1.8), 1);
}
function finish(win, bust) {
  if (sm) { add(sm, `Smashed ${smN}`); sm = smN = 0; } dronesClear(); if (win && !G.roam) G.runT = G.run; if (!bust) { G.state = 'done'; bird.on && endBird(); } bird.next = 1e9;
  const best = store.get('best', {}), k = opts.mode + (opts.len === 'short' ? '-2min' : ''); const rec = G.score > (best[k] || 0); if (rec) { best[k] = G.score; store.set('best', best); }
  BOARD.offer({ score: G.score, len: opts.len, mode: mode.name, car: spec.name, result: win ? 'Reached Truckee' : bust ? 'Busted' : 'Out of time', time: Math.round(win ? G.runT : G.run) });
  $('rt').textContent = bust ? 'Officer Bird got you' : win ? 'You made it to Truckee' : 'The storm closed the road'; $('rs').textContent = bust ? `Perp walked ${Math.max(100, Math.round((ROAD.end - P.s) * FT / 100) * 100).toLocaleString()} feet short of Truckee, after ${fmt(G.run)}.` : win ? `Auburn to Truckee in ${fmt(G.runT)}, ${mode.name} handling, ${spec.name.toLowerCase()}.` : `${RUNS[opts.len].name} minutes are up. You got as far as ${town()}.`;
  $('rg').innerHTML = [['Score', G.score.toLocaleString() + (rec ? ' (best yet)' : '')], ...(opts.bird ? [['Bird takedowns', G.take], ['Fishtails saved', `${G.saves} of ${G.pits}`]] : []), ['Wrecks', G.crashes], ...(G.smash ? [['Things smashed', G.smash]] : [])].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); SHARE.set({ title: $('rt').textContent, score: G.score, sub: spec.name, rows: [['Time', fmt(win ? G.runT : G.run)], ['Handling', mode.name], ...(G.smash ? [['Things smashed', String(G.smash)]] : []), ...(opts.bird ? [['Bird takedowns', String(G.take)]] : []), ['Wrecks', String(G.crashes)]] }); if (bust) { $('result').hidden = false; $('again').focus(); return; } setTimeout(() => { if (G.state === 'done') { photo(); $('result').hidden = false; $('again').focus(); } }, win ? 1900 : 900); msg(win ? 'That\'s time' : 'Out of time', win ? `${G.smash} things smashed` : '', win ? 'good' : 'bad');
}
const town = () => { let n = ROAD.towns[0].town; for (const t of ROAD.towns) if (P.s >= t.s) n = t.town; return n; }, next = () => ROAD.towns.find(t => t.s > P.s);
const fmt = t => `${t / 60 | 0}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// ---- Sound (all synthesised) ----
const snd = (() => {
  let c, out, nb, hg, eng, eng2, eg, wg, wf, sg, so, rg, rf, muted = store.get('mute', false); const noiseSrc = () => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; s.start(rnd(1)); return s; };
  return {
    init() { if (c) { c.resume(); return; } try { c = new (window.AudioContext || webkitAudioContext)(); } catch { return; } out = c.createGain(); out.gain.value = muted ? 0 : .5; const cp = c.createDynamicsCompressor(); out.connect(cp); cp.connect(c.destination); nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const G1 = v => { const g = c.createGain(); g.gain.value = v; g.connect(out); return g; }; eg = G1(0); const lp = c.createBiquadFilter(); lp.frequency.value = 1400; lp.connect(eg); eng = c.createOscillator(); eng.type = 'sawtooth'; eng2 = c.createOscillator(); eng2.type = 'triangle'; eng.connect(lp); eng2.connect(lp); eng.start(); eng2.start();
      hg = G1(0); { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2600; noiseSrc().connect(f); f.connect(hg); } wg = G1(0); wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.Q.value = 1.1; noiseSrc().connect(wf); wf.connect(wg); rg = G1(0); rf = c.createBiquadFilter(); rf.type = 'lowpass'; noiseSrc().connect(rf); rf.connect(rg); sg = G1(0); so = c.createOscillator(); so.type = 'square'; const sl = c.createBiquadFilter(); sl.frequency.value = 1700; so.connect(sl); sl.connect(sg); so.start(); },
    upd() { if (!c) return; const t = c.currentTime, on = G.state === 'play' || G.state === 'done', sp = Math.hypot(P.vx, P.vz), ev = spec.id !== 'rwd' && spec.id !== 'trail', rpm = ev ? 60 + sp * 14 : 45 + ((sp * 3.1) % 60) * 1.3 + P.thr * 25; const set = (p, v) => p.setTargetAtTime(v, t, .06);
      set(eng.frequency, rpm * (P.boosting ? 1.25 : 1) + P.spin * 60); set(eng2.frequency, ev ? rpm * 3.02 : rpm * .5); set(eg.gain, on ? (ev ? .035 : .1) * (.35 + P.thr) + (P.fly ? .06 : 0) : 0); set(wf.frequency, 260 + wind.g * 520 + sp * 6); set(wg.gain, (on ? .16 : .1) + wind.g * .3 + sp * .003); set(hg.gain, on ? .1 * (G.rain || 0) : 0); set(rf.frequency, 180 + sp * 14 + (P.chains ? 500 : 0)); set(rg.gain, on && !P.fly ? Math.min(.35, sp * .008) * (P.chains ? 1.5 + Math.sin(G.t * sp * 3) * .5 : 1) + Math.min(.2, Math.abs(P.slip) * .5) : 0);
      const d = bird.on && bird.st !== 'wreck' ? Math.hypot(bird.x - P.x, bird.z - P.z) : 999; set(sg.gain, on ? .055 / (1 + d * .035) * (d < 200 ? 1 : 0) : 0); so.frequency.setTargetAtTime(d < 14 ? 900 + 350 * Math.sin(G.t * 22) : 850 + 420 * Math.sin(G.t * 3.2), t, .02); },
    hit(v) { if (!c || c.currentTime - (this.l || 0) < .06) return; this.l = c.currentTime; const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = nb; f.type = 'lowpass'; f.frequency.setValueAtTime(3500 * v + 500, c.currentTime); f.frequency.exponentialRampToValueAtTime(90, c.currentTime + .6); g.gain.setValueAtTime(.9 * v, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .3 + v * .7); s.connect(f); f.connect(g); g.connect(out); s.start(0, rnd(1)); s.stop(c.currentTime + 1.1); },
    tone(f, d, w = 'sine', at0 = 0, v = .14) { if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at0; o.type = w; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d); }, thunder() { if (!c) return; const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), t = c.currentTime + rnd(.6, 1.8); s.buffer = nb; s.loop = true; f.type = 'lowpass'; f.frequency.value = 110; g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.8, t + .15); g.gain.exponentialRampToValueAtTime(.001, t + 4.5); s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + 4.6); }, whoop() { if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.setValueAtTime(500, t); o.frequency.linearRampToValueAtTime(1300, t + .22); o.frequency.linearRampToValueAtTime(600, t + .5); g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.001, t + .55); o.connect(g); g.connect(out); o.start(t); o.stop(t + .6); }, whoosh(d) { if (!c) return; const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), t = c.currentTime; s.buffer = nb; s.loop = true; f.type = 'bandpass'; f.Q.value = .7; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1700, t + .25); f.frequency.linearRampToValueAtTime(380, t + d); g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.75, t + .18); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(f); f.connect(g); g.connect(out); s.start(t, rnd(1)); s.stop(t + d + .1); }, horn(big) { const f = big ? 185 : 390; for (const k of [0, .42]) { this.tone(f, .3, 'sawtooth', k, .05); this.tone(f * 1.26, .3, 'sawtooth', k, .04); } }, glass() { if (!c || c.currentTime - (this.gl || 0) < .08) return; this.gl = c.currentTime; const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), t = c.currentTime; s.buffer = nb; f.type = 'highpass'; f.frequency.value = 3800; g.gain.setValueAtTime(.28, t); g.gain.exponentialRampToValueAtTime(.001, t + .35); s.connect(f); f.connect(g); g.connect(out); s.start(t, rnd(1)); s.stop(t + .4); for (let i = 0; i < 4; i++) this.tone(rnd(2200, 5200), .16, 'sine', i * .035, .03); }, chime() { this.tone(660, .25); this.tone(990, .5, 'sine', .12); }, squelch() { this.tone(1500, .07, 'square', 0, .03); this.tone(1100, .09, 'square', .09, .03); }, mute() { muted = !muted; store.set('mute', muted); if (out) out.gain.value = muted ? 0 : .5; return muted; }
  };
})();

// Garage view: drag, right stick or Q and E to walk around the vehicle; wheel or pinch to zoom
const LOOK = { yaw: 0, pit: 0, zoom: 1, v: 0, sy: 0, sp: 0, sz: 1, idle: 1, used: false, drag: null }, looked = () => { if (!LOOK.used) { LOOK.used = true; $('hint').classList.add('off'); } }, lookReset = () => { Object.assign(LOOK, { yaw: 0, pit: 0, zoom: 1, v: 0, sy: 0, sp: 0, sz: 1, used: false, drag: null }); $('hint').classList.remove('off'); };
{ const m = $('menu'), pts = new Map(); let gap = 0, lt = 0; const free = e => G.state === 'menu' && !e.target.closest('button,#s2'), dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  m.addEventListener('pointerdown', e => { if (!free(e) || e.button) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); m.setPointerCapture(e.pointerId); LOOK.drag = e.pointerId; LOOK.v = 0; lt = e.timeStamp; m.classList.add('drag'); if (pts.size === 2) gap = dist(); });
  m.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (pts.size === 2) { const g = dist(); LOOK.zoom = clamp(LOOK.zoom * gap / Math.max(g, 1), .62, 1.45); gap = g; looked(); return; } const w = dx * -.0085; LOOK.yaw += w; LOOK.pit = clamp(LOOK.pit + dy * .005, -.12, .75); const t = Math.max(8, e.timeStamp - lt) / 1000; lt = e.timeStamp; LOOK.v = lerp(LOOK.v, clamp(w / t, -5, 5), .45); if (Math.abs(dx) + Math.abs(dy) > 1) looked(); });
  const end = e => { if (!pts.delete(e.pointerId)) return; if (!pts.size) { LOOK.drag = null; m.classList.remove('drag'); if (calm || e.timeStamp - lt > 90) LOOK.v = 0; } }; m.addEventListener('pointerup', end); m.addEventListener('pointercancel', end);
  m.addEventListener('wheel', e => { if (!free(e)) return; e.preventDefault(); LOOK.zoom = clamp(LOOK.zoom * Math.exp(clamp(e.deltaY, -120, 120) * .0012), .62, 1.45); looked(); }, { passive: false }); }

// ---- Visual sync ----
const V3 = new T.Vector3(), camP = new T.Vector3(), camL = new T.Vector3(), camV = new T.Vector3(), prevCam = new T.Vector3(); let view = 0, camYaw = 0, fov = 62;
function setMesh(m, x, y, z, yaw, s, dt, v, steer = 0) { const h = at(PH, s), gr = Math.atan(at(PG, s)); m.rotation.order = 'YXZ'; m.position.set(x, y, z); m.rotation.set(-gr * Math.cos(yaw - h), yaw, gr * Math.sin(yaw - h) * -1); for (const w of m.wheels) { w.spin.rotation.x += v / .35 * dt * (w.dir || 1); if (w.steer) w.rotation.y = -steer; } }
function trailerSet(tr, hx, hz, yaw, s) { roadPos(s, 0, tmp); const gr = Math.atan(at(PG, s)); tr.rotation.order = 'YXZ'; tr.position.set(hx, at(PY, s), hz); tr.rotation.set(-gr, yaw, 0); }
const podPos = (i, v) => { const p = car.pods ? car.pods[i % car.pods.length].a.position : { x: 0, y: .9, z: 0 }, c = Math.cos(P.yaw), s = Math.sin(P.yaw); return v.set(P.x + c * p.x + s * p.z, at(PY, P.s) + P.alt + p.y, P.z - s * p.x + c * p.z); };
function sync(dt) {
  const ry = at(PY, P.s), sp = Math.hypot(P.vx, P.vz), f = [Math.sin(P.yaw), Math.cos(P.yaw)], r = [-f[1], f[0]]; P.lift = damp(P.lift || 0, P.crash || P.fly ? 0 : Math.min(.55, (P.berm || 0) * .55), 12, dt); if (P.berm > .1 && sp > 3 && dt > 0 && !P.fly && !P.crash) for (let i = 0; i < 4; i++) if (Math.random() < .3 + P.berm * .6) puffs.add(P.x + f[0] * P.hl * .8 + r[0] * rnd(-1, 1), ry + rnd(.2, .7), P.z + f[1] * P.hl * .8 + r[1] * rnd(-1, 1), P.vx * .7 + rnd(-3, 3), rnd(1.5, 3.5) + sp * .08, P.vz * .7 + rnd(-3, 3), rnd(.9, 2.2), rnd(.5, 1.1)); const y = ry + (P.crash ? P.tum.y : P.alt) + P.lift;
  setMesh(car, P.x, y, P.z, P.yaw, P.s, dt, P.brk > .6 && P.u > 3 ? P.u * .4 : P.u + P.spin * 22, P.fly ? 0 : P.steer);
  const B = car.body; const bump = P.fly ? 0 : Math.sin(P.s * 2.1) * Math.sin(P.s * .77) * .006 * Math.min(1, sp / 12) * (P.chains ? 2 : 1);
  B.rotation.order = 'ZXY';
  if (P.crash) { B.position.y = 0; const H = car.dim.H * .5; B.rotation.set(P.tum.p, 0, P.tum.r); B.position.set(Math.sin(P.tum.r) * H, H - Math.cos(P.tum.r) * H + Math.abs(Math.sin(P.tum.r)) * (P.hw - .3), 0); } else { P.roll = damp(P.roll, clamp(P.ay * (P.fly ? .055 : .011 * (spec.cg / .5)), -.5, .5), 6, dt); P.pitch = damp(P.pitch, clamp(-P.ax * (P.fly ? -.03 : .008), -.3, .3), 6, dt); B.position.set(0, bump, 0); B.rotation.set(P.pitch, 0, P.fly ? P.roll : -P.roll * -1); }
  car.shadow.material.opacity = .8 * Math.exp(-(P.crash ? P.tum.y : P.alt) * .25); car.shadow.position.y = .045 - (P.crash ? P.tum.y : P.alt);
  car.tail.color.setRGB(P.brk > .03 || P.fit ? 3 + 2.5 * Math.max(P.brk, P.fit ? 1 : 0) : 1.7, .1, .06); car.lampG.forEach(l => l.material.opacity = P.brk > .03 ? .6 + .35 * P.brk : .4);
  if (car.pods) { P.pods = damp(P.pods, P.fly ? 1 : 0, 3.5, dt); for (const p of car.pods) { p.a.scale.setScalar(.25 + .75 * P.pods); p.a.visible = P.pods > .03; p.a.position.y = lerp(.6, .95, P.pods); p.p.rotation.x = clamp(P.thr * .25, 0, .4) * P.pods; const si = car.pods.indexOf(p), st = strength(si); p.blades.rotation.y += dt * 60 * P.pods * (.15 + .85 * st); if (P.pd[si] > 0 && P.fly && dt > 0 && Math.random() < .75) { podPos(si, V3); puffs.add(V3.x, V3.y + .1, V3.z, P.vx * .88 + rnd(-.6, .6), rnd(1, 2.6), P.vz * .88 + rnd(-.6, .6), rnd(.7, 1.4), rnd(1.1, 2.1), .3); if (Math.random() < .12) hk.spark(V3.x, V3.y, V3.z, P.vx, P.vz); } } if (P.fly && P.alt < 7 && Math.random() < .8) { const a = rnd(6.28); puffs.add(P.x + Math.cos(a) * 2, ry + .2, P.z + Math.sin(a) * 2, Math.cos(a) * 9 + P.vx * .6, 1, Math.sin(a) * 9 + P.vz * .6, rnd(1, 2.2), .8); } }
  if (car.trailer && P.hx !== undefined) { trailerSet(car.trailer, P.hx, P.hz, P.ty, P.s - 4); }
  // Tracks and spray
  if (!P.fly && !P.crash) { const w = P.hw - .14, bz = -(car.wheels.at(-1).position.z) || 1.4, bb = SHAPES[spec.id] ? spec.wb - SHAPES[spec.id].fa : spec.id === 'wedge' ? 1.81 : spec.id === 'trail' ? 1.19 : 3; [1, -1].forEach((q, i) => { const x = P.x - f[0] * bb + r[0] * w * q, z = P.z - f[1] * bb + r[1] * w * q; tracks[i].push(x, at(PY, P.s - bb) + .035, z, r[0], r[1], .12, .5); if (dt > 0 && sp > 3) { const n = Math.min(.95, sp * .011 + Math.abs(P.slip) * 1.6 + P.spin * .8); if (Math.random() < n) puffs.add(x, ry + .15, z, P.vx * .55 + rnd(-1.2, 1.2) + r[0] * P.vr * .2, rnd(.8, 2.2) + P.spin * 2, P.vz * .55 + rnd(-1.2, 1.2), rnd(.5, 1.2) + sp * .014 + P.spin * .7, rnd(.45, 1.05)); } }); if (P.boosting) for (const q of [.4, -.4]) puffs.add(P.x - f[0] * P.hl + r[0] * q, ry + .4, P.z - f[1] * P.hl + r[1] * q, P.vx * .85 + rnd(-1, 1), rnd(0, 1), P.vz * .85 + rnd(-1, 1), rnd(.1, .22), rnd(.08, .2), 1); }
  // Lamps
  spot.position.set(P.x + f[0] * P.hl * .9, y + .85, P.z + f[1] * P.hl * .9); const pg = Math.sin(Math.atan(at(PG, P.s))); spot.target.position.set(P.x + f[0] * 30, y + .6 + pg * 30, P.z + f[1] * 30);
  // Others
  for (const t of traffic) { const ty = at(PY, t.s), v = Math.hypot(t.vx, t.vz), d = t.s - P.s < (G.ahead || 200) + 15 && t.s - P.s > (inTown(P.s) ? -230 : -95); t.mesh.visible = d; if (t.tr) t.mesh.trailer.visible = d; if (!d) continue; setMesh(t.mesh, t.x, ty, t.z, t.yaw, t.s, dt, v); if (t.tr) trailerSet(t.mesh.trailer, t.tr.hx, t.tr.hz, t.tr.yaw, t.s - 4); if (t.mesh.amber) t.mesh.amber.forEach((a, i) => { const on = Math.sin(G.t * 9 + i * 3.1) > 0 ? 1 : 0; a.b.material.color.setRGB(.3 + on * 7, .1 + on * 2.8, .02); a.k.material.opacity = on * .9; }); t.mesh.lampG.forEach(l => l.material.opacity = t.loose ? (Math.sin(G.t * 10) > 0 ? .9 : .2) : .5); if (v > 6 && dt > 0 && Math.random() < .35) puffs.add(t.x - Math.sin(t.yaw) * t.hl, ty + .3, t.z - Math.cos(t.yaw) * t.hl, t.vx * .6 + rnd(-1, 1), rnd(.5, 1.6), t.vz * .6 + rnd(-1, 1), rnd(1.2, 2.4), rnd(.6, 1.2)); if (t.k === 'plow' && dt > 0) puffs.add(t.x + Math.sin(t.yaw) * 4 - Math.cos(t.yaw) * 1.8, ty + .8, t.z + Math.cos(t.yaw) * 4 + Math.sin(t.yaw) * 1.8, t.vx * .7 - Math.cos(t.yaw) * 7, rnd(2, 5), t.vz * .7 + Math.sin(t.yaw) * 7, rnd(1.6, 3), rnd(.6, 1.2)); }
  for (const o of onc) { roadPos(o.s, o.lat, tmp); const d = o.s - P.s < (G.ahead || 200) + 30 && o.s < ROAD.ta - 14; o.mesh.visible = d; if (o.mesh.trailer) o.mesh.trailer.visible = d; if (!d) continue; const X = o.loose ? o.x : tmp.x, Y = tmp.y, Z = o.loose ? o.z : tmp.z, H = o.loose ? o.yaw : tmp.h + Math.PI; o.mesh.rotation.order = 'YXZ'; o.mesh.position.set(X, Y, Z); o.mesh.rotation.set(Math.atan(at(PG, o.s)), H, 0); if (o.mesh.trailer) { const hh = o.mesh.hitch; o.mesh.trailer.position.set(X + Math.sin(H) * hh, Y, Z + Math.cos(H) * hh); o.mesh.trailer.rotation.copy(o.mesh.rotation); } }
  const b = bird; if (b.on) { const by = at(PY, b.s) + (b.tum ? b.tum.y : 0); setMesh(b.mesh, b.x, by, b.z, b.yaw, b.s, dt, Math.hypot(b.vx, b.vz)); if (b.tum) { b.mesh.body.rotation.z = b.tum.r; b.mesh.body.position.y = Math.abs(Math.sin(b.tum.r)) * .7 + (1 - Math.cos(b.tum.r)) * .85; } else { b.mesh.body.rotation.z = 0; b.mesh.body.position.y = 0; }
    const wk = b.st === 'wreck' ? .35 : 1, ph = (G.t * (calm ? 1 : 2.6)) % 1, A = ph < .5 ? (ph * 8 % 1 < .6 ? 1 : .15) : .05, C = ph >= .5 ? (ph * 8 % 1 < .6 ? 1 : .15) : .05; b.mesh.red.color.setRGB(.2 + A * 12, .02, .02); b.mesh.blue.color.setRGB(.02, .08 + C * 1.2, .3 + C * 14); b.mesh.gr.material.opacity = A; b.mesh.gb.material.opacity = C; plR.intensity = A * 13 * wk; plB.intensity = C * 20 * wk; const bf = [Math.sin(b.yaw), Math.cos(b.yaw)]; plR.position.set(b.x - bf[1] * .6, by + 2.3, b.z + bf[0] * .6); plB.position.set(b.x + bf[1] * .6, by + 2.3, b.z - bf[0] * .6);
    snow.u.pp.value.set(b.x, by + 2, b.z); snow.u.pc.value.setRGB(A * .26 * wk, .02, C * .4 * wk); puffs.u.pc.value.setRGB(A * .3, .02, C * .45); if (dt > 0 && Math.random() < .5) puffs.add(b.x - bf[0] * 2.4, by + .3, b.z - bf[1] * 2.4, b.vx * .6 + rnd(-1, 1), rnd(.6, 2), b.vz * .6 + rnd(-1, 1), rnd(1, 2), rnd(.5, 1)); } else if (CREW.car.visible && CREW.car.fl) { const c = CREW.car, [A, B] = c.fl; plR.intensity = A * 11; plB.intensity = B * 17; plR.position.set(c.p.x, c.p.y + 2.4, c.p.z); plB.position.copy(plR.position); snow.u.pp.value.set(c.p.x, c.p.y + 1.5, c.p.z); snow.u.pc.value.setRGB(.1 + A * .22, .03, B * .34); puffs.u.pc.value.setRGB(A * .25, .02, B * .35); } else { plR.intensity = plB.intensity = 0; snow.u.pc.value.setRGB(0, 0, 0); puffs.u.pc.value.setRGB(0, 0, 0); }
}
function camera(dt) {
  const ry = at(PY, P.s), sp = Math.hypot(P.vx, P.vz), y = ry + P.alt; prevCam.copy(cam.position);
  if (G.state === 'arrest' && BUST.staged) { if (bustStep(dt, cam, camL, { head: () => say('head'), slam: () => { snd.hit(.45); G.shake = calm ? 0 : .35; } }) && $('result').hidden) finish(false, true); if (!BUST.snapped && BUST.t > BUST.T1 + 1.4) { BUST.snapped = true; G.snap = 1; } if (BUST.cut) prevCam.copy(cam.position); G.shake = Math.max(0, G.shake - dt * 2); const j = G.shake * G.shake * .15; cam.position.y += rnd(-j, j); fov = 44; cam.fov = fov; cam.updateProjectionMatrix(); return; }
  if (G.state === 'menu') {
const L = LOOK; if (!L.drag) { L.yaw += L.v * dt; L.v *= Math.exp(-3.2 * dt); } if (PAD.rx || PAD.ry || key('KeyQ', 'KeyE')) { L.yaw += ((key('KeyE') ? 1 : 0) - (key('KeyQ') ? 1 : 0) + PAD.rx) * 2.2 * dt; L.pit = clamp(L.pit + PAD.ry * 1.1 * dt, -.12, .75); L.v = 0; looked(); }
    L.sy = damp(L.sy, L.yaw, 14, dt); L.sp = damp(L.sp, L.pit, 12, dt); L.sz = damp(L.sz, L.zoom, 8, dt); L.idle = damp(L.idle, L.used ? 0 : 1, 3, dt);
    const a = P.yaw + .62 + (calm ? 0 : Math.sin(G.menuT * .16) * .55 * L.idle) + L.sy, wide = innerWidth > 760, big = spec.id === 'semi'; menuK = damp(menuK, menuStep - 1, 5, dt); const off = big ? sstep(.15, 1.1, Math.abs(Math.atan2(Math.sin(L.sy), Math.cos(L.sy)))) : 0, k = (big ? 2.05 : 1) * (wide ? 1 : 1.35), d = (lerp(6.9, 6.7, menuK) * k + off * 9) * L.sz, cx = P.x - Math.sin(P.yaw) * 5.5 * off, cz = P.z - Math.cos(P.yaw) * 5.5 * off, up = L.sp, dh = d * Math.cos(up);
    camP.set(cx + Math.sin(a) * dh, ry + 1.3 * k * L.sz + d * Math.sin(up), cz + Math.cos(a) * dh); { const q = project(camP.x, camP.z, P.s); camP.y = Math.max(camP.y, at(PY, q.s) + Math.max(0, terrainH(q.s, q.lat)) + .55); }
    const rx = Math.cos(a), rz = -Math.sin(a), sh = (wide ? -1.35 : 0) * k * menuK; camL.set(cx + rx * sh, ry + (big ? 1.7 : .72), cz + rz * sh); cam.position.copy(camP); cam.lookAt(camL); cam.rotateX(-.115 * (1 - menuK)); fov = 48; cam.fov = fov; cam.updateProjectionMatrix(); return;
  }
  const vy = sp > 4 ? Math.atan2(P.vx, P.vz) : P.yaw; let ty = P.yaw + Math.atan2(Math.sin(vy - P.yaw), Math.cos(vy - P.yaw)) * .55; if (P.u < -1) ty = P.yaw; G.fk = damp(G.fk || 0, P.fit > .2 ? 1 : 0, P.fit > .2 ? 7 : 5, dt); let e = ty - camYaw; e = Math.atan2(Math.sin(e), Math.cos(e)); camYaw += e * (1 - Math.exp(-(P.crash ? 1.5 : 7) * dt)); G.cine = Math.max(0, (G.cine || 0) - dt / Math.max(G.slow, .3) * .6);
  const big = spec.id === 'semi', f = [Math.sin(camYaw), Math.cos(camYaw)], gr = at(PG, P.s);
  if (G.cine > 0 && bird.st === 'wreck') { const by = at(PY, bird.s); camP.set(bird.x - f[0] * 7.5 - f[1] * -3, by + 2, bird.z - f[1] * 7.5 + f[0] * -3); cam.position.lerp(camP, 1 - Math.exp(-9 * dt)); camL.lerp(V3.set(bird.x, by + 1, bird.z), 1 - Math.exp(-14 * dt)); cam.lookAt(camL); fov = damp(fov, 50, 6, dt); }
  else if (view === 1 && !P.crash && !P.fit) { const [l, h] = spec.hood, F = [Math.sin(P.yaw), Math.cos(P.yaw)]; cam.position.set(P.x + F[0] * l, y + h + gr * l, P.z + F[1] * l); camL.set(P.x + F[0] * 30, y + h - .8 + gr * 30, P.z + F[1] * 30); cam.up.set(0, 1, 0); cam.lookAt(camL); cam.rotateZ(-P.roll * .6); fov = damp(fov, 70 + sp * .28 + (P.boosting ? 10 : 0), 5, dt); }
  else {
    // Each vehicle has its own seat in the sky: tall ones get a higher camera that looks over the roof at the road ahead.
    const [cd, ch, cl, cy] = spec.cam, far = view === 2 ? 1.4 : 1, D = cd * far + (P.fly ? 2 : 0) - (P.boosting ? .5 : 0), H = ch * (far > 1 ? 1.55 : 1) + (P.fly ? .6 : 0); camP.set(P.x - f[0] * D, y + H - gr * D * .8, P.z - f[1] * D);
    const cs = project(camP.x, camP.z, P.s); const nr = P.fly ? 99 : ROAD.over.reduce((m, o) => Math.min(m, Math.abs(o.s - cs.s), P.s > o.s - 4 && cs.s < o.s + 7 ? 8 : 99), 99); // duck under the overpasses, and beside the trailer in the semi
    if (nr < 10) { camP.y = Math.min(camP.y, at(PY, cs.s) + 4.3); if (nr < 7) G.camY = Math.min(G.camY ?? 1e9, camP.y + .5); } G.duck = damp(G.duck || 0, big && !P.fly && nr < 10 ? 1 : 0, 6, dt); if (G.duck > .01) { const sd = P.lat > 0 ? 1 : -1; camP.x += f[1] * sd * 3.6 * G.duck; camP.z -= f[0] * sd * 3.6 * G.duck; } camP.y = Math.max(camP.y, at(PY, cs.s) + Math.max(0, terrainH(cs.s, cs.lat)) + .9); const k = 1 - Math.exp(-12 * dt); G.camY = damp(G.camY ?? camP.y, camP.y, 11, dt); cam.position.set(camP.x, G.camY, camP.z); camL.set(P.x + f[0] * cl, y + cy + gr * cl + G.duck * 1.6, P.z + f[1] * cl); if (G.fk > .01) { const c = Math.cos(P.yaw), s = Math.sin(P.yaw), sd = -(G.fs || -1), k = G.fk * G.fk * (3 - 2 * G.fk), q = (x, h, z) => V3.set(P.x + c * x + s * z, y + h + gr * z, P.z - s * x + c * z); cam.position.lerp(big ? q(sd * 14, 4.6, -10) : q(sd * 10.8, 2.7, -2.2), k); camL.lerp(big ? q(0, 1, -12) : q(0, .55, -5), k); } cam.lookAt(camL); fov = damp(fov, 58 + Math.min(26, sp * .36) + (P.boosting ? 11 : 0), 4, dt);
  }
  if (inTown(P.s) && !(view === 1 && !P.crash)) { // Keep the camera out of buildings
    const q = project(cam.position.x, cam.position.z, P.s); if (townInside(q.s, q.lat, cam.position.y - at(PY, q.s))) { V3.set(P.x, y + 1.5, P.z); for (let k = .85; k > .1; k -= .15) { camP.lerpVectors(V3, cam.position, k); const w = project(camP.x, camP.z, P.s); if (!townInside(w.s, w.lat, camP.y - at(PY, w.s))) break; } cam.position.copy(camP); cam.position.y += .5; cam.lookAt(camL); } }
  G.shake = Math.max(0, G.shake - dt * 2.2 / Math.max(.4, G.slow)); const q = (calm ? .2 : 1) * (G.shake * G.shake * .28 + (P.boosting ? .012 : 0) + sp * .00012 + wind.g * .004); cam.position.x += rnd(-q, q); cam.position.y += rnd(-q, q); cam.rotation.z += rnd(-q, q) * .15; cam.fov = fov; cam.updateProjectionMatrix();
}
function weather(dt) {
  G.wt = (G.wt || 0) + dt; wind.g = gustAt(G.wt); wind.v = WX.windMs + (WX.gustMs - WX.windMs) * wind.g; const a = -.45 + Math.sin(G.wt * .2) * .3; wind.x = Math.sin(a) * wind.v; wind.z = Math.cos(a) * wind.v; U.time.value = G.wt; U.gust.value = wind.g;
  const white = sstep(5600, 7000, elev(P.s)) * .5 - (1 - sstep(ROAD.start + 120, ROAD.start + 420 * ROAD.k, P.s)) * .62; G.fog = damp(G.fog || .007, G.state === 'menu' ? .0105 : .0118 + wind.g * (P.s < ROAD.start + 380 * ROAD.k ? .004 : .0125) + white * .007 - Math.min(.002, P.alt * .0001) - sstep(ROAD.ta - 200, ROAD.ta, P.s) * .0075, .9, dt || .016); scene.fog.density = G.fog;
  if (!calm) { G.bolt = (G.bolt ?? 25) - dt; if (G.bolt < 0) { G.bolt = rnd(28, 70); G.flash = 1; snd.thunder(); } G.flash = Math.max(0, (G.flash || 0) - dt * 2.4); const fl = G.flash * (.55 + .45 * Math.sin(G.flash * 34)); world.hemi.intensity = 1.12 + fl * 2.6; scene.fog.color.setRGB(FOGC.r + fl * .16, FOGC.g + fl * .18, FOGC.b + fl * .24); }
  const u = snow.u, rn = G.rain = rainK(), fall = lerp(3.2 + wind.g * 1.2, 15, rn); u.rn.value = rn; u.vel.value.set(wind.x * .62 - camV.x, -fall, wind.z * .62 - camV.z); u.off.value.x += wind.x * .62 * dt; u.off.value.z += wind.z * .62 * dt; u.off.value.y -= fall * dt; for (const k of ['x', 'y', 'z']) u.off.value[k] %= 1e5; u.cam.value.copy(cam.position); u.hp.value.copy(spot.position); u.hd.value.copy(spot.target.position).sub(spot.position).normalize(); u.shut.value = (calm ? .008 : .017) * lerp(1, 1.7, rn); if (rn > .3 && dt > 0 && !P.fly) for (let i = 0; i < 2; i++) puffs.add(P.x + rnd(-9, 9), at(PY, P.s) + .06, P.z + rnd(-9, 9), 0, rnd(.6, 1.4), 0, rnd(.12, .3), rnd(.12, .25)); if (G.state === 'play' && G.wasRain && rn < 1) { G.wasRain = 0; msg('Turning to snow', 'Here comes the storm', ''); }
}

// ---- HUD ----
const prW = 300, py = s => 46 - (elev(s) - 1300) / 5930 * 40, px = s => clamp((s - ROAD.start) / ROAD.run, 0, 1) * prW;
function profile() { let d = ''; for (let i = 0; i <= 80; i++) { const s = ROAD.start + i / 80 * ROAD.run; d += `${i ? 'L' : 'M'}${px(s).toFixed(1)} ${py(s).toFixed(1)}`; } $('pl').setAttribute('d', d); $('pa').setAttribute('d', d + `L${prW} 50L0 50Z`); $('pk').innerHTML = LEGS.slice(0, 3).map(s => `<line x1="${px(s)}" x2="${px(s)}" y1="${py(s)}" y2="50"/>`).join(''); }
const txt = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; }; let hudT = 0;
function hud(dt) {
  txt('spd', String(Math.round(Math.hypot(P.vx, P.vz) * MPH))); $('bo').style.transform = `scaleX(${G.boost / 100})`; hudT -= dt; if (hudT > 0) return; hudT = .08;
  txt('tm', G.time > 0 ? (G.time < 10 ? G.time.toFixed(1) : fmt(G.time)) : '0'); $('tm').classList.toggle('low', G.time < 12); txt('sc', G.score.toLocaleString()); $('pd').setAttribute('cx', px(P.s)); $('pd').setAttribute('cy', py(P.s));
  txt('el', Math.round(elev(P.s) + P.alt * FT).toLocaleString() + ' ft'); const nx = next(), dk = ROAD.deck.find(d => P.s > d.a && P.s < d.b); txt('ds', dk ? `${dk.name} bridge` : nx ? `${town()}, next ${nx.town}` : G.roam ? `Truckee, ${G.smash} smashed` : G.leg === 4 ? `Truckee, finish in ${Math.max(0, Math.round((ROAD.ta + TOWN.FIN - P.s) * FT / 10) * 10).toLocaleString()} ft` : 'Truckee');
  txt('wd', `${Math.round(lerp(WX.tempF, 38, G.rain || 0))}°F, ${G.rain > .5 ? 'rain, ' : ''}wind ${Math.round(wind.v * MPH)} mph${wind.g > .55 ? ' gust' : ''}`);
  const sf = P.fly ? `Flying ${Math.round(P.alt * 3.28)} ft` : P.ice > .5 ? 'Black ice' : P.berm > .2 ? 'Plowing the median' : G.wrong ? 'Wrong way' : P.pile > .5 ? 'Snow drift' : P.spin > .25 ? 'Wheels spinning' : Math.abs(P.slip) > .16 ? 'Sliding' : P.wet > .5 ? 'Wet road' : `Fresh snow, ${Math.round(G.depth)} in`; txt('gr', sf); $('gr').className = P.berm > .2 || G.wrong || P.ice > .5 || P.pile > .5 || P.spin > .25 || Math.abs(P.slip) > .16 ? 'warn' : '';
  txt('ch', P.fit ? `Pit crew working, ${P.fit.toFixed(1)}s` : P.chains ? `Chains on${P.cw > .02 ? `, ${Math.round((1 - P.cw) * 100)}%` : ''}` : 'No chains'); $('ch').classList.toggle('warn', P.cw > .5 && P.chains);
  if (spec.fly) { txt('fl', `Charge ${Math.round(G.charge)}%, rotor ice ${Math.round(P.icing * 100)}%${P.pd.some(t => t > 0) ? `, propellers at ${Math.round(rotors() * 100)}%` : ''}`); $('fl').className = P.icing > .6 || P.pd.some(t => t > 0) || G.charge < 20 ? 'warn' : ''; } else txt('fl', '');
  const near = bird.on && bird.st !== 'wreck' && G.state !== 'arrest'; $('cop').className = near ? 'on' : ''; $('hud').classList.toggle('mir', near); if (near) { txt('cs', bird.st === 'align' ? `Lining up on your ${bird.side > 0 ? 'right' : 'left'}` : bird.st === 'strike' ? 'Brace' : DRONES.active ? `${DRONES.active} drone${DRONES.active > 1 ? 's' : ''} on you` : `${Math.max(0, Math.round((P.s - bird.s) * 3.28))} ft back`); $('cs').className = bird.st === 'align' || bird.st === 'strike' ? 'warn' : ''; $('ln').className = bird.st === 'align' || bird.st === 'strike' ? (bird.side > 0 ? 'r' : 'l') : ''; $('hp').style.transform = `scaleX(${clamp(bird.hp / 90, 0, 1)})`; } else $('ln').className = '';
}

const droneHooks = {
  dive: () => { snd.tone(1500, .09, 'square', 0, .035); snd.tone(1900, .09, 'square', .11, .035); },
  hit: (i, d) => { P.pd[i % 4] = 7; for (let k = 0; k < 16; k++) hk.spark(d.p.x, d.p.y, d.p.z, P.vx, P.vz); for (let k = 0; k < 8; k++) puffs.add(d.p.x, d.p.y, d.p.z, P.vx * .7 + rnd(-2, 2), rnd(0, 3), P.vz * .7 + rnd(-2, 2), rnd(.8, 1.6), rnd(.6, 1.2), .3); debris(d.p.x, d.p.y, d.p.z, P.vx * .7, P.vz * .7, 6); snd.hit(.55); G.shake = Math.max(G.shake, .55); const p = car.pods ? car.pods[i % car.pods.length].a.position : { x: 0, z: 0 }; msg('Propeller hit', `${p.z > 0 ? 'Front' : 'Rear'} ${p.x > 0 ? 'left' : 'right'} is losing power`, 'bad'); },
  swat: (d, why) => { add(200, why); for (let k = 0; k < 14; k++) hk.spark(d.p.x, d.p.y, d.p.z, d.v.x, d.v.z); debris(d.p.x, d.p.y, d.p.z, d.v.x * .5, d.v.z * .5, 6); snd.hit(.4); G.boost = Math.min(100, G.boost + 15); if (Math.random() < .6) say('swat'); },
  blocked: d => { const q = project(d.p.x, d.p.z, P.s), y = d.p.y - at(PY, q.s); return y > 0 && (ROAD.over.some(o => Math.abs(o.s - q.s) < 5.5 && y > 5.4 && y < 8) || !!townInside(q.s, q.lat, y, .1)); },
};
// ---- Main loop ----
let last = 0, acc = 0, fps = 60, fpsT = 0, fpsN = 0, mir = 0;
function frame(now) {
  requestAnimationFrame(frame); const real = Math.min(1, (now - last) / 1000 || .016), dt = Math.min(.05, real); last = now; fpsT += real; fpsN++; if (fpsT > 2 && !document.hidden && !G.lock) { fps = fpsN / fpsT; fpsT = fpsN = 0; if (G.state !== 'pause') $('fps').textContent = `Running at ${Math.round(fps)} frames per second`; if (opts.gfx === 'auto' && fps < 46 && step0 < LADDER.length - 1 && G.state !== 'pause' && G.t0++ > 0) { step0 = Math.min(LADDER.length - 1, step0 + (fps < 24 ? 2 : 1)); G.t0 = 0; setGfx(); } }
  padStep(dt); step(dt); render();
}
function step(dt) {
  if (G.state === 'pause') { wind.g *= 1; return; } G.slowT -= dt; if (G.slowT <= 0) G.slow = damp(G.slow, 1, 7, dt); const sd = dt * G.slow; G.t += sd; G.menuT = (G.menuT || 0) + dt; weather(sd);
  if (G.state !== 'menu') { acc += sd; const h = 1 / 120; let n = 0; while (acc >= h && n++ < 14) { acc -= h; if (P.crash > 0) crashStep(h); else physics(h); trafficStep(h); birdStep(h); rules(h); } if (n > 13) acc = 0; } else trafficStep(sd);
  G.hit = Math.max(0, (G.hit || 0) - dt * 3); if (G.state === 'arrest') arrest(dt); sync(sd);
  if (G.state !== 'menu') blowerStep(sd, G.t, P, { ahead: G.ahead || 200, live: G.state === 'play', warn: () => msg('Snow blower ahead', 'You are about to lose your view', ''), blast: () => { snd.whoosh(2.4); PAD.kick = Math.max(PAD.kick, .7); if (!calm) G.shake = Math.max(G.shake, .6); } });
  { const n = crewStep(sd, G.t, P, { calm, puff: (x, y, z, big) => puffs.add(x, y, z, rnd(-1, 1), rnd(.5, 1.5), rnd(-1, 1), big ? rnd(1, 2) : rnd(.3, .7), rnd(.3, .7)), spark: (x, y, z) => puffs.add(x, y, z, rnd(-1.2, 1.2), rnd(1, 3), rnd(-1.2, 1.2), rnd(.05, .09), rnd(.2, .5), 1) }); if (P.fit > 0 && CREW.on) { const W = car.wheels, k = W.length / 4; W.forEach((w, i) => w.chain.visible = Math.floor(i / k) < n ? !P.chains : P.chains); if (n > CREW.done) { CREW.done = n; snd.hit(.18); snd.tone(520 + n * 90, .08, 'square', 0, .05); } G.rat = (G.rat || 0) - sd; if (G.rat < 0 && CREW.t > .5) { G.rat = .07; snd.tone(rnd(150, 230), .05, 'sawtooth', 0, .045); } } } if (G.state !== 'menu') { dronesStep(sd, G.t, P, at(PY, P.s), podPos, droneHooks); townStep(sd, { ...hk, s: P.s, ahead: G.ahead || 200 }); fellStep(sd); TOWN.dots.material.uniforms.h.value = puffs.u.h.value; } else TOWN.g.visible = false; puffs.update(sd, wind); updDebris(sd); camera(dt); if (dt > 0) { camV.copy(cam.position).sub(prevCam).divideScalar(Math.max(sd, .004)); if (camV.length() > 160) camV.setScalar(0); } G.ahead = Math.min(q.range, 2.1 / G.fog); world.update(P.s, G.ahead, q.full, false); world.sky.position.copy(cam.position); if (G.state !== 'menu') hud(dt); snd.upd();
}
function render() {
  const sp = Math.hypot(P.vx, P.vz), u = post.u, play = G.state !== 'menu'; u.sp.value = calm || !play ? 0 : clamp((sp - 14) / 60, 0, 1) + (P.boosting ? .45 : 0); u.bo.value = damp(u.bo.value, P.boosting ? 1 : 0, 7, .016); u.hit.value = calm ? 0 : G.hit; u.snw.value = BLOW.cover; u.sd.value = BLOW.seed; u.cop.value = play && view === 1 && !P.crash && G.state !== 'arrest' ? .75 + wind.g * .25 : 0; mir = damp(mir, play && bird.on && G.state !== 'arrest' && G.cine <= 0 ? 1 : 0, 8, .016); u.mo.value = mir;
  R.info.reset(); if (mir > .02 && (G.fr = (G.fr || 0) + 1) % q.mir === 0) { world.update(P.s, 0, 0, true); const y = at(PY, P.s) + P.alt, f = [Math.sin(P.yaw), Math.cos(P.yaw)], o = P.hl + .3; mcam.position.set(P.x - f[0] * o, y + 1.5, P.z - f[1] * o); mcam.lookAt(P.x - f[0] * 40, y + 1 - at(PG, P.s) * 38, P.z - f[1] * 40); R.setRenderTarget(post.mirror); R.setClearColor(scene.fog.color, 1); R.clear(); const sm = snow.mesh.visible; snow.mesh.visible = false; R.render(scene, mcam); snow.mesh.visible = sm; world.update(P.s, G.ahead, q.full, false); }
  R.setRenderTarget(post.main); R.setClearColor(scene.fog.color, 1); R.clear(); R.render(scene, cam); post.render(); if (G.snap) { G.snap = 0; SHARE.take(cv); }
}
// Photo for the end of a run: parked in front of the car at whichever corner has a clear view.
function photo() {
  const pos = cam.position.clone(), quat = cam.quaternion.clone(), f0 = cam.fov, s0 = scale, big = spec.id === 'semi', D = big ? 13 : 6.6, y = at(PY, P.s) + P.alt; let best = null;
  for (const a of [.6, -.6, .95, -.95, 2.5, -2.5]) { const yaw = P.yaw + a, x = P.x + Math.sin(yaw) * D, z = P.z + Math.cos(yaw) * D; let ok = true; for (let k = .4; k <= 1.01; k += .2) { const w = project(lerp(P.x, x, k), lerp(P.z, z, k), P.s); if (townInside(w.s, w.lat, 1.4) || (!inTown(w.s) && (w.lat > 8 || w.lat < -7.4))) ok = false; } if (ok) { best = [x, z, yaw]; break; } }
  if (!best) { const yaw = P.yaw + Math.PI + .3; best = [P.x + Math.sin(yaw) * D, P.z + Math.cos(yaw) * D, yaw]; } const [x, z, yaw] = best, w = project(x, z, P.s), side = big ? 3.4 : 1.95;
  cam.position.set(x, Math.max(at(PY, w.s) + .8, y + (big ? 2.6 : 1.35)), z); cam.lookAt(P.x - Math.cos(yaw) * side, y + (big ? 1.9 : 1.15), P.z + Math.sin(yaw) * side); cam.fov = 46; scale = Math.max(1, scale); resize(); snow.u.cam.value.copy(cam.position); snow.u.vel.value.set(wind.x * .4, -3.4, wind.z * .4);
  const u = post.u, sv = ['sp', 'bo', 'hit', 'cop', 'snw', 'mo'].map(k => [k, u[k].value]); for (const [k] of sv) u[k].value = 0; world.update(P.s - 150, 330, 330, false); TOWN.g.visible = P.s > ROAD.ta - 330; R.setRenderTarget(post.main); R.setClearColor(scene.fog.color, 1); R.clear(); R.render(scene, cam); post.render(); SHARE.take(cv);
  for (const [k, v] of sv) u[k].value = v; scale = s0; cam.position.copy(pos); cam.quaternion.copy(quat); cam.fov = f0; resize(); world.update(P.s, G.ahead || 200, q.full, false); render();
}

// ---- Menu and controls ----
const setState = s => { G.state = s; document.body.dataset.state = s; };
const clearScene = () => { bustEnd(); blowerClear(); setBare(false); G.final = 0; G.nab = 0; G.roam = 0; G.wrongP = G.wrongT = G.wrongG = 0; G.wrong = false; for (const o of onc) o.s = 0; G.smash = 0; sm = smN = 0; dronesClear(); standUp(); townReset(); $('endrun').hidden = true; $('fade').classList.remove('on'); };
function startRun() {
  G.keys = {}; route(); clearScene(); blowerPlan(opts.len === 'short', opts.bird ? lastLeg() : ROAD.end); crewIdle(true); setBare(true); G.wasRain = 1; G.bayTip = false; snd.init(); car.tumble(false); mode = MODES[opts.mode]; Object.assign(G, { score: 0, depth: 3, bog: 0, boost: mode.boost ? 40 : 0, charge: 100, leg: 0, run: 0, time: RUNS[opts.len].t, take: 0, saves: 0, pits: 0, crashes: 0, drift: 0, driftT: 0, air: 0, stuck: 0, safe: 0, shake: 0, hit: 0, cine: 0, lastHit: -99, slow: 1, slowT: 0, pitOpen: false, camY: undefined });
  Object.assign(P, { chains: opts.chains, cw: 0, icing: 0, fit: 0, off: 0 }); placePlayer(ROAD.start, 0, 0); car.setChains(P.chains); camYaw = P.yaw; Object.assign(bird, { on: false, st: 'off', next: rnd(9, 22), visits: 0, wins: 0 }); bird.mesh.visible = false; traffic.forEach((t, i) => { t.parked = false; resetTraffic(t, P.s + 70 + i * 34); }); $('result').hidden = true; $('feed').innerHTML = ''; $('drift').textContent = ''; $('hud').classList.toggle('nb', !mode.boost); setState('play'); msg('Go', `${RUNS[opts.len].name} minutes to Truckee`, 'good'); cv.focus();
}
function toMenu() { clearScene(); setStep(1, false); lookReset(); G.keys = {}; car.tumble(false); setState('menu'); $('result').hidden = true; bird.on = false; bird.mesh.visible = false; P.chains = opts.chains; P.cw = 0; P.icing = 0; P.fit = 0; crewIdle(true); placePlayer(ROAD.start, 0, 0); car.setChains(P.chains); traffic.forEach((t, i) => resetTraffic(t, P.s + 45 + i * 34)); }
const togglePause = () => { if (G.state === 'play') { $('endrun').hidden = !G.roam; setState('pause'); } else if (G.state === 'pause') { setState('play'); cv.focus(); } };
let menuStep = 1, menuK = 0; const setStep = (n, focus = true) => { menuStep = n; $('menu').dataset.step = n; if (focus) $(n === 1 ? 'pickgo' : 'go').focus({ preventScroll: true }); };
const cycle = d => { const i = CARS.findIndex(c => c.id === opts.car); pickCar(CARS[(i + d + CARS.length) % CARS.length].id); }, pickCar = id => { opts.car = id; setCar(id); car.setChains(opts.chains); drawMenu(); };
const help = on => { $('help').hidden = !on; $(on ? 'hx' : 'ctl').focus({ preventScroll: true }); };
function drawMenu() {
  $('cars').innerHTML = CARS.map(c => `<button type="button" id="car-${c.id}" data-car="${c.id}" aria-label="${c.name}" aria-pressed="${c.id === opts.car}"></button>`).join(''); const c = CARS.find(c => c.id === opts.car); $('cnm').textContent = c.name; $('cn').textContent = c.note;
  $('cx').innerHTML = [['Weight', (Math.round(c.m * 2.20462 / 10) * 10).toLocaleString('en-US') + ' lb'], ['Power', (Math.round(c.P / 745.7 / 5) * 5).toLocaleString('en-US') + ' hp'], ['Top speed', Math.round(c.top * MPH) + ' mph'], ['Drive', c.drive]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  $('modes').innerHTML = Object.entries(MODES).map(([k, m]) => `<button type="button" id="mode-${k}" data-mode="${k}" aria-pressed="${k === opts.mode}">${m.name}</button>`).join(''); $('mt').textContent = MODES[opts.mode].tip; $('chn').innerHTML = [[0, 'Off'], [1, 'On']].map(([v, t]) => `<button type="button" id="ch-${v}" data-ch="${v}" aria-pressed="${!!v === opts.chains}">${t}</button>`).join(''); $('brd').innerHTML = [[1, 'On'], [0, 'Off']].map(([v, t]) => `<button type="button" id="b-${v}" data-b="${v}" aria-pressed="${!!v === !!opts.bird}">${t}</button>`).join(''); $('len').innerHTML = [['long', '5 minutes'], ['short', '2 minutes']].map(([k, t]) => `<button type="button" id="l-${k}" data-l="${k}" aria-pressed="${k === opts.len}">${t}</button>`).join(''); $('gfx').innerHTML = [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Med'], ['high', 'High']].map(([k, t]) => `<button type="button" id="g-${k}" data-g="${k}" aria-pressed="${k === opts.gfx}">${t}</button>`).join(''); $('ct').textContent = opts.chains ? 'About 90% more bite on snow, but they snap at speed.' : /AWD|4WD/.test(c.drive) ? 'Legal for this one at chain control.' : 'Two-wheel drive without chains costs time at chain control.'; store.set('opts', opts);
}
$('menu').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const id = b.id; if (b.dataset.car) pickCar(b.dataset.car); if (id === 'prev') cycle(-1); if (id === 'next') cycle(1); if (id === 'pickgo') return setStep(2); if (id === 'back') return setStep(1); if (id === 'ctl') return help(true); if (b.dataset.mode) { opts.mode = b.dataset.mode; mode = MODES[opts.mode]; } if (b.dataset.ch) { opts.chains = b.dataset.ch === '1'; P.chains = opts.chains; car.setChains(opts.chains); } if (b.dataset.b) opts.bird = b.dataset.b === '1'; if (b.dataset.l) opts.len = b.dataset.l; if (b.dataset.g) { opts.gfx = b.dataset.g; step0 = 0; G.t0 = 0; setGfx(); } if (id === 'go') return startRun(); drawMenu(); $(id)?.focus({ preventScroll: true }); });
$('hx').onclick = () => help(false); $('again').onclick = startRun; $('garage').onclick = toMenu; $('resume').onclick = togglePause; $('quit').onclick = toMenu; $('endrun').onclick = () => { setState('play'); finish(true); }; $('pb').onclick = togglePause;
const GAME = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyQ']);
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; if (SHARE.shown) { if (e.code === 'Escape') SHARE.close(); return; } if (BOARD.shown) { if (e.code === 'Escape') BOARD.close(); return; } if (e.target.tagName === 'INPUT') return; if ((G.state === 'play' && GAME.has(e.code)) || (G.state === 'menu' && /Key[QE]/.test(e.code))) { G.keys[e.code] = 1; e.preventDefault(); } if (e.repeat) return; const c = e.code; if (c === 'KeyM') { const m = snd.mute(); if (G.state === 'play') msg(m ? 'Sound off' : 'Sound on', '', ''); } if (c === 'Escape' && !$('help').hidden) help(false); else if (G.state === 'menu') { if (c === 'Escape' && menuStep === 2) setStep(1); if (menuStep === 1 && $('help').hidden && !/^car-/.test(document.activeElement.id)) { if (c === 'ArrowLeft' || c === 'KeyA') cycle(-1); if (c === 'ArrowRight' || c === 'KeyD') cycle(1); } } else if (c === 'KeyP' || c === 'Escape') togglePause(); if (G.state !== 'play') return;
  if (c === 'KeyV') act('view'); if (c === 'KeyR') act('reset'); if (c === 'KeyC') act('chains'); if (c === 'KeyF') act('fly');
});
function act(a) {
  if (a === 'view') view = (view + 1) % 3; if (a === 'reset' && !P.crash) respawn();
  if (a === 'chains' && !P.crash && !P.fly) { if (Math.hypot(P.vx, P.vz) > 1.5) msg('Stop first', 'Chains go on at a standstill', ''); else if (!P.fit) { P.fit = CREW.T; G.fs = P.lat > -1.5 ? -1 : 1; crewCall(P, car); msg('Pit crew', P.chains ? 'Chains coming off. CHP has the road.' : 'Chains going on. CHP has the road.', 'good'); snd.whoop(); if (bird.on && bird.st !== 'wreck') { bird.st = 'chase'; bird.t = 0; } setTimeout(() => { if (P.fit > 0) { say('local', 'Angry local'); } }, 500); } }
  if (a === 'fly') { if (!spec.fly) msg('Wheels only', 'Pick the flying car to take off', ''); else if (P.crash) return; else if (P.fly) msg(PAD.used ? 'Hold LB to land' : 'Hold Q to land', 'Come down over the road', ''); else if (G.charge < 15) msg('Battery low', 'Drive to recharge', ''); else { P.fly = 1; P.alt = .3; P.va = 6; P.off = G.t; msg('Airborne', PAD.used ? 'RB up, LB down. Watch the ice.' : 'E up, Q down. Watch the ice.', 'good'); } }
}
// ---- Controller ----
{ const h0 = snd.hit; snd.hit = function (v) { PAD.kick = Math.max(PAD.kick, v); h0.call(snd, v); }; }
let padWas = '', chainT = 0;
function padStep(dt) {
  const e = PAD.read(), hit = n => e.includes(n), s = G.state; const lost = PAD.lost && s === 'play'; if (lost) setState('pause');
  const st = PAD.blocked ? 'blocked' : PAD.on ? 'on' : 'off'; if (st !== padWas) { if (PAD.on && s === 'play') msg('Controller ready', '', 'good'); padWas = st; padText(); } $('hud').classList.toggle('pad', PAD.used); $('tb').style.transform = `scaleY(${PAD.rt})`; $('bb').style.transform = `scaleY(${PAD.lt})`;
  if (lost) $('ptx').textContent = 'Controller disconnected. Plug it back in, or carry on with the keyboard.'; if (!PAD.on) return; const res = !$('result').hidden, root = SHARE.shown ? $('share') : BOARD.shown ? $('board') : !$('help').hidden ? $('help') : s === 'menu' ? $('menu') : s === 'pause' ? $('pause') : res ? $('result') : null;
  if (root) {
    if (e.length) document.body.classList.add('padnav'); const one = root === $('menu') && menuStep === 1; if (one && hit('navL')) cycle(-1); else if (one && hit('navR')) cycle(1); else if (hit('navL')) PAD.nav(root, -1, 0); else if (hit('navR')) PAD.nav(root, 1, 0); else if (hit('navU')) PAD.nav(root, 0, -1); else if (hit('navD')) PAD.nav(root, 0, 1);
    if (hit('a')) { PAD.hold = true; const b = document.activeElement; one && !(root.contains(b) && b.id === 'ctl') ? setStep(2) : root.contains(b) && b.tagName === 'BUTTON' ? b.click() : PAD.nav(root, 0, 1); }
    else if (hit('menu')) { if (root === $('share')) SHARE.close(); else if (root === $('board')) BOARD.close(); else if (s === 'menu' || res) startRun(); else togglePause(); } else if (hit('b')) { PAD.hold = true; if (root === $('share')) SHARE.close(); else if (root === $('board')) BOARD.close(); else if (root === $('help')) help(false); else if (s === 'pause') togglePause(); else if (res) toMenu(); else if (menuStep === 2) setStep(1); }
  } else if (s === 'play') { if (hit('menu')) { togglePause(); $('resume').focus(); } else { if (hit('y')) act('view'); if (hit('view')) act('reset'); if (hit('x')) act('chains'); if (hit('up')) act('fly'); } }
  // Rumble: hits are kicks; grip loss, chains, boost and rotors are a running texture.
  if (s === 'play' && G.state === 'play') { const sp = Math.hypot(P.vx, P.vz), mv = Math.min(1, sp / 12), q = calm ? .3 : 1; chainT += dt * sp * 1.6; let w = P.fly ? .1 + wind.g * .2 : P.spin * .38 + Math.min(.45, Math.abs(P.slip) * .8) * mv + (P.ice > .5 ? .1 * mv : 0) + (P.pile > .5 ? .22 * mv : 0) + (P.chains ? (Math.sin(chainT) > .2 ? .2 : .06) * mv : 0); if (P.boosting) w += .22; PAD.rumble(dt, (P.brk > .5 && sp > 3 && !P.fly ? .16 * P.brk * (Math.sin(G.t * 60) > 0 ? 1 : .3) : 0) + (P.crash > 1.6 ? .35 : 0) + (P.fly ? 0 : P.spin * .12) * q, w * q); } else { PAD.kick = 0; PAD.rumble(dt, 0, 0); }
}
function padText() {
  $('ps').textContent = PAD.on ? 'Controller connected' : ''; $('ps').className = PAD.on ? 'ok' : ''; $('hint').textContent = PAD.on ? 'Right stick to look around' : 'Drag to look around'; $('pi').textContent = PAD.blocked ? 'Controllers are blocked in this view. Open the game in its own tab.' : PAD.on ? '' : 'Using a controller? Press any button on it to connect.'; $('kb').hidden = PAD.on; $('cb').hidden = !PAD.on; $('ptx').textContent = PAD.on ? $('cb').textContent : $('kb').textContent;
}
padText(); addEventListener('gamepadconnected', padText); for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { if (G.state !== 'menu') snd.init(); document.body.classList.remove('padnav'); });
addEventListener('keyup', e => { delete G.keys[e.code]; }); addEventListener('blur', () => { G.keys = {}; if (G.state === 'play' && !G.auto) setState('pause'); });
route(); P.chains = opts.chains; P.cw = 0; P.icing = 0; P.fit = 0; G.charge = 100; G.shake = 0; G.boost = 0; setCar(opts.car); traffic.forEach((t, i) => resetTraffic(t, P.s + 45 + i * 34)); drawMenu(); resize(); setState('menu'); document.body.classList.add('ready');
Object.assign(G, { LOOK, scene, post, world, snow, P, padStep, step, render, startRun, bust, setCar, opts, drawMenu, spawnBird, hurt, crash, traffic, R, setGfx(g) { opts.gfx = g; setGfx(); }, setScale(s) { scale = s; resize(); }, setView(v) { view = v; } }); Object.defineProperty(G, 'car', { get: () => car });
if (!/[?&]manual/.test(location.search)) requestAnimationFrame(frame);
}
