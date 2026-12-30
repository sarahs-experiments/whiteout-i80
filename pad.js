// Xbox (or any standard) controller: analog triggers and stick, button edges, menu focus, rumble.
'use strict';
const PAD = {
  on: false, used: false, blocked: false, steer: 0, rx: 0, ry: 0, rt: 0, lt: 0, b: {}, hit: 0, kick: 0, seen: {}, hold: false, rumT: 0,
  names: ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'view', 'menu', 'ls', 'rs', 'up', 'down', 'left', 'right'],
  read() { // -> list of buttons newly pressed this frame
    let list = []; try { list = navigator.getGamepads ? [...navigator.getGamepads()] : []; this.blocked = false; } catch { this.blocked = true; }
    const live = list.filter(p => p && p.connected !== false), g = live.find(p => p.index === this.idx) || live.find(p => p.mapping === 'standard') || live[0], was = this.on; this.on = !!g; this.g = g; this.lost = was && !g;
    if (!g) { this.steer = this.rt = this.lt = this.rx = this.ry = 0; this.b = {}; this.used = false; return []; }
    this.idx = g.index; const v = i => { const b = g.buttons[i]; return b ? (typeof b === 'number' ? b : Math.max(b.value, b.pressed && !b.value ? 1 : 0)) : 0; }, ax = i => g.axes[i] || 0, now = {};
    let lt, rt; if (g.mapping === 'standard' || g.buttons.length > 15) { this.names.forEach((n, i) => now[n] = v(i) > .5); lt = v(6); rt = v(7); }
    else { // Raw layout some browsers report: triggers are axes resting at -1, D-pad is a hat on axes 6 and 7
      ['a', 'b', 'x', 'y', 'lb', 'rb', 'view', 'menu'].forEach((n, i) => now[n] = v(i) > .5); const tr = i => { if (ax(i) !== 0) this.seen[i] = 1; return this.seen[i] ? (ax(i) + 1) / 2 : 0; }; lt = tr(2); rt = tr(5); now.left = ax(6) < -.5; now.right = ax(6) > .5; now.up = ax(7) < -.5; now.down = ax(7) > .5; }
    const dz = (x, d) => Math.abs(x) < d ? 0 : Math.sign(x) * Math.min(1, (Math.abs(x) - d) / (.97 - d)), sx = dz(ax(0), .13), sy = dz(ax(1), .35);
    this.steer = Math.sign(sx) * Math.pow(Math.abs(sx), 1.5); this.lt = Math.max(0, dz(lt, .04)); this.rt = Math.max(0, dz(rt, .04)); this.raw = [sx, sy]; const sr = g.mapping === 'standard' ? 2 : 3; this.rx = dz(ax(sr), .16); this.ry = dz(ax(sr + 1), .16);
    now.navL = now.left || sx < -.6; now.navR = now.right || sx > .6; now.navU = now.up || sy < -.5; now.navD = now.down || sy > .5;
    const edge = Object.keys(now).filter(k => now[k] && !this.b[k]); this.b = now; if (edge.length || this.rt || this.lt || sx) this.used = true; if (this.hold && !now.a && !now.b) this.hold = false; return edge;
  },
  // Move focus to the nearest button in a direction.
  nav(root, dx, dy) {
    const all = [...root.querySelectorAll('button')].filter(b => b.offsetParent !== null), cur = all.includes(document.activeElement) ? document.activeElement : null; if (!cur) { (root.querySelector('[aria-pressed=true]') || all[0])?.focus(); return; }
    const c = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r]; }, [x, y, cr] = c(cur); let best, bd = 1e9;
    for (const e of all) if (e !== cur) { const [ex, ey, r] = c(e), along = dx ? (ex - x) * dx : (ey - y) * dy, over = dx ? Math.min(r.bottom, cr.bottom) - Math.max(r.top, cr.top) : 1, off = dx ? Math.abs(ey - y) : Math.max(0, r.left - x, x - r.right); if (along < 4 || (dx && over < 4)) continue; const d = along + off * 1.5; if (d < bd) { bd = d; best = e; } }
    best?.focus(); best?.scrollIntoView({ block: 'nearest' });
  },
  rumble(dt, strong, weak) {
    this.kick = Math.max(0, this.kick - dt * 2.6); strong = Math.min(1, Math.max(strong, this.kick)); weak = Math.min(1, Math.max(weak, this.kick * .7)); this.rumT -= dt; const a = this.g && this.g.vibrationActuator; if (!a || this.rumT > 0 || !this.used) return; this.rumT = .08;
    if (strong < .03 && weak < .03) { if (this.buzz) { this.buzz = false; try { a.reset?.()?.catch?.(() => { }); } catch { } } return; } this.buzz = true;
    try { a.playEffect('dual-rumble', { startDelay: 0, duration: 130, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => { }); } catch { }
  }
};
