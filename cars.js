// Vehicles: published-class specs plus original, unbadged bodies lofted in code.
'use strict';
// m kg, P watts, wb wheelbase, cg height, drive split to front (0 RWD, 1 FWD), top m/s, cda, L/W/H metres, R tyre radius
const CARS = [
  { id: 'roadster', cam: [5.2, 1.5, 7, .9], hood: [.95, 1.2], name: 'Electric roadster', like: 'Lightweight sports car', m: 1305, P: 215e3, wb: 2.35, cg: .45, front: 0, wf: .36, top: 56, cda: .62, L: 3.95, W: 1.8, R: .32, drive: 'RWD', note: 'Light, short and rear-driven. The easiest car here to spin.' },
  { id: 'semi', cam: [19.5, 9.6, 17, .6], hood: [2.95, 2.65], name: 'Electric semi and trailer', like: '18-wheeler', m: 17500, P: 800e3, wb: 5.1, cg: 1.25, front: 0, wf: .34, top: 34, cda: 5.4, L: 7.4, W: 2.5, R: .5, drive: 'RWD', note: 'Lightly loaded trailer in a crosswind. Officer Bird bounces off it.' },
  { id: 'flyer', cam: [6, 2, 8, 1], hood: [1.27, 1.3], name: 'Flying car', like: 'Road and air', m: 1050, P: 240e3, wb: 2.7, cg: .5, front: .5, wf: .5, top: 60, cda: .7, L: 4.7, W: 1.86, R: .33, drive: 'AWD', fly: 1, note: 'F lifts off. Rotors ice up and gusts shove it around, so land to thaw.' },
  { id: 'trail', cam: [7, 3.5, 11, .9], hood: [.78, 1.72], name: 'Trail 4x4', like: 'Gas off-roader', m: 1880, P: 212e3, wb: 2.46, cg: .76, front: .5, wf: .52, top: 47, cda: 1.35, L: 4.15, W: 1.88, R: .43, drive: '4WD', lock: 1, tyre: 1.22, float: .4, note: 'Locked diffs and mud tires. Walks through drifts, but short, tall and easy to upset.' },
  { id: 'sedan', cam: [5.9, 1.7, 7, 1], hood: [1.35, 1.24], name: 'Electric sedan', like: 'Large luxury EV', m: 2070, P: 500e3, wb: 2.96, cg: .46, front: .45, wf: .49, top: 67, cda: .56, L: 4.98, W: 1.96, R: .35, drive: 'AWD', note: 'Low, smooth and very fast. More power than snow can use.' },
  { id: 'rwd', cam: [5.8, 1.75, 7, 1], hood: [1.27, 1.34], name: '2WD gas sedan', like: 'Two-wheel drive', m: 1610, P: 190e3, wb: 2.83, cg: .54, front: 0, wf: .53, top: 58, cda: .62, L: 4.72, W: 1.82, R: .33, drive: 'RWD', note: 'Rear-wheel drive and no help. Fit the chains.' },
];

// Monotone cubic through keys, or straight lines for folded bodies.
function prof(keys, hard) {
  const n = keys.length, m = []; const d = i => (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]);
  for (let i = 0; i < n; i++) m[i] = i === 0 ? d(0) : i === n - 1 ? d(n - 2) : d(i - 1) * d(i) <= 0 ? 0 : 2 / (1 / d(i - 1) + 1 / d(i));
  return z => {
    if (z <= keys[0][0]) return keys[0][1]; if (z >= keys[n - 1][0]) return keys[n - 1][1]; let i = 0; while (z > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], t = (z - keys[i][0]) / h; if (hard) return lerp(keys[i][1], keys[i + 1][1], t);
    return (2 * t ** 3 - 3 * t * t + 1) * keys[i][1] + (t ** 3 - 2 * t * t + t) * h * m[i] + (3 * t * t - 2 * t ** 3) * keys[i + 1][1] + (t ** 3 - t * t) * h * m[i + 1];
  };
}
// rings: for each z an array of [x,y] going right-bottom -> top -> left. pick(i,j) selects material group.
function loft(zs, ring, mats, pick) {
  const pos = [], groups = mats.map(() => []), m = ring(zs[0]).length;
  for (const z of zs) for (const [x, y] of ring(z)) pos.push(x, y, z);
  for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, c = a + m, e = c + 1; groups[pick ? pick(i, j, zs[i], m) : 0].push(a, b, c, b, e, c); }
  const cap = (i0, flip) => { const c = pos.length / 3; let cy = 0; for (let j = 0; j < m; j++) cy += pos[(i0 * m + j) * 3 + 1] / m; pos.push(0, cy, zs[i0]); for (let j = 0; j < m - 1; j++) { const a = i0 * m + j; groups[0].push(...(flip ? [c, a, a + 1] : [c, a + 1, a])); } };
  cap(0, 0); cap(zs.length - 1, 1);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(groups.flat()); let o = 0; groups.forEach((q, i) => { g.addGroup(o, q.length, i); o += q.length; }); g.computeVertexNormals();
  return new T.Mesh(g, mats);
}
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const mirrorRing = h => h.concat(h.slice(0, -1).reverse().map(([x, y]) => [-x, y]));

const glassMat = snowcap({ color: 0x0a0f15, roughness: .06, metalness: .2, envMapIntensity: 1.6 }, .55, .62, .95), darkMat = new T.MeshStandardMaterial({ color: 0x0c0d0f, roughness: .85 }), trimMat = new T.MeshStandardMaterial({ color: 0x1b1d20, roughness: .5, metalness: .4 });
const tyreMat = new T.MeshStandardMaterial({ color: 0x141517, roughness: .95 }), rimMat = new T.MeshStandardMaterial({ color: 0x9aa2ab, roughness: .3, metalness: .85 }), chainMat = new T.MeshStandardMaterial({ color: 0xe2e8ee, roughness: .4, metalness: .45 });
const headMat = new T.MeshBasicMaterial({ color: new T.Color(6.5, 6.2, 5.4) }), oncMat = new T.MeshBasicMaterial({ color: new T.Color(6, 5.2, 3.8) });
const discMat = new T.MeshStandardMaterial({ color: 0x6f767d, roughness: .35, metalness: .8 }), rimDark = new T.MeshStandardMaterial({ color: 0x2a2d31, roughness: .35, metalness: .7 });
const wheelCache = {};
// Rim styles: twin (split five-spoke), multi (slim ten-spoke), aero (closed disc), steel (truck wheel with bolts).
function wheelGeo(R, w, style) {
  const k = R + '|' + w + style; if (wheelCache[k]) return wheelCache[k]; const h = w / 2, off = style === 'steel' || style === 'mud', q = off ? .56 : .67;
  const parts = [[new T.LatheGeometry([[R * q, -h * .92], [R * (q + .04), -h], [R * .88, -h * 1.03], [R * .965, -h * .9], [R, -h * .62], [R, h * .62], [R * .965, h * .9], [R * .88, h * 1.03], [R * (q + .04), h], [R * q, h * .92]].map(p => new T.Vector2(...p)), 40).rotateZ(Math.PI / 2), 0xffffff]];
  const nt = style === 'mud' ? 26 : 44, th = style === 'mud' ? .022 : .003; for (let i = 0; i < nt; i++) for (const s of [-1, 0, 1]) parts.push([new T.BoxGeometry(w * .27, th * 2, 6.283 * R / nt * .58).translate(s * w * .31, R, 0).rotateX((i + (s ? .5 : 0)) / nt * 6.283), 0xffffff]);
  const tyre = mergeGeos(parts), rp = [], face = h * .7;
  rp.push([new T.LatheGeometry([[R * q, h * .95], [R * q * .95, h * .9], [R * q * .9, h * .3], [R * q * .86, -h * .8]].map(p => new T.Vector2(...p)), 36).rotateZ(-Math.PI / 2), 0xffffff], [new T.TorusGeometry(R * q * .97, R * .022, 8, 40).rotateY(Math.PI / 2).translate(h * .94, 0, 0), 0xffffff], [new T.CylinderGeometry(R * .1, R * .12, .05, 18).rotateZ(-Math.PI / 2).translate(face, 0, 0), 0xffffff]);
  const spoke = (ang, w0, w1, d) => { const g = new T.BoxGeometry(d, R * q * .86, 1, 1, 3, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / (R * q * .86) + .5; p.setXYZ(i, p.getX(i) - Math.sin(t * 3.14) * .018, p.getY(i) + R * q * .5, p.getZ(i) * lerp(w0, w1, t)); } g.computeVertexNormals(); return g.rotateX(ang).translate(face, 0, 0); };
  if (style === 'aero') { rp.push([new T.CylinderGeometry(R * q * .9, R * q * .9, .02, 36).rotateZ(Math.PI / 2).translate(face - .02, 0, 0), 0x6a7078]); for (let i = 0; i < 7; i++) rp.push([spoke(i / 7 * 6.283, R * .1, R * .3, .03), 0xffffff]); }
  else if (off) { rp.push([new T.CylinderGeometry(R * q * .9, R * q * .9, .03, 36).rotateZ(Math.PI / 2).translate(face - .05, 0, 0), 0x8a8f95]); for (let i = 0; i < 8; i++) rp.push([spoke(i / 8 * 6.283, R * .12, R * .15, .05), 0xffffff]); for (let i = 0; i < 16; i++) rp.push([new T.CylinderGeometry(.011, .011, .02, 6).rotateZ(Math.PI / 2).translate(h * .97, R * q * .96, 0).rotateX(i / 16 * 6.283), 0xffffff]); }
  else if (style === 'multi') for (let i = 0; i < 10; i++) rp.push([spoke(i / 10 * 6.283, R * .07, R * .055, .035), 0xffffff]);
  else for (let i = 0; i < 5; i++) for (const o of [-.17, .17]) rp.push([spoke(i / 5 * 6.283 + o, R * .1, R * .06, .04), 0xffffff]);
  for (let i = 0; i < 5; i++) rp.push([new T.CylinderGeometry(R * .022, R * .022, .03, 6).rotateZ(Math.PI / 2).translate(face + .02, R * .17, 0).rotateX(i / 5 * 6.283), 0x9a9a9a]);
  const brake = mergeGeos([[new T.CylinderGeometry(R * q * .74, R * q * .74, .03, 30).rotateZ(Math.PI / 2).translate(face - .09, 0, 0), 0xffffff]]), cal = mergeGeos([[new T.BoxGeometry(.07, R * .32, R * .16).translate(face - .075, 0, R * q * .6).rotateX(.5), 0xffffff]]), ch = [];
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; ch.push([new T.BoxGeometry(w * 1.12, .045, .05).translate(0, R + .014, 0).rotateX(a), 0xffffff]); for (const s of [-1, 1]) ch.push([new T.BoxGeometry(.035, R * .3, .045).translate(s * w * .53, R * .9, 0).rotateX(a), 0xffffff]); }
  for (const s of [-1, 1]) ch.push([new T.TorusGeometry(R * .76, .02, 5, 28).rotateY(Math.PI / 2).translate(s * w * .53, 0, 0), 0xffffff]);
  const out = { tyre, rim: mergeGeos(rp), brake, cal, chain: mergeGeos(ch) }; for (const q of Object.values(out)) q.userData.keep = 1; return wheelCache[k] = out;
}
const wheelLo = new T.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: .2 }), rimShare = {};
function makeWheel(R, w, style = 'twin', side = 1, cal, lo) {
  if (lo) { // Traffic: one simple mesh per wheel
    const k = 'lo' + R + '|' + w; if (!wheelCache[k]) { const q = R * .66, ps = [[new T.LatheGeometry([[q, -w / 2], [R * .95, -w / 2], [R, -w * .3], [R, w * .3], [R * .95, w / 2], [q, w / 2]].map(p => new T.Vector2(...p)), 18).rotateZ(Math.PI / 2), 0x131416], [new T.CylinderGeometry(q, q, w * .6, 18).rotateZ(Math.PI / 2), 0x34383c]]; for (let i = 0; i < 5; i++) ps.push([new T.BoxGeometry(w * .74, q * .9, q * .26).translate(0, q * .5, 0).rotateX(i * 1.2566), 0xaab1b8]); wheelCache[k] = mergeGeos(ps); wheelCache[k].userData.keep = 1; }
    const o = new T.Group(), sp = new T.Mesh(wheelCache[k], wheelLo); o.add(sp); o.spin = sp; o.dir = 1; o.chain = {}; return o;
  }
  const g = wheelGeo(R, w, style), o = new T.Group(), f = new T.Group(), s = new T.Group(), rk = style === 'mud' ? 'd' : 'l', rm = rimShare[rk] ||= Object.assign((rk === 'd' ? rimDark : rimMat).clone(), { vertexColors: true });
  s.add(new T.Mesh(g.tyre, tyreMat), new T.Mesh(g.rim, rm)); if (cal !== undefined) f.add(new T.Mesh(g.brake, discMat), new T.Mesh(g.cal, new T.MeshStandardMaterial({ color: cal, roughness: .45 })));
  const c = new T.Mesh(g.chain, chainMat); c.visible = false; s.add(c); f.add(s); if (side < 0) f.rotation.y = Math.PI; o.add(f); o.spin = s; o.dir = side; o.chain = c; return o;
}

// Car paint: clearcoat over metallic flake, with panel gaps, lamps, grille and road salt drawn onto the real body surface.
const PV = (a, n) => { a = a.slice(); while (a.length < n) a.push(99); return a; };
function carPaint(color, d, hi, snow, tail) {
  const m = hi ? new T.MeshPhysicalMaterial({ color, metalness: .15, roughness: .45, clearcoat: .8, clearcoatRoughness: .05, envMapIntensity: .8 }) : new T.MeshStandardMaterial({ color, metalness: .3, roughness: .32, envMapIntensity: 1.2 });
  const u = { uD: { value: new T.Vector4(...PV(d.doors, 4)) }, uY: { value: new T.Vector4(d.y0, d.y1, d.hood, d.trunk) }, uF: { value: new T.Vector4(...d.lampF) }, uR: { value: new T.Vector4(...d.lampR) }, uG: { value: new T.Vector4(...d.grille) }, uK: { value: new T.Vector4(d.hw, d.f, d.style, d.clad) }, uT2: { value: tail.color }, uSn: { value: snow } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u); sh.uniforms.uN = U.noise;
    sh.vertexShader = 'varying vec3 vP,vN2,vW2;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vN2=normal;vW2=normalize(mat3(modelMatrix)*normal);');
    sh.fragmentShader = 'uniform vec4 uD,uY,uF,uR,uG,uK;uniform vec3 uT2;uniform float uSn;varying vec3 vP,vN2,vW2;\n' + GN + `
      float gap(float d){float w=fwidth(d);return (1.-smoothstep(.0035,.0035+max(w,.003),abs(d)))*min(1.,.012/max(w,.001));}
      float rbox(vec2 p,vec2 c,vec2 h,float r){vec2 q=abs(p-c)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
      float fillA(float d){return 1.-smoothstep(-.002,.004+fwidth(d),d);}
      vec3 gGlow; float gGl;\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 n=normalize(vN2); float ax=abs(vP.x),sd=step(.45,abs(n.x)),tp=step(.55,n.y); gGlow=vec3(0.); gGl=0.; float cut=0.;
      float inY=step(uY.x,vP.y)*step(vP.y,uY.y);
      cut=max(cut,sd*inY*max(max(gap(vP.z-uD.x),gap(vP.z-uD.y)),max(gap(vP.z-uD.z),gap(vP.z-uD.w))));
      float zl=uD.y>90.?uD.x:(uD.z>90.?uD.y:(uD.w>90.?uD.z:uD.w)); cut=max(cut,sd*gap(vP.y-uY.x)*step(zl,vP.z)*step(vP.z,uD.x));
      float hx=uK.x*.80; cut=max(cut,step(.3,n.y)*step(uY.z,vP.z)*step(vP.z,uK.y-.16)*gap(ax-hx+(vP.z-uY.z)*.05)); cut=max(cut,step(.3,n.y)*step(ax,hx-.04)*max(gap(vP.z-uK.y+.16),gap(vP.z-uY.z)));
      cut=max(cut,step(.3,n.y)*step(ax,hx)*gap(vP.z-uY.w)); cut=max(cut,step(.3,n.y)*step(vP.z,uY.w)*gap(ax-hx));
      cut=max(cut,step(vP.x,0.)*sd*gap(length(vP.yz-vec2(uY.y-.15,-uK.y*.62))-.075));
      float hr=.4+.5*0.; diffuseColor.rgb*=.92+.16*smoothstep(.2,.8,n.y);
      float spark=step(.985,h21(floor(vP.yz*420.+vP.x*420.)));diffuseColor.rgb+=diffuseColor.rgb*spark*.9;
      float grime=smoothstep(uY.x+.42,uY.x-.05,vP.y+(fb(vP.zy*vec2(3.,5.))-.5)*.35)*(uK.z<.5?.12:.34); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.32,.34),grime*step(-.2,n.y));
      float clad=1.-smoothstep(uK.w-.006,uK.w+.006,vP.y); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022),clad);
      diffuseColor.rgb*=1.-cut*.92;
      float front=step(uK.y*.66,vP.z)*step(-.25,n.z), back=step(vP.z,-uK.y*.72)*step(n.z,.25), glass=0.;
      { vec2 p=vec2(ax,vP.y-(ax-uF.x)*.10*step(uK.z,1.5)); vec2 c=vec2((uF.x+uF.y)*.5,(uF.z+uF.w)*.5),h=vec2(uF.y-uF.x,uF.w-uF.z)*.5; float a=fillA(rbox(p,c,h,min(h.y,.05)))*front;
        vec2 l=(p-c)/h; float px=length(vec2((l.x-.35)*h.x/h.y,l.y)),py=length(vec2((l.x+.35)*h.x/h.y,l.y)); float lens=smoothstep(.72,.5,px)+smoothstep(.72,.5,py); if(uK.z<.5)lens=1.; float drl=smoothstep(.62,.72,uK.z>1.5?abs(l.x):-l.y)*smoothstep(.98,.9,max(abs(l.x),abs(l.y)))*step(.5,uK.z);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02)+vec3(.35)*smoothstep(.9,.7,min(px,py))*step(.72,min(px,py)),a); gGlow+=a*(vec3(7.,6.6,5.8)*min(lens,1.)+vec3(3.2,3.5,4.)*drl); glass=max(glass,a);}
      { vec2 p=vec2(ax,vP.y),c=vec2((uR.x+uR.y)*.5,(uR.z+uR.w)*.5),h=vec2(uR.y-uR.x,uR.w-uR.z)*.5; float a=fillA(rbox(p,c,h,min(h.y,.04)))*back; vec2 l=(p-c)/h; float bar=smoothstep(.5,.8,max(abs(l.x),abs(l.y)))*smoothstep(1.,.92,max(abs(l.x),abs(l.y)))+.35*step(.5,fract(l.x*5.));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.004,.004),a); gGlow+=a*uT2*(.25+.75*bar); glass=max(glass,a);}
      { vec2 p=vec2(ax,vP.y); float a=uG.x>0.?fillA(rbox(p,vec2(0.,(uG.y+uG.z)*.5),vec2(uG.x,(uG.z-uG.y)*.5),.035))*step(uK.y*.8,vP.z)*step(0.,n.z):0.; float sl=uG.w>.5?smoothstep(.3,.5,abs(fract(vP.y*26.)-.5)):smoothstep(.36,.5,max(abs(fract((vP.y+ax)*22.)-.5),abs(fract((vP.y-ax)*22.)-.5)));
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.008),vec3(.16),sl),a);
        float b=fillA(rbox(p,vec2(0.,uY.x+.02),vec2(uK.x*.62,.055),.03))*step(uK.y*.8,vP.z)*step(0.,n.z); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.01),b); clad=max(clad,max(a,b)); }
      float cap=smoothstep(.62,.98,normalize(vW2).y+(fb(vP.xz*2.6)-.5)*.75)*uSn*(1.-glass); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.91,.97),cap); gGl=glass;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(mix(roughnessFactor,.75,max(clad,grime)),.05,glass),.95,cap);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=(1.-cap)*(1.-clad)*(1.-glass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gGlow*(1.-cap);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=(1.-clad)*(1.-cap)*(1.-grime);\n#endif');
  };
  m.customProgramCacheKey = () => 'carpaint' + (hi ? 1 : 0); return m;
}

/* Body from side profiles. o: {L,W,R,wb,fa (front axle z), clr, top:[[z,h]], wid:[[z,k]], cab:[[z,h]], belt, tw (tumblehome), pillars, hard} */
const archFlare = (r0, t, d) => { const s = new T.Shape(); s.absarc(0, 0, r0 + t, -.12, Math.PI + .12, false); s.absarc(0, 0, r0, Math.PI + .12, -.12, true); return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 28 }).translate(0, 0, -d / 2).rotateY(Math.PI / 2); };
const cabGlass = new T.MeshPhysicalMaterial({ color: 0x0b1218, roughness: .04, metalness: 0, transparent: true, opacity: .82, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: .02 }), seatMat = new T.MeshStandardMaterial({ color: 0x2b2522, roughness: .9 });
function carBody(o, paint, roofPaint) {
  const g = new T.Group(), hw = o.W / 2, L = o.L / 2, top = prof(o.top, o.hard), wid = prof(o.wid, o.hard), za = [o.fa, o.fa - o.wb], Ra = o.R * (o.arch || 1.13);
  let zs = range(-L, L, o.sleek ? 170 : o.hi ? 110 : 64); for (const a of za) for (const k of [.999, .985, .95, .88]) zs.push(a + Ra * k, a - Ra * k); zs = [...new Set(zs)].sort((a, b) => a - b); const arch = z => { let y = o.clr + (Math.abs(z) > L * .86 ? (Math.abs(z) - L * .86) * .5 : 0); for (const a of za) { const d = Math.abs(z - a); if (d < Ra) y = Math.max(y, o.R + Math.sqrt(Ra * Ra - d * d)); } return y; };
  const fl = z => o.hard ? 1 : 1 + za.reduce((m, a) => m + (o.sleek ? .014 : .022) * Math.exp(-(((z - a) / (o.R * 1.35)) ** 2)), 0);
  const ring = z => {
    const w = hw * wid(z) * fl(z), t = Math.max(top(z), arch(z) + .06), b = arch(z), l = k => lerp(b, t, k);
    return mirrorRing(o.hard ? [[0, b], [w * .8, b], [w * .985, b], [w, b + .015], [w, l(.5)], [w, l(.9)], [w * .985, l(.965)], [w * .94, t], [w * .5, t + .012], [0, t + .015]] : [[0, b], [w * .8, b], [w * .955, b], [w * .985, l(.1)], [w * .982, l(.3)], [w * .984, l(.5)], [w * .998, l(.66)], [w * 1.0, l(.74)], [w * .985, l(.83)], [w * .94, l(.925)], [w * .85, l(.985)], [w * .6, t + .014], [w * .3, t + .026], [0, t + .03]]);
  };
  g.add(loft(zs, ring, [paint])); g.add(new T.Mesh(box(o.W * .78, .34, o.L * .86, 0, o.clr + .21, 0), darkMat));
  for (const a of za) { const w = o.W * .84 * Math.min(1, wid(a + Math.sign(a) * Ra) * 1.04); g.add(new T.Mesh(new T.CylinderGeometry(Ra * .985, Ra * .985, w, 32, 1, false, 0, Math.PI * 1.12).rotateX(Math.PI * -.06).rotateZ(Math.PI / 2).rotateX(Math.PI / 2 * 0).translate(0, o.R, a), darkMat)); if (o.flare) for (const s of [1, -1]) { const m = new T.Mesh(archFlare(Ra * .985, o.flare[0], o.flare[1]), o.flareMat || trimMat); m.position.set(s * hw * wid(a) * fl(a) * .985, o.R, a); g.add(m); } }
  if (o.cab) {
    const cab = prof(o.cab, o.hard), z0 = o.cab[0][0], z1 = o.cab.at(-1)[0], mx = Math.max(...o.cab.map(k => k[1])), base = o.belt - .1, tw = o.tw ?? .24;
    const czs = range(z0, z1, o.sleek ? 140 : o.hi ? 96 : 56), wf = (z, h) => hw * wid(z) * .925 * (1 - tw * clamp((h - base) / (mx - base), 0, 1)), cr = z => { const h = cab(z), f = k => wf(z, k); const y = Math.max(h, base + .01), l = k => lerp(base, y, k); return mirrorRing([[f(base), base], [f(l(.3)) * 1.004, l(.3)], [f(l(.6)) * 1.004, l(.6)], [f(l(.86)), l(.86)], [f(y) * .955, l(.95)], [f(y) * .86, l(.985)], [f(y) * .5, y + .012], [0, y + .02]]); };
    const lm = loft(czs, cr, [cabGlass, roofPaint || paint, trimMat], (i, j, z, m) => {
      const e = Math.min(j, m - 2 - j), h = cab(z), roof = h > mx - .055; if (o.pillars.some(([p, w]) => Math.abs(z - p) < w) && e < 4) return 2; if (e >= 3 && e <= 4 && h > base + .12) return 1; if (e > 4 && roof && !o.glassRoof) return 1; return 0;
    }); lm.renderOrder = 1; g.add(lm);
    // Cabin interior, seen through the glass
    const zc = o.seat ?? (z0 + z1) / 2 + .15, cw = hw * .8, st = []; st.push(box(cw * 1.9, .04, (z1 - z0) * .8, 0, base + .06, (z0 + z1) / 2)); const dash = box(cw * 1.7, .1, .3, 0, base + .1, zc + .8); st.push(dash);
    for (const s of [1, -1]) for (const [dz, k] of o.rows === 1 ? [[0, 1]] : [[0, 1], [-.85, .92]]) st.push(box(.46, (mx - base) * .62 * k, .13, s * cw * .47, base + (mx - base) * .33, zc + dz - .22), box(.26, .14, .1, s * cw * .47, base + (mx - base) * .72 * k, zc + dz - .24));
    g.add(new T.Mesh(mergeGeos(st.map(x => [x, 0xffffff])), seatMat)); const sw = new T.Mesh(new T.TorusGeometry(.17, .016, 8, 24), darkMat); sw.position.set(cw * .47, base + .2, zc + .52); sw.rotation.x = -.35; g.add(sw);
    if (o.driver) { const dm = new T.MeshStandardMaterial({ color: 0x1f2a3a, roughness: .9 }), h = new T.Mesh(new T.SphereGeometry(.105, 16, 12), new T.MeshStandardMaterial({ color: 0x3a2a22, roughness: .8 })), b = new T.Mesh(new T.CapsuleGeometry(.17, .2, 4, 12), dm); h.position.set(cw * .47, base + (mx - base) * .68, zc); b.position.set(cw * .47, base + .12, zc - .02); g.add(h, b); }
  }
  return g;
}
const plateMat = new T.MeshStandardMaterial({ map: canvasTex(256, 84, x => { x.fillStyle = '#eef0ee'; x.fillRect(0, 0, 256, 84); x.fillStyle = '#23407a'; x.textAlign = 'center'; x.font = '900 52px ' + SIGNFONT; x.fillText('SN0W 80', 128, 62); x.font = '700 14px ' + SIGNFONT; x.fillText('SIERRA NEVADA', 128, 16); }), roughness: .5 });
const strip = (w, h, d, x, y, z, mat, ry = 0) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.y = ry; return m; };
const paintMat = (c, met = .35, rough = .28, sn = .22) => snowcap({ color: c, metalness: met, roughness: rough, envMapIntensity: 1.25 }, sn, .7, 1.0);
const labelTex = (t, fg, bg, w = 512, h = 128) => canvasTex(w, h, x => { if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${h * .72}px ${SIGNFONT}`; x.fillText(t, w / 2, h / 2 + 6); });

const seamMat = new T.MeshStandardMaterial({ color: 0x050607, roughness: 1 }), copper = new T.MeshStandardMaterial({ color: 0xb8703a, roughness: .3, metalness: .85 });
const shadowTex = canvasTex(128, 256, x => { x.filter = 'blur(12px)'; x.fillStyle = '#fff'; x.fillRect(24, 30, 80, 196); });
const SHAPES = {
  // One long arc from nose to tail
  sedan: { clr: .135, belt: .9, top: [[-2.49, .74], [-2.4, .925], [-1.7, .995], [-.5, .95], [.8, .905], [1.6, .82], [2.2, .655], [2.49, .45]], wid: [[-2.49, .8], [-2.1, .945], [-1.1, 1], [.5, .985], [1.55, .965], [2.15, .84], [2.49, .58]], cab: [[-2.36, .93], [-1.6, 1.135], [-.55, 1.335], [.05, 1.33], [1.62, .82]], pillars: [[-.32, .028]], fa: 1.5, tw: .3, glassRoof: 1, sleek: 1 },
  rwd: { clr: .19, belt: .95, top: [[-2.36, .8], [-2.28, 1.04], [-1.5, 1.08], [0, 1], [.95, .98], [1.9, .86], [2.25, .72], [2.36, .52]], wid: [[-2.36, .88], [-2, .96], [-1, 1], [1, 1], [2, .96], [2.36, .82]], cab: [[-1.65, 1], [-1, 1.38], [-.3, 1.46], [.25, 1.42], [1.15, .95]], pillars: [[-.32, .05]], fa: 1.43 },
  hybrid: { clr: .17, belt: .95, top: [[-2.3, .7], [-2.22, 1.05], [-1.5, 1.06], [0, 1], [1.1, .95], [1.8, .8], [2.2, .62], [2.3, .46]], wid: [[-2.3, .86], [-1.9, .95], [-1, 1], [1, .99], [1.9, .93], [2.3, .72]], cab: [[-2.2, 1.02], [-1.3, 1.34], [-.35, 1.47], [.2, 1.43], [1.7, .82]], pillars: [[-.4, .05], [-1.25, .05]], fa: 1.38 },
  roadster: { clr: .13, belt: .82, top: [[-1.975, .62], [-1.85, .86], [-1.1, .93], [-.4, .84], [.5, .8], [1.2, .8], [1.7, .62], [1.975, .4]], wid: [[-1.975, .84], [-1.4, 1], [-.5, .93], [.4, .92], [1.2, .98], [1.975, .66]], cab: [[-1.35, .88], [-.6, 1.08], [-.15, 1.13], [.1, 1.1], [1.0, .78]], pillars: [], fa: 1.16, tw: .3 },
  suv: { clr: .24, belt: 1.12, top: [[-2.4, .8], [-2.32, 1.15], [-1.5, 1.18], [0, 1.15], [1, 1.12], [1.95, 1.02], [2.3, .8], [2.4, .6]], wid: [[-2.4, .9], [-2, .98], [0, 1], [2, .97], [2.4, .84]], cab: [[-2.3, 1.14], [-1.95, 1.62], [-1, 1.76], [.2, 1.72], [1.25, 1.1]], pillars: [[-.35, .06], [-1.5, .07]], fa: 1.42 },
  flyer: { clr: .2, belt: .9, top: [[-2.35, .6], [-1.9, .92], [-1, .96], [0, .9], [1, .86], [1.8, .7], [2.35, .42]], wid: [[-2.35, .74], [-1.7, .97], [-.6, .9], [.7, .9], [1.7, .95], [2.35, .6]], cab: [[-1.7, .93], [-.8, 1.27], [0, 1.38], [.6, 1.27], [1.75, .7]], pillars: [[-.75, .05]], fa: 1.35, tw: .34 },
};

// Join every fixed part that shares a material into one mesh, so a car costs a dozen draws instead of eighty.
function fuse(top, skip = []) {
  top.updateMatrixWorld(true); const inv = top.matrixWorld.clone().invert(), by = new Map(), gone = [], v = new T.Vector3(), nm = new T.Matrix3(), m4 = new T.Matrix4();
  const walk = o => { for (const c of o.children) { if (c.userData.live || c.isSprite || skip.includes(c)) continue; if (!c.visible) { gone.push(c); continue; } if (c.isMesh) { const g = c.geometry, many = Array.isArray(c.material), ms = many ? c.material : [c.material], n = g.index ? g.index.count : g.attributes.position.count, gr = many ? g.groups : [{ start: 0, count: n, materialIndex: 0 }], A = g.attributes; m4.multiplyMatrices(inv, c.matrixWorld); nm.getNormalMatrix(m4);
        for (const q of gr) { const m = ms[q.materialIndex]; if (!q.count) continue; let b = by.get(m); if (!b) by.set(m, b = { p: [], n: [], u: [], c: [] }); for (let i = q.start; i < q.start + q.count; i++) { const k = g.index ? g.index.getX(i) : i; v.fromBufferAttribute(A.position, k).applyMatrix4(m4); b.p.push(v.x, v.y, v.z); v.fromBufferAttribute(A.normal, k).applyMatrix3(nm).normalize(); b.n.push(v.x, v.y, v.z); if (m.map) A.uv ? b.u.push(A.uv.getX(k), A.uv.getY(k)) : b.u.push(0, 0); if (m.vertexColors) A.color ? b.c.push(A.color.getX(k), A.color.getY(k), A.color.getZ(k)) : b.c.push(1, 1, 1); } }
        gone.push(c); } walk(c); } }; walk(top);
  for (const c of gone) { c.parent.remove(c); if (c.geometry && !c.geometry.userData.keep) c.geometry.dispose(); }
  for (const [m, b] of by) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); if (b.u.length) g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); if (b.c.length) g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3)); const me = new T.Mesh(g, m); if (m.transparent) me.renderOrder = 1; top.add(me); }
}
// Rotary snow blower head: a wide intake with a spinning auger, and a chute that throws to the road side.
function rotaryHead(root, body) {
  const org = new T.MeshStandardMaterial({ color: 0xe06a10, roughness: .5, side: T.DoubleSide }), dk = new T.MeshStandardMaterial({ color: 0x1a1c1f, roughness: .7 }), red = new T.MeshStandardMaterial({ color: 0xc02818, roughness: .5, side: T.DoubleSide });
  body.add(new T.Mesh(box(2.7, 1.55, .1, 0, .95, 3.98), org), new T.Mesh(box(2.7, .1, .95, 0, 1.72, 4.45), org), new T.Mesh(box(2.7, .06, .95, 0, .16, 4.45), dk)); for (const s of [1, -1]) body.add(new T.Mesh(box(.08, 1.6, 1.05, s * 1.35, .94, 4.48), org));
  const path = new T.CatmullRomCurve3([[0, 1.6, 4.25], [0, 2.4, 4.2], [.25, 2.95, 4.15], [.75, 3.2, 4.1], [1.3, 3.15, 4.1]].map(p => new T.Vector3(...p))); body.add(new T.Mesh(new T.TubeGeometry(path, 20, .27, 14), org)); const lip = new T.Mesh(new T.TorusGeometry(.28, .045, 8, 18).rotateY(Math.PI / 2), dk); lip.position.set(1.3, 3.15, 4.1); body.add(lip);
  const g = root.auger = new T.Group(); g.position.set(0, .88, 4.5); g.add(new T.Mesh(new T.CylinderGeometry(.09, .09, 2.6, 10).rotateZ(Math.PI / 2), dk)); const P = [], I = [], n = 64; for (let i = 0; i <= n; i++) { const q = i / n, x = -1.28 + 2.56 * q, a = (q < .5 ? q : 1 - q) * 22; P.push(x, Math.cos(a) * .1, Math.sin(a) * .1, x, Math.cos(a) * .6, Math.sin(a) * .6); if (i < n) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } g.add(new T.Mesh(geo(P, I), red)); root.add(g);
  const sg = new T.Mesh(new T.PlaneGeometry(2.3, .34), new T.MeshStandardMaterial({ map: labelTex('SNOW REMOVAL', '#15181b', '#f2b705', 1000, 134), roughness: .6 })); sg.position.set(0, 1.85, -3.83); sg.rotation.y = Math.PI; body.add(sg);
}
function buildVehicle(id, opt = {}) {
  const spec = CARS.find(c => c.id === id) || {}, root = new T.Group(), body = new T.Group(); root.add(body); root.body = body; root.wheels = []; root.spinners = [];
  const tail = new T.MeshBasicMaterial({ color: new T.Color(1.5, .06, .04) }); root.tail = tail; const hm = opt.onc ? oncMat : headMat;
  let axleStyle = 'steel'; const wheels = (hw, R, axles, w = .24, dual, cal) => axles.forEach((z, i) => { for (const s of [1, -1]) { const q = makeWheel(R, dual && i ? w * 1.9 : w, axleStyle, s, cal, !(opt.player || opt.police)); q.position.set(s * (hw - (dual && i ? w : w / 2) - .02), R, z); q.steer = i === 0; q.side = s; root.add(q); root.wheels.push(q); } });
  let dim;
  if (SHAPES[id]) {
    const sh = SHAPES[id], L = Math.abs(sh.top[0][0]) * 2, W = spec.W || (id === 'suv' ? 1.96 : 1.84), R = spec.R || .37, wb = spec.wb || 2.85, col = opt.color ?? { sedan: 0x071a47, rwd: 0x2a4f7c, hybrid: 0xa9b7c2, roadster: 0xd8480f, flyer: 0xe9eef2 }[id] ?? 0x666b70;
    const hi = !!(opt.player || opt.police), hw = W / 2, f = L / 2, D = { sedan: { doors: [.98, -.12, -1.12], hood: 1.5, trunk: -2.3, lampF: [.58, .95, .562, .586], lampR: [0, .97, .795, .832], grille: [0, 0, 0, 0], style: 0, clad: .165 }, rwd: { doors: [.92, -.18, -1.08], hood: 1.18, trunk: -1.66, lampF: [.46, .86, .6, .74], lampR: [.4, .95, .76, .93], grille: [.4, .56, .74, 1], style: 2, clad: .23 }, hybrid: { doors: [.95, -.18, -1.1], hood: 1.5, trunk: -2.1, lampF: [.5, .84, .57, .67], lampR: [.2, .95, .82, .9], grille: [0, 0, 0, 0], style: 1, clad: .24 }, roadster: { doors: [.62, -.52], hood: 1.02, trunk: -1.2, lampF: [.46, .74, .52, .61], lampR: [.44, .82, .66, .75], grille: [0, 0, 0, 0], style: 1, clad: .16 }, suv: { doors: [1.0, -.16, -1.12], hood: 1.28, trunk: -2.34, lampF: [.5, .9, .82, .95], lampR: [.62, .97, .84, 1.1], grille: [.46, .66, .9, 1], style: 2, clad: .42 }, flyer: { doors: [.85, -.55], hood: 1.55, trunk: -1.72, lampF: [.3, .6, .52, .6], lampR: [.12, .72, .7, .76], grille: [0, 0, 0, 0], style: 1, clad: .24 } }[id];
    const dd = { ...D, y0: sh.clr + .13, y1: sh.belt - .03, hw, f, lampF: D.lampF.map((v, i) => i < 2 ? v * hw : v), lampR: D.lampR.map((v, i) => i < 2 ? v * hw : v) }, sn = opt.snow ?? .2, paint = carPaint(col, dd, hi, sn, tail), plain = snowcap({ color: col, metalness: .4, roughness: .3, envMapIntensity: 1.2 }, sn, .7, 1);
    const roofC = opt.roof || (id === 'sedan' ? 0x07080a : 0), o = { ...sh, L, W, R, wb, hi, driver: !!opt.player, rows: ['roadster', 'flyer'].includes(id) ? 1 : 2, seat: { roadster: -.35, flyer: -.1 }[id], flare: id === 'suv' ? [.055, .05] : null };
    body.add(carBody(o, paint, snowcap({ color: roofC || col, metalness: .4, roughness: .3, envMapIntensity: 1.2 }, sn, .7, 1)));
    const cal = { sedan: 0x8c939b, roadster: 0xd8b400, rwd: 0x303338, flyer: 0x2ab0d8 }[id] ?? 0x3a3d41; axleStyle = { sedan: 'multi', rwd: 'twin', hybrid: 'aero', roadster: 'twin', suv: opt.police ? 'steel' : 'multi', flyer: 'aero' }[id]; wheels(W / 2 * .995, R, [sh.fa, sh.fa - wb], .235, 0, cal); dim = { L, W, H: 1.45 };
    for (const s of [1, -1]) { // Mirrors on stalks, flush handles, bright window line
      const mr = new T.Mesh(new T.SphereGeometry(.1, 16, 12), plain); mr.scale.set(sh.sleek ? .8 : .95, sh.sleek ? .42 : .62, .55); mr.position.set(s * (hw + .06), sh.belt + .1, sh.fa - .68); body.add(mr, strip(.12, .02, .05, s * (hw - .03), sh.belt + .05, sh.fa - .68, trimMat)); const gl = new T.Mesh(new T.CircleGeometry(.07, 16), rimMat); gl.scale.y = .62; gl.position.set(s * (hw + .06), sh.belt + .1, sh.fa - .737); gl.rotation.y = Math.PI; body.add(gl);
      if (!sh.sleek) for (const z of D.doors.slice(1)) { const h = new T.Mesh(new T.CapsuleGeometry(.014, .15, 3, 8).rotateX(Math.PI / 2), id === 'rwd' ? rimMat : trimMat); h.position.set(s * hw * .992, sh.belt - .13, z + .2); body.add(h); }
    }
    { const cb = prof(sh.cab), wd = prof(sh.wid), z0 = sh.cab[0][0] + .25, z1 = sh.cab.at(-1)[0] - .28; for (const s of [1, -1]) { const pts = range(z0, z1, 14).map(z => new T.Vector3(s * hw * wd(z) * .935, sh.belt - .015, z)); body.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 24, .009, 5), id === 'rwd' || id === 'hybrid' ? rimMat : trimMat)); }
      const zw = sh.cab.at(-1)[0] - .12; if (!sh.sleek) for (const x of [.28, -.3]) { const w = strip(.62, .012, .018, x, cb(zw) + .045, zw, darkMat, .06); w.rotation.x = -.45; body.add(w); } }
    if (!opt.police && id !== 'flyer') body.add(strip(.46, .15, .012, 0, dd.lampR[2] - .17, -f - .008, plateMat), strip(.5, .19, .01, 0, dd.lampR[2] - .17, -f - .002, darkMat));
    if (id === 'rwd') for (const s of [1, -1]) { const e = new T.Mesh(new T.CylinderGeometry(.045, .045, .16, 16, 1, true).rotateX(Math.PI / 2), rimMat); e.material.side = T.DoubleSide; e.position.set(s * hw * .56, .27, -f + .02); body.add(e); }
    if (id === 'sedan') { const lip = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([-.78, -.4, 0, .4, .78].map(x => new T.Vector3(x, .985 - x * x * .05, -f + .13 + x * x * .22))), 30, .014, 8), plain); body.add(lip); }
    if (id === 'suv' && !opt.police) for (const s of [1, -1]) body.add(strip(.04, .04, 2.2, s * .62, 1.8, -.75, trimMat));
    if (id === 'roadster') { body.add(strip(W * .74, .025, .2, 0, 1.0, -1.78, plain)); for (const s of [1, -1]) { body.add(strip(.04, .13, .1, s * .5, .93, -1.76, trimMat)); const h = new T.Mesh(new T.TorusGeometry(.19, .03, 10, 20, Math.PI), rimMat); h.position.set(s * .35, .93, -.78); body.add(h); } }
    if (id === 'flyer') {
      root.pods = []; const pod = new T.Mesh(new T.TorusGeometry(.62, .1, 10, 32).rotateX(Math.PI / 2), paint);
      for (const [x, z] of [[1, 1.35], [-1, 1.35], [1, -1.35], [-1, -1.35]]) {
        const a = new T.Group(); a.position.set(x * .62, .95, z); const arm = strip(.95, .07, .16, x * .45, 0, 0, trimMat), p = new T.Group(); p.position.x = x * 1.25; const t = pod.clone(), blades = new T.Group(); for (let i = 0; i < 3; i++) { const b = strip(1.08, .015, .1, 0, 0, 0, trimMat); b.rotation.y = i * Math.PI / 3; blades.add(b); }
        const ringL = new T.Mesh(new T.TorusGeometry(.62, .015, 6, 32).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: new T.Color(.3, 2.2, 3.2) })); ringL.position.y = -.1; p.add(t, blades, ringL); a.add(arm, p); body.add(a); a.userData.live = 1; root.pods.push({ a, p, blades, x, z });
      }
    }
    if (opt.police) {
      const white = new T.MeshStandardMaterial({ color: 0xe8ecef, roughness: .35 }), tx = labelTex(opt.tag || 'OFFICER BIRD', '#0c1420', null, 768, 128), dec = new T.MeshStandardMaterial({ map: tx, transparent: true, roughness: .5 });
      for (const s of [1, -1]) { body.add(strip(.012, .46, 1.9, s * (hw * .996), .78, -.1, white)); const d = new T.Mesh(new T.PlaneGeometry(1.5, .25), dec); d.position.set(s * (hw + .012), .8, -.1); d.rotation.y = s * Math.PI / 2; body.add(d); }
      const red = new T.MeshBasicMaterial({ color: 0x300000 }), blue = new T.MeshBasicMaterial({ color: 0x000030 }); body.add(strip(1.2, .05, .3, 0, 1.79, -.45, darkMat));
      for (let i = 0; i < 3; i++) { body.add(strip(.19, .11, .26, .12 + i * .2, 1.86, -.45, red), strip(.19, .11, .26, -.12 - i * .2, 1.86, -.45, blue)); }
      body.add(strip(1.1, .5, .07, 0, .62, f + .06, trimMat), strip(.08, .6, .16, .4, .62, f, trimMat), strip(.08, .6, .16, -.4, .62, f, trimMat));
      root.gr = glow(0xff1a1a, 5, 0); root.gb = glow(0x2a55ff, 5, 0); root.gr.position.set(.4, 1.95, -.45); root.gb.position.set(-.4, 1.95, -.45); body.add(root.gr, root.gb); root.red = red; root.blue = blue; dim.H = 1.8;
    }
  } else if (id === 'wedge') {
    const tilt = (m, a) => { m.rotation.x = a; return m; };
    // Original expedition truck: a doorstop wedge that climbs from a low nose to a high tail, with bolted flares, round lamps, an exposed cage and a spare in the bed.
    const steel = snowcap({ color: 0x7f8a86, metalness: .6, roughness: .42, flatShading: true, envMapIntensity: 1.2 }, .2, .8, 1), dark = snowcap({ color: 0x23282a, roughness: .7, flatShading: true }, .3, .8, 1), o = { L: 5.6, W: 2.02, R: .44, wb: 3.63, fa: 1.82, clr: .4, hard: 1, belt: 1.33, top: [[-2.8, 1.52], [-.95, 1.37], [1.25, 1.18], [2.6, .97], [2.74, .9], [2.8, .74]], wid: [[-2.8, .97], [0, .97], [2.6, .96], [2.8, .9]], cab: [[-1.02, 1.3], [-.94, 2.05], [.12, 1.9], [1.42, 1.13]], pillars: [[-.12, .08], [-.86, .06]], tw: .16 };
    o.hi = !!opt.player; o.driver = o.hi; o.seat = .1; body.add(carBody(o, steel, dark)); axleStyle = 'mud'; wheels(1.05, .44, [1.82, -1.81], .32, 0, 0xe0641c); dim = { L: 5.6, W: 2.02, H: 2.1 }; const orange = new T.MeshStandardMaterial({ color: 0xe0641c, roughness: .5 });
    body.add(tilt(strip(1.6, .04, 1.72, 0, 1.45, -1.85, darkMat), .081));
    for (const s of [1, -1]) {
      for (const z of [1.82, -1.81]) { body.add(strip(.13, .1, .86, s * 1.02, z > 0 ? 1.0 : 1.08, z, dark)); for (const q of [1, -1]) { const w = strip(.13, .1, .42, s * 1.02, z > 0 ? .86 : .94, z + q * .55, dark); w.rotation.x = q * .85; body.add(w); } for (let k = -1; k < 2; k++) body.add(strip(.03, .035, .035, s * 1.09, z > 0 ? 1.005 : 1.085, z + k * .32, rimMat)); }
      body.add(tilt(strip(.16, .16, 1.84, s * .92, 1.5, -1.86, steel), .081), strip(.12, .1, 1.7, s * 1.06, .42, 0, dark));
      const leg = strip(.08, .8, .08, s * .84, 1.74, -1.2, dark), stay = strip(.07, 1.62, .07, s * .84, 1.8, -1.95, dark); stay.rotation.x = 1.2; body.add(leg, stay);
      body.add(strip(.016, .72, .014, s * .985, .92, .86, seamMat), strip(.016, .72, .014, s * .985, .92, -.1, seamMat), strip(.016, .72, .014, s * .985, .92, -.88, seamMat));
      for (const z of [.12, -.68]) body.add(strip(.03, .05, .22, s * .985, z > 0 ? 1.12 : 1.19, z, dark));
      const r = new T.Mesh(new T.CylinderGeometry(.092, .092, .07, 20).rotateX(Math.PI / 2), hm); r.position.set(s * .7, .755, 2.8); const rr = new T.Mesh(new T.TorusGeometry(.112, .022, 8, 24), dark); rr.position.set(s * .7, .755, 2.81); body.add(r, rr);
      body.add(strip(.16, .05, .05, s * .7, .6, 2.93, new T.MeshBasicMaterial({ color: new T.Color(3, 1.2, .15) })), strip(.1, .14, .14, s * .5, .5, 2.95, orange), strip(.13, .13, .06, s * .86, 1.24, -2.81, tail), strip(.13, .13, .06, s * .86, 1.05, -2.81, tail), strip(.22, .22, .12, s * 1.14, 1.4, .78, dark), tilt(strip(.35, .02, .5, s * .45, 1.09, 1.95, dark), .155));
    }
    for (let k = 0; k < 7; k++) body.add(strip(.06, .13, .05, -.42 + k * .14, .765, 2.8, dark));
    body.add(strip(1.72, .08, .08, 0, 2.13, -1.2, dark), strip(1.9, .24, .2, 0, .56, 2.82, dark), strip(1.7, .22, .16, 0, .56, -2.78, dark), strip(1.1, .2, .05, 0, 1.18, -2.815, dark), tilt(strip(1.2, .05, .9, 0, 2.03, -.42, dark), .141));
    const sp = makeWheel(.42, .3, 'mud'); sp.rotation.z = Math.PI / 2; sp.position.set(0, 1.62, -1.95); body.add(sp); for (const x of [-.5, -.17, .17, .5]) body.add(strip(.22, .09, .09, x, 1.97, .12, headMat));
  } else if (id === 'trail') {
    // Original two-door trail rig: slab sides, slatted nose with square lamps, bolt-on flares, snorkel, winch and rear spare.
    const tone = snowcap({ color: 0xc27a0c, metalness: .25, roughness: .34, envMapIntensity: 1.25 }, .18, .8, 1), blk = snowcap({ color: 0x17191b, roughness: .72 }, .3, .8, 1), white = snowcap({ color: 0xdfe3e2, roughness: .5 }, .5, .7, 1), hw = .84;
    const o = { L: 3.9, W: 1.68, R: .43, wb: 2.46, fa: 1.27, clr: .47, hard: 1, hi: 1, driver: 1, rows: 1, seat: -.25, arch: 1.2, belt: 1.24, flare: [.075, .2], flareMat: blk, top: [[-1.95, 1.2], [.52, 1.2], [.56, 1.17], [1.72, 1.12], [1.88, 1.06], [1.95, .92]], wid: [[-1.95, .97], [.5, .98], [.62, .95], [1.7, .87], [1.95, .84]], cab: [[-1.93, 1.18], [-1.88, 1.86], [.12, 1.89], [.52, 1.2]], pillars: [[-.62, .06], [-1.84, .07]], tw: .09 };
    body.add(carBody(o, tone, white)); axleStyle = 'mud'; wheels(.94, .43, [1.27, -1.19], .29, 0, 0x8a1f16); dim = { L: 4.15, W: 1.88, H: 1.95 };
    for (const s of [1, -1]) {
      const sq = strip(.2, .17, .06, s * .52, .97, 1.945, blk), ln = strip(.15, .12, .03, s * .52, .97, 1.975, hm); body.add(sq, ln, strip(.09, .05, .04, s * .72, .74, 1.99, new T.MeshBasicMaterial({ color: new T.Color(3, 1.2, .15) })), strip(.09, .26, .06, s * .72, 1.0, -1.95, tail), strip(.07, .06, .07, s * .72, .84, -1.95, headMat));
      for (const z of [.46, -.6]) body.add(strip(.008, .62, .012, s * hw * .983, .9, z, seamMat)); body.add(strip(.008, .012, 1.06, s * hw * .983, .59, -.07, seamMat)); for (const y of [.74, 1.05]) body.add(strip(.035, .05, .1, s * hw * .985, y, .5, blk)); body.add(strip(.03, .035, .14, s * hw * .99, 1.08, -.46, blk));
      const st = new T.Mesh(new T.CylinderGeometry(.045, .045, 1.5, 12).rotateX(Math.PI / 2), blk); st.position.set(s * .9, .45, .04); body.add(st); for (const z of [-.5, .5]) body.add(strip(.16, .04, .05, s * .82, .47, z, blk));
      body.add(strip(.16, .19, .1, s * 1.0, 1.36, .5, blk), strip(.14, .03, .03, s * .9, 1.32, .5, blk), strip(.04, .05, 1.75, s * .69, 1.93, -.9, blk), strip(.1, .13, .1, s * .42, .66, 2.12, new T.MeshStandardMaterial({ color: 0xc9251a, roughness: .5 })));
      const cage = new T.Mesh(new T.CylinderGeometry(.025, .025, .62, 10), blk); cage.position.set(s * .7, 1.5, -.62); body.add(cage); const lp = new T.Mesh(new T.CylinderGeometry(.09, .09, .07, 20).rotateX(Math.PI / 2), hm); lp.position.set(s * .5, .82, 2.1); body.add(lp);
    }
    for (let k = 0; k < 5; k++) body.add(strip(.72, .022, .035, 0, .84 + k * .058, 1.955, blk)); body.add(strip(.78, .34, .02, 0, .95, 1.94, darkMat), strip(1.75, .17, .2, 0, .66, 2.02, blk), strip(1.65, .17, .16, 0, .64, -2.0, blk), strip(.44, .2, .2, 0, .82, 2.04, trimMat), strip(1.25, .07, .09, 0, 1.99, .1, blk)); const drum = new T.Mesh(new T.CylinderGeometry(.065, .065, .34, 16).rotateZ(Math.PI / 2), rimMat); drum.position.set(0, .83, 2.15); body.add(drum);
    for (let k = 0; k < 6; k++) body.add(strip(.15, .055, .03, -.47 + k * .188, 1.99, .155, headMat)); for (const x of [.34, -.34]) body.add(strip(.05, .02, .16, x, 1.17, 1.5, blk)); body.add(strip(.34, .035, .42, 0, 1.17, 1.05, blk));
    const sn = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([[-.82, 1.06, 1.0], [-.89, 1.14, .82], [-.86, 1.3, .6], [-.82, 1.86, .26], [-.82, 1.98, .22]].map(p => new T.Vector3(...p))), 24, .038, 10), blk), sh2 = new T.Mesh(new T.CylinderGeometry(.06, .06, .13, 14).rotateX(Math.PI / 2), blk); sh2.position.set(-.82, 2.02, .24); body.add(sn, sh2);
    const sp = makeWheel(.43, .28, 'mud'); sp.rotation.y = Math.PI / 2; sp.position.set(-.08, 1.1, -2.14); body.add(sp); body.add(strip(.2, .42, .16, .74, 1.1, -2.06, new T.MeshStandardMaterial({ color: 0x9a1c14, roughness: .5 }))); for (const s of [1, -1]) { const w = strip(.5, .012, .018, s * .36, 1.25, .5, darkMat, .05); w.rotation.x = -.6; body.add(w); }
  } else if (id === 'semi' || id === 'tsemi') {
    const col = opt.color ?? 0xe7ebee, p = paintMat(col, .2, .3, .3), hw = 1.25; const w = prof([[-3, 1], [1.5, 1], [2.9, .86], [3.55, .6]]), h = prof([[-1.3, 3.55], [.4, 3.6], [1.4, 3.3], [2.5, 1.7], [3.1, 1.25], [3.55, .95]]), base = z => { const d = Math.abs(z - 2.35); return d < .62 ? Math.max(.4, .5 + Math.sqrt(.385 - d * d)) : .4; };
    const zs = range(-1.3, 3.55, 60); body.add(loft(zs, z => { const a = hw * w(z), t = h(z), b = base(z), l = k => Math.max(b + .05, lerp(.4, t, k)), q = clamp((t - 1.3) / 2.2, 0, 1); return mirrorRing([[0, b], [a * .85, b], [a, b + .04], [a, l(.3)], [a * .99, l(.45)], [a * lerp(1, .95, q), l(.7)], [a * lerp(.95, .88, q), l(.92)], [a * .7, l(.985)], [0, t + .04]]); }, [p, glassMat], (i, j, z, m) => { const e = Math.min(j, m - 2 - j), t = h(z); return (z > 1.45 && z < 2.62 && e >= 6) || (z > .75 && z < 1.95 && (e === 4 || e === 5) && t > 2.2) ? 1 : 0; }));
    { const m = new T.Mesh(new T.CylinderGeometry(.61, .61, 2.2, 28, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, .5, 2.35), darkMat); body.add(m); } body.add(strip(2.2, .5, 5.2, 0, .75, -1.2, darkMat), strip(1.5, .3, .12, 0, .56, 3.52, darkMat)); for (const s of [1, -1]) { body.add(strip(.5, .09, .16, s * .62, .98, 3.36, hm, s * .55), strip(.3, .14, .06, s * .9, .8, -3.82, tail)); for (const y of [0, 1, 2]) body.add(strip(.05, .05, .05, s * (.3 + y * .28), 3.6, .7, new T.MeshBasicMaterial({ color: new T.Color(3, 1.3, .2) }))); }
    wheels(1.25, .5, [2.35, -2.2, -3.25], .3, 1); dim = { L: 7.4, W: 2.5, H: 3.7 };
    const tr = new T.Group(), tp = snowcap({ color: 0x8796a3, roughness: .5, metalness: .25 }, .85, .5, .95); tr.add(new T.Mesh(box(2.55, 2.75, 13, 0, 2.62, -5.6), tp), new T.Mesh(box(1.1, .35, 12, 0, 1.08, -5.6), darkMat)); for (const s of [1, -1]) { tr.add(strip(.05, .75, 6.5, s * 1.2, .85, -5, trimMat), strip(.34, .14, .06, s * .95, 1.15, -12.12, tail)); for (let i = 0; i < 6; i++) tr.add(strip(.04, .06, .14, s * 1.29, 1.35, -i * 2.3, new T.MeshBasicMaterial({ color: new T.Color(3, 1.2, .15) }))); }
    for (let i = 0; i < 12; i++) for (const s of [1, -1]) tr.add(strip(.03, 2.6, .05, s * 1.285, 2.62, .5 - i * 1.1, trimMat));
    tr.add(strip(.05, 2.5, .04, 0, 2.6, -12.12, trimMat), strip(2.5, .12, .12, 0, .75, -12.1, trimMat), strip(2.3, .1, .03, 0, 1.45, -12.12, new T.MeshBasicMaterial({ color: 0xd8321e }))); for (const s of [1, -1]) tr.add(strip(.05, 2.5, .05, s * .45, 2.6, -12.13, rimMat));
    tr.wheels = []; for (const z of [-10, -11.2]) for (const s of [1, -1]) { const q = makeWheel(.5, .55, 'steel', s, undefined, !opt.player); q.position.set(s * .97, .5, z); tr.add(q); tr.wheels.push(q); } root.trailer = tr; root.hitch = -2.7; root.wheels.push(...tr.wheels);
  } else { // box truck / plow
    const plow = id === 'plow', p = paintMat(plow ? 0xe06a10 : 0xd9dee2, .15, .45, .5); const cab = { L: 2.2 };
    body.add(new T.Mesh(box(2.3, 1.5, 2, 0, 1.75, 2.5), p), new T.Mesh(box(2.2, .5, 1.5, 0, 1.15, 3.2), p), new T.Mesh(box(2.12, .72, .1, 0, 2.05, 3.5), glassMat), new T.Mesh(box(2.34, .6, 1.0, 0, 2.05, 2.7), glassMat), new T.Mesh(box(1.9, .3, 7.4, 0, .8, 0), darkMat));
    if (plow) { const bed = new T.Mesh(box(2.4, 1.5, 4.8, 0, 1.75, -1.4), snowcap({ color: 0xb85510, roughness: .7 }, 1, .5, .8)); body.add(bed); if (opt.rotary) rotaryHead(root, body); else { const bl = new T.Mesh(new T.CylinderGeometry(.9, .9, 3.7, 18, 1, true, 2.2, 1.5).rotateZ(Math.PI / 2), new T.MeshStandardMaterial({ color: 0xe8a010, roughness: .5, side: T.DoubleSide })); bl.position.set(0, .85, 4.0); bl.rotation.y = .3; body.add(bl); } root.amber = [1, -1].map(s => { const b = strip(.3, .2, .3, s * .8, 2.62, 2.2, new T.MeshBasicMaterial({ color: 0x331500 })); const k = glow(0xff8a10, 6, 0); k.position.copy(b.position); body.add(b, k); return { b, k }; }); }
    else body.add(new T.Mesh(box(2.45, 2.5, 5.2, 0, 2.3, -1.4), snowcap({ color: 0xcfd6dc, roughness: .5 }, 1, .5, .8)));
    for (const s of [1, -1]) body.add(strip(.36, .2, .08, s * .8, 1.05, 3.97, hm), strip(.3, .25, .06, s * .95, 1.1, -4.02, tail)); wheels(1.18, .48, [2.7, -2], .32, 1); dim = { L: 8, W: 2.4, H: 3.3 };
  }
  // Lamp glows
  const f = dim.L / 2 - .1, y = id === 'semi' || id === 'tsemi' ? .98 : dim.H > 2.5 ? 1.05 : .68; root.lampG = [];
  for (const s of [1, -1]) { if (!opt.player) { const g = glow(opt.onc ? 0xffe2b0 : 0xfff1d6, opt.onc ? 3.6 : 1.8, opt.onc ? .9 : .5); g.position.set(s * dim.W * .36, y, f + .15); body.add(g); } const t = glow(0xff1c10, 1.5, .5); t.position.set(s * dim.W * .36, y + .15, -dim.L / 2 - .1); if (root.trailer) { t.position.set(s, 1.15, -12.25); root.trailer.add(t); } else body.add(t); root.lampG.push(t); }
  // Contact shadow
  const sh = new T.Mesh(new T.PlaneGeometry(dim.W * 1.75, dim.L * 1.55), new T.MeshBasicMaterial({ map: shadowTex, color: 0x000000, transparent: true, opacity: .8, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = .045; sh.renderOrder = 2; root.add(sh); root.shadow = sh;
  fuse(body); if (root.trailer) fuse(root.trailer, root.trailer.wheels); root.dim = dim; root.tumble = on => root.wheels.forEach(w => { if (!root.trailer || !root.trailer.wheels.includes(w)) (on ? body : root).add(w); }); root.setChains = on => root.wheels.forEach(w => w.chain.visible = on); return root;
}
