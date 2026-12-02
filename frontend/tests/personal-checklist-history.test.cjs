const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../app.js'), 'utf8').replace(/\r\n/g, '\n');
const context = {
  escapeHtml: (value) => String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]),
  formatDate: (date) => date,
};
vm.runInNewContext(source.slice(source.indexOf('function renderPersonalChecklistHistory('), source.indexOf("\ndocument.addEventListener('change', (event) => {\n  const date = event.target.closest('[data-history-checklist-date]');")), context);
const period = { id: 'one', start_date: '2026-11-29', end_date: '2026-12-01' };
const controls = context.renderPersonalChecklistHistory(period);
assert.ok(controls.includes('2026-11-29') && controls.includes('2026-12-01') && controls.includes('type="date"'));
assert.ok(!controls.includes('2026-12-02'));
assert.ok(controls.includes('<dialog') && controls.includes('data-history-checklist-open'));
assert.ok(!controls.includes('Lihat catatan</button>'));
const result = context.renderPersonalChecklistResult({ date: '2026-11-30', before_participation: false, holiday: true, activities: [
  { name: '<Satu>', status: 'completed', scheduled: true, excluded_from_score: true },
  { name: 'Dua', status: 'not_completed', scheduled: true },
  { name: 'Tiga', status: 'not_recorded', scheduled: false, dispensation: true },
  { name: 'Empat', status: 'not_recorded', scheduled: true, dispensation: false },
] });
assert.ok(result.includes('&lt;Satu&gt;') && result.includes('Selesai') && result.includes('Tidak selesai'));
assert.ok(result.includes('Hari libur') && result.includes('Dispensasi tercatat') && result.includes('Tidak dihitung dalam nilai'));
assert.ok(context.renderPersonalChecklistResult({ date: '2026-11-30', before_participation: false, holiday: false, activities: [{ name: 'Normal', status: 'not_recorded', scheduled: true }] }).includes('Belum dicatat'));
assert.ok(!result.match(/<strong>Tiga<\/strong><span>Belum dicatat/));
const beforeStart = context.renderPersonalChecklistResult({ date: '2026-11-30', before_participation: true, activities: [{ name: 'Lima', status: 'not_recorded', scheduled: false }] });
assert.ok(!beforeStart.includes('Belum dicatat'));
const unscheduled = context.renderPersonalChecklistResult({ date: '2026-11-30', before_participation: false, activities: [{ name: 'Enam', status: 'not_recorded', scheduled: false }] });
assert.ok(!unscheduled.includes('Belum dicatat'));
assert.ok(context.renderPersonalChecklistResult({ date: '2026-11-30', before_participation: true, activities: [] }).includes('sebelum mulai partisipasi'));
Object.assign(context, { historyScope: 'personal', viewer: { id: 'owner' }, historyParticipantId: '', renderHistoryParticipantDetail: () => 'DETAIL', percentage: () => '0%' });
vm.runInNewContext(source.slice(source.indexOf('function renderHistoryDetail('), source.indexOf('\nasync function loadHistory(')), context);
const history = context.renderHistoryDetail({ period: { ...period, name: 'Test' }, participants: [{ user_id: 'owner' }], summary: {} });
assert.ok(!history.includes('Tidak ada anggota dalam cakupan tim'));
assert.ok(history.includes('Lihat checklist per tanggal'));
context.historyScope = 'team';
const teamHistory = context.renderHistoryDetail({ period: { ...period, name: 'Test' }, participants: [], summary: { participant_count: 0, tuntas_count: 0, belum_tuntas_count: 0, average_percentage: 0 } });
assert.ok(teamHistory.includes('Tidak ada anggota dalam cakupan tim'));
assert.ok(!teamHistory.includes('Lihat checklist per tanggal'));
const listeners = {};
const resultNode = { textContent: '', innerHTML: '', setAttribute() {}, removeAttribute() {} };
const dateInput = { value: '2026-11-29', checkValidity: () => true, focus() { this.focused = true; } };
const dialog = { open: false, isConnected: true, dataset: { historyChecklistPeriod: 'one' }, querySelector: (selector) => selector === '[data-history-checklist-date]' ? dateInput : resultNode, showModal() { this.open = true; }, close() { this.open = false; } };
const section = { querySelector: () => dialog };
const opener = { closest: () => section, focus() {} };
const target = (matches) => ({ closest: (selector) => matches[selector] ?? null });
const pending = [];
Object.assign(context, {
  document: { addEventListener: (type, handler) => { listeners[type] = handler; } },
  apiBase: '/api/lks',
  fetch: (url) => new Promise((resolve, reject) => pending.push({ url, resolve, reject })),
});
vm.runInNewContext(source.slice(source.indexOf("document.addEventListener('change', (event) => {\n  const date = event.target.closest('[data-history-checklist-date]');"), source.indexOf('\nfunction renderHistoryDetail(')), context);
const response = (date) => ({ ok: true, json: async () => ({ data: { date, activities: [] } }) });
(async () => {
  listeners.click({ target: target({ '[data-history-checklist-open]': opener }) });
  assert.equal(dialog.open, true);
  assert.equal(dateInput.focused, true);
  assert.ok(pending[0].url.endsWith('date=2026-11-29'));
  dateInput.value = '2026-11-30';
  listeners.change({ target: target({ '[data-history-checklist-date]': { closest: () => dialog } }) });
  assert.ok(pending[1].url.endsWith('date=2026-11-30'));
  pending[1].resolve(response('2026-11-30'));
  await new Promise((resolve) => setImmediate(resolve));
  pending[0].resolve(response('2026-11-29'));
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(resultNode.innerHTML.includes('2026-11-30') && !resultNode.innerHTML.includes('2026-11-29'));
  dateInput.value = '2026-12-01';
  listeners.change({ target: target({ '[data-history-checklist-date]': { closest: () => dialog } }) });
  pending[2].reject(new Error('Gagal memuat'));
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(resultNode.innerHTML.includes('Coba lagi'));
  listeners.click({ target: target({ '[data-history-checklist-retry]': { closest: () => dialog } }) });
  assert.ok(pending[3].url.endsWith('date=2026-12-01'));
  pending[3].resolve(response('2026-12-01'));
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(resultNode.innerHTML.includes('2026-12-01'));
  listeners.click({ target: target({ '[data-history-checklist-close]': { closest: () => dialog } }) });
  assert.equal(dialog.open, false);
  console.log('Personal checklist history: passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
