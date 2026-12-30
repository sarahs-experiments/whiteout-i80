// Officer Bird's drones. They only fly while you do, and they go for your propellers.
'use strict';
const DRONES = { list: [], cd: 0, waves: 0, get active() { return this.list.filter(d => d.on && d.st !== 'leave').length; } };
function makeDrones(scene) {
  const dark = new T.MeshStandardMaterial({ color: 0x14181e, roughness: .5, metalness: .4 }), disc = new T.MeshBasicMaterial({ color: 0x9fb4c8, transparent: true, opacity: .28, side: T.DoubleSide, depthWrite: false });
  for (let i = 0; i < 4; i++) {
    const g = new T.Group(), body = [[box(.42, .16, .6, 0, 0, 0), 0x161b22], [box(.3, .1, .3, 0, .12, 0), 0xe8edf2], [new T.SphereGeometry(.1, 10, 8).translate(0, -.1, .26), 0x05070a]]; for (const x of [-1, 1]) for (const z of [-1, 1]) body.push([box(.5, .05, .07, 0, 0, 0).rotateY(-x * z * .78).translate(x * .32, .04, z * .32), 0x20262e], [new T.CylinderGeometry(.05, .05, .14, 8).translate(x * .5, .08, z * .5), 0x20262e]);
    g.add(new T.Mesh(mergeGeos(body), new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .3 }))); for (const x of [-1, 1]) for (const z of [-1, 1]) { const r = new T.Mesh(new T.CircleGeometry(.3, 14).rotateX(-Math.PI / 2), disc); r.position.set(x * .5, .17, z * .5); g.add(r); }
    const red = glow(0xff2418, 1.5, .9), blue = glow(0x2a62ff, 1.5, .9); red.position.set(-.28, 0, .3); blue.position.set(.28, 0, .3); g.add(red, blue); g.visible = false; scene.add(g); DRONES.list.push({ g, red, blue, on: false, st: 'off', p: new T.Vector3(), v: new T.Vector3(), t: 0, i });
  }
}
function dronesClear() { for (const d of DRONES.list) { d.on = false; d.g.visible = false; } DRONES.cd = 0; DRONES.waves = 0; }
function droneLaunch(x, y, z, vx, vz, n) { let k = 0; for (const d of DRONES.list) if (!d.on && k < n) { Object.assign(d, { on: true, st: 'climb', t: -.25 * k, runs: 0 }); d.p.set(x, y, z); d.v.set(vx, 7, vz); k++; } return k; }
// P: the player. pod(i, out): world position of propeller i. hooks: hit(i), swat(d, why), spark, smoke, blocked(d)
function dronesStep(dt, clock, P, y0, pods, hooks) {
  const D = DRONES, w = D.w ||= new T.Vector3(), q = D.q ||= new T.Vector3(); D.cd = Math.max(0, D.cd - dt); const sn = Math.sin(P.yaw), cs = Math.cos(P.yaw), cy = y0 + P.alt + .7;
  for (const d of D.list) {
    if (!d.on) continue; d.t += dt; if (!P.fly && d.st !== 'leave') { d.st = 'leave'; d.t = 0; }
    if (d.st === 'climb') { d.v.y = 7; if (d.t > .5) { d.st = 'stalk'; d.t = 0; d.wait = rnd(1.5, 2.6) + d.i * .5; } }
    else if (d.st === 'stalk') { // Sit above and behind, swaying in the wind, then pick a propeller
      const side = (d.i % 2 ? 1 : -1) * (2.6 + (d.i >> 1) * 1.8), back = 1.5 - (d.i >> 1) * 5, up = 2.6 + Math.sin(clock * 2 + d.i * 2) * .5; w.set(P.x + cs * side + sn * back, cy + up, P.z - sn * side + cs * back); q.subVectors(w, d.p).multiplyScalar(2.6); if (q.length() > 16) q.setLength(16); q.x += P.vx; q.z += P.vz; q.y += P.va || 0; d.v.lerp(q, 1 - Math.exp(-4 * dt));
      if (d.t > d.wait && d.p.distanceTo(w) < 4) { d.st = 'dive'; d.t = 0; const ok = [0, 1, 2, 3].filter(i => P.pd[i] <= 0); d.pod = ok.length ? ok[Math.random() * ok.length | 0] : Math.random() * 4 | 0; hooks.dive(d); pods(d.pod, w); q.subVectors(w, d.p).normalize().multiplyScalar(9.5); d.v.set(P.vx + q.x, (P.va || 0) + q.y, P.vz + q.z); }
    } else if (d.st === 'dive') { // Mostly committed: a quick climb, drop or swerve makes it miss
      pods(d.pod, w); q.subVectors(w, d.p); const near = q.length(); q.setLength(7 * dt); d.v.add(q); if (near < .72) { hooks.hit(d.pod, d); d.on = false; d.g.visible = false; continue; }
      const dx = d.p.x - P.x, dz = d.p.z - P.z; if (Math.abs(dx * sn + dz * cs) < P.hl * .8 && Math.abs(dx * cs - dz * sn) < P.hw * .75 && Math.abs(d.p.y - cy) < .6) { hooks.swat(d, 'Drone swatted'); d.on = false; d.g.visible = false; continue; } if (d.t > 1.5) { d.st = ++d.runs >= 3 ? 'leave' : 'stalk'; d.t = 0; d.wait = rnd(1.2, 2.2); }
    } else { d.v.y = lerp(d.v.y, 9, 1 - Math.exp(-2 * dt)); d.v.x *= 1 - dt * .6; d.v.z *= 1 - dt * .6; if (d.t > 2.4) { d.on = false; d.g.visible = false; continue; } }
    d.p.addScaledVector(d.v, dt); if (d.p.y < y0 + .5) d.p.y = y0 + .5; if (d.st !== 'leave' && hooks.blocked(d)) { hooks.swat(d, 'Drone hit the scenery'); d.on = false; d.g.visible = false; continue; }
    const f = d.v.x * sn + d.v.z * cs, l = d.v.x * cs - d.v.z * sn, bl = d.st === 'dive' ? 26 : 9; d.g.visible = true; d.g.position.copy(d.p); d.g.rotation.order = 'YXZ'; d.g.rotation.set(clamp((f - (P.vx * sn + P.vz * cs)) * .05, -.6, .6), P.yaw, clamp(-l * .03, -.5, .5)); d.red.material.opacity = Math.sin(clock * bl) > 0 ? 1 : .1; d.blue.material.opacity = Math.sin(clock * bl) > 0 ? .1 : 1;
  }
}
