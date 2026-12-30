// Tahoe forest after days of blizzard: every tree is modelled as the snow lying on it. Smooth drooping tiers for firs,
// the same boughs higher up on tall red trunks for pines, with green showing only under the lips. Distant trees are pictures baked from these models.
'use strict';
// h height, r reach, c0 where the crown starts, n tiers or clumps, l boughs per tier, tr trunk radius
const TREES = [{ h: 16, r: 2.9, c0: .05, n: 11, l: 7, tr: .24, p: .8 }, { h: 23, r: 2.8, c0: .27, n: 11, l: 6, tr: .36, p: .62, pine: 1 }, { h: 6.5, r: 1.9, c0: .03, n: 7, l: 6, tr: .1, p: .85 }, { h: 19, r: 2.1, c0: .1, n: 13, l: 6, tr: .2, p: .68 }];
function snowTree(k) {
  const pos = [], col = [], idx = [], R = (a, b) => a + srnd() * (b - a), v = (x, y, z, c) => { pos.push(x, y, z); col.push(...c); return pos.length / 3 - 1; }, mix = (a, b, t) => a.map((q, i) => lerp(q, b[i], t));
  const WHITE = [.97, .985, 1], SHADE = [.50, .60, .74], GREEN = [.045, .095, .065];
  for (let i = 0; i < k.n; i++) {
    // One tier: each bough is a lobe that bulges in the middle, droops at the tip and tucks under at a green lip.
    const t = i / (k.n - 1), y = k.h * lerp(k.c0 + .11, .985, Math.pow(t, .93)), rad = k.r * (Math.pow(1 - t, k.p) * .97 + .075) * R(.92, 1.08), drop = k.h / k.n * (1.55 - .35 * t) + rad * .16, L = Math.max(4, Math.round(k.l * (1 - t * .3))), m = L * 3, ph = srnd() * 6.28, amp = Array.from({ length: L }, () => R(.8, 1.12)), dip = Array.from({ length: L }, () => R(-.1, .16)), rings = [];
    for (const [q, lip] of [[.06, 0], [.42, 0], [.78, 0], [1, 0], [.87, 1]]) { const ring = []; for (let j = 0; j < m; j++) { const n = Math.floor(j / 3), o = j % 3, lobe = o === 1 ? 1 : .32, wob = R(-.035, .035), a = ph + (j + (o === 1 ? 0 : o ? .22 : -.22)) / m * 6.283 + wob, w = rad * q * (1 - .36 * q * (1 - lobe)) * lerp(1, amp[n], q), h = y - drop * Math.pow(q, 1.55) * (.80 + .30 * lobe + dip[n]) + rad * .17 * lobe * Math.sin(Math.min(1, q) * 3.0) - (lip ? .1 + rad * .1 : 0);
        ring.push(v(Math.cos(a) * w, h, Math.sin(a) * w, lip ? mix(GREEN, WHITE, srnd() < .25 ? .45 : .04) : mix(SHADE, WHITE, clamp(q * 1.15 + .02, 0, 1) * (.72 + .28 * lobe)))); } rings.push(ring); }
    for (let q = 0; q < rings.length - 1; q++) for (let j = 0; j < m; j++) { const a = rings[q][j], b = rings[q][(j + 1) % m], c = rings[q + 1][j], d = rings[q + 1][(j + 1) % m]; idx.push(a, b, c, b, d, c); }
    if (i === k.n - 1) { const tip = v(0, y + .35, 0, WHITE); for (let j = 0; j < m; j++) idx.push(tip, rings[0][(j + 1) % m], rings[0][j]); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const bark = [[new T.CylinderGeometry(k.tr * .3, k.tr, k.h * .9, 8).translate(0, k.h * .45, 0), k.pine ? 0x744630 : 0x4a3b30]];
  return [g, mergeGeos(bark)];
}
let forest;
function makeForest(R, scene) {
  seed = 1849; const sway = sh => { sh.uniforms.uT = U.time; sh.uniforms.uG = U.gust; sh.uniforms.uN = U.noise; sh.vertexShader = 'uniform float uT,uG;varying vec3 vTP;varying vec2 vBP;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vTP=position; vBP=(modelMatrix*vec4(position,1.)).xz;
    #ifdef USE_INSTANCING
    vBP=(modelMatrix*instanceMatrix*vec4(position,1.)).xz;
    float ph=instanceMatrix[3].x*.13+instanceMatrix[3].z*.17; float am=(.0006+.0016*uG)*position.y*position.y*.55; transformed.x+=sin(uT*1.4+ph)*am+am*.8*uG; transformed.z+=cos(uT*1.1+ph)*am*.6;
    #endif`); };
  const lift = 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.10,.13,.17);';
  // Fine clumps on the snow, and a little green breaking through where it has slipped off
  const leaf = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), wood = snowcap({ vertexColors: true, roughness: 1 }, .75, .1, .55);
  leaf.onBeforeCompile = sh => { sway(sh); sh.uniforms.uBare = U.bare; sh.fragmentShader = 'varying vec3 vTP;varying vec2 vBP;\n' + GN + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 tq=vec2(atan(vTP.z,vTP.x)*2.2,vTP.y*.9)+length(vTP.xz)*.7; float tn=fb(tq*1.6),t2=fb(tq*4.3+3.); diffuseColor.rgb*=.80+.34*tn; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.13,.09),smoothstep(.66,.74,t2)*.55*step(.2,diffuseColor.r)); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.022,.05,.03),vec3(.06,.115,.06),tn)*(.35+.75*diffuseColor.r),bareK(vBP));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal=normalize(normal+mat3(viewMatrix)*vec3(fb(tq*2.6)-fb(tq*2.6+vec2(.22,0.)),fb(tq*2.6+vec2(0.,.22))-fb(tq*2.6),0.)*1.3);`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + lift); };
  const kinds = TREES.map(k => { const [g, b] = snowTree(k); g.userData.keep = b.userData.keep = 1; return { ...k, g, b }; });
  // Bake each tree to a picture, lit softly from above
  const cw = 256, chh = 512, rt = new T.WebGLRenderTarget(cw * 4, chh, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, type: T.HalfFloatType }), sc = new T.Scene(); rt.texture.anisotropy = 4; sc.add(new T.HemisphereLight(0xffffff, 0x5f7088, 2.7)); { const d = new T.DirectionalLight(0xffffff, .9); d.position.set(.5, 1, .6); sc.add(d); }
  const oc = R.getClearColor(new T.Color()), oa = R.getClearAlpha(); R.setRenderTarget(rt); R.setClearColor(0xa9b9c9, 0); R.clear();
  kinds.forEach((k, i) => { const w = k.r * 1.3, cam = new T.OrthographicCamera(-w, w, k.h * 1.04, 0, -30, 30), a = new T.Mesh(k.g, leaf), b = new T.Mesh(k.b, wood); sc.add(a, b); rt.viewport.set(i * cw, 0, cw, chh); rt.scissor.set(i * cw, 0, cw, chh); rt.scissorTest = true; R.setRenderTarget(rt); R.autoClear = false; R.render(sc, cam); R.autoClear = true; sc.remove(a, b);
    const p = [], n = [], u = [], c = [], id = []; for (let q = 0; q < 2; q++) { const an = q * 1.57, x = Math.cos(an) * w, z = Math.sin(an) * w, o = p.length / 3; p.push(-x, 0, -z, x, 0, z, x, k.h * 1.04, z, -x, k.h * 1.04, -z); for (let j = 0; j < 4; j++) n.push(0, 1, 0); u.push(i / 4 + .002, 0, (i + 1) / 4 - .002, 0, (i + 1) / 4 - .002, 1, i / 4 + .002, 1); c.push(.86, .88, .92, .86, .88, .92, 1, 1, 1, 1, 1, 1); id.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(id); g.userData.keep = 1; k.far = g; });
  rt.scissorTest = false; rt.viewport.set(0, 0, cw * 4, chh); R.setRenderTarget(null); R.setClearColor(oc, oa);
  const farM = new T.MeshLambertMaterial({ map: rt.texture, vertexColors: true, alphaTest: .45, side: T.DoubleSide }); farM.onBeforeCompile = sh => { sh.uniforms.uBare = U.bare; sh.uniforms.uN = U.noise; sh.vertexShader = 'varying vec2 vBP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP=(modelMatrix*vec4(position,1.)).xz;'); sh.fragmentShader = 'varying vec2 vBP;\n' + GN + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.1,.055)*(.3+diffuseColor.g),bareK(vBP));').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + lift); };
  forest = { kinds, leaf, wood, farM };
}
// Plant one 50 m stretch: four rows of real trees by the road, then two rows of cutouts that close off the view.
// The four rows also exist as cutouts, shown instead whenever that stretch is further away.
const ROWS = [[4.2, 9], [9.5, 9], [15, 9.5], [21, 10], [30, 8], [42, 8.5]];
function plant(g, s0, len, blocked, out) {
  const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3(), V = new T.Vector3(), near = [[], [], [], []], lite = [], far = [], trees = [];
  for (const side of [1, -1]) ROWS.forEach(([d0, gap], row) => {
    for (let q = srnd() * gap; q < len; q += gap * (.75 + srnd() * .5)) {
      const s = s0 + q, d = d0 + (srnd() - .5) * 4.4, l = side > 0 ? 8.3 + Math.max(3.4, d) : -25 - Math.max(3.4, d), e = at(PE, s) * 3.28, up = at(side > 0 ? RU : LU, s), pick = srnd(); let k = pick < .36 ? 0 : pick < .56 ? 1 : pick < .76 ? 2 : 3;
      if (row === 0 && k !== 2 && srnd() < .45) k = 2; if (row > 3 && k === 2) k = 0; if (k === 1 && e > 6600 && srnd() < .7) k = 3; if (blocked(s, l) || noise(s * .03 + 7, l * .05 + 20) < .12 || (up < -.8 && d > 38)) continue;
      const sc = .74 + srnd() * .6; roadPos(s, l, out); M.compose(V.set(out.x, out.y + terrainH(s, l) - .35, out.z), Q.setFromEuler(E.set((srnd() - .5) * .05, srnd() * 6.28, (srnd() - .5) * .05)), S.set(sc, sc * (.9 + srnd() * .28), sc));
      if (row < 4) { const y = terrainH(s, l) - .35, K = TREES[k]; trees.push(HITS.add({ kind: 'tree', s, lat: l, x: out.x, z: out.z, hl: 1, hw: 1, y0: y, y1: y + K.h * sc * .96, r: k === 2 ? .7 : .75, br: K.r * sc * .75, small: k === 2, k, i: near[k].length })); near[k].push(M.clone()); lite.push([k, M.clone()]); } else far.push([k, M.clone()]);
    }
  });
  const cut = list => { if (!list.length) return null; const p = [], n = [], u = [], c = [], id = [], v = new T.Vector3(); for (const [k, m] of list) { const G0 = forest.kinds[k].far, A = G0.attributes, o = p.length / 3; for (let i = 0; i < A.position.count; i++) { v.fromBufferAttribute(A.position, i).applyMatrix4(m); p.push(v.x, v.y, v.z); n.push(0, 1, 0); u.push(A.uv.getX(i), A.uv.getY(i)); c.push(A.color.getX(i), A.color.getY(i), A.color.getZ(i)); } for (const i of G0.index.array) id.push(o + i); }
    const q = new T.BufferGeometry(); for (const [name, a, z] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['color', c, 3]]) q.setAttribute(name, new T.Float32BufferAttribute(a, z)); q.setIndex(id); const me = new T.Mesh(q, forest.farM); g.add(me); return me; };
  const full = new T.Group(); near.forEach((ms, k) => { if (!ms.length) return; for (const [geo, mat] of [[forest.kinds[k].g, forest.leaf], [forest.kinds[k].b, forest.wood]]) { const im = new T.InstancedMesh(geo, mat, ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m)); im.computeBoundingSphere(); im.boundingSphere.radius += 4; full.add(im); for (const t of trees) if (t.k === k) (t.ims ||= []).push(im); } }); g.add(full);
  return { a: s0, b: s0 + len, full, lite: cut(lite), far: cut(far) };
}
