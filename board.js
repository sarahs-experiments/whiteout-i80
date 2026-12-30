// Scoreboard: saves finished runs to the shared Google Sheet, or on this device when no sheet is set up.
'use strict';
const BOARD = (() => {
  const $ = id => document.getElementById(id), URL_ = typeof SCOREBOARD_URL === 'string' && /^https:\/\/script\.google\.com\/.+\/exec$/.test(SCOREBOARD_URL) ? SCOREBOARD_URL : '';
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem('i80:' + k)) ?? d; } catch { return d; } }, put = (k, v) => { try { localStorage.setItem('i80:' + k, JSON.stringify(v)); } catch { } }; let mem = get('scores', []), run = null, len = 'long', from = null, data = null, guess = null, busy = false;
  const tidy = (v, n) => String(v ?? '').replace(/[<>\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
  function local() {
    const top = { long: [], short: [] }, c = {}; for (const e of mem) { if (e.result === 'Reached Truckee') top[e.len === 'short' ? 'short' : 'long'].push(e); if (e.city) (c[e.city.toLowerCase()] ||= { city: e.city, n: 0 }).n++; }
    for (const k in top) top[k] = top[k].sort((a, b) => b.score - a.score).slice(0, 10); return { ok: true, top, cities: Object.values(c).sort((a, b) => b.n - a.n), runs: mem.length };
  }
  async function call(body) { const c = new AbortController(), t = setTimeout(() => c.abort(), 15000); try { const r = await fetch(URL_, body ? { method: 'POST', body: JSON.stringify(body), signal: c.signal } : { signal: c.signal }), j = await r.json(); if (!j || !j.ok) throw 0; return j; } finally { clearTimeout(t); } }
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  function draw(note) {
    for (const k of ['long', 'short']) $('bl-' + k).setAttribute('aria-pressed', k === len); const L = $('btop'), C = $('bcity'); L.replaceChildren(); C.replaceChildren(); const top = data?.top?.[len] || [], ci = data?.cities || [];
    top.forEach((e, i) => { const li = el('li'), who = el('span'); who.append(el('b', tidy(e.name, 20) || 'Anonymous'), el('small', [tidy(e.city, 40), tidy(e.mode, 10), tidy(e.car, 30)].filter(Boolean).join(', '))); li.append(el('i', String(i + 1)), who, el('strong', (Number(e.score) || 0).toLocaleString())); L.append(li); });
    ci.slice(0, 12).forEach(e => { const li = el('li'); li.append(el('span', tidy(e.city, 40)), el('strong', String(Number(e.n) || 0))); C.append(li); });
    $('bnote').textContent = note || (!top.length ? `Nobody has reached Truckee in the ${len === 'long' ? '5' : '2'}-minute run yet.` : ''); $('bcw').hidden = !ci.length; $('bwhere').textContent = URL_ ? 'Everyone who saves a score' : 'Scores saved on this device';
  }
  async function open(note) {
    from = document.activeElement; $('board').hidden = false; $('bx').focus({ preventScroll: true }); if (!URL_) { data = local(); return draw(note); } if (note) return draw(note); draw(data ? '' : 'Loading scores...'); try { data = await call(); draw(); } catch { draw('Could not load the scoreboard. Check your connection and try again.'); }
  }
  function close() { $('board').hidden = true; (from && from.offsetParent !== null ? from : $('ctl')).focus({ preventScroll: true }); }
  // Called when a run ends. The city guess is only looked up when scores are shared, and the player can change or clear it.
  function offer(r) {
    run = r; len = r.len; $('save').hidden = false; $('sn').value = get('name', ''); $('sc2').value = get('city', ''); $('sb').disabled = false; $('sb').textContent = 'Save my score'; $('sm').textContent = URL_ ? 'Your name and city will show on the public scoreboard. Both are optional.' : 'Saved on this device. Name and city are optional.';
    if (!URL_ || $('sc2').value) return; const show = c => { if (c && !$('sc2').value && document.activeElement !== $('sc2')) { $('sc2').value = c; $('sm').textContent = 'City guessed from your internet connection. Change or clear it if you like. Your name and city will show on the public scoreboard.'; } };
    if (guess !== null) return show(guess); fetch('https://get.geojs.io/v1/ip/geo.json').then(x => x.json()).then(j => { guess = tidy([j.city, j.country_code === 'US' ? j.region : j.country].filter(Boolean).join(', '), 40); if (!j.city) guess = ''; show(guess); }).catch(() => { guess = ''; });
  }
  async function save(ev) {
    ev.preventDefault(); if (!run || busy) return; busy = true; const e = { ...run, name: tidy($('sn').value, 20) || 'Anonymous', city: tidy($('sc2').value, 40) }; put('name', e.name === 'Anonymous' ? '' : e.name); put('city', e.city); $('sb').disabled = true; $('sb').textContent = 'Saving...';
    try { if (URL_) data = await call(e); else { mem.push(e); mem = mem.slice(-500); put('scores', mem); data = local(); } run = null; $('save').hidden = true; from = null; await open(e.result === 'Reached Truckee' ? ' ' : 'Saved. Reach Truckee to get on the top ten.'); from = $('again'); }
    catch { $('sm').textContent = 'That did not save. Check your connection and try again.'; $('sb').disabled = false; $('sb').textContent = 'Save my score'; } busy = false;
  }
  $('save').addEventListener('submit', save); $('bx').onclick = close; $('sbd').onclick = () => open(); $('rbd').onclick = () => open(); for (const k of ['long', 'short']) $('bl-' + k).onclick = () => { len = k; draw(); };
  return { offer, open, close, get shown() { return !$('board').hidden; } };
})();
