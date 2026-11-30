const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require('node:path').join(__dirname, '../app.js'), 'utf8');
const render = source.slice(source.indexOf('function renderLeaderIndividuals('), source.indexOf('\nfunction renderParticipantRankings('));
const context = {
  escapeHtml: (value) => String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]),
  percentage: (value) => `${Number(value)}%`,
};
vm.runInNewContext(render, context);
vm.runInNewContext(source.slice(source.indexOf('function participantStatus('), source.indexOf('\nfunction renderActivityProgress(')), context);

const leaders = Array.from({ length: 16 }, (_, index) => ({ participant_id: `id-${index}`, name: `Leader ${index}`, level: 'leader', team: 'Tim', final_percentage: 50, passing_threshold: 90, final_status: 'belum_tuntas' }));
const period = { id: 'period-1' };
const html = context.renderLeaderIndividuals([...leaders, { name: 'Staff', level: 'staff' }], period);
assert.equal((html.match(/role="listitem"/g) ?? []).length, 16);
assert.ok(!html.includes('>Staff<'));
assert.ok(html.includes('50%') && html.includes('Ambang 90%'));
assert.ok(context.renderLeaderIndividuals([], period).includes('Tidak ada peserta Leader'));
assert.ok(context.renderLeaderIndividuals([{ ...leaders[0], name: '<Leader>' }], period).includes('&lt;Leader&gt;'));
const zero = context.renderLeaderIndividuals([{ ...leaders[0], participant_id: 'leader-1', final_percentage: 0 }], { id: 'period-1' });
assert.ok(zero.includes('Belum mulai'));
assert.ok(zero.includes('data-recap-member="leader-1"'));
assert.ok(zero.includes('data-recap-period-id="period-1"'));
assert.ok(context.renderLeaderIndividuals([], { id: 'period-1' }).includes('disertakan dalam laporan'));
assert.ok(context.renderLeaderIndividuals([{ ...leaders[0], final_status: 'tuntas' }], period).includes('Tuntas'));
assert.ok(context.renderLeaderIndividuals([{ ...leaders[0], final_status: 'belum_tuntas' }], period).includes('Belum tuntas'));
assert.ok(context.renderLeaderIndividuals([leaders[0]], { id: 'closed-period' }).includes('data-recap-period-id="closed-period"'));
assert.ok(context.renderLeaderIndividuals([{ ...leaders[0], participant_id: '"<id>' }], period).includes('data-recap-member="&quot;&lt;id&gt;"'));
console.log('Leader report: passed');
