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

const leaders = Array.from({ length: 16 }, (_, index) => ({ participant_id: `id-${index}`, user_id: `user-${index}`, name: `Leader ${index}`, level: 'leader', team: 'Tim', final_percentage: 50, passing_threshold: 90, final_status: 'belum_tuntas' }));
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
const withTeam = context.renderLeaderIndividuals([leaders[0], leaders[1]], period, [{ id: 'user-0', averagePercentage: 78.2, tuntasCount: 17, participantCount: 23 }]);
assert.ok(withTeam.includes('Individu 50%') && withTeam.includes('Tim 78.2%') && withTeam.includes('17 dari 23 tuntas') && withTeam.includes('Tim —'));
assert.ok(context.renderLeaderIndividuals([leaders[0]], period, [{ id: 'user-0', averagePercentage: 0, tuntasCount: 0, participantCount: 1 }]).includes('Tim 0%'));
const missingLeader = context.renderLeaderIndividuals([], period, [{ id: 'former', name: 'Leader Lama', averagePercentage: 75, tuntasCount: 2, participantCount: 3 }]);
assert.ok(missingLeader.includes('Leader Lama') && missingLeader.includes('2 dari 3 tuntas') && missingLeader.includes('Individu —'));
assert.ok(context.renderLeaderIndividuals([], period, [{ id: 'former', name: '<Leader Lama>', averagePercentage: 0, tuntasCount: 0, participantCount: 1 }]).includes('&lt;Leader Lama&gt;'));
context.departmentTrendError = '';
context.renderTrendWindowNavigation = () => '<nav>Periode sebelumnya</nav>';
vm.runInNewContext(source.slice(source.indexOf('function renderTrendChange('), source.indexOf('\nfunction renderAllDepartmentTrends(')), context);
vm.runInNewContext(source.slice(source.indexOf('function renderAllGroupTrends('), source.indexOf('\nfunction renderReportTrend(')), context);
const trend = context.renderAllGroupTrends('leader_individual', [
  { period: { name: 'Oktober' }, groups: { leader_individual: [{ id: 'user-0', name: 'Leader 0', average_percentage: 0, participant_count: 1 }] } },
  { period: { name: 'November' }, groups: { leader_individual: [{ id: 'user-1', name: 'Leader 1', average_percentage: 80, participant_count: 1 }] } },
]);
assert.ok(trend.includes('Leader 0') && trend.includes('Leader 1') && trend.includes('0%') && trend.includes('—'));
assert.ok(trend.includes('data-leader-trend-view="leader"'));
assert.ok(context.renderAllGroupTrends('leader_individual', [{ period: { name: 'A' }, groups: {} }, { period: { name: 'B' }, groups: {} }]).includes('Periode sebelumnya'));
assert.ok(context.renderAllGroupTrends('leader_individual', [{ period: { name: 'A' }, groups: {} }]).includes('Periode sebelumnya'));
console.log('Leader report: passed');
