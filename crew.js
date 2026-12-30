// Chain crew: four fitters, one per corner, and a CHP officer who guards the stop with a flare and a STOP paddle.
'use strict';
const CREW = { T: 2.5, on: false, t: 0, men: [], guard: false };
function makeFigure(o) {
  const g = new T.Group(), std = c => new T.MeshStandardMaterial({ color: c, roughness: .8 }), top = std(o.top), leg = std(o.leg), dark = std(0x15171a), skin = std(0xb98a6a), band = new T.MeshStandardMaterial({ color: 0xe9f2c8, emissive: 0xc8d890, emissiveIntensity: .55, roughness: .4 });
  const cap = (r, h, m, x, y, z = 0) => { const q = new T.Mesh(new T.CapsuleGeometry(r, h, 4, 12), m); q.position.set(x, y, z); return q; };
  const hips = new T.Group(); hips.position.y = .92; g.add(hips); const body = new T.Group(); hips.add(body);
  const torso = cap(.19, .34, top, 0, .33); torso.scale.z = .74; const head = new T.Mesh(new T.SphereGeometry(.115, 16, 12), skin); head.position.y = .79; body.add(torso, head, cap(.05, .05, skin, 0, .66));
  for (const y of o.vest ? [.2, .42] : []) { const b = new T.Mesh(new T.CylinderGeometry(.2, .2, .05, 18, 1, true), band); b.scale.z = .76; b.position.y = y; body.add(b); }
  if (o.hat === 'campaign') { const br = new T.Mesh(new T.CylinderGeometry(.23, .23, .018, 24), std(o.hatC || 0xb39a6c)), cr = new T.Mesh(new T.CylinderGeometry(.09, .125, .14, 18), std(o.hatC || 0xb39a6c)); br.position.y = .87; cr.position.y = .94; body.add(br, cr); const star = new T.Mesh(new T.CircleGeometry(.04, 7), new T.MeshStandardMaterial({ color: 0xe8c24a, metalness: .8, roughness: .3 })); star.position.set(.09, .44, .155); body.add(star); }
  else if (o.hat === 'beanie') { const w = std(o.hatC), h = new T.Mesh(new T.SphereGeometry(.13, 18, 10, 0, 6.3, 0, 1.6), w), r = new T.Mesh(new T.CylinderGeometry(.134, .134, .055, 18), std(0xf4f6f8)), b = new T.Mesh(new T.SphereGeometry(.045, 10, 8), std(0xf4f6f8)); h.position.y = .82; r.position.y = .825; b.position.y = .97; body.add(h, r, b); }
  else { const h = new T.Mesh(new T.SphereGeometry(.14, 18, 10, 0, 6.3, 0, 1.75), new T.MeshStandardMaterial({ color: o.hat, roughness: .35 })); h.position.y = .81; const v = new T.Mesh(new T.BoxGeometry(.19, .07, .05), dark); v.position.set(0, .8, .105); body.add(h, v); }
  if (o.label) { const p = new T.Mesh(new T.PlaneGeometry(.3, .13), new T.MeshStandardMaterial({ map: labelTex(o.label, '#fff', o.labelBg, 256, 110), roughness: .6 })); p.position.set(0, .38, -.155); p.rotation.y = Math.PI; body.add(p); }
  g.arms = [1, -1].map(s => { const a = new T.Group(); a.position.set(s * .235, .52, 0); a.add(cap(.055, .22, top, 0, -.14)); const f = new T.Group(); f.position.y = -.3; f.add(cap(.045, .2, top, 0, -.12), cap(.05, .03, dark, 0, -.28)); a.add(f); a.fore = f; body.add(a); return a; });
  g.legs = [1, -1].map(s => { const a = new T.Group(); a.position.set(s * .1, 0, 0); a.add(cap(.08, .3, leg, 0, -.2)); const f = new T.Group(); f.position.y = -.43; f.add(cap(.065, .28, leg, 0, -.18)); const b = new T.Mesh(new T.BoxGeometry(.12, .1, .27), dark); b.position.set(0, -.42, .05); f.add(b); a.add(f); a.shin = f; hips.add(a); return a; });
  g.hips = hips; g.body = body; g.traverse(q => { q.frustumCulled = true; }); g.rotation.order = 'YXZ'; return g;
}
// Poses. run: phase in radians. work: kneeling with busy hands.
function poseRun(f, ph, k = 1) { f.hips.position.y = .92 + Math.abs(Math.sin(ph)) * .05 * k; f.body.rotation.x = .22 * k; f.arms.forEach((a, i) => { const s = i ? -1 : 1; a.rotation.set(Math.sin(ph) * s * .95 * k, 0, 0); a.fore.rotation.x = -1.2 * k; }); f.legs.forEach((l, i) => { const s = i ? 1 : -1, q = Math.sin(ph) * s; l.rotation.x = -q * .85 * k; l.shin.rotation.x = Math.max(0, .35 + Math.cos(ph) * s * .8) * k; }); }
function poseWork(f, t) { f.hips.position.y = .5; f.body.rotation.x = .55 + Math.sin(t * 13) * .05; f.legs[0].rotation.x = -1.5; f.legs[0].shin.rotation.x = 1.55; f.legs[1].rotation.x = .1; f.legs[1].shin.rotation.x = 1.5; f.arms.forEach((a, i) => { a.rotation.set(-1.15 + Math.sin(t * 27 + i * 2.2) * .38, 0, (i ? 1 : -1) * .12); a.fore.rotation.x = -.35 + Math.cos(t * 27 + i * 2) * .3; }); }
function poseIdle(f, t) { f.hips.position.y = .92; f.body.rotation.x = .02; f.arms.forEach((a, i) => { a.rotation.set(-.55 + Math.sin(t * 3 + i) * .12, 0, (i ? 1 : -1) * -.12); a.fore.rotation.x = -1.35; }); f.legs.forEach(l => { l.rotation.x = 0; l.shin.rotation.x = 0; }); }
function makeCrew(scene) {
  const hats = [0xe23a1c, 0xf2f4f5, 0xf2b705, 0x2465c9]; for (let i = 0; i < 4; i++) CREW.men.push(makeFigure({ top: 0xf0560f, leg: 0x23282e, hat: hats[i], vest: 1, label: 'CHAINS', labelBg: '#1b1e22' }));
  const o = CREW.chp = makeFigure({ top: 0xb59c70, leg: 0x283246, hat: 'campaign', label: 'CHP', labelBg: '#1d2b46' });
  const pad = new T.Group(), oct = new T.Mesh(new T.CircleGeometry(.27, 8, Math.PI / 8), new T.MeshStandardMaterial({ map: canvasTex(256, 256, x => { x.fillStyle = '#c4161c'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#fff'; x.font = '900 86px ' + SIGNFONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('STOP', 128, 134); }), emissive: 0x5a0a0c, side: T.DoubleSide })), st = new T.Mesh(new T.CylinderGeometry(.016, .016, .55, 8), new T.MeshStandardMaterial({ color: 0xdddddd })); oct.position.y = -.68; oct.rotation.z = Math.PI; st.position.y = -.42; pad.add(oct, st); pad.position.y = -.12; o.arms[0].fore.add(pad); o.paddle = pad;
  const fl = new T.Group(), tip = new T.Mesh(new T.SphereGeometry(.035, 8, 8), new T.MeshBasicMaterial({ color: new T.Color(9, 1.4, .8) })), tube = new T.Mesh(new T.CylinderGeometry(.016, .016, .24, 8), new T.MeshStandardMaterial({ color: 0xb01818 })); tube.position.y = -.42; tip.position.y = -.55; const gl = glow(0xff3a22, 1.9, .9); gl.position.y = -.56; fl.add(tube, tip, gl); o.arms[1].fore.add(fl); o.flare = gl;
  for (const f of [...CREW.men, o]) { f.pos = new T.Vector3(); f.from = new T.Vector3(); f.to = new T.Vector3(); f.home = new T.Vector3(); f.visible = false; scene.add(f); }
}
// CHP cruiser and road flares
function makeCruiser(scene) {
  const c = CREW.car = buildVehicle('suv', { color: 0x0b0d10, roof: 0xe9edf0, police: true, tag: 'HIGHWAY PATROL', snow: .3 }); scene.add(c); Object.assign(c, { p: new T.Vector3(), a: new T.Vector3(), b: new T.Vector3(), c: new T.Vector3(), yaw: 0 }); c.rotation.order = 'YXZ'; c.body0 = { m: 1e5, I: 1e7, hl: 2.5, hw: 1, w: 0, vx: 0, vz: 0, x: 0, z: 0, yaw: 0, s: 0 };
  const tube = new T.CylinderGeometry(.03, .03, .36, 8).rotateZ(Math.PI / 2), tip = new T.SphereGeometry(.045, 10, 8), pg = new T.PlaneGeometry(5, 5).rotateX(-Math.PI / 2), tm = new T.MeshStandardMaterial({ color: 0xc01a1a, roughness: .7 }), hot = new T.MeshBasicMaterial({ color: new T.Color(12, 2.6, 1.4) });
  CREW.flares = Array.from({ length: 8 }, (_, i) => { const g = new T.Group(), a = new T.Mesh(tube, tm), b = new T.Mesh(tip, hot), gl = glow(0xff4022, 1.7, .95), po = new T.Mesh(pg, new T.MeshBasicMaterial({ map: glowTex, color: 0xff2a14, transparent: true, opacity: .6, blending: T.AdditiveBlending, depthWrite: false })); a.position.set(0, .05, 0); b.position.set(.17, .09, 0); gl.position.set(.17, .16, 0); po.position.y = .07; po.renderOrder = 2; g.add(a, b, gl, po); g.rotation.y = i * 2.1; g.visible = false; scene.add(g); return Object.assign(g, { gl, po, lit: 0 }); });
}
function flash(c, t, calm) { const ph = (t * (calm ? 1 : 2.4)) % 1, A = ph < .5 ? (ph * 8 % 1 < .6 ? 1 : .15) : .05, B = ph >= .5 ? (ph * 8 % 1 < .6 ? 1 : .15) : .05; c.red.color.setRGB(.2 + A * 12, .02, .02); c.blue.color.setRGB(.02, .08 + B * 1.2, .3 + B * 14); c.gr.material.opacity = A; c.gb.material.opacity = B; return [A, B]; }
// Where the cruiser and flares wait when nobody needs them: on the shoulder just past the pit bay, flares leading in.
function cruiserHome() { const c = CREW.car; CREW.park = 0; onRoad(ROAD.bay + 18, 7.1, c.p); c.yaw = at(PH, ROAD.bay + 18); c.s = ROAD.bay + 18; CREW.flares.forEach((f, i) => { onRoad(ROAD.bay - 9 - i * 4.2, 6.6 - Math.max(0, 5 - i) * .72, f.position); f.lit = 1; }); }
function cruiserCall(P, car, side) {
  const c = CREW.car, tail = CREW.tail, co = Math.cos(P.yaw), si = Math.sin(P.yaw), loc = (x, z, v) => v.set(P.x + co * x + si * z, at(PY, P.s) + z * at(PG, P.s), P.z - si * x + co * z); CREW.park = 1; CREW.side = side;
  loc(side * 1.2, -tail - 52, c.a); loc(side * .5, -tail - 5.6, c.b); onRoad(P.s - tail - 1, 7.2, c.c); c.y0 = P.yaw; c.s = P.s - tail - 6; CREW.flares.forEach((f, i) => { loc(side * lerp(P.hw + 1.7, -2, Math.max(0, i - 2) / 5), -tail - .5 - i * 2.7, f.position); f.lit = 0; });
}
function cruiserStep(dt, clock, P, hooks) {
  const c = CREW.car, t = CREW.pt = CREW.park ? (CREW.pt || 0) + dt : 0, near = c.s - P.s < 200 && c.s - P.s > -110, ez = x => { x = clamp(x, 0, 1); return 1 - (1 - x) ** 3; }, se = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }; let v = 0;
  if (CREW.park) { const O = CREW.T + 1.2; if (t < .75) { c.p.lerpVectors(c.a, c.b, ez(t / .75)); c.yaw = c.y0 + CREW.side * .42 * se((t - .3) / .45); v = 40 * (1 - t / .75); if (Math.random() < dt * 60) hooks.puff(c.p.x, c.p.y + .3, c.p.z, 1); } else if (t < O) { c.p.copy(c.b); c.yaw = c.y0 + CREW.side * .42; } else { const k = se((t - O) / 1.1); c.p.lerpVectors(c.b, c.c, k); c.yaw = lerp(c.y0 + CREW.side * .42, c.y0, k); v = k < 1 ? 5 : 0; }
    CREW.flares.forEach((f, i) => { if (!f.lit && t > .3 + i * .07) { f.lit = 1; for (let q = 0; q < 7; q++) hooks.spark(f.position.x, f.position.y + .15, f.position.z); } }); if (t > CREW.T + 9 || Math.abs(P.s - c.s) > 170) cruiserHome(); }
  c.visible = near; if (near) { c.position.copy(c.p); c.rotation.set(-Math.atan(at(PG, c.s)), c.yaw, 0); for (const w of c.wheels) w.spin.rotation.x += v / .37 * dt * (w.dir || 1); c.fl = flash(c, clock, hooks.calm); }
  for (const f of CREW.flares) { f.visible = !!f.lit && near; if (!f.visible) continue; const k = .72 + Math.random() * .28; f.gl.material.opacity = k; f.gl.scale.setScalar(2.3 + k * 1.1); f.po.material.opacity = (.5 + k * .4); if (Math.random() < dt * 16) hooks.spark(f.position.x + .15, f.position.y + .12, f.position.z); if (Math.random() < dt * 3.5) hooks.puff(f.position.x, f.position.y + .3, f.position.z, 0); }
}
// Spot on the road, following whatever snow is there.
const onRoad = (s, lat, v) => { const q = roadPos(s, lat, {}); return v.set(q.x, q.y + Math.max(0, terrainH(s, lat)), q.z); };
function crewIdle(all) { if (all) cruiserHome(); CREW.on = CREW.guard = false; CREW.t = 0; [...CREW.men, CREW.chp].forEach((f, i) => { onRoad(ROAD.bay - 5 + i * 2.5, 9.6, f.home); f.pos.copy(f.home); f.face = at(PH, ROAD.bay) + Math.PI / 2; }); }
function crewCall(P, car) {
  const c = Math.cos(P.yaw), s = Math.sin(P.yaw), W = car.wheels.filter(w => !(car.trailer && car.trailer.wheels.includes(w))), zf = Math.max(...W.map(w => w.position.z)), zr = Math.min(...W.map(w => w.position.z)); CREW.on = CREW.guard = true; CREW.t = 0; CREW.zs = [zf, zr]; CREW.done = 0;
  const loc = (x, z, v) => v.set(P.x + c * x + s * z, at(PY, P.s) + z * at(PG, P.s), P.z - s * x + c * z);
  CREW.men.forEach((f, i) => { const side = i % 2 ? -1 : 1, z = i < 2 ? zf : zr; loc(side * (P.hw + .5), z, f.to); f.work = P.yaw - side * Math.PI / 2; onRoad(P.s + z * 1.4 + (i - 1.5), P.lat < -2 && side > 0 ? -7.2 : 9.2, f.from); f.back = f.from.clone(); f.side = side; });
  const o = CREW.chp, tail = CREW.tail = car.trailer ? 17 : P.hl + 2.4, side = P.lat > -1.5 ? 1 : -1; cruiserCall(P, car, side); onRoad(P.s - tail - 2, 9, o.from); loc(side * 1.25, -tail + .3, o.to); o.go = loc(P.hw + 1.7, P.hl + 2.2, new T.Vector3()); o.back = onRoad(P.s + P.hl + 5, -7.1, new T.Vector3());
}
// Returns how many of the four corners are finished (0 to 4).
function crewStep(dt, clock, P, hooks) {
  cruiserStep(dt, clock, P, hooks);
  const near = Math.abs(ROAD.bay - P.s) < 130, all = [...CREW.men, CREW.chp], o = CREW.chp; if (!CREW.on) { all.forEach((f, i) => { f.visible = near; if (!near) return; f.position.copy(f.home); f.rotation.y = f.face + Math.sin(clock * .7 + i) * .15; poseIdle(f, clock + i); }); o.paddle.visible = false; o.flare.parent.visible = false; return 0; }
  const t = CREW.t += dt, IN = .55, OUT = CREW.T - .35, ez = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }; o.paddle.visible = o.flare.parent.visible = true; o.flare.material.opacity = .65 + Math.random() * .35;
  CREW.men.forEach((f, i) => { f.visible = true; const hop = (a, b, k) => { f.position.lerpVectors(a, b, ez(k)); f.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); poseRun(f, t * 24 + i); };
    if (t < IN) hop(f.from, f.to, t / IN); else if (t < OUT) { f.position.copy(f.to); f.rotation.y = f.work; poseWork(f, t + i); if (Math.random() < dt * 22) hooks.puff(f.to.x - Math.sin(f.work + Math.PI) * .4, f.to.y + .35, f.to.z - Math.cos(f.work + Math.PI) * .4); } else hop(f.to, f.back, (t - OUT) / .95); });
  o.visible = true; const face = P.yaw + Math.PI; if (t < .45) { o.position.lerpVectors(o.from, o.to, ez(t / .45)); o.rotation.y = Math.atan2(o.to.x - o.from.x, o.to.z - o.from.z); poseRun(o, t * 24); }
  else if (t < CREW.T - .7) { o.position.copy(o.to); o.rotation.y = face; poseIdle(o, t); o.arms[0].rotation.set(-2.7, 0, -.15); o.arms[0].fore.rotation.x = -.15; o.arms[1].rotation.set(-1.5, 0, Math.sin(t * 9) * .5); o.arms[1].fore.rotation.x = -.1; }
  else if (t < CREW.T - .1) { const k = (t - CREW.T + .7) / .6; o.position.lerpVectors(o.to, o.go, ez(k)); const px = P.hw + 1.7, c = Math.cos(P.yaw), s = Math.sin(P.yaw), b = Math.sin(ez(k) * Math.PI) * .8; o.position.x += c * b; o.position.z -= s * b; o.rotation.y = P.yaw; poseRun(o, t * 24); }
  else if (t < CREW.T + 1.3) { o.position.copy(o.go); o.rotation.y = face - .5; poseIdle(o, t); o.arms[0].rotation.set(-.5, 0, 0); o.arms[0].fore.rotation.x = -.2; o.arms[1].rotation.set(-2.3 + Math.sin(t * 13) * .75, 0, .2); o.arms[1].fore.rotation.x = -.35; }
  else { o.position.lerpVectors(o.go, o.back, ez((t - CREW.T - 1.3) / .7)); poseRun(o, t * 24); o.rotation.y = P.yaw + Math.PI / 2; }
  CREW.guard = t < CREW.T + .9; if (t > CREW.T + 2) { crewIdle(); return 4; } return clamp(Math.floor((t - IN - .15) / ((OUT - IN - .2) / 4)) + (t >= OUT ? 4 : 0), 0, 4);
}
