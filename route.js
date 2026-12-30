// The real I-80 eastbound, Auburn to Truckee. Interchange coordinates: TravelMapping HighwayData (ca.i080).
// Each row: [lat, lon, elevation ft, town (or 0), exit no., right side up/down, left side up/down]  (+1 hillside, -1 drop-off)
'use strict';
const RT = [
  [38.923471, -121.057379, 1300, 'Auburn', '121', -1, .3], [38.933039, -121.055018, 1450, 0, '122', -.8, .3], [38.945323, -121.046156, 1580, 0, '123', -.5, .3], [38.957350, -121.033405, 1700, 0, '124', -.4, .3], [38.969770, -121.017720, 1800, 'Clipper Gap', '125', -.4, .3],
  [39.003881, -120.993440, 1980, 'Applegate', '128', -.5, .4], [39.018546, -120.982641, 2060, 0, '129', -.5, .4], [39.034436, -120.975206, 2150, 0, '130', -.4, .4], [39.044698, -120.974091, 2200, 0, '131', -.3, .4], [39.077648, -120.960363, 2300, 'Weimar', '133', -.4, .5],
  [39.095802, -120.949570, 2425, 'Colfax', '135', -.8, .6], [39.132619, -120.935612, 2560, 0, '', -.7, .8], [39.147176, -120.907915, 2720, 0, '139', .3, .4], [39.149896, -120.898296, 2850, 0, '140', .8, -.4], [39.159773, -120.876281, 3020, 0, '', .8, -.3], [39.169099, -120.874157, 3100, 0, '', .7, .2],
  [39.175169, -120.858032, 3222, 'Gold Run', '143', .6, .5], [39.184126, -120.848150, 3144, 'Dutch Flat', '145', .5, -.4], [39.188179, -120.832105, 3590, 'Alta', '146', .4, .5], [39.201892, -120.812101, 3750, 0, '', .4, .6], [39.209254, -120.786266, 3850, 0, '148A', .3, .7], [39.214647, -120.776911, 3930, 'Baxter', '148B', -.3, .7],
  [39.237253, -120.752808, 4500, 0, '150', -.7, .9], [39.283963, -120.703928, 5000, 'Blue Canyon', '155', -1, .9], [39.292734, -120.679665, 5400, 'Nyack', '156', -.7, .8], [39.302103, -120.660954, 5140, 'Emigrant Gap', '158A', .5, -.9], [39.305254, -120.648658, 5300, 0, '158B', .6, -.7],
  [39.316883, -120.614090, 5600, 'Yuba Gap', '160', .5, .2], [39.322703, -120.603888, 5650, 0, '161', -.3, -.3], [39.330741, -120.587568, 5680, 0, '', -.2, .8], [39.321243, -120.564346, 5690, 0, '164', -.4, 1], [39.309852, -120.544084, 5700, 'Cisco Grove', '165', -.3, .9], [39.305487, -120.524096, 5800, 0, '166', -.3, .9], [39.313212, -120.515213, 5850, 0, '', -.2, .8], [39.311828, -120.499045, 5900, 0, '168', -.3, .7],
  [39.314348, -120.445481, 6118, 'Kingvale', '171', .3, .5], [39.325325, -120.392475, 6768, 'Soda Springs', '174', .3, .4], [39.338926, -120.349731, 7227, 'Donner Summit', '176', .2, .2],
  [39.342079, -120.314369, 6980, 0, '', -.8, .9], [39.327699, -120.296538, 6700, 0, '', -1, 1], [39.331385, -120.289307, 6600, 'Donner Lake', '180', -1, 1], [39.324299, -120.225819, 5950, 0, '184', -.2, .6], [39.323063, -120.207692, 5900, 0, '185', .1, .3], [39.325409, -120.193138, 5840, 'Truckee', '186', .1, .2],
];
// Bridges. over: a road crossing above I-80. deck: I-80 itself on a bridge.
const BRIDGES = [['over', '148A', 'Crystal Springs Rd'], ['over', '148B', 'Baxter'], ['over', '150', 'Drum Forebay Rd'], ['deck', '161', 'Yuba Pass Separation'], ['over', '165', 'Cisco Rd'], ['deck', '171', 'Kingvale'], ['over', '174', 'Soda Springs']];

// The 2-minute run keeps only these stretches, given as row numbers in RT (fractions fall between rows):
// Foresthill Bridge, Colfax, Drum Forebay, Nyack chain control, Yuba Gap and its bridge, Soda Springs to the summit, the Donner Lake bends, Truckee.
const SHORT = [[0, 2.4], [9.7, 10.6], [21.7, 22.4], [23.7, 24.5], [26.7, 29], [35.7, 40.6], [42.3, 43]];
const ROAD = { step: 2, start: 120, wallL: -24.4, wallR: 8.4, lanes: [-3.7, 0, 3.7], east: -16.4 };
let N, PX, PZ, PH, PY, PG, PE, RU, LU, BR; // position, heading, height, grade, true elevation (m), hillside right/left, on-bridge
const gsm = (A, k) => { const o = A.slice(), n = A.length; for (let p = 0; p < 3; p++) { let sum = 0, q = o.slice(); const g = i => q[i < 0 ? 0 : i >= n ? n - 1 : i]; for (let i = -k; i <= k; i++) sum += g(i); for (let i = 0; i < n; i++) { o[i] = sum / (2 * k + 1); sum += g(i + k + 1) - g(i - k); } } return o; };
function makeRoad(run, short) {
  // 1. True alignment in metres, north = +z, west = +x.
  const lat0 = RT[0][0], lon0 = RT[0][1], c = Math.cos(39.15 * Math.PI / 180) * 111320, p = RT.map(r => [-(r[1] - lon0) * c, (r[0] - lat0) * 111132]);
  const X = [], Z = [], node = []; const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
  for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] || p[i].map((v, k) => 2 * v - p[i + 1][k]), b = p[i], d = p[i + 1], e = p[i + 2] || d.map((v, k) => 2 * v - b[k]), n = Math.max(2, Math.round(Math.hypot(d[0] - b[0], d[1] - b[1]) / 80)); node.push(X.length); for (let j = 0; j < n; j++) { X.push(cr(a[0], b[0], d[0], e[0], j / n)); Z.push(cr(a[1], b[1], d[1], e[1], j / n)); } } node.push(X.length - 1);
  const n = X.length; let H = [], D = [0]; for (let i = 0; i < n; i++) { const j = Math.min(i, n - 2); let h = Math.atan2(X[j + 1] - X[j], Z[j + 1] - Z[j]); if (i) { while (h - H[i - 1] > Math.PI) h -= 2 * Math.PI; while (h - H[i - 1] < -Math.PI) h += 2 * Math.PI; D[i] = D[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]); } H.push(h); }
  H = gsm(H, 4); ROAD.realMi = D[n - 1] / 1609.34;
  // 2. Shorten the plain stretches: keep every bend's angle, give curves and towns the space.
  // Skipped stretches add neither length nor bend, so the kept ones join up into one road.
  const kept = r => !short || SHORT.some(w => r >= w[0] && r <= w[1]), K = [0]; let ri = 0; const Hs = [H[0]];
  for (let i = 1; i < n; i++) { while (ri < node.length - 2 && i > node[ri + 1]) ri++; const on = kept(ri + (i - .5 - node[ri]) / (node[ri + 1] - node[ri])); K[i] = K[i - 1] + (on ? D[i] - D[i - 1] : 0); Hs[i] = Hs[i - 1] + (on ? H[i] - H[i - 1] : 0); }
  H = Hs; const tw = node.filter((_, i) => RT[i][3] && kept(i)); let tv = 0; for (let i = 1; i < n; i++) tv += Math.abs(H[i] - H[i - 1]); const S = [0]; let seg = 0;
  for (let i = 1; i < n; i++) { while (seg < tw.length - 2 && i > tw[seg + 1]) seg++; S[i] = S[i - 1] + run * (.33 / (tw.length - 1) * (K[i] - K[i - 1]) / Math.max(1, K[tw[seg + 1]] - K[tw[seg]]) + .12 * (K[i] - K[i - 1]) / K[n - 1] + .55 * Math.abs(H[i] - H[i - 1]) / tv); }
  { const f = run / S[n - 1]; for (let i = 0; i < n; i++) S[i] *= f; } ROAD.k = clamp(run / 3000, .62, 1);
  ROAD.run = run; ROAD.end = ROAD.start + run; ROAD.ta = ROAD.end + 110; ROAD.len = Math.ceil((ROAD.end + 1000) / 200) * 200; N = ROAD.len / ROAD.step + 1;
  ROAD.nodes = RT.map((r, i) => ({ s: ROAD.start + S[node[i]], mi: D[node[i]] / 1609.34, elev: r[2], town: kept(i) && r[3], exit: r[4], on: kept(i) })); ROAD.towns = ROAD.nodes.filter(k => k.town);
  const S1 = S.map(v => v + ROAD.start), look = (xs, ys, s) => { if (s <= xs[0]) return ys[0]; const m = xs.length - 1; if (s >= xs[m]) return ys[m]; let a = 0, b = m; while (b - a > 1) { const k = (a + b) >> 1; xs[k] <= s ? a = k : b = k; } return lerp(ys[a], ys[b], (s - xs[a]) / Math.max(1e-6, xs[b] - xs[a])); };
  const ns = ROAD.nodes.map(k => k.s), grid = f => Array.from({ length: N }, (_, i) => f(i * ROAD.step));
  const h = gsm(grid(s => look(S1, H, s)), 11), ge = i => (RT[i + 1][2] - RT[i][2]) * .3048 / Math.max(1, D[node[i + 1]] - D[node[i]]);
  const g = gsm(grid(s => { let i = 0; while (i < ns.length - 2 && s > ns[i + 1]) i++; return s < ROAD.start || s > ROAD.end ? 0 : clamp(ge(i) * 1.25 + (ge(i) > 0 ? .008 : -.008), -.062, .062); }), 14), e = gsm(grid(s => look(ns, RT.map(r => r[2] * .3048), s)), 10);
  RU = gsm(grid(s => look(ns, RT.map(r => r[5]), s)), 12); LU = gsm(grid(s => look(ns, RT.map(r => r[6]), s)), 12);
  PX = new Float32Array(N); PZ = new Float32Array(N); PH = new Float32Array(h); PY = new Float32Array(N); PG = new Float32Array(g); PE = new Float32Array(e); let x = 0, z = 0, y = 0;
  for (let i = 0; i < N; i++) { PX[i] = x; PZ[i] = z; PY[i] = y; x += Math.sin(h[i]) * ROAD.step; z += Math.cos(h[i]) * ROAD.step; y += g[i] * ROAD.step; }
  const has = b => ROAD.nodes.find(k => k.exit === b[1]).on, node1 = ex => ROAD.nodes.find(k => k.exit === ex).s, sm = Math.min(1, run / 5800);
  ROAD.over = BRIDGES.filter(b => b[0] === 'over' && has(b)).map(b => ({ s: node1(b[1]) + 26, name: b[2] })); ROAD.deck = BRIDGES.filter(b => b[0] === 'deck' && has(b)).map(b => { const l = (b[1] === '161' ? 62 : 24) * (.6 + .4 * sm); return { a: node1(b[1]) - l, b: node1(b[1]) + l, s: node1(b[1]), name: b[2] }; });
  BR = new Float32Array(grid(s => Math.max(...ROAD.deck.map(d => sstep(d.a - 2, d.a, s) * (1 - sstep(d.b, d.b + 2, s)))))); { const [p, q] = ROAD.deck; U.br.value.set(p.a, p.b, q ? q.a : -9, q ? q.b : -9); }
  ROAD.summit = ROAD.nodes.find(k => k.town === 'Donner Summit').s; ROAD.nyack = ROAD.nodes.find(k => k.town === 'Nyack').s; ROAD.colfax = ROAD.nodes.find(k => k.town === 'Colfax').s;
  ROAD.bay = ROAD.nyack - [62, 78, 95, 112, 130, 45].find(o => ![...ROAD.over, ...ROAD.deck].some(b => Math.abs(b.s - ROAD.nyack + o) < 30));
  let km = 0; for (let i = 1; i < N; i++) km = Math.max(km, Math.abs(h[i] - h[i - 1]) / ROAD.step); ROAD.minR = 1 / km; ROAD.reach = clamp(.82 / km, 95, 180);
}
