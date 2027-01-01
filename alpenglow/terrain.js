// The mountain, the valley floor, Donner Lake and the Sierra crest. H(x, s) is the one source of truth for height.
'use strict';
const TOWN0 = 2350, TOWN1 = 2860, LAKEY = -13;
const RUN0 = 1085; // the summit
const PROF = (() => { // Fall line, as steepness at points down the run, lifted so the town sits at zero
  const k = [[940, -.62], [1050, -.34], [1080, -.02], [1096, .46], [1140, .40], [1195, .30], [1216, .95], [1318, 1.04], [1352, .62], [1440, .5], [1486, .9], [1585, .86], [1630, .5], [1705, .52], [1745, .92], [1830, .8], [1900, .5], [2010, .5], [2120, .42], [2200, .24], [2260, .12], [2325, 0], [9000, 0]], n = 1500, a = new Float32Array(n); let j = 0, y = 0;
  for (let i = 0; i < n; i++) { const s = i + 940; while (s > k[j + 1][0]) j++; y -= lerp(k[j][1], k[j + 1][1], smooth(0, 1, (s - k[j][0]) / (k[j + 1][0] - k[j][0]))); a[i] = y; } const e = a[n - 1]; for (let i = 0; i < n; i++) a[i] -= e; return a;
})();
const prof = s => { const u = s - 940; if (u <= 0) return PROF[0] + u * .62 ; if (u >= PROF.length - 1) return 0; const i = u | 0; return lerp(PROF[i], PROF[i + 1], u - i); };
const TOP = PROF[145];
const runX = s => 13 * Math.sin((s - 1000) / 62) * smooth(1010, 1060, s) * (1 - smooth(1190, 1230, s)) + (34 * Math.sin((s - 1230) / 150) + 9 * Math.sin((s - 1230) / 47)) * smooth(1330, 1480, s) * (1 - smooth(1940, 2150, s)) + 22 * smooth(1960, 2190, s) * (1 - smooth(2360, 2420, s));
const lakeX = s => -90 - (s - 3000) * .4;
const CLIFFS = [[1378, 9, 1], [1602, 12, 2], [1716, 7, 3], [1868, 9, 4]]; // where, how tall, wobble seed
function H(x, s) {
  const town = smooth(2200, 2330, s) * (1 - smooth(2960, 3300, s)), hill = 1 - smooth(2100, 2360, s);
  let h = prof(s);
  if (hill > 0) {
    const e = x - runX(s), d = Math.abs(e), P = h;
    // Cliff bands: a clean lip, then air. The lip wanders so there is always a smaller and a bigger line.
    for (const [c, ht, sd] of CLIFFS) { const w = c + (noise(x / 17, sd * 9.1) - .5) * 26; h += ht * (1 + .45 * (noise(x / 23, sd * 5.7) - .5)) * (1 - smooth(w, w + 3.2, s)) * smooth(-150, -8, s - w) - ht * .5 * smooth(-150, -8, s - w) * (1 - smooth(w, w + 3.2, s)); h -= ht * .5 * smooth(w, w + 3.2, s) * (1 - smooth(w + 8, w + 95, s)); }
    // Wind-shaped powder: rolls, lips and pillows
    const f = smooth(1225, 1290, s) * (1 - smooth(2080, 2210, s)); h += f * (3.2 * (noise(s / 31, 3.3) - .5) + 3 * (noise(x / 19, s / 25) - .5) + 1.1 * (noise(x / 6.5, s / 7) - .5) * smooth(5, 16, d));
    // The ridge: a crest a few metres wide with the mountain falling away on both sides
    const deep = P - prof(s + 520), rg = 1 - smooth(1205, 1262, s), cr = 1 + .35 * (noise(s / 13, 40) - .5);
    if (rg > 0) { const lf = Math.max(0, -e - 4.2 * cr), rt = Math.max(0, e - 5 * cr), fall = Math.min(deep, lf * 1.35 + rt * 1.0 + 1.1 * Math.min(4, lf + rt)); h -= rg * fall * (1 - .28 * noise(x / 26, s / 26)); h += rg * smooth(3, 5.5, d) * (1 - smooth(6, 14, d)) * Math.max(0, noise(s / 11, 7) - .62) * 5; }
    // The couloir: rock walls close in, then let go onto the open face
    const cg = smooth(1236, 1262, s) * (1 - smooth(1326, 1362, s)); if (cg > 0) h += cg * smooth(8.5, 21, d + (noise(s / 9, x > 0 ? 3 : 12) - .5) * 5) * (15 + 34 * ridged(x / 44 + 3, s / 34 + 8, 3)) * (1 - smooth(60, 170, d));
    // The arete: open snow on your right, a bowl hundreds of feet deep on your left
    const ag = smooth(1420, 1500, s) * (1 - smooth(1860, 2010, s)); if (ag > 0) { const lf = Math.max(0, -e - 13 - 9 * (noise(s / 37, 21) - .5)); h -= ag * Math.min(deep, lf * 1.12) * (1 - .3 * noise(x / 30, s / 30)); h += ag * Math.min(lf, 95) * smooth(0, 26, lf) * (ridged(s / 88 + 3, x / 210 + 5, 4) - .42) * .62; h += ag * smooth(30, 70, e) * 26 * ridged(x / 90 + 2, s / 80, 4); }
    // Shoulders and crags either side
    const far = smooth(60, 330, d); h += hill * far * (ridged(x / 330 + 4, s / 300 + 2, 5) * 130 - 34) * (.35 + .65 * smooth(0, 300, P)); h -= hill * smooth(120, 1900, Math.abs(x)) * Math.max(0, P * .72);
    h += smooth(8, 30, d) * (1 - far) * (fbm(x / 24, s / 24, 3) - .45) * 7 * f;
  }
  // Valley floor
  const ax = s < 3000 ? 0 : lakeX(Math.min(s, 8000)), dv = Math.hypot(Math.abs(x - ax), Math.max(0, s - 8000) * .8, 0), val = smooth(2250, 2500, s);
  if (val > 0) { h += val * (1 - town) * (fbm(x / 160, s / 160, 3) - .45) * 14 * smooth(120, 500, Math.abs(x) + Math.max(0, s - 2900)); h += val * smooth(112, 150, Math.abs(x)) * 5 * (1 - smooth(400, 900, Math.abs(x))); }
  if (s > 2880) { h -= smooth(2905, 3250, s) * 9; const lk = 1 - smooth(480, 800, dv), l2 = smooth(3250, 3600, s) * (1 - smooth(7600, 8300, s)); h = lerp(h, -22, lk * l2); }
  // Big peaks, held back from the valley
  const m = smooth(620, 5200, s < 2100 ? Math.hypot(x * .8, Math.max(0, 900 - s) * 1.25) : dv), fr = smooth(8300, 11500, s); const M = Math.max(m, fr);
  if (M > 0) { const wx = x + 380 * noise(x / 900, s / 900), ws = s + 380 * noise(x / 900 + 50, s / 900); h += M * (Math.pow(ridged(wx / 4300 + 1.7, ws / 4300 + 6.1, 6), 1.5) * 2150 + 60); }
  // The bench above town that lines you up with the rooftops
  if (s > 2100 && s < 2349) { const w = smooth(lerp(-34, 5, smooth(2170, 2290, s)), lerp(-4, 11, smooth(2170, 2290, s)), x) * (1 - smooth(38, 70, x)); if (w > 0) { const L = 14.2 + (2338 - s) * .115 - 1.3 * smooth(2290, 2316, s) + 2.2 * Math.pow(clamp((s - 2318) / 25, 0, 1), 2); h = lerp(h, Math.max(h, s < 2343 ? L : lerp(L, h, smooth(2343, 2346, s))), w); } }
  return h;
}
// ---- Playable grid: fine near the run, coarser at the edges ----
const GX = (() => { const a = []; for (let x = 0; x <= 72; x += 1.5) a.push(x); let st = 1.5; while (a[a.length - 1] < 470) { st *= 1.14; a.push(a[a.length - 1] + st); } return [...a.slice(1).reverse().map(v => -v), ...a]; })();
const GS0 = 850, GDS = 1.5, GN = 1460, GC = GX.length, GH = new Float32Array(GN * GC), GXL = new Int16Array(2000), GXmax = GX[GC - 1];
{ let j = 0; for (let i = 0; i < 2000; i++) { const x = -GXmax + i / 1999 * GXmax * 2; while (j < GC - 2 && GX[j + 1] < x) j++; GXL[i] = j; } }
const colOf = x => { let j = GXL[clamp((x + GXmax) / (GXmax * 2) * 1999 | 0, 0, 1999)]; if (x > GX[j + 1] && j < GC - 2) j++; return j; };
// Exact height of the drawn ground at a point, so skis sit on the surface you see
function groundH(x, z) {
  const s = -z, v = (s - GS0) / GDS; if (x <= GX[0] || x >= GXmax || v < 0 || v >= GN - 1) return H(x, s);
  const i = v | 0, j = colOf(x), f = v - i, g = clamp((x - GX[j]) / (GX[j + 1] - GX[j]), 0, 1), a = GH[i * GC + j], b = GH[i * GC + j + 1], c = GH[(i + 1) * GC + j], d = GH[(i + 1) * GC + j + 1];
  return f + g < 1 ? a + (b - a) * g + (c - a) * f : d + (c - d) * (1 - g) + (b - d) * (1 - f);
}
// The halfpipe is sunk into Main Street: the ground is dug out here and the pipe's own smooth surface laid in
const PIPE = { x: 0, s0: 2490, s1: 2592, hw: 9.5, fl: 3.4, D: 5.3 };
const pit = (x, s) => Math.abs(x) < 9.2 && s > PIPE.s0 + 1.2 && s < PIPE.s1 - 1.2 ? 10 : 0;
const SHADE = { n: 0, at: null };
let snowMat, farMat;
const SNOW_N = `
 float dV=length(vFogW-cameraPosition);vec2 sp=vFogW.xz;float fd=exp(-dV*.018),fm=exp(-dV*.0045);
 vec3 gw=vec3(0.);{vec2 q=vec2(sp.x*.55+sp.y*.18,sp.y*1.5-sp.x*.3);float e=.12;float a=fb(q*.55),b=fb((q+vec2(e*.55,0.))*.55),c=fb((q+vec2(0.,e*1.5))*.55);gw+=vec3(a-b,0.,a-c)*fm*4.4;}
 if(fd>.05){float e=.03;float a=fb(sp*7.),b=fb((sp+vec2(e,0.))*7.),c=fb((sp+vec2(0.,e))*7.);gw+=vec3(a-b,0.,a-c)*fd*1.1;}
 normal=normalize(normal+(viewMatrix*vec4(gw*snowK,0.)).xyz);`;
const SPARK = `
 {float dV2=length(vFogW-cameraPosition);if(dV2<60.){vec3 vd=normalize(cameraPosition-vFogW),hv=normalize(vd+SUND);float sm=0.;for(int k=0;k<2;k++){float sc=k==0?34.:15.;vec2 c0=floor(vFogW.xz*sc);vec3 r=vec3(h21(c0),h21(c0+17.3),h21(c0+41.7))*2.-1.;r.y=abs(r.y)+.35;r=normalize(r);vec2 fp=fract(vFogW.xz*sc)-.5;sm+=pow(max(dot(r,hv),0.),k==0?420.:900.)*smoothstep(.45,.1,length(fp));}
 totalEmissiveRadiance+=vec3(1.,.82,.6)*sm*5.*snowK*smoothstep(60.,20.,dV2)*vShade*smoothstep(.5,.8,normalize(vWN).y);}}`;
function snowMaterial(far) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .82, metalness: 0, envMapIntensity: .95 }); if (!far) m.defines = { ...m.defines, NEARG: 1 };
  return patch(m, { key: 'snow' + (far ? 1 : 0), vp: 'attribute vec2 aS;varying float vShade,vFor;varying vec3 vWN;', v: 'vShade=aS.x;vFor=aS.y;vWN=normalize(normal);', fp: `varying float vShade,vFor;varying vec3 vWN;float snowK,rockK;vec2 ruv;
    float rdg(vec2 p){float s=0.,a=.5;for(int i=0;i<${far ? 4 : 5};i++){s+=a*(1.-abs(vn(p)*2.-1.));p=mat2(1.55,1.2,-1.2,1.55)*p+3.7;a*=.52;}return s;}
    float rh(vec2 u){vec2 q=vec2(u.x+u.y*.35,u.y*1.7);return rdg(q*${far ? '.012' : '.09'})+.32*vn(vec2(u.x*${far ? '.02' : '.15'},u.y*${far ? '.10' : '.9'}+3.*vn(u*${far ? '.01' : '.08'})));}`,
    c: `vec3 P=vFogW;float st=normalize(vWN).y;float rn=fb(P.xz*${far ? '.004' : '.05'}+P.y*${far ? '.006' : '.09'});
      float rock=smoothstep(${far ? '.80,.60' : '.66,.46'},st+(rn-.5)*${far ? '.34' : '.42'});
      {vec3 an=abs(normalize(vWN));ruv=an.x>an.z?P.zy:P.xy;}float rq=rock>.0?rh(ruv):0.;rock*=smoothstep(.30,.46,rq+(1.-st)*.42);rockK=rock;snowK=1.-rock;vec3 snow=mix(vec3(.74,.80,.91),vec3(.86,.885,.93),fb(P.xz*.03));
      vec3 rk=mix(vec3(.055,.052,.066),vec3(.31,.262,.24),smoothstep(.35,1.05,rq))*(.62+.75*fb(ruv*${far ? 'vec2(.05,.09)' : 'vec2(1.3,2.6)'}))*(.8+.4*vn(ruv*${far ? '.3' : 'vec2(7.,11.)'}));
      diffuseColor.rgb=mix(snow,rk,rock);
      ${`float tr=fb(P.xz*.0125+P.y*.01),dt=0.;{vec2 g=P.xz/11.;vec2 id=floor(g);vec2 o=vec2(h21(id),h21(id+7.7))*.8+.1;vec2 f=fract(g)-o;float px=length(P-cameraPosition)*.0016/11.;float fk=smoothstep(.75,.2,px)*smoothstep(900.,2100.,length(P-cameraPosition));dt=mix(mix(.12,.62,smoothstep(900.,2100.,length(P-cameraPosition))),1.-smoothstep(.24,.46,length(f)),fk);vec2 sd=normalize(-SUND.xz);float al=dot(f,sd),pr=abs(dot(f,vec2(-sd.y,sd.x)));dt=max(dt,(1.-smoothstep(.1,.24,pr))*step(0.,al)*.55*fk);}float dn=smoothstep(.34,.60,vFor*.85+(tr-.45)*1.1)*(1.-rock*.7);float fo=dn*mix(.55,1.,dt);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.030,.058,.066)*(.6+tr),fo*.95);snowK*=1.-fo;`}${far ? '' : `
      {float sT=-P.z;if(sT>2300.&&sT<2900.){float st1=smoothstep(10.5,8.,abs(P.x+.0))*smoothstep(2318.,2345.,sT)*smoothstep(2880.,2850.,sT);float ru=fb(vec2(P.x*1.7,P.z*.05));float tk=smoothstep(.5,.62,ru);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.60,.61,.66),vec3(.30,.285,.29),tk*.75),st1*.8);snowK*=1.-st1*.5;}}`}`,
    r: 'roughnessFactor=mix(.95,.72,snowK);', n: far ? 'normal=normalize(normal+(viewMatrix*vec4(vec3(vn(P.xz*.02)-.5,0.,vn(P.xz*.02+40.)-.5)*.55*(1.-smoothstep(1500.,9000.,length(P-cameraPosition))*.6),0.)).xyz);if(rockK>.02){float e=4.;float a=rh(ruv),b=rh(ruv+vec2(e,0.)),c=rh(ruv+vec2(0.,e));vec3 tu=abs(vWN.x)>abs(vWN.z)?vec3(0.,0.,1.):vec3(1.,0.,0.);normal=normalize(normal+(viewMatrix*vec4((tu*(a-b)+vec3(0.,1.,0.)*(a-c))*2.6*rockK,0.)).xyz);}' : SNOW_N + 'if(rockK>.02){float e=.35;float a=rh(ruv),b=rh(ruv+vec2(e,0.)),c=rh(ruv+vec2(0.,e));vec3 tu=abs(vWN.x)>abs(vWN.z)?vec3(0.,0.,1.):vec3(1.,0.,0.);normal=normalize(normal+(viewMatrix*vec4((tu*(a-b)+vec3(0.,1.,0.)*(a-c))*2.6*rockK,0.)).xyz);}', e: far ? '' : SPARK,
    l: 'directLight.color*=vShade;', o: `{float wr=clamp(dot(normalize(vWN),SUND)*1.6+.35,0.,1.);outgoingLight+=diffuseColor.rgb*snowK*vec3(.34,.14,.085)*wr*vShade;}` });
}
function makeTerrain(scene) {
  for (let i = 0; i < GN; i++) for (let j = 0; j < GC; j++) GH[i * GC + j] = H(GX[j], GS0 + i * GDS) - pit(GX[j], GS0 + i * GDS);
  // Far country on a grid that spreads out with distance. Its heights also cast the long mountain shadows.
  const N = 300, R = 13500, S0 = 2300, fx = new Float32Array(N), fs = new Float32Array(N), FH = new Float32Array(N * N), warp = u => Math.sign(u) * (Math.abs(u) * .06 + Math.pow(Math.abs(u), 2.1) * .94) * R; for (let i = 0; i < N; i++) { const u = i / (N - 1) * 2 - 1; fx[i] = warp(u); fs[i] = S0 + warp(u); }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) FH[i * N + j] = H(fx[j], fs[i]);
  const inv = v => { let a = Math.abs(v) / R, u = Math.pow(a, .5); for (let k = 0; k < 5; k++) u = Math.max(0, u - (u * .06 + Math.pow(u, 2.1) * .94 - a) / (.06 + 1.974 * Math.pow(u, 1.1))); return (Math.sign(v) * Math.min(u, 1) + 1) / 2 * (N - 1.001); };
  const coarse = (x, s) => { const a = inv(s - S0), b = inv(x), i = clamp(a | 0, 0, N - 2), j = clamp(b | 0, 0, N - 2), f = a - i, g = b - j; return lerp(lerp(FH[i * N + j], FH[i * N + j + 1], g), lerp(FH[(i + 1) * N + j], FH[(i + 1) * N + j + 1], g), f); };
  const hx = SUN.x / Math.hypot(SUN.x, SUN.z), hz = SUN.z / Math.hypot(SUN.x, SUN.z), tanE = SUN.y / Math.hypot(SUN.x, SUN.z);
  const shade = (x, s, y) => { let m = 1; for (let d = 90, k = 0; k < 26; k++, d *= 1.19) { const h = coarse(x + hx * d, s - hz * d), c = (y + 7 + tanE * d - h) / (d * .035 + 6); if (c < m) { m = c; if (m <= 0) return 0; } } return clamp(m, 0, 1); };
  snowMat = snowMaterial(0); farMat = snowMaterial(1);
  const grid = (nr, nc, X, S, HH, skip) => { const p = new Float32Array(nr * nc * 3), n = new Float32Array(nr * nc * 3); for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) { const o = (i * nc + j) * 3, j0 = Math.max(0, j - 1), j1 = Math.min(nc - 1, j + 1), i0 = Math.max(0, i - 1), i1 = Math.min(nr - 1, i + 1); const dx = (HH[i * nc + j1] - HH[i * nc + j0]) / (X(j1) - X(j0)), ds = (HH[i1 * nc + j] - HH[i0 * nc + j]) / (S(i1) - S(i0)), l = 1 / Math.hypot(dx, 1, ds); p[o] = X(j); p[o + 1] = HH[i * nc + j]; p[o + 2] = -S(i); n[o] = -dx * l; n[o + 1] = l; n[o + 2] = ds * l; } return [p, n]; };
  // Near mesh in strips so off-screen parts are skipped
  { const [p, n] = grid(GN, GC, j => GX[j], i => GS0 + i * GDS, GH), sh = new Float32Array(GN * GC * 2), sg = new Map(); const sc = (a, b) => { const k = a * 1000 + b; let v = sg.get(k); if (v === undefined) { const x = (b - 30) * 24, s = a * 24 + 800; sg.set(k, v = shade(x, s, H(x, s))); } return v; };
    for (let i = 0; i < GN; i++) for (let j = 0; j < GC; j++) { const a = (GS0 + i * GDS - 800) / 24, b = GX[j] / 24 + 30, ia = a | 0, ib = b | 0; sh[(i * GC + j) * 2 + 1] = smooth(118, 330, Math.abs(GX[j]) + 60 * (noise(GX[j] / 40, i / 27) - .5)) * (.3 + .9 * fbm(GX[j] / 420, (GS0 + i * GDS) / 420, 3)) * (1 - smooth(300, 640, GH[i * GC + j])); sh[(i * GC + j) * 2] = lerp(lerp(sc(ia, ib), sc(ia, ib + 1), b - ib), lerp(sc(ia + 1, ib), sc(ia + 1, ib + 1), b - ib), a - ia); }
    const step = 50; for (let i = 0; i < GN - 1; i += step) { const r = Math.min(step, GN - 1 - i) + 1, o = i * GC, e = (i + r) * GC, id = new Uint32Array((r - 1) * (GC - 1) * 6); let k = 0; for (let a = 0; a < r - 1; a++) for (let b = 0; b < GC - 1; b++) { const q = a * GC + b; id[k++] = q; id[k++] = q + 1; id[k++] = q + GC; id[k++] = q + 1; id[k++] = q + GC + 1; id[k++] = q + GC; }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p.subarray(o * 3, e * 3), 3)); g.setAttribute('normal', new T.BufferAttribute(n.subarray(o * 3, e * 3), 3)); g.setAttribute('aS', new T.BufferAttribute(sh.subarray(o * 2, e * 2), 2)); g.setIndex(new T.BufferAttribute(id, 1)); const m = new T.Mesh(g, snowMat); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); } }
  { const [p, n] = grid(N, N, j => fx[j], i => fs[i], FH), sh = new Float32Array(N * N * 2); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const k = i * N + j, x = fx[j], s = fs[i], y = FH[k]; sh[k * 2] = shade(x, s, y); const al = y; sh[k * 2 + 1] = y < LAKEY + 1 ? 0 : clamp((1 - smooth(330, 900, al + (noise(x / 500, s / 500) - .5) * 380)) * (.35 + .9 * fbm(x / 420, s / 420, 3)) + .08, 0, 1) * smooth(.62, .8, n[k * 3 + 1]); if (Math.abs(x) < GXmax - 30 && s > GS0 + 30 && s < GS0 + GN * GDS - 40) p[k * 3 + 1] -= 40; }
    const id = new Uint32Array((N - 1) * (N - 1) * 6); let k = 0; for (let a = 0; a < N - 1; a++) for (let b = 0; b < N - 1; b++) { const q = a * N + b; id[k++] = q; id[k++] = q + 1; id[k++] = q + N; id[k++] = q + 1; id[k++] = q + N + 1; id[k++] = q + N; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(n, 3)); g.setAttribute('aS', new T.BufferAttribute(sh, 2)); g.setIndex(new T.BufferAttribute(id, 1)); const m = new T.Mesh(g, farMat); m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); }
  // Donner Lake: still water that mirrors the sky and breaks the sun into glitter
  { const wm = new T.ShaderMaterial({ uniforms: { uT: U.time, fogDensity: { value: .000085 }, fogColor: { value: new T.Color() } }, vertexShader: 'varying vec3 vFogW;void main(){vec4 w=modelMatrix*vec4(position,1.);vFogW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: GLSL_NOISE + '#define USE_FOG\n' + T.ShaderChunk.fog_pars_fragment + `\nuniform float uT;
      void main(){vec3 v=vFogW-cameraPosition;float d=length(v);v/=d;vec2 p=vFogW.xz;float a=1./(1.+d*.0007);vec3 n=normalize(vec3((fb(p*.05+uT*.05)-.47)*.10*a+(vn(p*.9+uT)-.5)*.05*a,1.,(fb(p*.05+30.-uT*.04)-.47)*.10*a+(vn(p*.9+9.-uT)-.5)*.05*a));vec3 r=reflect(v,n);r.y=abs(r.y);
      float f=.04+.96*pow(1.-max(dot(-v,n),0.),5.);vec3 c=mix(vec3(.03,.07,.11),skyBase(r)*.92,clamp(f*1.1+.12,0.,1.));vec3 g=normalize(vec3((vn(p*.35+uT*.7)-.5)*.34,1.,(vn(p*.35+70.-uT*.6)-.5)*.34));c+=vec3(14.,7.6,3.2)*pow(max(dot(reflect(v,g),SUND),0.),260.);gl_FragColor=vec4(applyHaze(c,vFogW),1.);}` });
    const w = new T.Mesh(new T.PlaneGeometry(9000, 7000).rotateX(-Math.PI / 2).translate(-1200, LAKEY, -6500), wm); w.frustumCulled = false; scene.add(w); }
}
