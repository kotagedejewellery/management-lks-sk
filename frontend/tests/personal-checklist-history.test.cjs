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
const resultNode = { textContent: '', innerHTML: '' };
const dateInput = { value: '2026-11-30', disabled: false, checkValidity: () => true };
const container = { isConnected: true, querySelector: (selector) => selector === '[data-history-checklist-date]' ? dateInput : resultNode };
const button = { disabled: false, dataset: { historyChecklistLoad: 'one' }, closest: () => container };
Object.assign(context, {
  document: { addEventListener: (type, handler) => { listeners[type] = handler; } },
  apiBase: '/api/lks',
  fetch: async (url) => {
    assert.equal(url, '/api/lks/periods/one/my-checklists?date=2026-11-30');
    return { ok: true, json: async () => ({ data: { date: '2026-11-30', activities: [] } }) };
  },
});
vm.runInNewContext(source.slice(source.indexOf("document.addEventListener('change', (event) => {\n  const date = event.target.closest('[data-history-checklist-date]');"), source.indexOf('\nfunction renderHistoryDetail(')), context);
(async () => {
  await listeners.click({ target: { closest: () => button } });
  assert.ok(resultNode.innerHTML.includes('2026-11-30'));
  assert.equal(dateInput.disabled, false);
  listeners.change({ target: { closest: () => ({ closest: () => container }) } });
  assert.ok(resultNode.textContent.includes('tanggal ini'));
  console.log('Personal checklist history: passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
