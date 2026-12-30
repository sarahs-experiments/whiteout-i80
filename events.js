// Set pieces: the rotary snow blower on the shoulder, and Officer Bird's perp walk.
'use strict';

// ---- Rotary snow blower ----
const BLOW = { sites: [], i: 0, s: -999, lat: 7, cover: 0, hold: 0, spent: 0, seed: 0, tip: new THREE.Vector3(), body: { m: 1e5, I: 1e7, hl: 4.7, hw: 1.3, w: 0, vx: 0, vz: 0, x: 0, z: 0, yaw: 0, s: 0 } };
function makeBlower(scene) { BLOW.mesh = buildVehicle('plow', { snow: .8, rotary: true }); BLOW.mesh.visible = false; scene.add(BLOW.mesh); BLOW.plume = buildPuffs(scene, 460, .5, .55); }
// Twice on the long run, once on the short one, clear of bridges, the pit bay and the last chase.
function blowerPlan(short, last) {
  const ok = s => s < last - 120 && Math.abs(s - ROAD.bay) > 130 && ![...ROAD.over, ...ROAD.deck].some(b => Math.abs(b.s - s) < 85);
  BLOW.sites = (short ? [[.4, .66]] : [[.2, .4], [.56, .76]]).map(([a, b]) => { for (let i = 0; i < 60; i++) { const s = ROAD.start + ROAD.run * rnd(a, b); if (ok(s)) return s; } return 0; }).filter(Boolean);
  BLOW.i = 0; blowerNext();
}
function blowerNext() { const s = BLOW.s = BLOW.sites[BLOW.i] ?? -999; BLOW.spent = 0; BLOW.warned = BLOW.hitOnce = false; BLOW.seed = rnd(50); if (s < 0) { BLOW.mesh.visible = false; return; } const q = roadPos(s, BLOW.lat, {}); Object.assign(BLOW.body, { x: q.x, z: q.z, yaw: q.h, s }); }
function blowerClear() { BLOW.cover = BLOW.hold = 0; BLOW.sites = []; BLOW.i = 0; blowerNext(); }
// hooks: ahead (view distance), live, warn(), blast()
function blowerStep(dt, clock, P, hooks) {
  const B = BLOW, m = B.mesh, d = B.s + 4 - P.s; if (B.s > 0 && d < -70) { B.i++; blowerNext(); }
  m.visible = B.s > 0 && d < hooks.ahead + 15 && d > -90;
  if (m.visible) {
    const b = B.body, h = b.yaw, sn = Math.sin(h), cs = Math.cos(h), y = at(PY, B.s), g = Math.atan(at(PG, B.s)); m.rotation.order = 'YXZ'; m.position.set(b.x, y, b.z); m.rotation.set(-g, h, 0); m.auger.rotation.x += dt * 13;
    m.amber.forEach((a, i) => { const on = Math.sin(clock * 9 + i * 3.1) > 0 ? 1 : 0; a.b.material.color.setRGB(.3 + on * 7, .1 + on * 2.8, .02); a.k.material.opacity = on * .9; });
    // Chute mouth, then an arc that lands across all three lanes and a little back toward oncoming drivers. Local +x is the road side.
    const c = B.tip.set(b.x + cs * 1.3 + sn * 4.1, y + 3.15 + 4.1 * Math.tan(g), b.z - sn * 1.3 + cs * 4.1); let n = dt * 230; for (n = Math.floor(n + Math.random()); n > 0; n--) { const v = rnd(4, 14), f = rnd(-13, 0); B.plume.add(c.x + rnd(-.2, .2), c.y + rnd(-.2, .2), c.z + rnd(-.2, .2), cs * v + sn * f, rnd(-.4, 3.4), -sn * v + cs * f, rnd(1.1, 2.6), rnd(1, 1.7)); }
  }
  B.plume.update(dt, { x: 0, z: 0 });
  if (hooks.live && B.s > 0 && !B.warned && d < 150 && d > 40) { B.warned = true; hooks.warn(); }
  if (hooks.live && B.s > 0 && d < 13 && d > -5 && P.alt < 6 && B.spent < 2.6) { B.spent += dt; B.hold = 1.05; if (!B.hitOnce) { B.hitOnce = true; hooks.blast(); } }
  B.hold = Math.max(0, B.hold - dt); B.cover = B.hold > 0 ? Math.min(1, B.cover + dt * 3.6) : Math.max(0, B.cover - dt / 2.3);
}

// ---- Perp walk ----
const BUST = { on: false, t: 0, staged: false };
function makeBust(scene, cruiser) {
  const p = BUST.perp = makeFigure({ top: 0xc8342a, leg: 0x2b3f63, hat: 'beanie', hatC: 0xf0c22e }), o = BUST.cop = makeFigure({ top: 0x1b2740, leg: 0x10151f, hat: 'campaign', hatC: 0x2a3550, label: 'BIRD', labelBg: '#0c1220' });
  const steel = new T.MeshStandardMaterial({ color: 0xdfe6ec, metalness: .9, roughness: .2 }); for (const a of p.arms) { const c = new T.Mesh(new T.TorusGeometry(.055, .014, 8, 18).rotateX(Math.PI / 2), steel); c.position.y = -.24; a.fore.add(c); }
  const lens = new T.Mesh(new T.BoxGeometry(.2, .055, .04), new T.MeshStandardMaterial({ color: 0x050607, roughness: .1, metalness: .6 })); lens.position.set(0, .81, .1); const quill = new T.Mesh(new T.ConeGeometry(.03, .26, 8), new T.MeshStandardMaterial({ color: 0x4f8fe0, roughness: .7 })); quill.position.set(.13, 1.02, -.02); quill.rotation.z = -.35; o.body.add(lens, quill);
  const ink = new T.MeshBasicMaterial({ color: 0x14100e }); for (const q of [1, -1]) { const e = new T.Mesh(new T.SphereGeometry(.015, 8, 6), ink), b = new T.Mesh(new T.BoxGeometry(.045, .01, .01), ink); e.position.set(q * .04, .772, .11); b.position.set(q * .043, .794, .112); b.rotation.z = q * .35; p.body.add(e, b); } const sad = new T.Mesh(new T.TorusGeometry(.03, .007, 6, 12, Math.PI), ink); sad.position.set(0, .71, .088); sad.rotation.x = .5; p.body.add(sad);
  for (const f of [p, o]) { f.visible = false; scene.add(f); }
  // A rear door that opens on the cruiser's left side, hinged at its front edge, over a dark doorway.
  const paint = new T.MeshStandardMaterial({ color: 0x10141a, metalness: .4, roughness: .35, side: T.DoubleSide }), dark = new T.MeshBasicMaterial({ color: 0x020304 }), g = BUST.door = new T.Group(), hole = BUST.hole = new T.Group();
  g.position.set(1.0, 0, -.1); g.add(new T.Mesh(box(.07, .68, .98, 0, .78, -.49), paint)); for (const [h, z, l] of [[1.62, -.49, .92], [1.37, -.04, .05], [1.37, -.94, .05]]) g.add(new T.Mesh(box(.05, l > .5 ? .05 : .52, l, 0, h, z), paint));
  hole.add(new T.Mesh(box(.02, .7, .96, 1.0, .78, -.59), dark)); const up = new T.Mesh(box(.02, .5, .9, 0, .25, -.59), dark); up.position.set(1.0, 1.12, 0); up.rotation.z = .42; hole.add(up); g.visible = hole.visible = false; cruiser.body.add(g, hole);
}
const poseWalk = (f, ph, lean = 0) => { f.hips.position.y = .9 + Math.abs(Math.sin(ph)) * .03; f.body.rotation.x = lean; f.legs.forEach((l, i) => { const s = i ? 1 : -1, q = Math.sin(ph) * s; l.rotation.x = -q * .46; l.shin.rotation.x = Math.max(.04, .22 + Math.cos(ph) * s * .42); }); };
const poseCuffed = f => f.arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.set(.62, 0, s * .1); a.fore.rotation.set(-.25, 0, s * .85); });
const poseHold = (f, k = 1) => { f.arms[1].rotation.set(-1.15 * k, 0, .12); f.arms[1].fore.rotation.x = -.35 * k; f.arms[0].rotation.set(-1.0 * k, 0, -.1); f.arms[0].fore.rotation.x = -.5 * k; };
// s, lat: where the player's car now stands. dir: which end of it the cruiser parks at.
function bustStage(P, bird, dir) {
  const S = P.s, L = P.lat, s1 = S + dir * (P.hl + 9), l1 = 2.5, sp = (s, l) => onRoad(s, l, new T.Vector3()), q = roadPos(s1, l1, {}); Object.assign(bird, { x: q.x, z: q.z, yaw: q.h, s: q.s ?? s1, lat: l1, vx: 0, vz: 0, w: 0, tum: null }); bird.s = s1;
  const a = sp(S + .15, L - P.hw - .55), end = sp(s1 - .62, l1 - 1.75), pts = dir < 0 ? [a, sp(s1 + 1.6, l1 - 2.35), sp(s1 - .1, l1 - 2.35), end] : [a, sp(S + P.hl + 2, L - P.hw - .9), end]; const len = [0]; for (let i = 1; i < pts.length; i++) len[i] = len[i - 1] + pts[i].distanceTo(pts[i - 1]);
  const h = at(PH, S), out = new T.Vector3(Math.cos(h), 0, -Math.sin(h)); Object.assign(BUST, { pts, len, out, fwd: new T.Vector3(Math.sin(h), 0, Math.cos(h)), dir, T1: 1.7, T2: 1.7 + len.at(-1) / 1.8, seat: sp(s1 - .62, l1 - .45), staged: true, t: 0, shut: false, told: false, shot: -1, y: a.y }); BUST.T3 = BUST.T2 + 1.5; BUST.perp.visible = BUST.cop.visible = BUST.door.visible = BUST.hole.visible = true; BUST.door.rotation.y = -1.25;
}
function bustEnd() { BUST.on = BUST.staged = false; for (const k of ['perp', 'cop', 'door', 'hole']) BUST[k].visible = false; }
const along = (d, v) => { const { pts, len } = BUST; let i = 1; while (i < len.length - 1 && d > len[i]) i++; return v.lerpVectors(pts[i - 1], pts[i], clamp((d - len[i - 1]) / (len[i] - len[i - 1]), 0, 1)); };
// Moves both figures and the camera. Returns true once the door has shut and the moment has landed.
function bustStep(dt, cam, look, hooks) {
  const B = BUST, p = B.perp, o = B.cop, t = B.t += dt, v = B.v ||= new T.Vector3(), w = B.w ||= new T.Vector3(), face = Math.atan2(-B.out.x, -B.out.z); let shot;
  const turn = (f, y) => { let e = y - f.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); f.rotation.y += e * (1 - Math.exp(-7 * dt)); }; poseCuffed(p); p.hips.rotation.x = 0;
  if (t < B.T1) { // Hands off the car
    p.position.copy(B.pts[0]); p.rotation.y = face; poseWalk(p, 0, .3); o.position.copy(B.pts[0]).addScaledVector(B.out, .62); o.rotation.y = face; poseWalk(o, 0, .06); poseHold(o); o.arms[1].fore.rotation.x += Math.sin(t * 16) * .12; o.arms[0].fore.rotation.x += Math.cos(t * 16) * .12; shot = 0;
  } else if (t < B.T2) { // The walk
    const d = (t - B.T1) * 1.8, ph = d * 4.1; along(d, p.position); along(d + .25, v); w.subVectors(v, p.position); if (w.lengthSq() > 1e-4) B.dirv = (B.dirv || new T.Vector3()).copy(w.normalize()); const f = B.dirv; turn(p, Math.atan2(f.x, f.z)); poseWalk(p, ph, .2); v.copy(p.position).addScaledVector(f, -.5).addScaledVector(B.out, .3); o.position.lerp(v, 1 - Math.exp(-9 * dt)); turn(o, p.rotation.y); poseWalk(o, ph + .5, .04); poseHold(o, .9); shot = t < B.T2 - 1.5 ? 1 : 2;
  } else { // Mind your head
    const k = clamp((t - B.T2) / .95, 0, 1), e = sstep(0, 1, k), duck = sstep(.05, .5, k); p.position.lerpVectors(B.pts.at(-1), B.seat, sstep(.35, 1, k)); turn(p, face); poseWalk(p, 0, .3 + duck * .75); p.hips.position.y = .9 - duck * .3; p.legs.forEach(l => { l.rotation.x = -duck * .9; l.shin.rotation.x = duck * 1.35; }); p.visible = k < .97;
    v.copy(B.pts.at(-1)).addScaledVector(B.fwd, -1.02).addScaledVector(B.out, .22); o.position.lerp(v, 1 - Math.exp(-6 * dt)); turn(o, face + (k < 1 ? .45 : 0)); poseWalk(o, 0, k < 1 ? .1 : 0); if (k < 1) { poseHold(o, .9); o.arms[0].rotation.x = -1.7 + e * .7; } else o.arms.forEach((a, i) => { a.rotation.set(-.35, 0, (i ? -1 : 1) * .55); a.fore.rotation.set(-.3, 0, (i ? 1 : -1) * 1.5); });
    if (!B.told) { B.told = true; hooks.head(); } const c = sstep(B.T2 + 1.0, B.T2 + 1.3, t); B.door.rotation.y = -1.25 * (1 - c); if (c >= 1 && !B.shut) { B.shut = true; hooks.slam(); } shot = 2;
  }
  // Camera: tight on the cuffs, then backing away ahead of them, then watching the door.
  const f = B.dirv || B.fwd, cut = shot !== B.shot; B.shot = shot; if (shot === 0) { v.copy(B.pts[0]).addScaledVector(B.out, 2.9 - t * .15).addScaledVector(B.fwd, B.dir * 1.9); v.y += 1.55; w.copy(B.pts[0]).addScaledVector(B.out, .25); w.y += 1.05; }
  else if (shot === 1) { v.copy(p.position).addScaledVector(B.fwd, B.dir * 4).addScaledVector(B.out, 1.7); v.y = p.position.y + 1.25; w.copy(p.position).addScaledVector(B.out, .1); w.y += 1.05; }
  else { v.copy(B.pts.at(-1)).addScaledVector(B.out, 4.1).addScaledVector(B.fwd, -1.3); v.y += 1.7; w.copy(B.pts.at(-1)).addScaledVector(B.out, -.35); w.y += .95; }
  if (cut) { cam.position.copy(v); look.copy(w); } else { const k = 1 - Math.exp(-6 * dt); cam.position.lerp(v, k); look.lerp(w, k); } cam.lookAt(look); B.cut = cut; return t > B.T3 + .6;
}
