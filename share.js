// Shareable picture: the photo taken at the end of a run, set on a highway-sign card.
'use strict';
const SHARE = (() => {
  const $ = id => document.getElementById(id), W = 1200, H = 675, photo = document.createElement('canvas'); photo.width = W; photo.height = H; let info = null, blob = null, url = '', from = null, saver = null;
  if (window.claude?.use) window.claude.use('downloads').then(d => { saver = d; }).catch(() => { });
  // Copy the game picture, cropped to the card's shape
  function take(cv) { const x = photo.getContext('2d'), k = Math.max(W / cv.width, H / cv.height), w = cv.width * k, h = cv.height * k; x.imageSmoothingQuality = 'high'; x.drawImage(cv, (W - w) / 2, (H - h) / 2, w, h); }
  function card() {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), F = (w, s, i = '') => { x.font = `${i} ${w} ${s}px Overpass,"Arial Narrow",Arial,sans-serif`; }, fit = (t, w, wt, s, i) => { do F(wt, s, i); while (x.measureText(t).width > w && (s -= 2) > 14); return s; }; x.drawImage(photo, 0, 0);
    let g = x.createLinearGradient(0, 0, 0, 190); g.addColorStop(0, '#060c14cc'); g.addColorStop(1, '#060c1400'); x.fillStyle = g; x.fillRect(0, 0, W, 190); g = x.createLinearGradient(0, 330, 0, H); g.addColorStop(0, '#060c1400'); g.addColorStop(1, '#060c14e6'); x.fillStyle = g; x.fillRect(0, 330, W, H - 330);
    x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; F(900, 56, 'italic'); x.fillText('Whiteout on I-80', 44, 84);
    // Green sign with the result
    const bw = 560, bh = 206, bx = 44, by = H - bh - 44; x.fillStyle = '#00633c'; x.beginPath(); x.roundRect(bx, by, bw, bh, 22); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.roundRect(bx + 8, by + 8, bw - 16, bh - 16, 15); x.stroke();
    x.fillStyle = '#fff'; fit(info.title, bw - 64, 900, 40); x.fillText(info.title, bx + 32, by + 60); F(900, 78); const sc = info.score.toLocaleString(); x.fillText(sc, bx + 31, by + 136); const sw = x.measureText(sc).width; F(700, 26); x.fillText('points', bx + 44 + sw, by + 136); const who = [$('sn').value, $('sc2').value].map(t => t.replace(/[<>]/g, '').trim()).filter(Boolean).join(', ') || info.sub; x.fillStyle = '#d6f0e2'; fit(who, bw - 64, 700, 25); x.fillText(who, bx + 32, by + 177);
    // Numbers down the right-hand side
    x.textAlign = 'right'; let y = H - 48; for (const [a, b] of info.rows.slice().reverse()) { x.fillStyle = '#fff'; F(900, 34); x.fillText(b, W - 44, y); const w = x.measureText(b).width; x.fillStyle = '#c6d5e2'; F(700, 23); x.fillText(a, W - 58 - w, y); y -= 46; } if (SHARE_LINK) { x.fillStyle = '#fff'; F(700, 22); x.fillText(SHARE_LINK.replace(/^https:\/\/|\/$/g, ''), W - 44, 76); } return c;
  }
  async function open() {
    if (!info) return; from = document.activeElement; const c = card(); blob = await new Promise(r => c.toBlob(r, 'image/png')); URL.revokeObjectURL(url); $('spic').src = url = URL.createObjectURL(blob); $('snote').textContent = ''; const file = new File([blob], 'whiteout-i80.png', { type: 'image/png' }); let can = false; try { can = !window.claude?.use && matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] }); } catch { } $('sshare').hidden = !can; $('sdl').hidden = !!window.claude?.use && !saver; if ($('sdl').hidden) $('snote').textContent = 'Right-click the picture, or press and hold it, to save it.'; $('share').hidden = false; ($('sdl').hidden ? $('sx') : $('sdl')).focus({ preventScroll: true });
  }
  async function save() {
    if (saver) { try { await saver.save({ filename: 'whiteout-i80.png', data: blob }); $('snote').textContent = 'Picture saved.'; } catch { $('snote').textContent = 'The picture was not saved. You can also right-click it to save it.'; } return; }
    const a = document.createElement('a'); a.href = url; a.download = 'whiteout-i80.png'; document.body.append(a); a.click(); a.remove(); $('snote').textContent = 'Check your downloads for whiteout-i80.png.';
  }
  const close = () => { $('share').hidden = true; (from?.offsetParent ? from : $('again')).focus({ preventScroll: true }); };
  $('pic').onclick = open; $('sdl').onclick = save; $('sx').onclick = close; $('sshare').onclick = () => navigator.share({ files: [new File([blob], 'whiteout-i80.png', { type: 'image/png' })], title: 'Whiteout on I-80', url: SHARE_LINK || undefined }).catch(() => { });
  return { take, open, close, set: i => { info = i; }, get shown() { return !$('share').hidden; } };
})();
