const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require('node:path').join(__dirname, '../app.js'), 'utf8').replace(/\r\n/g, '\n');
const render = source.slice(source.indexOf('function renderLeaderIndividuals('), source.indexOf('\nfunction renderParticipantRankings('));
const context = {
  escapeHtml: (value) => String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]),
  percentage: (value) => `${Number(value)}%`,
};
vm.runInNewContext(render, context);
vm.runInNewContext(source.slice(source.indexOf('function percentage('), source.indexOf('\nfunction initials(')), context);
vm.runInNewContext(source.slice(source.indexOf('function participantStatus('), source.indexOf('\nfunction renderActivityProgress(')), context);
vm.runInNewContext(source.slice(source.indexOf('function reportGroups('), source.indexOf('\nfunction renderReportBars(')), context);
const roundedGroup = context.reportGroups([
  { leader_user_id: 'team', leader: 'Tim', final_percentage: 90.04 },
  { leader_user_id: 'team', leader: 'Tim', final_percentage: 90.05 },
], 'leader')[0];
assert.equal(roundedGroup.averagePercentage, 90.05);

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
assert.ok(withTeam.includes('Individu 50%') && withTeam.includes('Tim 78,2%') && withTeam.includes('17 dari 23 tuntas') && withTeam.includes('Tim —'));
assert.ok(context.renderLeaderIndividuals([leaders[0]], period, [{ id: 'user-0', averagePercentage: 0, tuntasCount: 0, participantCount: 1 }]).includes('Tim 0%'));
const missingLeader = context.renderLeaderIndividuals([], period, [{ id: 'former', name: 'Leader Lama', averagePercentage: 75, tuntasCount: 2, participantCount: 3 }]);
assert.ok(missingLeader.includes('Leader Lama') && missingLeader.includes('2 dari 3 tuntas') && missingLeader.includes('Individu —'));
assert.ok(context.renderLeaderIndividuals([], period, [{ id: 'former', name: '<Leader Lama>', averagePercentage: 0, tuntasCount: 0, participantCount: 1 }]).includes('&lt;Leader Lama&gt;'));
const sortLeaders = [
  { ...leaders[0], name: 'Budi', final_percentage: 0 },
  { ...leaders[1], name: 'Citra', final_percentage: 90 },
  { ...leaders[2], name: 'Ani', final_percentage: 90 },
];
const sortGroups = [
  { id: 'user-0', averagePercentage: 100, tuntasCount: 1, participantCount: 1 },
  { id: 'user-2', averagePercentage: 0, tuntasCount: 0, participantCount: 1 },
  { id: 'former', name: 'Dedi', averagePercentage: 90, tuntasCount: 1, participantCount: 1 },
];
const namesInOrder = (html, names) => names.every((name, index) => html.includes(`>${name}<`) && (index === 0 || html.indexOf(`>${names[index - 1]}<`) < html.indexOf(`>${name}<`)));
assert.ok(namesInOrder(context.renderLeaderIndividuals(sortLeaders, period, sortGroups), ['Ani', 'Citra', 'Budi', 'Dedi']));
assert.ok(namesInOrder(context.renderLeaderIndividuals(sortLeaders, period, sortGroups, 'team'), ['Budi', 'Dedi', 'Ani', 'Citra']));
assert.ok(namesInOrder(context.renderLeaderIndividuals(sortLeaders, period, sortGroups, 'name'), ['Ani', 'Budi', 'Citra', 'Dedi']));
const roundedLeaders = [
  { ...leaders[0], name: 'Budi', final_percentage: 90.04 },
  { ...leaders[1], name: 'Ani', final_percentage: 90.01 },
];
assert.ok(namesInOrder(context.renderLeaderIndividuals(roundedLeaders, period), ['Ani', 'Budi']));
assert.ok(namesInOrder(context.renderLeaderIndividuals(roundedLeaders, period, [
  { id: 'user-0', averagePercentage: 90.04, tuntasCount: 1, participantCount: 1 },
  { id: 'user-1', averagePercentage: 90.01, tuntasCount: 1, participantCount: 1 },
], 'team'), ['Ani', 'Budi']));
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
const trendPeriods = [
  { period: { name: 'A', status: 'closed' }, groups: { leader_individual: [{ id: 'old', name: 'Dedi', average_percentage: 90 }] } },
  { period: { name: 'B', status: 'active' }, groups: { leader_individual: [
    { id: 'zero', name: 'Budi', average_percentage: 0 },
    { id: 'high', name: 'Citra', average_percentage: 90 },
    { id: 'tie', name: 'Ani', average_percentage: 90 },
  ] } },
];
const sortedTrend = context.renderAllGroupTrends('leader_individual', trendPeriods);
assert.ok(namesInOrder(sortedTrend, ['Ani', 'Citra', 'Budi', 'Dedi']));
assert.ok(sortedTrend.includes('Perubahan sementara'));
trendPeriods[1].period.status = 'closed';
assert.ok(context.renderAllGroupTrends('leader_individual', trendPeriods).includes('Perubahan terakhir'));
trendPeriods[0].period.status = 'active';
assert.ok(context.renderAllGroupTrends('leader_individual', trendPeriods).includes('Perubahan sementara'));
trendPeriods[0].groups.leader = [{ id: 'old', name: 'Dedi', average_percentage: 90, participant_count: 1 }];
trendPeriods[1].groups.leader = [
  { id: 'zero', name: 'Budi', average_percentage: 0, participant_count: 1 },
  { id: 'high', name: 'Citra', average_percentage: 90, participant_count: 1 },
  { id: 'tie', name: 'Ani', average_percentage: 90, participant_count: 1 },
];
assert.ok(namesInOrder(context.renderAllGroupTrends('leader', trendPeriods), ['Ani', 'Citra', 'Budi', 'Dedi']));
trendPeriods[1].groups.leader = [
  { id: 'b', name: 'Budi', average_percentage: 90.04, participant_count: 1 },
  { id: 'a', name: 'Ani', average_percentage: 90.01, participant_count: 1 },
];
assert.ok(namesInOrder(context.renderAllGroupTrends('leader', trendPeriods), ['Ani', 'Budi', 'Dedi']));
trendPeriods[1].groups.leader_individual = trendPeriods[1].groups.leader;
assert.ok(namesInOrder(context.renderAllGroupTrends('leader_individual', trendPeriods), ['Ani', 'Budi', 'Dedi']));
trendPeriods[1].groups.gender = [{ id: 'akhwat', name: 'Akhwat', average_percentage: 100 }, { id: 'ikhwan', name: 'Ikhwan', average_percentage: 0 }];
const genderTrend = context.renderAllGroupTrends('gender', trendPeriods);
assert.ok(namesInOrder(genderTrend, ['Ikhwan', 'Akhwat']));
assert.ok(genderTrend.includes('Perubahan terakhir'));
assert.ok(context.renderAllGroupTrends('leader_individual', [{ period: { name: 'A' }, groups: {} }, { period: { name: 'B' }, groups: {} }]).includes('Periode sebelumnya'));
assert.ok(context.renderAllGroupTrends('leader_individual', [{ period: { name: 'A' }, groups: {} }]).includes('Periode sebelumnya'));
let changeHandler;
let recapSearch = 'Fine';
let recapStatus = 'tuntas';
const grid = { outerHTML: '' };
const sortContext = {
  document: {
    addEventListener: (_, callback) => { changeHandler = callback; },
    querySelector: (selector) => selector === '.leader-report-grid' ? grid : null,
  },
  recapData: { participants: sortLeaders, period },
  reportGroups: () => sortGroups,
  renderLeaderIndividuals: context.renderLeaderIndividuals,
  renderRecapViews: () => { recapSearch = ''; recapStatus = 'all'; },
};
vm.runInNewContext(source.slice(source.indexOf("document.addEventListener('change', (event) => {\n  const sort = event.target.closest('[data-leader-report-sort]');"), source.indexOf("document.addEventListener('change', (event) => {\n  const filter = event.target.closest('[data-people-filter]');")), sortContext);
changeHandler({ target: { closest: () => ({ value: 'team' }) } });
assert.equal(recapSearch, 'Fine');
assert.equal(recapStatus, 'tuntas');
assert.ok(namesInOrder(grid.outerHTML, ['Budi', 'Dedi', 'Ani', 'Citra']));
console.log('Leader report: passed');
