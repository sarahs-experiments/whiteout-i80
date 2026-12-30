// Whiteout on I-80 scoreboard. Lives in a Google Sheet: Extensions > Apps Script. See SETUP.md.
const TAB = 'Scores', HEAD = ['When', 'Name', 'City', 'Score', 'Run', 'Handling', 'Vehicle', 'Result', 'Seconds'];

function tab_() {
  const book = SpreadsheetApp.getActiveSpreadsheet(); let t = book.getSheetByName(TAB);
  if (!t) { t = book.insertSheet(TAB); t.appendRow(HEAD); t.setFrozenRows(1); t.getRange('B:C').setNumberFormat('@'); t.getRange('E:H').setNumberFormat('@'); }
  return t;
}
function text_(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().replace(/^[=+\-@']+/, '').slice(0, n); }
function oneOf_(v, list) { return list.indexOf(v) < 0 ? list[0] : v; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// The board: the ten best finished runs of each length, and how many saved runs came from each city.
function board_() {
  const rows = tab_().getDataRange().getValues().slice(1), top = { long: [], short: [] }, cities = {};
  rows.forEach(function (r) {
    const e = { name: String(r[1]), city: String(r[2]), score: Number(r[3]) || 0, len: r[4] === '2 minutes' ? 'short' : 'long', mode: String(r[5]), car: String(r[6]), result: String(r[7]), time: Number(r[8]) || 0 };
    if (e.result === 'Reached Truckee') top[e.len].push(e);
    if (e.city) { const k = e.city.toLowerCase(); (cities[k] = cities[k] || { city: e.city, n: 0 }).n++; }
  });
  Object.keys(top).forEach(function (k) { top[k] = top[k].sort(function (a, b) { return b.score - a.score; }).slice(0, 10); });
  return { ok: true, top: top, cities: Object.keys(cities).map(function (k) { return cities[k]; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 30), runs: rows.length };
}
function doGet() { return json_(board_()); }
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(8000); const d = JSON.parse(e.postData.contents), score = Math.round(Number(d.score)), time = Math.round(Number(d.time));
    if (!(score >= 0 && score <= 500000) || !(time >= 0 && time <= 400)) return json_({ ok: false });
    tab_().appendRow([new Date(), text_(d.name, 20) || 'Anonymous', text_(d.city, 40), score, d.len === 'short' ? '2 minutes' : '5 minutes', oneOf_(d.mode, ['Blend', 'Real', 'Burnout']), text_(d.car, 30), oneOf_(d.result, ['Out of time', 'Reached Truckee', 'Busted']), time]);
    SpreadsheetApp.flush(); return json_(board_());
  } catch (err) { return json_({ ok: false }); } finally { lock.releaseLock(); }
}
