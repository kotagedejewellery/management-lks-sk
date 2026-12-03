const viewLabels = { dashboard: ['Ruang pribadi', 'Dashboard'], lks: ['Catatan pribadi', 'Aktivitas Ibadah Saya'], recap: ['Pemantauan', 'Rekap'], department: ['Laporan organisasi', 'Departemen'], history: ['Riwayat LKS', 'Riwayat'], account: ['Akun', 'Akun Saya'], settings: ['Administrasi', 'Pengaturan'], organization: ['Pengaturan', 'Struktur Organisasi'], people: ['Pengaturan', 'Data Santri Karya'], periods: ['Pengaturan', 'Periode LKS'], 'period-detail': ['Pengaturan', 'Kelola Periode'], activities: ['Pengaturan', 'Aktivitas & Aturan'], calendar: ['Pengaturan', 'Kalender Kerja'], documents: ['Pengaturan', 'Dokumen & Tanda Tangan'] };
const navButtons = document.querySelectorAll('[data-view]');
const viewPanels = document.querySelectorAll('[data-view-panel]');
const pageTitle = document.querySelector('#page-title');
const breadcrumb = document.querySelector('#breadcrumb');
const toast = document.querySelector('#toast');
const pageProgress = document.querySelector('#page-progress');
const confirmDialog = document.querySelector('#confirm-dialog');
const adminFormDialog = document.querySelector('#admin-form-dialog');
const adminFormDialogContent = document.querySelector('[data-admin-form-dialog-content]');
const pdfPreviewDialog = document.querySelector('#pdf-preview-dialog');
const pdfPreviewDialogContent = document.querySelector('[data-pdf-preview-dialog-content]');
const quickChecks = document.querySelector('#quick-checks');
const fullChecklist = document.querySelector('#full-checklist');
const logoutButton = document.querySelector('#logout-button');
const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content;
const apiBase = '/api/lks';
pageProgress.hidden = false;
let participantId = null;
let viewer = null;
let organizationData = null;
let configurationData = null;
let documentSignatoriesData = null;
let recapData = null;
let historyData = null;
let historyRecapData = null;
let historyScope = 'personal';
let historyYear = '';
let historyYears = [];
let historyParticipantId = '';
let historyDetailLoading = false;
let historyDetailError = '';
let historyDetailRequest = 0;
let historyDetailPeriodId = '';
let recapPeriods = [];
let departmentTrendData = [];
let departmentTrendDepartmentOptions = [];
let departmentTrendError = '';
let departmentTrendMeta = null;
let departmentTrendRequest = 0;
let roleTrendData = [];
let roleTrendError = '';
let selectedReportDimension = 'department';
let selectedTrendGroupId = '';
let leaderTrendView = 'leader_individual';
let leaderReportSort = 'individual';
let reportPdfState = { periodId: '', type: 'all', department: '' };
let leaderCaptureMode = false;
let recapDepartmentFilter = '';
let recapTeamFilter = '';
let recapCategoryFilter = '';
let adminDashboardCategoryFilter = 'all';
let adminAnnualHistory = null;
let adminAnnualYear = '';
let adminAnnualYears = [];
let adminAnnualRange = { from: '', to: '' };
let adminAnnualDefaultRange = { from: '', to: '' };
let adminAnnualMatrix = null;
let adminAnnualMatrixTab = 'ikhwan';
let adminAnnualMatrixSearch = '';
let adminAnnualError = '';
let adminAnnualRequest = 0;
let recapMemberFocus = '';
let recapScope = 'team';
let selectedChecklistDate = todayIso();
let activePeriodActivities = [];
let activePeriod = null;
let activeParticipant = null;
let bulkChecklistState = null;
const checklistSaveErrors = new Map();
const checklistSaveLocks = new Set();
let correctionParticipantId = null;
let accountData = null;
let selectedPeriodId = null;
let dashboardRequest = 0;
let dashboardAbortController = null;
let recapRequest = 0;
let recapAbortController = null;
let pdfPreviewObjectUrl = '';
let pdfPreviewFilename = '';

function canOpenView(name, roles) {
  if (!hasConfiguredRole(roles)) return ['dashboard', 'account'].includes(name);
  return canView(name, roles);
}

function storedPeriodKey() {
  return viewer?.id ? `lks.selected-period.${viewer.id}` : null;
}

function viewFromLocation() {
  try {
    const name = decodeURIComponent(window.location.hash.slice(1));
    return viewLabels[name] ? name : 'dashboard';
  } catch {
    return 'dashboard';
  }
}

function updateViewLocation(name, { replace = false } = {}) {
  const url = new URL(window.location.href);
  url.hash = name === 'dashboard' ? '' : name;
  if (url.href === window.location.href) return;
  window.history[replace ? 'replaceState' : 'pushState']({}, '', url);
}

function restorePeriodSelection(name) {
  if (name !== 'period-detail') return;
  try { selectedPeriodId = sessionStorage.getItem(storedPeriodKey()); } catch { selectedPeriodId = null; }
}

function openView(name, { scroll = true, load = true, syncLocation = true } = {}) {
  if (!viewLabels[name] || (viewer && !canOpenView(name, viewer.roles ?? []))) name = 'dashboard';
  viewPanels.forEach((panel) => panel.classList.toggle('is-active', panel.dataset.viewPanel === name));
  navButtons.forEach((button) => button.classList.toggle('is-active', button.dataset.view === name));
  const [trail, title] = viewLabels[name];
  pageTitle.textContent = title;
  breadcrumb.textContent = trail;
  if (syncLocation) updateViewLocation(name);
  if (name === 'period-detail' && selectedPeriodId) {
    try { sessionStorage.setItem(storedPeriodKey(), selectedPeriodId); } catch { /* Browser storage is optional. */ }
  }
  if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  if (!load) return;
  if (['settings', 'organization', 'people', 'periods', 'period-detail', 'activities', 'calendar', 'documents'].includes(name)) loadAdminView(name);
  if (['recap', 'department'].includes(name)) loadRecap();
  if (['dashboard', 'lks'].includes(name)) loadDashboard({ showProgress: true, reloadRecap: false });
  if (name === 'history') loadHistory({ showProgress: true });
  if (name === 'account') loadAccount({ showProgress: true });
}

function openLocationView() {
  if (!viewer) return;
  const name = viewFromLocation();
  if (!canOpenView(name, viewer.roles ?? [])) {
    updateViewLocation('dashboard', { replace: true });
    return openView('dashboard', { scroll: false, syncLocation: false });
  }
  if (document.querySelector(`[data-view-panel="${name}"]`)?.classList.contains('is-active')) return;
  restorePeriodSelection(name);
  openView(name, { scroll: false, syncLocation: false });
}

window.addEventListener('popstate', openLocationView);
window.addEventListener('hashchange', openLocationView);

function finishInitialBoot({ hideProgress = true } = {}) {
  if (!document.body.classList.contains('is-booting')) return;
  document.body.classList.remove('is-booting');
  if (hideProgress) hidePageProgress();
}

navButtons.forEach((button) => button.addEventListener('click', () => openView(button.dataset.view)));
function pdfFilename(response) {
  return response.headers.get('content-disposition')?.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/)?.[1]?.replace(/['"]/g, '') || 'LKS.pdf';
}

function clearPdfPreview() {
  if (pdfPreviewObjectUrl) URL.revokeObjectURL(pdfPreviewObjectUrl);
  pdfPreviewObjectUrl = '';
  pdfPreviewFilename = '';
  pdfPreviewDialogContent.innerHTML = '';
}

function closePdfPreview() {
  if (pdfPreviewDialog.open) pdfPreviewDialog.close();
}

function downloadPdfPreview() {
  if (!pdfPreviewObjectUrl) return;
  const download = document.createElement('a');
  download.href = pdfPreviewObjectUrl;
  download.download = pdfPreviewFilename || 'LKS.pdf';
  download.hidden = true;
  document.body.append(download);
  download.click();
  download.remove();
  showToast('PDF berhasil diunduh');
}

function openPdfPreview(blob, filename, mobilePreviewWindow = null) {
  if (window.matchMedia('(max-width: 760px)').matches) {
    const objectUrl = URL.createObjectURL(blob);
    if (mobilePreviewWindow && !mobilePreviewWindow.closed) {
      mobilePreviewWindow.location.replace(objectUrl);
    } else {
      window.location.assign(objectUrl);
    }
    return;
  }

  clearPdfPreview();
  pdfPreviewObjectUrl = URL.createObjectURL(blob);
  pdfPreviewFilename = filename;
  pdfPreviewDialogContent.innerHTML = `<section class="pdf-preview"><div class="admin-modal-heading"><div><h2 id="pdf-preview-dialog-title">Preview PDF</h2><p>${escapeHtml(filename)}</p></div><button class="text-button" type="button" data-close-pdf-preview>Tutup</button></div><div class="pdf-preview-frame"><iframe src="${pdfPreviewObjectUrl}" title="Preview ${escapeHtml(filename)}"></iframe></div><p class="pdf-preview-note">Jika preview tidak tampil pada browser ini, Anda tetap dapat mengunduh PDF.</p><div class="admin-modal-actions"><button class="text-button" type="button" data-close-pdf-preview>Batal</button><button class="primary-button" type="button" data-download-pdf-preview>Unduh PDF</button></div></section>`;
  pdfPreviewDialog.showModal();
  pdfPreviewDialog.querySelector('[data-close-pdf-preview]')?.focus();
}

async function previewPdf(link) {
  if (link.dataset.exporting === 'true') return;
  const mobilePreviewWindow = window.matchMedia('(max-width: 760px)').matches ? window.open('about:blank', '_blank') : null;
  if (mobilePreviewWindow) {
    mobilePreviewWindow.opener = null;
    mobilePreviewWindow.document.title = 'Menyiapkan preview PDF';
    mobilePreviewWindow.document.body.textContent = 'Menyiapkan preview PDF…';
  }
  link.dataset.exporting = 'true';
  link.dataset.exportMarkup = link.innerHTML;
  link.textContent = 'Menyiapkan preview…';
  link.setAttribute('aria-busy', 'true');
  link.setAttribute('aria-disabled', 'true');
  try {
    const response = await fetch(link.href, { headers: { Accept: 'application/pdf' }, credentials: 'same-origin' });
    if (!response.ok) throw new Error(await apiError(response));
    if (!response.headers.get('content-type')?.includes('application/pdf')) {
      throw new Error(response.redirected
        ? 'Sesi Anda telah berakhir. Silakan masuk kembali untuk membuka PDF.'
        : 'PDF belum dapat dibuat. Coba lagi beberapa saat lagi.');
    }
    const blob = await response.blob();
    openPdfPreview(blob, pdfFilename(response), mobilePreviewWindow);
  } catch (error) {
    mobilePreviewWindow?.close();
    showToast(error.message || 'PDF belum dapat dibuat. Coba lagi beberapa saat lagi.', 'error');
  } finally {
    link.dataset.exporting = 'false';
    link.innerHTML = link.dataset.exportMarkup;
    link.removeAttribute('aria-busy');
    link.removeAttribute('aria-disabled');
  }
}

pdfPreviewDialog.addEventListener('close', clearPdfPreview);

async function previewSpreadsheet(link) {
  if (link.dataset.exporting === 'true') return;
  link.dataset.exporting = 'true';
  link.setAttribute('aria-busy', 'true');
  const originalText = link.textContent;
  link.textContent = 'Menyiapkan preview…';
  try {
    const response = await fetch(link.href, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!response.ok) throw new Error(await apiError(response));
    if (!response.headers.get('content-type')?.includes('application/json')) {
      throw new Error(response.redirected ? 'Sesi Anda telah berakhir. Silakan masuk kembali.' : 'Preview Excel belum dapat dibuat. Coba lagi.');
    }
    const { data } = await response.json();
    const bytes = Uint8Array.from(atob(data.xlsx), (character) => character.charCodeAt(0));
    clearPdfPreview();
    pdfPreviewObjectUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    pdfPreviewFilename = data.filename;
    const rows = data.rows.map((row) => `<tr>${row.map((cell) => row[0] === 'Nama' ? `<th scope="col">${escapeHtml(cell ?? '—')}</th>` : `<td>${escapeHtml(cell ?? '—')}</td>`).join('')}</tr>`).join('');
    pdfPreviewDialogContent.innerHTML = `<section class="pdf-preview"><div class="admin-modal-heading"><div><h2 id="pdf-preview-dialog-title">Preview Excel Rekap</h2><p>${escapeHtml(data.filename)}</p></div><button class="text-button" type="button" data-close-pdf-preview>Tutup</button></div><div class="spreadsheet-preview-frame" role="region" tabindex="0" aria-label="Tabel preview Excel"><table><tbody>${rows}</tbody></table></div><div class="admin-modal-actions"><button class="text-button" type="button" data-close-pdf-preview>Batal</button><button class="primary-button" type="button" data-download-spreadsheet-preview>Unduh Excel</button></div></section>`;
    pdfPreviewDialog.showModal();
    pdfPreviewDialog.querySelector('[data-close-pdf-preview]')?.focus();
  } catch (error) {
    showToast(error.message || 'Excel belum dapat dibuat. Coba lagi.', 'error');
  } finally {
    link.dataset.exporting = 'false';
    link.textContent = originalText;
    link.removeAttribute('aria-busy');
  }
}

document.addEventListener('click', (event) => {
  const action = event.target.closest('[data-go]');
  if (action) {
    recapMemberFocus = action.dataset.go === 'recap' ? (action.dataset.recapMember ?? recapMemberFocus) : '';
    if (action.dataset.go === 'recap' && action.dataset.recapMember) {
      recapDepartmentFilter = '';
      recapTeamFilter = '';
      recapCategoryFilter = '';
    }
    if (action.dataset.go === 'recap' && action.dataset.recapPeriodId) {
      openView('recap', { load: false });
      loadRecap(action.dataset.recapPeriodId);
      return;
    }
    openView(action.dataset.go);
  }
});

function showPageProgress(message = 'Memuat halaman…') {
  pageProgress.querySelector('span:last-child').textContent = message;
  pageProgress.hidden = false;
}

function hidePageProgress() {
  pageProgress.hidden = true;
}

let toastTimer;
function showToast(message, type = 'success', duration = type === 'error' ? 6000 : 2600) {
  toast.querySelector('span').textContent = message;
  toast.dataset.type = type;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  if (duration > 0) toastTimer = setTimeout(() => toast.classList.remove('is-visible'), duration);
}

document.querySelector('[data-dismiss-toast]')?.addEventListener('click', () => {
  clearTimeout(toastTimer);
  toast.classList.remove('is-visible');
});

function setButtonBusy(button, isBusy, label = '') {
  if (!button) return;
  if (isBusy) {
    if (!button.dataset.originalContent) button.dataset.originalContent = button.innerHTML;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.classList.add('is-busy');
    if (label) button.innerHTML = `<span class="button-spinner" aria-hidden="true"></span>${escapeHtml(label)}`;
    return;
  }
  if (button.dataset.originalContent) {
    button.innerHTML = button.dataset.originalContent;
    delete button.dataset.originalContent;
  }
  button.disabled = false;
  button.removeAttribute('aria-busy');
  button.classList.remove('is-busy');
}

function setFormBusy(form, isBusy, label) {
  const submitButton = form.querySelector('button[type="submit"]');
  [...form.elements].filter((control) => control !== submitButton).forEach((control) => {
    if (isBusy) {
      control.dataset.wasDisabled = String(control.disabled);
      control.disabled = true;
      return;
    }
    control.disabled = control.dataset.wasDisabled === 'true';
    delete control.dataset.wasDisabled;
  });
  setButtonBusy(submitButton, isBusy, label);
}

function setFormError(form, message = '', fieldErrors = {}) {
  form.querySelectorAll('.field-feedback').forEach((feedback) => feedback.remove());
  form.querySelectorAll('[aria-invalid="true"]').forEach((field) => {
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
  });
  let feedback = form.querySelector('.form-feedback');
  if (!message && !Object.keys(fieldErrors).length) {
    feedback?.remove();
    return;
  }
  if (!feedback) {
    feedback = document.createElement('p');
    feedback.className = 'form-feedback';
    feedback.setAttribute('role', 'alert');
    const fields = form.querySelector('.admin-modal-fields');
    if (fields) fields.before(feedback);
    else form.prepend(feedback);
  }
  feedback.textContent = message;

  const firstInvalid = Object.entries(fieldErrors).reduce((first, [name, errors]) => {
    const field = form.elements.namedItem(name);
    if (!(field instanceof HTMLElement)) return first;
    const messageId = `${field.id || name}-error`;
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', messageId);
    const fieldFeedback = document.createElement('p');
    fieldFeedback.className = 'field-feedback';
    fieldFeedback.id = messageId;
    fieldFeedback.setAttribute('role', 'alert');
    fieldFeedback.textContent = Array.isArray(errors) ? errors[0] : errors;
    (field.closest('label') ?? field.parentElement)?.append(fieldFeedback);
    return first ?? field;
  }, null);
  firstInvalid?.focus();
}

function confirmAction({ title, message, confirmLabel, tone = 'default' }) {
  confirmDialog.querySelector('[data-confirm-title]').textContent = title;
  confirmDialog.querySelector('[data-confirm-message]').textContent = message;
  const confirmButton = confirmDialog.querySelector('[value="confirm"]');
  confirmButton.textContent = confirmLabel;
  confirmDialog.dataset.tone = tone;
  confirmDialog.returnValue = '';
  return new Promise((resolve) => {
    confirmDialog.addEventListener('close', () => {
      resolve(confirmDialog.returnValue === 'confirm');
    }, { once: true });
    confirmDialog.showModal();
  });
}

function setSaving(isSaving, message = isSaving ? 'Menyimpan…' : 'Tersimpan', type = '') {
  document.querySelectorAll('.save-state').forEach((state) => {
    state.classList.toggle('is-saving', isSaving);
    state.classList.toggle('is-error', type === 'error');
    const label = state.querySelector('.save-state-message');
    if (label) label.textContent = message;
  });
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(date, withYear = false) {
  const dateValue = String(date ?? '').slice(0, 10);
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' } : {}),
  }).format(new Date(`${dateValue}T00:00:00`));
}

function formatDateTime(date) {
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date));
}

function dateInputValue(date) {
  return String(date ?? '').slice(0, 10);
}

function localDateValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
}

function checkIcon() {
  return '<svg><use href="#icon-check"/></svg>';
}

function recordingUnavailableLabel(activity = null) {
  if (activity?.is_dispensation_today === true) return 'Dispensasi tercatat';
  if (activity?.recording_reason) return 'Tidak dapat diubah';
  return activePeriod?.recording_enabled ? 'Pencatatan telah berakhir' : 'Pencatatan dijeda oleh Admin';
}

function recordingUnavailableReason(activity = null) {
  if (activity?.recording_reason) return activity.recording_reason;
  if (activity?.is_dispensation_today === true) return 'Tidak dapat diubah karena aktivitas ini dibebaskan oleh dispensasi yang tercatat.';
  return activePeriod?.recording_enabled
    ? 'Tidak dapat diubah karena periode pencatatan telah berakhir.'
    : 'Tidak dapat diubah karena pencatatan LKS sedang dijeda oleh Admin.';
}

function renderQuickCheck(activity) {
  const complete = activity.is_completed ?? activity.is_completed_today;
  const saveError = checklistSaveErrors.get(checklistSaveErrorKey(activity.id));
  const isSaving = checklistSaveLocks.has(checklistSaveErrorKey(activity.id));
  const canRecord = activePeriod?.recording_available === true && !activity.recording_reason && activity.is_dispensation_today !== true;
  const unavailableReason = !canRecord ? recordingUnavailableReason(activity) : '';
  return `<button class="quick-check${complete ? ' is-done' : ''}${activity.is_dispensation_today ? ' is-dispensed' : ''}${isSaving ? ' is-busy' : ''}" data-activity-id="${escapeHtml(activity.id)}" data-unavailable-reason="${escapeHtml(unavailableReason)}" aria-pressed="${complete}"${isSaving ? ' aria-busy="true"' : ''}${canRecord && !isSaving ? '' : ' disabled'}>
    <span class="check-mark">${checkIcon()}</span><span><strong>${escapeHtml(activity.name)}</strong><small class="${saveError ? 'checklist-explanation checklist-save-error' : unavailableReason ? 'checklist-explanation checklist-blocked-reason' : ''}">${escapeHtml(isSaving ? 'Menyimpan…' : saveError || unavailableReason || (complete ? 'Sudah dicatat' : 'Belum dicatat'))}</small></span>
  </button>`;
}

function renderFullCheck(activity) {
  const complete = activity.is_completed ?? activity.is_completed_today;
  const optionalNote = activity.is_optional_today ? ` · Opsional${activity.holiday_name ? ` (${escapeHtml(activity.holiday_name)})` : ''}` : '';
  const saveError = checklistSaveErrors.get(checklistSaveErrorKey(activity.id));
  const isSaving = checklistSaveLocks.has(checklistSaveErrorKey(activity.id));
  const canRecord = activePeriod?.recording_available === true && !activity.recording_reason && activity.is_dispensation_today !== true;
  const unavailableReason = !canRecord ? recordingUnavailableReason(activity) : '';
  const explanation = saveError || unavailableReason;
  return `<div class="checklist-item${complete ? ' is-done' : ''}${saveError ? ' has-save-error' : ''}">
    <button class="square-check${isSaving ? ' is-busy' : ''}" data-activity-id="${escapeHtml(activity.id)}" data-unavailable-reason="${escapeHtml(unavailableReason)}" aria-label="${complete ? 'Batalkan catatan' : 'Catat'} ${escapeHtml(activity.name)}" aria-pressed="${complete}"${isSaving ? ' aria-busy="true"' : ''}${canRecord && !isSaving ? '' : ' disabled'}>${checkIcon()}</button>
    <div><strong>${escapeHtml(activity.name)}</strong><small>${escapeHtml(activityRuleLabel(activity))}${optionalNote}</small><small class="checklist-explanation${saveError ? ' checklist-save-error' : unavailableReason ? ' checklist-blocked-reason' : ''}" data-checklist-explanation${explanation ? '' : ' hidden'}>${escapeHtml(explanation)}</small>${canRecord ? `<button class="text-button bulk-checklist-trigger" type="button" data-open-bulk-checklist="${escapeHtml(activity.id)}"><svg aria-hidden="true"><use href="#icon-calendar"/></svg>Catat beberapa tanggal</button>` : ''}</div>
    <span class="item-note${saveError ? ' checklist-save-error' : ''}" role="status">${escapeHtml(isSaving ? 'Menyimpan…' : saveError ? 'Tidak dapat disimpan' : unavailableReason ? recordingUnavailableLabel(activity) : complete ? 'Dicatat' : 'Belum dicatat')}</span>
  </div>`;
}

function bulkChecklistMonths(activity) {
  if (!activePeriod || !activeParticipant) return [];
  const start = new Date(`${dateInputValue(activeParticipant.participation_start_date)}T00:00:00`);
  const end = new Date(`${[todayIso(), dateInputValue(activePeriod.end_date)].sort()[0]}T00:00:00`);
  if (start > end) return [];
  const allowedWeekdays = new Set(weekdayValues(activity.allowed_weekdays));
  const holidays = new Map((activePeriod.holidays ?? []).map((holiday) => [dateInputValue(holiday.date), holiday.name]));
  const recordedDates = new Set(activity.recorded_dates ?? []);
  const dispensedDates = new Set();
  if (activity.menstruation_exempt) {
    (activeParticipant.menstruation_dispensations ?? []).forEach((entry) => {
      for (const date = new Date(`${entry.start_date}T00:00:00`); date <= new Date(`${entry.end_date}T00:00:00`); date.setDate(date.getDate() + 1)) {
        dispensedDates.add(localDateValue(date));
      }
    });
  }
  const recordedByWeek = new Map();
  const months = new Map();

  for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
    const value = localDateValue(date);
    const weekStart = new Date(date);
    weekStart.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    const weekKey = localDateValue(weekStart);
    if (recordedDates.has(value) && !holidays.has(value) && !dispensedDates.has(value)) recordedByWeek.set(weekKey, (recordedByWeek.get(weekKey) ?? 0) + 1);
  }

  for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
    const weekday = ((date.getDay() + 6) % 7) + 1;
    const value = localDateValue(date);
    const monthKey = value.slice(0, 7);
    if (!months.has(monthKey)) {
      months.set(monthKey, {
        key: monthKey,
        label: new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(date),
        days: [],
      });
    }
    const weekStart = new Date(date);
    weekStart.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    const weekKey = localDateValue(weekStart);
    months.get(monthKey).days.push({
      value,
      day: date.getDate(),
      selectable: (allowedWeekdays.size === 0 || allowedWeekdays.has(weekday)) && !dispensedDates.has(value),
      recorded: recordedDates.has(value),
      holidayName: holidays.get(value) ?? null,
      dispensed: dispensedDates.has(value),
      weekKey,
      recordedInWeek: recordedByWeek.get(weekKey) ?? 0,
    });
  }

  return [...months.values()];
}

function selectedBulkDates() {
  return bulkChecklistState ? [...bulkChecklistState.selectedDates] : [];
}

function syncBulkChecklistSelections(form) {
  if (!bulkChecklistState) return;
  form.querySelectorAll('[data-bulk-checklist-date]').forEach((input) => {
    if (input.checked) bulkChecklistState.selectedDates.add(input.value);
    else bulkChecklistState.selectedDates.delete(input.value);
  });
}

function updateBulkChecklistSelection(form) {
  syncBulkChecklistSelections(form);
  const inputs = [...form.querySelectorAll('[data-bulk-checklist-date]')];
  const selectedByWeek = new Map();
  selectedBulkDates().forEach((date) => {
    const day = bulkChecklistState?.daysByValue.get(date);
    const weekKey = day?.weekKey;
    if (!weekKey || day.holidayName) return;
    selectedByWeek.set(weekKey, (selectedByWeek.get(weekKey) ?? 0) + 1);
  });
  const weeklyLimit = Number(form.dataset.maxPerWeek) || 0;
  const selectionLimitReached = selectedBulkDates().length >= 366;
  inputs.forEach((input) => {
    const reachedLimit = weeklyLimit > 0 && Number(input.dataset.recordedInWeek) + (selectedByWeek.get(input.dataset.weekKey) ?? 0) >= weeklyLimit;
    input.disabled = !input.checked && (reachedLimit || selectionLimitReached);
    input.closest('.bulk-calendar-day')?.classList.toggle('is-unavailable', input.disabled);
  });
  const selected = selectedBulkDates().length;
  const summary = form.querySelector('[data-bulk-selection-summary]');
  const submit = form.querySelector('[data-bulk-submit]');
  if (summary) summary.textContent = selected
    ? selected === 366 ? '366 tanggal dipilih. Ini batas maksimal dalam satu kali pencatatan.' : `${selected} tanggal dipilih.`
    : 'Pilih tanggal yang masih tersedia pada kalender. Tanggal dispensasi tidak dapat dicatat.';
  if (submit) {
    submit.disabled = selected === 0;
    submit.textContent = selected ? `Catat ${selected} tanggal` : 'Catat tanggal terpilih';
  }
}

function renderBulkChecklistCalendar(months) {
  const weekdays = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  return months.map((month) => {
    const firstDay = new Date(`${month.key}-01T00:00:00`);
    const leadingDays = (firstDay.getDay() + 6) % 7;
    const days = new Map(month.days.map((day) => [day.value, day]));
    const lastDay = new Date(firstDay.getFullYear(), firstDay.getMonth() + 1, 0).getDate();
    const cells = Array.from({ length: leadingDays + lastDay }, (_, index) => {
      const day = days.get(`${month.key}-${String(index - leadingDays + 1).padStart(2, '0')}`);
      if (!day) return '<span class="bulk-calendar-blank" aria-hidden="true"></span>';
      if (day.dispensed) return `<span class="bulk-calendar-day is-unavailable" title="${escapeHtml(`${formatDate(day.value, true)} berstatus dispensasi`)}"><span>${day.day}</span></span>`;
      if (day.recorded) return `<span class="bulk-calendar-day is-recorded" title="${escapeHtml(formatDate(day.value, true))} sudah dicatat"><span>${day.day}</span><svg aria-hidden="true"><use href="#icon-check"/></svg></span>`;
      if (!day.selectable) return `<span class="bulk-calendar-day is-unavailable" title="${escapeHtml(`${formatDate(day.value, true)} ${day.dispensed ? 'berstatus dispensasi' : 'tidak dijadwalkan'}`)}"><span>${day.day}</span></span>`;
      const invalidMessage = bulkChecklistState?.invalidDates.get(day.value);
      const title = invalidMessage ?? (day.holidayName ? `${formatDate(day.value, true)} · ${day.holidayName} (opsional)` : formatDate(day.value, true));
      return `<label class="bulk-calendar-day${day.holidayName ? ' is-holiday' : ''}${invalidMessage ? ' is-invalid' : ''}" title="${escapeHtml(title)}"><input type="checkbox" value="${escapeHtml(day.value)}" data-bulk-checklist-date data-week-key="${escapeHtml(day.weekKey)}" data-recorded-in-week="${day.recordedInWeek}"${bulkChecklistState?.selectedDates.has(day.value) ? ' checked' : ''} aria-label="${escapeHtml(`Catat ${formatDate(day.value, true)}${invalidMessage ? `, tidak dapat dicatat: ${invalidMessage}` : day.holidayName ? `, hari libur ${day.holidayName}` : ''}`)}"><span>${day.day}</span>${invalidMessage ? '<b aria-hidden="true">!</b>' : ''}</label>`;
    }).join('');
    return `<section class="bulk-calendar-month" aria-label="${escapeHtml(month.label)}"><h3>${escapeHtml(month.label)}</h3><div class="bulk-calendar-weekdays" aria-hidden="true">${weekdays.map((weekday) => `<span>${weekday}</span>`).join('')}</div><div class="bulk-calendar-grid">${cells}</div></section>`;
  }).join('');
}

function setAllBulkChecklistDates(form, checked) {
  updateBulkChecklistSelection(form);
  form.querySelectorAll('[data-bulk-checklist-date]').forEach((input) => {
    if (!input.disabled) input.checked = checked;
    updateBulkChecklistSelection(form);
  });
}

function showBulkChecklistMonth(form, monthKey) {
  updateBulkChecklistSelection(form);
  const month = bulkChecklistState?.months.find((item) => item.key === monthKey);
  if (!month) return;
  bulkChecklistState.monthKey = monthKey;
  form.querySelector('[data-bulk-checklist-calendar]').innerHTML = renderBulkChecklistCalendar([month]);
  updateBulkChecklistSelection(form);
}

function markBulkChecklistInvalidDates(form, fieldErrors = {}) {
  if (!bulkChecklistState) return;
  const invalidDates = Object.entries(fieldErrors)
    .filter(([field]) => field.startsWith('checklist_dates.'))
    .map(([field, messages]) => [field.replace('checklist_dates.', ''), Array.isArray(messages) ? messages[0] : messages]);
  if (!invalidDates.length) return;
  bulkChecklistState.invalidDates = new Map(invalidDates);
  const month = bulkChecklistState.months.find((item) => item.key === bulkChecklistState.monthKey);
  if (!month) return;
  form.querySelector('[data-bulk-checklist-calendar]').innerHTML = renderBulkChecklistCalendar([month]);
  updateBulkChecklistSelection(form);
}

function openBulkChecklist(activityId) {
  const activity = activePeriodActivities.find((item) => item.id === activityId);
  const months = activity ? bulkChecklistMonths(activity) : [];
  if (!activity || participantId === null || !months.length) {
    showToast('Belum ada tanggal yang dapat dipilih untuk aktivitas ini.', 'error');
    return;
  }

  const monthKey = months.some((month) => month.key === todayIso().slice(0, 7))
    ? todayIso().slice(0, 7)
    : months.at(-1).key;
  bulkChecklistState = {
    months,
    monthKey,
    selectedDates: new Set(),
    invalidDates: new Map(),
    daysByValue: new Map(months.flatMap((month) => month.days.map((day) => [day.value, day]))),
  };
  const currentMonth = months.find((month) => month.key === monthKey);

  adminFormDialog.classList.remove('is-period-config', 'is-activity-rules', 'is-activity-rule-focus', 'is-checklist-correction');
  adminFormDialog.dataset.returnView = '';
  adminFormDialogContent.innerHTML = `<form class="admin-modal-form bulk-checklist-form" data-admin-form="bulk-checklist" data-activity-id="${escapeHtml(activity.id)}" data-max-per-week="${Number(activity.max_per_week) || ''}"><div class="admin-modal-heading"><div><h2 id="admin-form-dialog-title">Catat beberapa tanggal</h2><p>${escapeHtml(activity.name)} · ${escapeHtml(activityScheduleLabel(activity))}. Tanggal yang telah tercatat dikunci.</p></div><button class="text-button" type="button" data-close-admin-modal>Tutup</button></div><div class="admin-modal-fields"><div class="bulk-calendar-toolbar"><p class="admin-form-note" data-bulk-selection-summary>Pilih tanggal yang masih tersedia pada kalender.</p><div><button class="text-button" type="button" data-bulk-checklist-clear>Kosongkan semua</button><button class="text-button" type="button" data-bulk-checklist-select>Pilih semua bulan ini</button></div></div><label class="bulk-calendar-month-select">Bulan<select data-bulk-checklist-month>${months.map((month) => `<option value="${escapeHtml(month.key)}"${month.key === monthKey ? ' selected' : ''}>${escapeHtml(month.label)}</option>`).join('')}</select></label><p class="bulk-calendar-legend"><span><i class="is-selectable"></i>Dapat dicatat</span><span><i class="is-recorded"></i>Sudah dicatat</span><span><i class="is-holiday"></i>Hari libur · opsional</span><span><i class="is-invalid"></i>Perlu diperiksa</span></p><div class="bulk-checklist-calendar" data-bulk-checklist-calendar aria-label="Kalender pencatatan ${escapeHtml(activity.name)}">${renderBulkChecklistCalendar([currentMonth])}</div></div><div class="admin-modal-actions"><button class="text-button" type="button" data-close-admin-modal>Batal</button><button class="primary-button" type="submit" data-bulk-submit disabled>Catat tanggal terpilih</button></div></form>`;
  adminFormDialog.showModal();
  updateBulkChecklistSelection(adminFormDialog.querySelector('[data-admin-form="bulk-checklist"]'));
  markAdminFormPristine();
  adminFormDialog.querySelector('[data-bulk-checklist-date]:not(:disabled)')?.focus();
}

function updateTodayProgress() {
  const checks = [...document.querySelectorAll('.quick-check')];
  const eligibleChecks = checks.filter((check) => !check.classList.contains('is-dispensed'));
  const dispensed = checks.length - eligibleChecks.length;
  const done = eligibleChecks.filter((check) => check.classList.contains('is-done')).length;
  const isEmptyToday = eligibleChecks.length > 0 && done === 0;
  const canRecordToday = isEmptyToday && selectedChecklistDate === todayIso() && activePeriod?.recording_available === true;
  const dailyProgress = document.querySelector('.daily-progress');
  const todayLayout = dailyProgress?.closest('.today-layout');
  document.querySelector('#daily-done').textContent = done;
  document.querySelector('#daily-line').style.width = `${eligibleChecks.length === 0 ? 0 : (done / eligibleChecks.length) * 100}%`;
  dailyProgress?.classList.toggle('is-empty-today', isEmptyToday);
  todayLayout?.classList.toggle('is-empty-today', isEmptyToday);
  const action = dailyProgress?.querySelector('[data-daily-progress-action]');
  if (action) action.hidden = !canRecordToday;
  document.querySelector('#daily-copy').textContent = checks.length === 0
    ? 'Belum ada amalan untuk ditampilkan pada tanggal ini.'
    : eligibleChecks.length === 0 && dispensed > 0 ? 'Aktivitas hari ini dibebaskan oleh dispensasi.'
      : done === eligibleChecks.length ? 'Semua amalan pada tanggal ini sudah tercatat.' : isEmptyToday ? 'Belum ada amalan yang dicatat hari ini.' : `${done} amalan pada tanggal ini sudah tercatat.`;
}

function setChecklistState(button, complete) {
  if (button.classList.contains('quick-check')) {
    button.classList.toggle('is-done', complete);
    button.setAttribute('aria-pressed', String(complete));
    button.querySelector('small').textContent = complete ? 'Sudah dicatat' : 'Belum dicatat';
    return;
  }

  const item = button.closest('.checklist-item');
  item.classList.toggle('is-done', complete);
  button.setAttribute('aria-pressed', String(complete));
  item.querySelector('.item-note').textContent = complete ? 'Dicatat' : 'Belum dicatat';
}

function checklistSaveErrorKey(activityId, checklistDate = selectedChecklistDate) {
  return `${checklistDate}:${activityId}`;
}

function setChecklistSaveError(activityId, message = '', checklistDate = selectedChecklistDate) {
  const key = checklistSaveErrorKey(activityId, checklistDate);
  if (message) checklistSaveErrors.set(key, message);
  else checklistSaveErrors.delete(key);
  if (checklistDate !== selectedChecklistDate) return;
  document.querySelectorAll(`[data-activity-id="${CSS.escape(activityId)}"]`).forEach((button) => {
    const error = checklistSaveErrors.get(key);
    if (button.classList.contains('quick-check')) {
      const label = button.querySelector('small');
      const unavailableReason = button.dataset.unavailableReason || '';
      label.textContent = error || unavailableReason || (button.classList.contains('is-done') ? 'Sudah dicatat' : 'Belum dicatat');
      label.classList.toggle('checklist-explanation', Boolean(error || unavailableReason));
      label.classList.toggle('checklist-save-error', Boolean(error));
      label.classList.toggle('checklist-blocked-reason', !error && Boolean(unavailableReason));
      return;
    }
    const item = button.closest('.checklist-item');
    const note = item.querySelector('.item-note');
    const explanation = item.querySelector('[data-checklist-explanation]');
    const unavailableReason = button.dataset.unavailableReason || '';
    const explanationText = error || unavailableReason;
    item.classList.toggle('has-save-error', Boolean(error));
    note.textContent = error ? 'Tidak dapat disimpan' : unavailableReason ? 'Tidak dapat diubah' : (item.classList.contains('is-done') ? 'Dicatat' : 'Belum dicatat');
    note.classList.toggle('checklist-save-error', Boolean(error));
    explanation.textContent = explanationText;
    explanation.hidden = !explanationText;
    explanation.classList.toggle('checklist-save-error', Boolean(error));
    explanation.classList.toggle('checklist-blocked-reason', !error && Boolean(unavailableReason));
  });
}

function setChecklistSaving(activityId, isSaving, checklistDate = selectedChecklistDate) {
  if (checklistDate !== selectedChecklistDate) return;
  document.querySelectorAll(`[data-activity-id="${CSS.escape(activityId)}"]`).forEach((button) => {
    button.disabled = isSaving || Boolean(button.dataset.unavailableReason);
    button.classList.toggle('is-busy', isSaving);
    button.toggleAttribute('aria-busy', isSaving);
    if (!isSaving) return;
    if (button.classList.contains('quick-check')) button.querySelector('small').textContent = 'Menyimpan…';
    else button.closest('.checklist-item').querySelector('.item-note').textContent = 'Menyimpan…';
  });
}

function syncChecklist(activityId, complete, checklistDate = selectedChecklistDate) {
  if (checklistDate !== selectedChecklistDate) return;
  document.querySelectorAll(`[data-activity-id="${CSS.escape(activityId)}"]`).forEach((button) => setChecklistState(button, complete));
  updateTodayProgress();
}

function setChecklistEmpty(message, title = 'Catatan LKS belum tersedia') {
  const empty = `<p class="muted" role="status">${escapeHtml(message)}</p>`;
  quickChecks.innerHTML = empty;
  fullChecklist.innerHTML = empty;
  document.querySelector('.full-checklist .section-head h2').textContent = title;
  document.querySelector('.full-checklist .save-state').hidden = true;
  const activityList = document.querySelector('.dashboard-santri .activity-list');
  if (activityList) activityList.innerHTML = empty;
  updateTodayProgress();
}

function setChecklistReady() {
  document.querySelector('.full-checklist .section-head h2').textContent = selectedChecklistDate === todayIso()
    ? 'Catatan hari ini'
    : `Catatan ${formatDate(selectedChecklistDate, true)}`;
  document.querySelector('.full-checklist .save-state').hidden = false;
}

function canUsePersonalLks(roles = []) {
  return !roles.includes('admin') && roles.some((role) => ['santri', 'leader'].includes(role));
}

function renderPersonalSummaryUnavailable(message) {
  document.querySelector('.score-box').hidden = true;
  document.querySelector('.period-summary').innerHTML = `<h3>Ringkasan belum tersedia.</h3><p class="muted">${escapeHtml(message)}</p>`;
}

function renderPersonalSummaryLoading() {
  document.querySelector('.score-box').hidden = true;
  document.querySelector('.period-summary').innerHTML = '<h3>Menyiapkan ringkasan.</h3><p class="muted">Capaian periode Anda sedang dimuat.</p>';
}

function applyDashboard(data) {
  const viewerChanged = viewer?.id !== data.viewer.id;
  viewer = data.viewer;
  activePeriod = data.period;
  activeParticipant = data.participant;
  if (viewerChanged) applyViewerIdentity(data.viewer);
  if (data.viewer.must_change_password) {
    openView('account', { scroll: false });
    finishInitialBoot();
    return false;
  }
  if (!hasConfiguredRole(data.viewer.roles ?? [])) return false;
  if (data.period) {
    document.querySelector('#sidebar-period-name').textContent = data.period.name;
    document.querySelector('#dashboard-period-name').textContent = data.period.name;
    document.querySelector('#sidebar-period-end').textContent = `Berakhir ${formatDate(data.period.end_date)}`;
  } else {
    document.querySelector('#sidebar-period-name').textContent = 'Belum ada periode aktif';
    document.querySelector('#sidebar-period-end').textContent = 'Aktifkan periode untuk mulai mencatat';
  }

  if (!canUsePersonalLks(data.viewer.roles ?? [])) {
    participantId = null;
    activePeriodActivities = [];
    document.querySelector('.date-rail').innerHTML = '<p class="date-note">Akun Admin tidak memiliki catatan LKS pribadi.</p>';
    setChecklistEmpty('Admin menggunakan LKS untuk pemantauan dan koreksi, bukan pencatatan amalan pribadi.');
    renderPersonalSummaryUnavailable('Rekap pribadi hanya tersedia untuk Santri Karya dan Leader.');
    return true;
  }
  selectedChecklistDate = data.selected_date ?? todayIso();
  activePeriodActivities = data.activities ?? [];
  document.querySelector('#dashboard-date').textContent = formatDate(selectedChecklistDate, true);
  document.querySelector('#register-date').textContent = formatDate(selectedChecklistDate);
  document.querySelector('#full-checklist-date').textContent = formatDate(selectedChecklistDate);
  document.querySelector('#dashboard-greeting').textContent = `Assalamu'alaikum, ${data.viewer.name.split(' ')[0]}.`;
  document.querySelector('.date-rail').innerHTML = '<p class="date-note">Pilih tanggal dalam periode untuk melihat atau mencatat aktivitas.</p>';
  renderPersonalSummaryLoading();

  if (data.period === null) {
    participantId = null;
    setChecklistEmpty('Belum ada periode LKS aktif. Hubungi Admin untuk mengaktifkan periode.');
    renderPersonalSummaryUnavailable('Belum ada periode LKS aktif untuk diringkas.');
    renderUnavailableDashboard('Belum ada periode aktif untuk diringkas.');
    return true;
  }

  if (data.period.is_open === false) {
    participantId = null;
    document.querySelector('.date-rail').innerHTML = `<p class="date-note">Periode ini telah disiapkan dan pencatatan akan dibuka pada ${formatDate(data.period.start_date)}.</p>`;
    setChecklistEmpty(`Periode ${data.period.name} belum dimulai. Checklist dapat diisi mulai ${formatDate(data.period.start_date)}.`);
    renderPersonalSummaryUnavailable(`Ringkasan tersedia setelah periode ${data.period.name} dimulai.`);
    renderUnavailableDashboard(`Periode ${data.period.name} dijadwalkan dimulai pada ${formatDate(data.period.start_date)}.`);
    return true;
  }

  if (data.participant === null) {
    participantId = null;
    const message = `Anda belum didaftarkan sebagai peserta ${data.period.name}. Hubungi Admin LKS untuk ditambahkan; catatan dapat dibuat mulai tanggal pendaftaran.`;
    document.querySelector('.date-rail').innerHTML = `<p class="date-note">${escapeHtml(message)}</p>`;
    setChecklistEmpty(message);
    renderPersonalSummaryUnavailable(message);
    return true;
  }

  participantId = data.participant.id;
  const maxDate = [todayIso(), dateInputValue(data.period.end_date)].sort()[0];
  const isHistoricalDate = selectedChecklistDate !== todayIso();
  const joinedLate = dateInputValue(data.participant.participation_start_date) > dateInputValue(data.period.start_date);
  const participationNote = joinedLate
    ? ` Target dihitung sejak ${formatDate(data.participant.participation_start_date, true)}.`
    : '';
  const dateMessage = (data.period.recording_available !== true
    ? data.period.recording_enabled
      ? 'Rentang pencatatan periode ini telah berakhir. Catatan ditampilkan sebagai referensi.'
      : 'Pencatatan LKS sedang dijeda oleh Admin. Catatan tetap dapat ditinjau.'
    : isHistoricalDate
    ? `Anda sedang melihat catatan lampau: ${formatDate(selectedChecklistDate, true)}.`
    : `Catat aktivitas untuk ${formatDate(selectedChecklistDate, true)}.`) + participationNote;
  document.querySelector('.date-rail').innerHTML = `<label class="checklist-date-control">Tanggal pencatatan<input type="date" data-checklist-date value="${escapeHtml(selectedChecklistDate)}" min="${escapeHtml(dateInputValue(data.participant.participation_start_date))}" max="${escapeHtml(maxDate)}"></label><p class="date-note">${escapeHtml(dateMessage)}</p>${isHistoricalDate ? '<button class="text-button" type="button" data-checklist-today>Kembali ke hari ini</button>' : ''}`;
  const applicableActivities = data.activities.filter((activity) => !activity.is_dispensation_today);
  const hasNoEntryToday = selectedChecklistDate === todayIso()
    && data.period.recording_available === true
    && applicableActivities.length > 0
    && applicableActivities.every((activity) => !activity.is_completed);
  if (hasNoEntryToday) {
    document.querySelector('.date-rail').insertAdjacentHTML('beforeend', '<p class="lks-entry-reminder" role="status">Belum ada aktivitas LKS hari ini yang tercatat. Mulai catat sebelum hari berakhir.</p>');
  }
  if (data.participant.gender === 'akhwat') {
    const exemptActivityCount = Number(data.participant.menstruation_exempt_activity_count) || 0;
    const categoryLabel = data.participant.category === 'magang' ? 'Magang' : 'Reguler';
    const dispensationNote = exemptActivityCount > 0
      ? `Kategori ${categoryLabel}: dispensasi akan menyesuaikan target ${exemptActivityCount} aktivitas.`
      : `Kategori ${categoryLabel}: belum ada aktivitas yang menggunakan dispensasi. Hubungi Admin LKS bila perlu disesuaikan.`;
    document.querySelector('.date-rail').insertAdjacentHTML('beforeend', `<div class="dispensation-entry"><button class="text-button" type="button" data-open-menstruation-dispensation>Kelola dispensasi menstruasi</button><p class="admin-form-note">${escapeHtml(dispensationNote)}</p></div>`);
  }
  if (!data.activities.length) {
    setChecklistEmpty(`Tidak ada aktivitas yang dijadwalkan pada ${formatDate(selectedChecklistDate, true)}.`, 'Tidak ada aktivitas terjadwal');
  } else {
    quickChecks.innerHTML = data.activities.slice(0, 4).map(renderQuickCheck).join('');
    fullChecklist.innerHTML = data.activities.map(renderFullCheck).join('');
    data.activities.filter((activity) => activity.is_dispensation_today).forEach((activity) => {
      document.querySelectorAll(`[data-activity-id="${CSS.escape(activity.id)}"]`).forEach((control) => {
        const note = control.classList.contains('quick-check') ? control.querySelector('small') : control.closest('.checklist-item')?.querySelector('.item-note');
        if (note) note.textContent = 'Dispensasi tercatat';
      });
    });
    setChecklistReady();
    if (data.period.recording_available !== true) document.querySelector('.full-checklist .save-state').hidden = true;
  }
  if (data.personal_summary) renderPersonalSummary(data.personal_summary);
  updateTodayProgress();
  return true;
}

async function apiError(response) {
  const body = await response.json().catch(() => ({}));
  const validationMessage = Object.values(body.errors ?? {}).flat()[0];
  if (validationMessage) return validationMessage;
  if (response.status === 404) return 'Data yang dipilih sudah tidak tersedia. Muat ulang data dan coba kembali.';
  if (response.status >= 500) return 'Server belum dapat memproses perubahan. Coba lagi beberapa saat lagi.';
  return body.message ?? 'Perubahan belum dapat disimpan. Coba lagi.';
}

async function apiFormError(response) {
  const body = await response.json().catch(() => ({}));
  const error = new Error(Object.values(body.errors ?? {}).flat()[0] ?? body.message ?? 'Data belum dapat disimpan. Coba lagi.');
  error.fieldErrors = body.errors ?? {};
  return error;
}

function percentage(value) {
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(Number(value) || 0)}%`;
}

function initials(name) {
  return String(name).split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

function statusBadge(status) {
  if (status === 'belum_mulai') return '<span class="status status-open">Belum mulai</span>';
  const complete = status === 'tuntas';
  return `<span class="status ${complete ? 'status-done' : 'status-open'}">${complete ? 'Tuntas' : 'Belum tuntas'}</span>`;
}

function participantStatus(participant) {
  return Number(participant.final_percentage) === 0 ? 'belum_mulai' : participant.final_status;
}

function renderActivityProgress(activity) {
  const progress = Math.min(Math.max(Number(activity.percentage) || 0, 0), 100);
  const complete = activity.status === 'tuntas';
  const remaining = Math.max(Number(activity.minimum_target_count) - Number(activity.completed_count), 0);
  const progressText = `${percentage(progress)} · ${activity.completed_count} dari ${activity.target_count} kali${complete ? ' · minimum terpenuhi' : ` · kurang ${remaining} kali`}`;
  return `<article class="activity-row"><div class="activity-name"><span class="activity-dot${complete ? ' completed' : ''}"></span><strong>${escapeHtml(activity.name)}</strong><small>${escapeHtml(activity.completed_count)} dari ${escapeHtml(activity.target_count)} kali · ${complete ? 'minimum terpenuhi' : `kurang ${remaining} kali menuju minimum`}</small></div><div class="activity-track" role="progressbar" aria-label="Capaian ${escapeHtml(activity.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}" aria-valuetext="${escapeHtml(progressText)}"><span style="width:${progress}%"></span></div><strong class="activity-value">${percentage(progress)}</strong>${statusBadge(activity.status)}</article>`;
}

function renderPersonalSummary(personal) {
  if (!personal || !canUsePersonalLks(viewer?.roles ?? [])) return;

  const activityList = document.querySelector('.dashboard-santri .activity-list');
  if (activityList) activityList.innerHTML = personal.activities.map(renderActivityProgress).join('') || '<p class="muted">Belum ada aktivitas pada periode ini.</p>';

  const score = percentage(personal.final_percentage);
  const status = personal.final_status === 'tuntas'
    ? 'Target periode tercapai'
    : Number(personal.final_percentage) === 0
      ? 'Belum mulai mencatat'
      : 'Belum mencapai ambang';
  const grade = personal.grade ? `Predikat sementara ${escapeHtml(personal.grade)}` : 'Predikat belum terbentuk';
  const scoreBox = document.querySelector('.score-box');
  scoreBox.hidden = false;
  scoreBox.innerHTML = `<span>Nilai sementara · LKS ${lksCategoryLabel(personal.category)}</span><strong>${score}</strong><small>${status} · ambang ${percentage(personal.passing_threshold)}</small><small>${grade}</small>${personal.excluded_from_reports ? '<small>Catatan pribadi ini tidak termasuk perhitungan laporan periode. Hubungi Admin untuk perubahan.</small>' : ''}`;

  const jobLevel = viewer.identity?.level === 'leader' ? 'Leader' : viewer.identity?.level === 'staff' ? 'Staff' : null;
  const details = [
    ['Tim', viewer.identity?.team], ['Leader', viewer.identity?.leader], ['Departemen', viewer.identity?.department], ['Level jabatan', jobLevel], ['Jenis LKS', personal.category === 'magang' ? 'Magang' : 'Reguler'],
  ].filter(([, value]) => value).map(([label, value]) => `<li><span>${escapeHtml(label.slice(0, 1))}</span><div><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></div></li>`).join('');
  const exportLink = recapData?.period?.id ? `<a class="text-action export-pdf-link" href="${apiBase}/exports/personal/${encodeURIComponent(recapData.period.id)}" data-export-pdf>Preview PDF LKS <svg><use href="#icon-arrow"/></svg></a>` : '';
  const recommendation = personal.recommendation ? `<section class="recommendation-summary"><h4>Arahan periode ini</h4><p>${escapeHtml(personal.recommendation)}</p></section>` : '';
  document.querySelector('.period-summary').innerHTML = `<h3>${personal.final_status === 'tuntas' ? 'Target periode tercapai.' : 'Masih ada ruang untuk bertumbuh.'}</h3>${details ? `<ul>${details}</ul>` : ''}${recommendation}${exportLink}<button class="text-action" type="button" data-go="history">Lihat riwayat <svg><use href="#icon-arrow"/></svg></button>`;
}

function renderPersonalRecap() {
  if (!recapData || !canUsePersonalLks(viewer?.roles ?? [])) return;
  const personal = recapData.participants.find((participant) => participant.user_id === viewer.id);
  if (personal) renderPersonalSummary(personal);
}

function renderRoleTrend(role) {
  const isLeader = role === 'leader';
  const title = isLeader ? 'Tren rata-rata tim' : 'Tren nilai pribadi';
  const description = isLeader
    ? 'Rata-rata anggota dalam bimbingan Anda pada enam periode terakhir.'
    : 'Perubahan nilai akhir Anda pada enam periode terakhir.';
  if (roleTrendError) return `<section class="report-trend role-trend"><div class="section-head"><div><h2>${title}</h2><p>${description}</p></div></div><p class="report-trend-empty">${escapeHtml(roleTrendError)} <button class="text-button" type="button" data-retry-role-trend>Coba lagi</button></p></section>`;
  if (roleTrendData.length < 2) return `<section class="report-trend role-trend"><div class="section-head"><div><h2>${title}</h2><p>${description}</p></div></div><p class="report-trend-empty">Tren akan tersedia setelah terdapat minimal dua periode LKS dalam cakupan Anda.</p></section>`;
  return `<section class="report-trend role-trend" aria-labelledby="role-trend-title"><div class="section-head"><div><h2 id="role-trend-title">${title}</h2><p>${description} Tanda — berarti belum ada data pada periode tersebut.</p></div></div><div class="report-trend-bars" role="list" aria-label="${title}">${roleTrendData.map((item) => {
    const value = item.average_percentage === null ? null : Math.min(Math.max(Number(item.average_percentage) || 0, 0), 100);
    return `<div class="report-trend-point" role="listitem"><strong>${value === null ? '—' : percentage(value)}</strong><span class="report-trend-meter"${value === null ? '' : ` role="progressbar" aria-label="${escapeHtml(item.period.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${value}"`} >${value === null ? '' : `<i style="height:${Math.max(value, 2)}%"></i>`}</span><small>${escapeHtml(item.period.name)}</small></div>`;
  }).join('')}</div></section>`;
}

function dashboardNotice(title, message, action = '') {
  return `<div class="page-intro"><div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(message)}</p></div>${action}</div>`;
}

function renderAdminAnnualStatement() {
  const rangeDescription = 'Menampilkan hasil final dalam rentang ini.';
  const filters = `<form class="admin-annual-filter" data-admin-annual-range><fieldset><legend>Rentang laporan</legend><label>Mulai dari<input type="date" name="from" value="${escapeHtml(adminAnnualRange.from)}" required></label><label>Sampai<input type="date" name="to" value="${escapeHtml(adminAnnualRange.to)}" required></label></fieldset><button class="primary-button" type="submit">Terapkan</button>${adminAnnualDefaultRange.from && adminAnnualDefaultRange.to ? '<button class="text-button" type="button" data-admin-annual-reset>Reset</button>' : ''}</form>`;
  const heading = `<div class="section-head"><div><h2 id="admin-annual-title">Rekap tahunan organisasi</h2><p class="admin-annual-intro">${rangeDescription} Capaian periode aktif tetap bersifat sementara.</p></div></div><div class="admin-annual-actions">${filters}${adminAnnualHistory?.length ? '<button class="text-button" type="button" data-download-admin-annual-statement>Unduh CSV</button>' : ''}</div>`;
  if (adminAnnualHistory === null) return `<section class="admin-annual-statement" aria-labelledby="admin-annual-title" aria-live="polite">${heading}<p>Memuat rekap tahunan organisasi…</p></section>`;
  if (adminAnnualError) return `<section class="admin-annual-statement" aria-labelledby="admin-annual-title" aria-live="polite">${heading}<p>${escapeHtml(adminAnnualError)}</p><button class="text-button" type="button" data-admin-annual-refresh>Coba lagi</button></section>`;
  if (!adminAnnualHistory.length) return `<section class="admin-annual-statement" aria-labelledby="admin-annual-title">${heading}<p>Tidak ada periode Final yang berakhir dalam rentang ini. Ubah rentang atau reset untuk melihat periode lain.</p></section>`;

  const participantCount = adminAnnualHistory.reduce((total, period) => total + Number(period.statement?.participant_count ?? 0), 0);
  const weightedTotal = adminAnnualHistory.reduce((total, period) => total + (Number(period.statement?.average_percentage ?? 0) * Number(period.statement?.participant_count ?? 0)), 0);
  const tuntasCount = adminAnnualHistory.reduce((total, period) => total + Number(period.statement?.tuntas_count ?? 0), 0);
  const rows = adminAnnualHistory.map((period) => `<button class="admin-annual-period-row" type="button" data-admin-annual-period="${escapeHtml(period.id)}"><span><strong>${escapeHtml(period.name)}</strong><small>${formatDate(period.start_date, true)} &ndash; ${formatDate(period.end_date, true)} &middot; Final</small></span><span><strong>${percentage(period.statement?.average_percentage)}</strong><small>${period.statement?.tuntas_count ?? 0} dari ${period.statement?.participant_count ?? 0} tuntas</small></span></button>`).join('');

  return `<section class="admin-annual-statement" aria-labelledby="admin-annual-title">${heading}<dl class="admin-annual-summary"><div><dt>Periode final</dt><dd>${adminAnnualHistory.length}</dd></div><div><dt>Rata-rata capaian</dt><dd>${percentage(participantCount ? weightedTotal / participantCount : 0)}</dd></div><div><dt>Akumulasi tuntas</dt><dd>${tuntasCount}</dd></div><div><dt>Akumulasi belum tuntas</dt><dd>${Math.max(participantCount - tuntasCount, 0)}</dd></div></dl><p class="admin-annual-note">Akumulasi menghitung hasil peserta pada setiap periode, bukan jumlah orang unik dalam rentang ini.</p>${renderAdminAnnualMatrix()}<div class="admin-annual-period-list">${rows}</div></section>`;
}

function renderAdminAnnualMatrix() {
  const matrix = adminAnnualMatrix;
  if (!matrix?.periods?.length) return '';
  const labels = { ikhwan: 'Ikhwan', akhwat: 'Akhwat', leader: 'Leader', department: 'Departemen' };
  if (!matrix.groups?.[adminAnnualMatrixTab]) adminAnnualMatrixTab = 'ikhwan';
  const isDepartmentMatrix = adminAnnualMatrixTab === 'department';
  const allRows = matrix.groups?.[adminAnnualMatrixTab] ?? [];
  const searchTerm = adminAnnualMatrixSearch.trim().toLocaleLowerCase('id');
  const rows = searchTerm
    ? allRows.filter((row) => [row.name, row.department].filter(Boolean).some((value) => String(value).toLocaleLowerCase('id').includes(searchTerm)))
    : allRows;
  const tabs = Object.entries(labels).map(([key, label]) => `<button class="filter-pill${adminAnnualMatrixTab === key ? ' is-on' : ''}" type="button" aria-pressed="${adminAnnualMatrixTab === key}" data-admin-annual-matrix-tab="${key}">${label}</button>`).join('');
  const search = `<label class="admin-annual-matrix-search">Cari ${isDepartmentMatrix ? 'departemen' : 'nama atau departemen'}<input type="search" value="${escapeHtml(adminAnnualMatrixSearch)}" placeholder="Ketik untuk mencari" data-admin-annual-matrix-search aria-controls="admin-annual-matrix-table"></label>`;
  const cells = rows.map((row, index) => {
    const departmentCell = isDepartmentMatrix ? '' : `<td>${escapeHtml(row.department ?? '—')}</td>`;
    return `<tr><td>${index + 1}</td><th scope="row"><strong>${escapeHtml(row.name)}</strong></th>${departmentCell}${matrix.periods.map((period) => `<td>${Object.prototype.hasOwnProperty.call(row.cells ?? {}, period.id) ? percentage(row.cells[period.id]) : '&mdash;'}</td>`).join('')}<td>${percentage(row.average_percentage)}</td><td>${row.period_count}</td><td>${row.rank}</td></tr>`;
  }).join('');
  const columnHeaders = matrix.periods.map((period) => `<th scope="col">${escapeHtml(period.name)}</th>`).join('');

  return `<section class="admin-annual-matrix" aria-labelledby="admin-annual-matrix-title"><div><h3 id="admin-annual-matrix-title">Rincian capaian</h3><p>${isDepartmentMatrix ? 'Nilai periode Final menurut snapshot departemen. Tanda &mdash; berarti belum ada peserta pada periode tersebut.' : 'Nilai periode Final menurut snapshot peserta. Kolom Departemen menunjukkan penempatan terakhir dalam rentang ini; tanda &mdash; berarti belum menjadi peserta pada periode tersebut. Peringkat memakai rata-rata, jadi bandingkan juga jumlah periode.'}</p></div><nav class="admin-annual-matrix-tabs" aria-label="Jenis rekap tahunan">${tabs}</nav>${search}${rows.length ? `<div class="admin-annual-matrix-scroll" role="region" aria-label="Tabel rincian capaian ${labels[adminAnnualMatrixTab]}" tabindex="0"><table id="admin-annual-matrix-table" class="admin-annual-matrix-table${isDepartmentMatrix ? ' is-department' : ''}"><thead><tr><th scope="col">No.</th><th scope="col">${isDepartmentMatrix ? 'Departemen' : 'Nama'}</th>${isDepartmentMatrix ? '' : '<th scope="col">Departemen terakhir</th>'}${columnHeaders}<th scope="col">Rata-rata</th><th scope="col">Ikut periode</th><th scope="col">Peringkat rata-rata</th></tr></thead><tbody>${cells}</tbody></table></div>` : `<p class="admin-empty">${allRows.length ? `Tidak ada data yang cocok dengan pencarian.` : `Belum ada data ${labels[adminAnnualMatrixTab]} dalam rentang ini.`}</p>`}</section>`;
}

function renderRoleDashboard() {
  if (!viewer || !recapData) return;
  const role = displayRole(viewer.roles ?? []);
  const dashboard = document.querySelector(`[data-role-panel="${role}"]`);
  let { period, participants, summary } = recapData;

  if (role === 'santri') {
    const trendPanel = dashboard.querySelector('[data-personal-trend]');
    if (trendPanel) trendPanel.innerHTML = renderRoleTrend('santri');
    return;
  }

  if (role === 'leader') {
    const teamNames = [...new Set(participants.map((participant) => participant.team).filter(Boolean))];
    const teamLabel = teamNames.length ? `Tim ${teamNames.join(' · ')}` : 'Anggota dalam bimbingan Anda';
    const categorySummary = ['regular', 'magang'].map((category) => {
      const count = participants.filter((participant) => lksCategory(participant) === category).length;
      return count ? `${count} ${lksCategoryLabel(category)}` : '';
    }).filter(Boolean).join(' · ') || 'Belum ada anggota';
    const attentionGap = (participant) => Math.max(Number(participant.passing_threshold) - Number(participant.final_percentage), 0);
    const needingAttention = participants.filter((participant) => participantStatus(participant) !== 'tuntas')
      .sort((left, right) => attentionGap(right) - attentionGap(left));
    const memberRows = [...participants].sort((left, right) => attentionGap(right) - attentionGap(left)).map((participant) => {
      const score = Math.min(Math.max(Number(participant.final_percentage) || 0, 0), 100);
      const threshold = Math.min(Math.max(Number(participant.passing_threshold) || 0, 0), 100);
      const gap = attentionGap(participant);
      return `<div class="leader-team-row" role="listitem"><div><strong>${escapeHtml(participant.name)}</strong><small>${escapeHtml(participant.team ?? participant.department ?? 'Tanpa tim')} · LKS ${lksCategoryLabel(lksCategory(participant))}</small></div><div class="leader-team-bar" role="progressbar" aria-label="Capaian ${escapeHtml(participant.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${score}" aria-valuetext="${percentage(score)}; ambang ${percentage(threshold)}"><i style="width:${score}%"></i><b style="left:${threshold}%" aria-hidden="true"></b></div><div class="leader-team-score"><strong>${percentage(score)}</strong><small>${gap ? `Kurang ${percentage(gap)}` : 'Ambang tercapai'}</small></div></div>`;
    }).join('');
    const priorityRows = needingAttention.slice(0, 5).map((participant, index) => {
      const priorityNames = (participant.activities ?? []).filter((activity) => activity.status !== 'tuntas').sort((left, right) => Number(left.percentage) - Number(right.percentage)).slice(0, 2).map((activity) => `${activity.name}: kurang ${Math.max(Number(activity.minimum_target_count) - Number(activity.completed_count), 0)} kali`).join(' · ');
      return `<button class="leader-priority-row" type="button" data-go="recap" data-recap-member="${escapeHtml(participant.participant_id)}"><span class="person-initials tone-${['one', 'two', 'three', 'four'][index % 4]}">${escapeHtml(initials(participant.name))}</span><span><strong>${escapeHtml(participant.name)}</strong><small>${escapeHtml(priorityNames || participant.team || 'Buka rekap untuk rincian')} · LKS ${lksCategoryLabel(lksCategory(participant))}</small></span><span class="leader-priority-score"><strong>${percentage(participant.final_percentage)}</strong><small>Kurang ${percentage(attentionGap(participant))}</small></span>${statusBadge(participantStatus(participant))}</button>`;
    }).join('');
    const priorityEmpty = !participants.length
      ? 'Belum ada anggota dalam bimbingan Anda pada periode ini.'
      : 'Semua anggota sudah mencapai ambang pada periode ini.';
    const priorityPanel = `<section class="priority-panel"><div class="section-head"><div><h2>Perlu perhatian</h2><p class="supporting-copy">Urut dari selisih menuju ambang terbesar agar tindak lanjut lebih terarah.</p></div></div><div class="leader-priority-list">${priorityRows || `<p class="muted">${priorityEmpty}</p>`}</div></section>`;
    const teamPanel = `<section class="leader-team-panel" aria-labelledby="leader-team-title"><div class="section-head"><div><h2 id="leader-team-title">Capaian anggota</h2><p class="supporting-copy">Garis penanda menunjukkan ambang pribadi setiap anggota. Komposisi: ${escapeHtml(categorySummary)}.</p></div><button class="text-button" type="button" data-go="recap">Lihat rincian</button></div><div class="leader-team-list" role="list">${memberRows || '<p class="muted">Belum ada anggota dalam bimbingan Anda pada periode ini.</p>'}</div></section>`;
    dashboard.innerHTML = `${dashboardNotice('Ringkasan tim', `${period.name} · ${teamLabel}.`, '<button class="primary-button" type="button" data-go="recap">Buka rekap</button>')}<section class="leader-overview leader-overview-metrics"><article><p>Anggota aktif</p><strong>${summary.participant_count}</strong><small>${escapeHtml(categorySummary)}</small></article><article><p>Rata-rata tim</p><strong>${percentage(summary.average_percentage)}</strong><small>Capaian seluruh anggota</small></article><article><p>Sudah tuntas</p><strong>${summary.tuntas_count}</strong><small>${summary.participant_count ? percentage((summary.tuntas_count / summary.participant_count) * 100) : '0%'} anggota</small></article><article><p>Perlu perhatian</p><strong>${needingAttention.length}</strong><small>Belum mencapai ambang</small></article></section>${priorityPanel}${teamPanel}${renderRoleTrend('leader')}`;
    const memberOrder = [...participants].sort((left, right) => attentionGap(right) - attentionGap(left));
    dashboard.querySelectorAll('.leader-team-row').forEach((row, index) => {
      const note = participationStartNote(memberOrder[index], period);
      if (note) row.querySelector('small')?.append(note);
    });
    dashboard.querySelectorAll('.leader-priority-row').forEach((row, index) => {
      const note = participationStartNote(needingAttention[index], period);
      if (note) row.querySelector('small')?.append(note);
    });
    return;
  }

  if (role === 'admin') {
    const selectedParticipants = adminDashboardCategoryFilter === 'all'
      ? participants
      : participants.filter((participant) => lksCategory(participant) === adminDashboardCategoryFilter);
    summary = dashboardSummaryData(selectedParticipants);
    const departments = [...(summary.departments ?? [])].sort((left, right) => Number(right.average_percentage) - Number(left.average_percentage));
    const departmentRows = departments.map((department) => `<button class="dashboard-department-bar dashboard-department-action" type="button" data-recap-department="${escapeHtml(department.department)}"><span><strong>${escapeHtml(department.department)}</strong><small>${escapeHtml(department.tuntas_count)} dari ${escapeHtml(department.participant_count)} tuntas · Buka rekap</small></span><span class="bar-rail" role="progressbar" aria-label="Capaian ${escapeHtml(department.department)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(Math.max(Number(department.average_percentage) || 0, 0), 100)}"><i style="width:${Math.min(Math.max(Number(department.average_percentage) || 0, 0), 100)}%"></i></span><strong>${percentage(department.average_percentage)}</strong></button>`).join('');
    const startedCount = Number(summary.recording_started_count) || 0;
    const lowestActivity = summary.activity_averages?.[0];
    const isCurrentPeriod = period.status === 'active';
    const periodMessage = isCurrentPeriod
      ? `${period.name} · tinjau kondisi periode sebelum mengubah konfigurasi.`
      : `${period.name} sudah ditutup · menampilkan laporan periode terakhir yang tersedia.`;
    const healthNote = summary.participant_count
      ? `${startedCount}/${summary.participant_count} peserta sudah mulai mencatat${lowestActivity ? ` · Aktivitas dengan rata-rata terendah: ${lowestActivity.name} (${percentage(lowestActivity.average_percentage)})` : ''}.`
      : 'Belum ada peserta dalam periode ini.';
    dashboard.innerHTML = `${dashboardNotice(isCurrentPeriod ? 'Capaian LKS organisasi' : 'Laporan organisasi terakhir', periodMessage, '<button class="primary-button" type="button" data-go="department">Buka laporan</button>')}<section class="admin-metrics"><article><p>Peserta aktif</p><strong>${summary.participant_count}</strong><span>Peserta periode ini</span></article><article><p>Rata-rata capaian</p><strong>${percentage(summary.average_percentage)}</strong><span>Perhitungan periode</span></article><article><p>Sudah tuntas</p><strong>${summary.tuntas_count}</strong><span>Peserta mencapai ambang</span></article><article><p>Belum tuntas</p><strong>${Math.max(summary.participant_count - summary.tuntas_count, 0)}</strong><span>Perlu tindak lanjut</span></article></section><p class="admin-dashboard-health">${escapeHtml(healthNote)}</p>${renderAdminAnnualStatement()}<section class="department-snapshot"><div class="section-head"><div><h2>Capaian seluruh departemen</h2><p class="supporting-copy">Pilih departemen untuk melihat anggota dan melakukan tindak lanjut.</p></div><button class="text-button" type="button" data-go="department">Lihat laporan</button></div><div class="department-bars" role="list">${departmentRows || '<p class="muted">Belum ada data departemen pada periode ini.</p>'}</div></section>`;
    const categoryLabel = adminDashboardCategoryFilter === 'all' ? 'Semua jenis LKS' : `LKS ${lksCategoryLabel(adminDashboardCategoryFilter)}`;
    dashboard.querySelector('.admin-metrics')?.insertAdjacentHTML('beforebegin', `<label class="dashboard-category-filter">Jenis LKS<select data-admin-dashboard-category><option value="all"${adminDashboardCategoryFilter === 'all' ? ' selected' : ''}>Semua jenis LKS</option><option value="regular"${adminDashboardCategoryFilter === 'regular' ? ' selected' : ''}>Reguler</option><option value="magang"${adminDashboardCategoryFilter === 'magang' ? ' selected' : ''}>Magang</option></select></label>`);
    dashboard.querySelector('.admin-metrics article:first-child span').textContent = categoryLabel;
    dashboard.querySelector('.admin-dashboard-health')?.insertAdjacentHTML('beforebegin', `<p class="dashboard-category-note">${adminDashboardCategoryFilter === 'magang' ? 'Target aktivitas Magang mengikuti konfigurasi Magang. Status tuntas tetap memakai ambang sesuai jabatan.' : 'Ringkasan menampilkan capaian sesuai jenis LKS yang dipilih.'}</p>`);
    dashboard.querySelectorAll('[data-recap-department]').forEach((button) => {
      button.dataset.recapCategory = adminDashboardCategoryFilter;
    });
  }
}

function renderUnavailableDashboard(message) {
  if (!viewer) return;
  const role = displayRole(viewer.roles ?? []);
  if (role === 'santri') return;
  const dashboard = document.querySelector(`[data-role-panel="${role}"]`);
  dashboard.innerHTML = dashboardNotice('Ringkasan belum tersedia', message, '<button class="primary-button" type="button" data-go="recap">Coba buka rekap</button>');
}

function resetHistoryDetail() {
  historyDetailRequest += 1;
  historyRecapData = null;
  historyParticipantId = '';
  historyDetailLoading = false;
  historyDetailError = '';
  historyDetailPeriodId = '';
}

function visibleHistoryPeriods() {
  if (!historyData) return [];
  const years = historyYears.length ? historyYears : [...new Set(historyData.map((period) => String(period.start_date).slice(0, 4)))];
  if (!years.includes(historyYear)) historyYear = years[0] ?? '';
  return historyData;
}

function downloadCsv(rows, filename, { rawNumbers = false } = {}) {
  const cells = (value) => rawNumbers && typeof value === 'number'
    ? String(value)
    : `"${String(value ?? '').replaceAll('"', '""')}"`;
  const blob = new Blob([`\uFEFF${rows.map((row) => row.map(cells).join(',')).join('\n')}`], { type: 'text/csv;charset=utf-8' });
  const download = document.createElement('a');
  download.href = URL.createObjectURL(blob);
  download.download = filename;
  download.hidden = true;
  document.body.appendChild(download);
  download.click();
  download.remove();
  window.setTimeout(() => URL.revokeObjectURL(download.href), 0);
}

function csvPercentageNumber(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.round(numeric * 100) / 100 : '';
}

function downloadHistoryStatement() {
  if (!viewer?.roles?.includes('leader') || historyScope !== 'team') return;
  const periods = visibleHistoryPeriods();
  if (!periods.length) return;
  const rows = [
    ['Periode', 'Mulai', 'Berakhir', 'Jumlah anggota', 'Rata-rata capaian (%)'],
    ...periods.map((period) => [period.name, period.start_date, period.end_date, period.statement?.participant_count ?? 0, csvPercentageNumber(period.statement?.average_percentage)]),
  ];
  downloadCsv(rows, `rekap-lks-tim-${historyYear}.csv`, { rawNumbers: true });
  showToast('Rekap tahunan tim berhasil diunduh');
}

function downloadAdminAnnualStatement() {
  if (!adminAnnualHistory?.length) return;
  const matrix = adminAnnualMatrix;
  const matrixRows = matrix?.groups?.[adminAnnualMatrixTab];
  if (matrix?.periods?.length && Array.isArray(matrixRows)) {
    const isDepartmentMatrix = adminAnnualMatrixTab === 'department';
    const headers = ['No.', isDepartmentMatrix ? 'Departemen' : 'Nama', ...(isDepartmentMatrix ? [] : ['Departemen terakhir dalam rentang']), ...matrix.periods.map((period) => `${period.name} (%)`), 'Rata-rata (%)', 'Ikut periode', 'Peringkat rata-rata'];
    const rows = matrixRows.map((row, index) => [
      index + 1,
      row.name,
      ...(isDepartmentMatrix ? [] : [row.department ?? '—']),
      ...matrix.periods.map((period) => Object.prototype.hasOwnProperty.call(row.cells ?? {}, period.id) ? csvPercentageNumber(row.cells[period.id]) : '—'),
      csvPercentageNumber(row.average_percentage),
      row.period_count,
      row.rank,
    ]);
    downloadCsv([headers, ...rows], `rekap-lks-organisasi-${adminAnnualMatrixTab}-${adminAnnualRange.from}-sampai-${adminAnnualRange.to}.csv`, { rawNumbers: true });
    showToast('Rincian rekap sesuai rentang berhasil diunduh');
    return;
  }
  const rows = [
    ['Periode', 'Mulai', 'Berakhir', 'Peserta', 'Rata-rata capaian (%)', 'Tuntas', 'Belum tuntas'],
    ...adminAnnualHistory.map((period) => [period.name, period.start_date, period.end_date, period.statement?.participant_count ?? 0, csvPercentageNumber(period.statement?.average_percentage), period.statement?.tuntas_count ?? 0, period.statement?.belum_tuntas_count ?? 0]),
  ];
  downloadCsv(rows, `rekap-lks-organisasi-${adminAnnualRange.from}-sampai-${adminAnnualRange.to}.csv`, { rawNumbers: true });
  showToast('Rekap organisasi sesuai rentang berhasil diunduh');
}

function renderHistory() {
  const panel = document.querySelector('[data-view-panel="history"]');
  const isLeader = viewer?.roles?.includes('leader');
  const viewingTeam = isLeader && historyScope === 'team';
  const title = viewingTeam ? 'Riwayat tim' : 'Riwayat LKS saya';
  const description = viewingTeam
    ? 'Rekap periode tertutup untuk anggota dalam bimbingan Anda. Data dan aturan periode tetap tersimpan.'
    : 'Riwayat hanya memuat periode yang sudah ditutup. Data dan aturan periode tersebut tetap tersimpan.';
  const scopeToggle = isLeader ? `<nav class="history-scope-toggle" aria-label="Cakupan riwayat"><button class="filter-pill${viewingTeam ? ' is-on' : ''}" type="button" data-history-scope="team" aria-pressed="${viewingTeam}">Riwayat tim</button><button class="filter-pill${viewingTeam ? '' : ' is-on'}" type="button" data-history-scope="personal" aria-pressed="${!viewingTeam}">LKS saya</button></nav>` : '';
  const activePeriodNotice = !viewingTeam && activePeriod?.status === 'active'
    ? `<p class="history-active-period">Periode aktif: <strong>${escapeHtml(activePeriod.name)}</strong> masih berjalan. <button class="text-button" type="button" data-go="recap">Buka Rekap Saya</button></p>`
    : '';
  if (!historyData) {
    panel.innerHTML = `${dashboardNotice('Memuat riwayat', 'Riwayat periode tertutup sedang disiapkan.')} `;
    return;
  }

  if (!historyData.length) {
    const emptyMessage = viewingTeam
      ? 'Belum ada periode tertutup yang memiliki anggota dalam bimbingan Anda.'
      : 'Periode LKS Anda yang sudah ditutup akan tersimpan di sini.';
    const emptyAction = viewingTeam
      ? '<button class="primary-button" type="button" data-go="recap">Buka rekap tim</button>'
      : activePeriodNotice
        ? ''
        : '<button class="primary-button" type="button" data-go="lks">Buka Aktivitas Ibadah Saya</button>';
    panel.innerHTML = `<div class="page-intro"><div><h2>Belum ada riwayat periode</h2><p>${emptyMessage}</p>${activePeriodNotice}</div><div class="history-page-actions">${scopeToggle}${emptyAction}</div></div>`;
    return;
  }

  const periods = visibleHistoryPeriods();
  const selected = historyRecapData?.period?.id ?? historyDetailPeriodId;
  const years = historyYears.length ? historyYears : [...new Set(historyData.map((period) => String(period.start_date).slice(0, 4)))];
  const yearControl = years.length > 1 ? `<label class="history-year-select">Tahun riwayat<select data-history-year>${years.map((year) => `<option value="${year}"${year === historyYear ? ' selected' : ''}>${year}</option>`).join('')}</select></label>` : '';
  const annualStatement = viewingTeam ? `<section class="annual-lks-statement"><div><h3>Rekap capaian tim ${escapeHtml(historyYear)}</h3><p>Rata-rata capaian anggota dalam bimbingan Anda pada setiap periode tertutup.</p></div><button class="text-button" type="button" data-download-history-statement>Unduh CSV tim</button><div class="annual-lks-statement-list">${periods.map((period) => {
    const detail = `${period.statement?.participant_count ?? 0} anggota`;
    return `<button type="button" data-history-period="${escapeHtml(period.id)}"><span><strong>${escapeHtml(period.name)}</strong><small>${formatDate(period.start_date, true)} - ${formatDate(period.end_date, true)}</small></span><span><strong>${percentage(period.statement?.average_percentage)}</strong><small>${detail}</small></span></button>`;
  }).join('')}</div></section>` : '';
  const periodRows = periods.map((period) => `<button class="history-period-row${period.id === selected ? ' is-selected' : ''}" type="button" data-history-period="${escapeHtml(period.id)}"${period.id === selected ? ' aria-current="page"' : ''}><span><strong>${escapeHtml(period.name)}</strong><small>${formatDate(period.start_date, true)} — ${formatDate(period.end_date, true)}</small></span><span>${period.id === selected ? 'Ditinjau' : 'Lihat rekap'}</span></button>`).join('');
  const periodSelect = `<div class="history-period-control"><label class="history-period-select">Periode yang sudah ditutup<select data-history-period-select>${periods.map((period) => `<option value="${escapeHtml(period.id)}"${period.id === selected ? ' selected' : ''}>${escapeHtml(period.name)} · ${formatDate(period.end_date)}</option>`).join('')}</select></label><button class="text-button history-refresh-mobile" type="button" data-history-refresh>Muat ulang</button></div>`;
  const detail = historyDetailLoading
    ? '<p class="history-empty-detail">Menyiapkan rekap periode…</p>'
    : historyDetailError
      ? `<div class="history-error"><p>${escapeHtml(historyDetailError)}</p><button class="text-button" type="button" data-history-retry>Coba lagi</button></div>`
      : historyRecapData
        ? renderHistoryDetail(historyRecapData)
        : '<p class="history-empty-detail">Pilih periode untuk melihat rekap akhirnya.</p>';

  panel.innerHTML = `<div class="page-intro"><div><h2>${title}</h2><p>${description}</p>${activePeriodNotice}</div><div class="history-page-actions">${scopeToggle}${yearControl}<span class="history-refresh-desktop"><button class="text-button admin-refresh" type="button" data-history-refresh>Muat ulang data</button></span></div></div>${annualStatement}<section class="history-layout">${periodSelect}<nav class="history-period-list" aria-label="Daftar periode tertutup">${periodRows}</nav><section class="history-detail" aria-live="polite">${detail}</section></section>`;
}

function renderHistoryActivities(participant) {
  return renderRecapActivities(participant);
}

function renderHistoryParticipantDetail(participant, { label = 'Nilai akhir', includeExport = false } = {}) {
  const activities = renderHistoryActivities(participant);
  const grade = participant.grade ? `Predikat akhir ${escapeHtml(participant.grade)}` : 'Predikat belum terbentuk';
  const recommendation = participant.recommendation ? `<section class="recommendation-summary"><h4>Rekomendasi akhir</h4><p>Disimpan saat periode ditutup.</p><p>${escapeHtml(participant.recommendation)}</p></section>` : '';
  const exportLink = includeExport && historyRecapData?.period?.id
    ? `<a class="text-action export-pdf-link" href="${apiBase}/exports/personal/${encodeURIComponent(historyRecapData.period.id)}" data-export-pdf>Preview PDF LKS <svg><use href="#icon-arrow"/></svg></a>`
    : '';
  const startNote = participationStartNote(participant, historyRecapData?.period);
  return `<section class="history-participant-detail"><div class="history-score"><span>${escapeHtml(label)}</span><strong>${percentage(participant.final_percentage)}</strong><small>Ambang tuntas ${percentage(participant.passing_threshold)}</small>${startNote ? `<small>${escapeHtml(startNote.replace(/^ - /, ''))}</small>` : ''}<small>${grade}</small>${statusBadge(participantStatus(participant))}</div>${recommendation}${activities ? `<ul class="history-activity-list">${activities}</ul>` : '<p class="history-empty-detail">Tidak ada aktivitas yang berlaku untuk peserta ini.</p>'}${exportLink}</section>`;
}

function renderPersonalChecklistHistory(period) {
  const start = escapeHtml(period.start_date.slice(0, 10));
  const end = escapeHtml(period.end_date.slice(0, 10));
  return `<section class="history-checklist"><button type="button" class="text-button" data-history-checklist-open>Lihat checklist per tanggal</button><dialog class="admin-form-dialog history-checklist-dialog" aria-labelledby="history-checklist-title" data-history-checklist-period="${escapeHtml(period.id)}"><div class="history-checklist-modal"><div class="admin-modal-heading"><div><h2 id="history-checklist-title">Riwayat checklist</h2><p>${escapeHtml(period.name)} · Periode ditutup. Catatan hanya dapat dilihat.</p></div><button class="text-button" type="button" data-history-checklist-close>Tutup</button></div><div class="history-checklist-date"><label class="checklist-date-control">Tanggal<input type="date" data-history-checklist-date min="${start}" max="${end}" value="${start}" required></label><p>Jadwal mengikuti aturan terakhir yang tersimpan pada periode.</p></div><div class="history-checklist-results" data-history-checklist-result aria-live="polite"></div></div></dialog></section>`;
}

function renderPersonalChecklistResult(data) {
  const note = data.before_participation ? '<p>Tanggal ini sebelum mulai partisipasi Anda.</p>' : data.holiday ? '<p>Hari libur: catatan selesai tidak dihitung dalam nilai.</p>' : '';
  const rows = data.activities.map((activity) => {
    const status = activity.status === 'completed' ? 'Selesai' : activity.status === 'not_completed' ? 'Tidak selesai' : data.before_participation ? 'Belum mulai partisipasi' : activity.dispensation ? 'Dispensasi tercatat' : !activity.scheduled ? 'Tidak terjadwal menurut aturan periode terakhir' : data.holiday ? 'Hari libur' : 'Belum dicatat';
    const notes = [activity.dispensation && status !== 'Dispensasi tercatat' ? 'Dispensasi tercatat' : '', !activity.scheduled && status !== 'Tidak terjadwal menurut aturan periode terakhir' && !data.before_participation ? 'Tidak terjadwal menurut aturan periode terakhir' : '', activity.excluded_from_score ? 'Tidak dihitung dalam nilai' : ''].filter(Boolean);
    return `<li><strong>${escapeHtml(activity.name)}</strong><span>${status}${notes.length ? ` · ${escapeHtml(notes.join(' · '))}` : ''}</span></li>`;
  }).join('');
  return `<p>Catatan ${escapeHtml(formatDate(data.date, true))}</p>${note}${rows ? `<ul class="history-checklist-list">${rows}</ul>` : '<p>Tidak ada aktivitas untuk tanggal ini.</p>'}`;
}

async function loadPersonalChecklistHistory(dialog) {
  const dateSelect = dialog.querySelector('[data-history-checklist-date]');
  const date = dateSelect.value;
  const result = dialog.querySelector('[data-history-checklist-result]');
  const requestId = (Number(dialog.dataset.requestId) || 0) + 1;
  dialog.dataset.requestId = requestId;
  if (!date || !dateSelect.checkValidity()) {
    result.textContent = 'Pilih tanggal dalam periode ini.';
    result.removeAttribute('aria-busy');
    return;
  }
  result.textContent = 'Memuat catatan…';
  result.setAttribute('aria-busy', 'true');
  const isCurrent = () => dialog.isConnected && dialog.open && Number(dialog.dataset.requestId) === requestId && dateSelect.value === date;
  try {
    const response = await fetch(`${apiBase}/periods/${encodeURIComponent(dialog.dataset.historyChecklistPeriod)}/my-checklists?date=${encodeURIComponent(date)}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!response.ok) throw new Error(await apiError(response));
    const payload = await response.json();
    if (isCurrent()) result.innerHTML = renderPersonalChecklistResult(payload.data);
  } catch (error) {
    if (isCurrent()) result.innerHTML = `<p>${escapeHtml(error.message || 'Catatan belum dapat dimuat.')}</p><button class="text-button" type="button" data-history-checklist-retry>Coba lagi</button>`;
  } finally {
    if (isCurrent()) result.removeAttribute('aria-busy');
  }
}

document.addEventListener('change', (event) => {
  const date = event.target.closest('[data-history-checklist-date]');
  if (date) void loadPersonalChecklistHistory(date.closest('dialog'));
});

document.addEventListener('click', (event) => {
  const open = event.target.closest('[data-history-checklist-open]');
  if (open) {
    const dialog = open.closest('.history-checklist').querySelector('dialog');
    open.focus();
    dialog.showModal();
    dialog.querySelector('[data-history-checklist-date]').focus();
    void loadPersonalChecklistHistory(dialog);
    return;
  }
  const close = event.target.closest('[data-history-checklist-close]');
  if (close) { close.closest('dialog').close(); return; }
  const retry = event.target.closest('[data-history-checklist-retry]');
  if (retry) {
    const dialog = retry.closest('dialog');
    dialog.querySelector('[data-history-checklist-date]').focus();
    void loadPersonalChecklistHistory(dialog);
  }
});

function renderHistoryDetail(data) {
  const { period, participants, summary } = data;
  const personal = historyScope === 'personal' ? participants.find((participant) => participant.user_id === viewer?.id) : null;
  const closedAt = period.closed_at ? `<small>Ditutup ${formatDate(period.closed_at, true)}</small>` : '';
  const detailHead = `<div class="history-detail-head"><span class="status status-closed">Ditutup</span><h3>${escapeHtml(period.name)}</h3><p>${formatDate(period.start_date, true)} — ${formatDate(period.end_date, true)}</p>${closedAt}</div>`;
  if (historyScope === 'personal' && !personal) {
    return `${detailHead}<p class="history-data-mismatch">Data peserta untuk periode ini belum dapat dicocokkan. Nilai tidak ditampilkan agar tidak menyesatkan. Muat ulang data atau hubungi Admin LKS.</p>`;
  }
  const teamMembers = !personal ? [...participants].sort((left, right) => Number(left.final_percentage) - Number(right.final_percentage) || left.name.localeCompare(right.name, 'id')) : [];
  const selectedMember = teamMembers.find((participant) => participant.participant_id === historyParticipantId) ?? teamMembers[0] ?? null;
  const teamScore = `<div class="history-score"><span>Ringkasan tim</span><strong>${summary.participant_count}</strong><small>${summary.tuntas_count} tuntas · ${summary.belum_tuntas_count} belum tuntas · Rata-rata ${percentage(summary.average_percentage)}</small></div>`;
  const memberPicker = teamMembers.length ? `<section class="history-team-members"><div class="section-head"><div><h3>Capaian anggota</h3><p class="supporting-copy">Pilih anggota untuk meninjau capaian dan arahan akhirnya.</p></div></div><label class="history-member-select">Anggota<select data-history-participant-select>${teamMembers.map((participant) => `<option value="${escapeHtml(participant.participant_id)}"${participant.participant_id === selectedMember?.participant_id ? ' selected' : ''}>${escapeHtml(participant.name)} · ${percentage(participant.final_percentage)}</option>`).join('')}</select></label><div class="history-member-list" role="list">${teamMembers.map((participant) => `<button class="history-member-row${participant.participant_id === selectedMember?.participant_id ? ' is-selected' : ''}" type="button" role="listitem" data-history-participant="${escapeHtml(participant.participant_id)}" aria-pressed="${participant.participant_id === selectedMember?.participant_id}"><span><strong>${escapeHtml(participant.name)}</strong><small>${escapeHtml(participant.team ?? 'Tanpa tim')} · Ambang ${percentage(participant.passing_threshold)}</small></span><span><strong>${percentage(participant.final_percentage)}</strong>${statusBadge(participantStatus(participant))}</span></button>`).join('')}</div></section>` : '<p class="history-empty-detail">Tidak ada anggota dalam cakupan tim pada periode ini.</p>';
  const participantDetail = personal
    ? renderHistoryParticipantDetail(personal, { includeExport: true })
    : selectedMember
      ? renderHistoryParticipantDetail(selectedMember, { label: `Capaian ${selectedMember.name}` })
      : '';
  return `${detailHead}${personal ? '' : teamScore}${personal ? '' : memberPicker}${participantDetail}${personal ? renderPersonalChecklistHistory(period) : ''}`;
}

async function loadHistory({ showProgress = false } = {}) {
  if (showProgress) showPageProgress('Memuat riwayat periode…');
  try {
    const query = new URLSearchParams({ scope: viewer?.roles?.includes('leader') && historyScope === 'team' ? 'team' : 'personal' });
    if (historyYear) query.set('year', historyYear);
    const response = await fetch(`${apiBase}/periods/history?${query}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!response.ok) throw new Error(await apiError(response));
    const payload = await response.json();
    historyData = payload.data;
    historyYears = payload.meta?.available_years ?? [];
    historyYear = payload.meta?.selected_year ?? historyYears[0] ?? '';
    const periods = visibleHistoryPeriods();
    if (!periods.some((period) => period.id === historyRecapData?.period?.id)) {
      resetHistoryDetail();
      renderHistory();
      if (periods[0]) await loadHistoryRecap(periods[0].id);
      return;
    }
    renderHistory();
  } catch (error) {
    document.querySelector('[data-view-panel="history"]').innerHTML = `${dashboardNotice('Riwayat belum dapat dimuat', escapeHtml(error.message || 'Coba lagi beberapa saat lagi.'), '<button class="primary-button" type="button" data-history-refresh>Coba lagi</button>')}`;
  } finally {
    if (showProgress) hidePageProgress();
  }
}

async function loadAdminAnnualHistory() {
  if (!viewer?.roles?.includes('admin')) return;
  const requestId = ++adminAnnualRequest;
  adminAnnualError = '';
  const query = new URLSearchParams();
  query.set('matrix', '1');
  if (adminAnnualRange.from && adminAnnualRange.to) {
    query.set('from', adminAnnualRange.from);
    query.set('to', adminAnnualRange.to);
  } else if (adminAnnualYear) query.set('year', adminAnnualYear);
  try {
    const response = await fetch(`${apiBase}/periods/history${query.size ? `?${query}` : ''}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!response.ok) throw new Error(await apiError(response));
    if (requestId !== adminAnnualRequest) return;
    const payload = await response.json();
    adminAnnualHistory = payload.data ?? [];
    adminAnnualMatrix = payload.meta?.annual_matrix ?? null;
    adminAnnualMatrixSearch = '';
    adminAnnualYears = payload.meta?.available_years ?? [];
    adminAnnualYear = payload.meta?.selected_year ?? adminAnnualYears[0] ?? '';
    const selectedRange = payload.meta?.selected_range;
    if (selectedRange?.from && selectedRange?.to) {
      adminAnnualRange = { from: selectedRange.from, to: selectedRange.to };
      if (!adminAnnualDefaultRange.from) adminAnnualDefaultRange = { ...adminAnnualRange };
    }
  } catch (error) {
    if (requestId !== adminAnnualRequest) return;
    adminAnnualHistory = [];
    adminAnnualMatrix = null;
    adminAnnualError = error.message || 'Rekap tahunan belum dapat dimuat. Coba lagi.';
  }
  renderRoleDashboard();
}

async function loadHistoryRecap(periodId, trigger) {
  const requestId = ++historyDetailRequest;
  historyDetailPeriodId = periodId;
  historyDetailLoading = true;
  historyDetailError = '';
  renderHistory();
  setButtonBusy(trigger, true, 'Memuat…');
  try {
    const scope = historyScope === 'personal' ? '&scope=personal' : '';
    const response = await fetch(`${apiBase}/recap?period_id=${encodeURIComponent(periodId)}${scope}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!response.ok) throw new Error(await apiError(response));
    if (requestId !== historyDetailRequest) return;
    historyRecapData = (await response.json()).data;
    historyParticipantId = historyScope === 'team'
      ? [...historyRecapData.participants].sort((left, right) => Number(left.final_percentage) - Number(right.final_percentage) || left.name.localeCompare(right.name, 'id'))[0]?.participant_id ?? ''
      : '';
  } catch (error) {
    if (requestId !== historyDetailRequest) return;
    historyRecapData = null;
    historyDetailError = error.message || 'Rekap periode belum dapat dimuat.';
  } finally {
    if (requestId === historyDetailRequest) {
      historyDetailLoading = false;
      renderHistory();
    }
    setButtonBusy(trigger, false);
  }
}

function renderRecapUnavailable(message) {
  const safeMessage = escapeHtml(message);
  const isAdmin = viewer?.roles?.includes('admin');
  const isLeader = viewer?.roles?.includes('leader');
  const personalScope = !isAdmin && (!isLeader || recapScope === 'personal');
  const title = isAdmin ? 'Rekap belum tersedia' : personalScope ? 'Rekap Saya belum tersedia' : 'Rekap tim belum tersedia';
  const detail = isAdmin
    ? 'Belum ada periode aktif atau tertutup yang dapat direkap.'
    : personalScope
    ? 'Belum ada periode aktif atau tertutup yang terkait dengan LKS Anda.'
    : 'Belum ada anggota dalam bimbingan Anda pada periode aktif atau tertutup.';
  document.querySelector('[data-view-panel="recap"]').innerHTML = `<div class="page-intro"><div><h2>${title}</h2><p>${safeMessage}</p></div><button class="text-button" type="button" data-retry-recap>Coba lagi</button></div><p class="empty-search">${detail}</p>`;
  document.querySelector('[data-view-panel="department"]').innerHTML = `<div class="page-intro"><div><h2>Capaian departemen</h2><p>${safeMessage}</p></div></div><p class="empty-search">Coba lagi setelah periode dan peserta tersedia.</p>`;
}

function lksCategory(participant) {
  return participant.category === 'magang' ? 'magang' : 'regular';
}

function lksCategoryLabel(category) {
  return category === 'magang' ? 'Magang' : 'Reguler';
}

function participationStartNote(participant, period) {
  if (!participant?.participation_start_date || !period?.start_date || dateInputValue(participant.participation_start_date) <= dateInputValue(period.start_date)) return '';
  return ` - Mulai ${formatDate(participant.participation_start_date, true)}`;
}

function summarizeParticipants(participants) {
  const activityGroups = new Map();
  let recordingStartedCount = 0;

  participants.forEach((participant) => {
    const activities = participant.activities ?? [];
    if (activities.some((activity) => Number(activity.completed_count) > 0)) recordingStartedCount += 1;
    activities.forEach((activity) => {
      const group = activityGroups.get(activity.id) ?? { id: activity.id, name: activity.name, totalPercentage: 0, participantCount: 0 };
      group.totalPercentage += Number(activity.percentage) || 0;
      group.participantCount += 1;
      activityGroups.set(activity.id, group);
    });
  });

  const participantCount = participants.length;
  return {
    participantCount,
    averagePercentage: participantCount ? participants.reduce((total, participant) => total + (Number(participant.final_percentage) || 0), 0) / participantCount : 0,
    tuntasCount: participants.filter((participant) => participantStatus(participant) === 'tuntas').length,
    recordingStartedCount,
    activityAverages: [...activityGroups.values()]
      .map((group) => ({ ...group, averagePercentage: group.participantCount ? group.totalPercentage / group.participantCount : 0 }))
      .sort((left, right) => left.averagePercentage - right.averagePercentage || left.name.localeCompare(right.name, 'id')),
  };
}

function dashboardSummaryData(participants) {
  const summary = summarizeParticipants(participants);
  return {
    participant_count: summary.participantCount,
    average_percentage: summary.averagePercentage,
    tuntas_count: summary.tuntasCount,
    belum_tuntas_count: Math.max(summary.participantCount - summary.tuntasCount, 0),
    recording_started_count: summary.recordingStartedCount,
    activity_averages: summary.activityAverages.map((activity) => ({
      ...activity,
      average_percentage: activity.averagePercentage,
      participant_count: activity.participantCount,
    })),
    departments: reportGroups(participants, 'department').map((department) => ({
      department: department.name,
      participant_count: department.participantCount,
      average_percentage: department.averagePercentage,
      tuntas_count: department.tuntasCount,
    })),
  };
}

function recapSummaryMarkup(period, participants, personalScope, category = 'all') {
  const summary = summarizeParticipants(participants);
  const belumMulaiCount = participants.filter((participant) => Number(participant.final_percentage) === 0).length;
  const sedangBerjalanCount = Math.max(0, summary.participantCount - summary.tuntasCount - belumMulaiCount);
  const personalParticipant = personalScope ? participants[0] : null;
  if (personalParticipant) {
    const closed = period.status === 'closed';
    const tuntas = participantStatus(personalParticipant) === 'tuntas';
    const outcome = tuntas ? 'Mencapai' : 'Belum mencapai';
    const periodProgress = `${summary.tuntasCount} tuntas · ${sedangBerjalanCount} berjalan · ${belumMulaiCount} belum mulai`;
    return `<dl class="recap-summary recap-personal-summary" data-recap-summary aria-label="Ringkasan rekap"><div><dt>${closed ? 'Capaian akhir' : 'Capaian sementara'}</dt><dd>${percentage(summary.averagePercentage)}<small>${outcome} ambang ${percentage(personalParticipant.passing_threshold)} · Predikat ${closed ? 'akhir' : 'sementara'} ${escapeHtml(personalParticipant.grade ?? 'belum terbentuk')}</small></dd></div><div><dt>Catatan periode</dt><dd>${periodProgress}</dd></div></dl>`;
  }
  const grade = personalParticipant?.grade ? `Predikat ${period.status === 'closed' ? 'akhir' : 'sementara'} ${escapeHtml(personalParticipant.grade)}` : 'Predikat belum terbentuk';
  const threshold = personalParticipant
    ? `${percentage(personalParticipant.passing_threshold)} · ${grade}`
    : category === 'magang'
      ? `${percentage(period.magang_passing_threshold ?? 75)}<small class="recap-threshold-note">Minimal tuntas Magang</small>`
      : `Leader ${percentage(period.leader_passing_threshold)} · Staff Reguler ${percentage(period.staff_passing_threshold ?? 85)} · Staff Magang ${percentage(period.magang_passing_threshold ?? 75)}`;
  const thresholdLabel = personalScope ? 'Ambang · Predikat' : category === 'magang' ? 'Ambang Magang' : 'Ambang';

  return `<dl class="recap-summary" data-recap-summary aria-label="Ringkasan rekap"><div><dt>${personalScope ? 'Status' : 'Peserta'}</dt><dd>${personalScope && personalParticipant ? participantStatus(personalParticipant) === 'tuntas' ? 'Tuntas' : 'Belum tuntas' : summary.participantCount}</dd></div><div><dt>Tuntas</dt><dd>${summary.tuntasCount}</dd></div><div><dt>Berjalan</dt><dd>${sedangBerjalanCount}</dd></div><div><dt>Belum mulai</dt><dd>${belumMulaiCount}</dd></div><div><dt>${personalScope ? 'Nilai akhir' : 'Rata-rata'}</dt><dd>${percentage(summary.averagePercentage)}</dd></div><div><dt>${thresholdLabel}</dt><dd>${threshold}</dd></div></dl>`;
}

function refreshRecapSummary(participants) {
  const summary = document.querySelector('.recap-summary');
  if (!summary || !recapData) return;
  const personalScope = !viewer?.roles?.includes('admin') && (!viewer?.roles?.includes('leader') || recapScope === 'personal');
  summary.outerHTML = recapSummaryMarkup(recapData.period, participants, personalScope, recapCategoryFilter);
}

function reportDimensionLabel(dimension) {
  return { department: 'Departemen', leader: 'Leader', gender: 'Ikhwan dan Akhwat', category: 'Jenis LKS' }[dimension] ?? 'Laporan';
}

function reportGroups(participants, dimension) {
  const labels = { ikhwan: 'Ikhwan', akhwat: 'Akhwat' };
  const groups = new Map();
  participants.forEach((participant) => {
    const id = dimension === 'department'
      ? participant.department_id ?? 'unassigned'
      : dimension === 'leader'
        ? participant.leader_user_id ?? 'unassigned'
        : dimension === 'category'
          ? lksCategory(participant)
          : participant.gender ?? 'unknown';
    const label = dimension === 'department'
      ? participant.department ?? 'Tanpa departemen'
      : dimension === 'leader'
        ? participant.leader ?? 'Belum ditetapkan'
        : dimension === 'category'
          ? lksCategoryLabel(lksCategory(participant))
          : labels[participant.gender] ?? 'Tidak dicatat';
    const group = groups.get(id) ?? { id, name: label, participantCount: 0, totalPercentage: 0, tuntasCount: 0 };
    group.participantCount += 1;
    group.totalPercentage += Number(participant.final_percentage) || 0;
    group.tuntasCount += participant.final_status === 'tuntas' ? 1 : 0;
    groups.set(id, group);
  });

  return [...groups.values()]
    .map((group) => {
      const average = group.participantCount ? group.totalPercentage / group.participantCount : 0;
      return { ...group, averagePercentage: dimension === 'leader' ? Math.round((average + Number.EPSILON * 100) * 100) / 100 : average };
    })
    .sort((left, right) => right.averagePercentage - left.averagePercentage || left.name.localeCompare(right.name, 'id'));
}

function renderReportBars(groups, label, dimension) {
  if (!groups.length) return '<p class="empty-search">Belum ada peserta pada periode ini.</p>';
  const periodAttribute = dimension === 'department' && recapData?.period?.id ? ` data-recap-period-id="${escapeHtml(recapData.period.id)}"` : '';
  return `<div class="report-bar-list" aria-label="Capaian berdasarkan ${escapeHtml(label)}">${groups.map((group) => {
    const value = Math.min(Math.max(group.averagePercentage, 0), 100);
    const row = `<span><strong>${escapeHtml(group.name)}</strong><small>${group.tuntasCount} dari ${group.participantCount} tuntas${dimension === 'department' ? ' · Buka rekap' : ''}</small></span><span class="report-bar-meter" role="progressbar" aria-label="Rata-rata capaian ${escapeHtml(group.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${value}"><i style="width:${value}%"></i></span><strong>${percentage(value)}</strong>`;
    return dimension === 'department'
      ? `<button class="report-bar-row report-bar-action" type="button" data-recap-department="${escapeHtml(group.name)}"${periodAttribute} aria-label="Buka rekap ${escapeHtml(group.name)}">${row}</button>`
      : `<article class="report-bar-row" role="listitem">${row}</article>`;
  }).join('')}</div>`;
}

function renderLeaderIndividuals(participants, period, groups = [], sort = 'individual') {
  const leaders = participants.filter((participant) => participant.level === 'leader')
    .slice().sort((left, right) => left.name.localeCompare(right.name, 'id'));
  const extraGroups = groups.filter((group) => !leaders.some((leader) => leader.user_id === group.id));
  if (!leaders.length && !extraGroups.length) return '<p class="empty-search">Tidak ada peserta Leader yang disertakan dalam laporan periode ini.</p>';
  const rows = leaders.map((leader) => ({ name: leader.name, leader, group: groups.find((item) => item.id === leader.user_id) }))
    .concat(extraGroups.map((group) => ({ name: group.name, leader: null, group })))
    .sort((left, right) => {
      const score = (row) => sort === 'individual' ? row.leader?.final_percentage : row.group?.averagePercentage;
      if (sort !== 'name') {
        const a = score(left);
        const b = score(right);
        if (a == null && b != null) return 1;
        if (a != null && b == null) return -1;
        if (a != null && b != null && percentage(a) !== percentage(b)) return Number(b) - Number(a);
      }
      return left.name.localeCompare(right.name, 'id');
    });
  return `<div class="leader-report-grid" role="list" aria-label="Capaian Leader">${rows.map(({ leader, group, name }) => {
    if (!leader) return `<div role="listitem"><div class="leader-report-row"><span><strong>${escapeHtml(name)}</strong><small>${group.id === 'unassigned' ? 'Leader belum ditetapkan' : 'Leader tidak tercatat sebagai peserta'}</small></span><span></span><span class="leader-report-values"><strong>Individu —</strong><small>Tim ${percentage(group.averagePercentage)} · ${group.tuntasCount} dari ${group.participantCount} tuntas</small></span></div></div>`;
    const value = Math.min(Math.max(Number(leader.final_percentage) || 0, 0), 100);
    const status = participantStatus(leader);
    const label = status === 'belum_mulai' ? 'Belum mulai' : status === 'tuntas' ? 'Tuntas' : 'Belum tuntas';
    const team = group ? `${percentage(group.averagePercentage)} · ${group.tuntasCount} dari ${group.participantCount} tuntas` : '—';
    return `<div role="listitem"><button class="leader-report-row report-bar-action" type="button" data-go="recap" data-recap-member="${escapeHtml(leader.participant_id)}" data-recap-period-id="${escapeHtml(period.id)}"><span><strong>${escapeHtml(leader.name)}</strong><small>${escapeHtml(leader.team ?? 'Tanpa tim')} · ${label} · Ambang ${percentage(leader.passing_threshold)}</small></span><span class="report-bar-meter" aria-hidden="true"><i style="width:${value}%"></i></span><span class="leader-report-values"><strong>Individu ${percentage(value)}</strong><small>Tim ${team}</small></span></button></div>`;
  }).join('')}</div>`;
}

function renderParticipantRankings(rankings = {}) {
  const genderLabel = { ikhwan: 'Ikhwan', akhwat: 'Akhwat' };
  const list = (items) => `<ol>${items.map((participant) => `<li><button class="report-ranking-action" type="button" data-go="recap" data-recap-member="${escapeHtml(participant.participant_id)}" aria-label="Buka rekap ${escapeHtml(participant.name)}"><span>${escapeHtml(participant.name)}</span><strong>${percentage(participant.final_percentage)}</strong><small>${escapeHtml(genderLabel[participant.gender] ?? 'Tidak dicatat')} · ${escapeHtml(participant.team ?? participant.department ?? 'Tanpa tim')} · LKS ${lksCategoryLabel(lksCategory(participant))} · ${participantStatus(participant) === 'tuntas' ? 'Tuntas' : 'Belum tuntas'}</small></button></li>`).join('')}</ol>`;
  const rankingCard = (gender, direction) => {
    const ranked = rankings[gender] ?? { participant_count: 0, highest: [], lowest: [] };
    const label = genderLabel[gender];
    const items = direction === 'top' ? ranked.highest : ranked.lowest;
    const title = direction === 'top'
      ? items.length
        ? `${items.length} capaian Staff ${label} tertinggi`
        : `Capaian Staff ${label} tertinggi`
      : items.length
        ? `${items.length} capaian Staff ${label} terendah`
        : `Capaian Staff ${label} terendah`;
    const empty = ranked.participant_count
      ? 'Belum ada Staff lain untuk peringkat terendah yang terpisah.'
      : `Belum ada Staff ${label} pada periode ini.`;
    return `<div><h3>${title}</h3>${items.length ? list(items) : `<p class="report-ranking-empty">${empty}</p>`}</div>`;
  };
  return `<section class="report-rankings" aria-label="Peringkat capaian Staff menurut gender">${['ikhwan', 'akhwat'].map((gender) => rankingCard(gender, 'top')).join('')}${['ikhwan', 'akhwat'].map((gender) => rankingCard(gender, 'bottom')).join('')}</section>`;
}

function departmentReportGroups(periods, participants) {
  const groups = new Map();
  periods.forEach((item) => (item.groups?.department ?? []).forEach((group) => {
    groups.set(group.id, { id: group.id, name: group.name });
  }));
  departmentTrendDepartmentOptions.forEach((department) => {
    groups.set(department.id, { ...(groups.get(department.id) ?? {}), ...department });
  });
  reportGroups(participants, 'department').forEach((group) => {
    groups.set(group.id, { ...(groups.get(group.id) ?? {}), id: group.id, name: group.name });
  });
  return [...groups.values()].sort((left, right) => left.name.localeCompare(right.name, 'id'));
}

function departmentFollowUpActivityNames(participant) {
  return (participant.activities ?? [])
    .filter((activity) => activity.status !== 'tuntas')
    .sort((left, right) => Number(left.percentage) - Number(right.percentage))
    .slice(0, 2)
    .map((activity) => activity.name)
    .join(' · ');
}

function renderDepartmentFollowUp(groups, participants, period) {
  const periodAttribute = period.id ? ` data-recap-period-id="${escapeHtml(period.id)}"` : '';
  const cards = groups.map((group) => {
    const members = participants.filter((participant) => (participant.department_id ?? 'unassigned') === group.id);
    if (!members.length) return `<article class="department-follow-up-card"><div><h3>${escapeHtml(group.name)}</h3><span class="status status-waiting">Belum dinilai</span></div><p>Belum ada peserta pada periode ini.</p></article>`;
    const completed = members.filter((participant) => participantStatus(participant) === 'tuntas');
    if (completed.length === members.length) return `<article class="department-follow-up-card"><div><h3>${escapeHtml(group.name)}</h3><span class="status status-done">Capaian terjaga</span></div><p>Seluruh ${members.length} anggota telah tuntas. Pertahankan konsistensi pencatatan.</p><button class="text-button" type="button" data-recap-department="${escapeHtml(group.name)}"${periodAttribute}>Buka rekap departemen</button></article>`;
    const names = members
      .filter((participant) => participantStatus(participant) !== 'tuntas')
      .sort((left, right) => (Number(right.passing_threshold) - Number(right.final_percentage)) - (Number(left.passing_threshold) - Number(left.final_percentage)))
      .slice(0, 3)
      .map((participant) => {
        const gap = Math.max(Number(participant.passing_threshold) - Number(participant.final_percentage), 0);
        const activities = departmentFollowUpActivityNames(participant);
        return `<li><button class="department-follow-up-member" type="button" data-go="recap" data-recap-member="${escapeHtml(participant.participant_id)}"${periodAttribute}><strong>${escapeHtml(participant.name)}</strong><span>${percentage(participant.final_percentage)} · kurang ${percentage(gap)}${activities ? ` · ${escapeHtml(activities)}` : ''}</span></button></li>`;
      }).join('');
    return `<article class="department-follow-up-card"><div><h3>${escapeHtml(group.name)}</h3><span class="status status-open">Perlu tindak lanjut</span></div><p>${completed.length} dari ${members.length} anggota tuntas. Tinjau anggota dengan selisih ambang terbesar:</p><ol>${names}</ol><button class="text-button" type="button" data-recap-department="${escapeHtml(group.name)}"${periodAttribute}>Buka rekap departemen</button></article>`;
  }).join('');
  return `<section class="department-follow-up" aria-labelledby="department-follow-up-title"><div class="section-head"><div><h2 id="department-follow-up-title">Catatan tindak lanjut · ${escapeHtml(period.name)}</h2><p>Nama hanya ditampilkan untuk Admin pada departemen yang masih memiliki anggota belum tuntas.</p></div></div><div class="department-follow-up-grid">${cards || '<p class="report-trend-empty">Belum ada departemen untuk ditinjau.</p>'}</div></section>`;
}

function renderTrendWindowNavigation(periods) {
  const trendWindow = departmentTrendMeta ?? {};
  if (periods.length < 2) return '';
  const rangeLabel = `${periods[0].period.name}${periods.length > 1 ? ` — ${periods.at(-1).period.name}` : ''} · ${periods.length} dari ${trendWindow.total_periods ?? periods.length} periode`;
  return `<nav class="trend-window-navigation" aria-label="Navigasi rentang tren"><button class="text-button" type="button" data-department-trend-window="${escapeHtml(trendWindow.older_anchor_id ?? '')}"${trendWindow.older_anchor_id ? '' : ' disabled'}>← Periode sebelumnya</button><p aria-live="polite">${escapeHtml(rangeLabel)}</p><button class="text-button" type="button" data-department-trend-window="${escapeHtml(trendWindow.newer_anchor_id ?? '')}"${trendWindow.newer_anchor_id ? '' : ' disabled'}>Periode berikutnya →</button></nav>`;
}

function renderTrendChange(values) {
  const previous = values.at(-2);
  const latest = values.at(-1);
  const difference = previous === null || latest === null || previous === undefined || latest === undefined ? null : Math.round((latest - previous) * 10) / 10;
  const change = difference === null ? '—' : difference === 0 ? 'Tetap' : `${difference > 0 ? '↑' : '↓'} ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(Math.abs(difference))} poin persentase`;
  const changeClass = difference === null || difference === 0 ? ' is-neutral' : difference > 0 ? ' is-up' : ' is-down';
  return `<span class="department-trend-change${changeClass}" role="cell">${change}</span>`;
}

function renderAllDepartmentTrends(periods, participants) {
  const groups = departmentReportGroups(periods, participants);
  const period = recapData?.period ?? { id: '', name: 'periode yang dipilih' };
  const periodAttribute = period.id ? ` data-recap-period-id="${escapeHtml(period.id)}"` : '';
  const windowNavigation = renderTrendWindowNavigation(periods);
  const trend = departmentTrendError
    ? `<p class="report-trend-empty">${escapeHtml(departmentTrendError)} <button class="text-button" type="button" data-retry-department-trend>Coba lagi</button></p>`
    : periods.length < 2
    ? `${periods.length ? windowNavigation : ''}<p class="report-trend-empty">Tren tersedia setelah minimal dua periode memiliki data.</p>`
    : !groups.length
      ? `${windowNavigation}<p class="report-trend-empty">Belum ada departemen untuk ditampilkan pada tren ini.</p>`
      : `${windowNavigation}<p id="trend-scroll-note" class="department-trend-scroll-note">Geser tabel untuk melihat periode lain. Angka menunjukkan capaian; warna hanya membantu membandingkan nilainya.</p><div class="department-trend-table" role="table" aria-label="Tren seluruh departemen" aria-describedby="trend-scroll-note" tabindex="0"><div class="department-trend-head" role="row" style="--trend-period-columns:${periods.length}"><span role="columnheader">Departemen</span>${periods.map((item) => `<span role="columnheader">${escapeHtml(item.period.name)}</span>`).join('')}<span role="columnheader">Perubahan terakhir</span></div>${groups.map((group) => {
        const values = periods.map((item) => {
          const match = (item.groups?.department ?? []).find((candidate) => candidate.id === group.id);
          return match ? Math.min(Math.max(Number(match.average_percentage) || 0, 0), 100) : null;
        });
        const points = values.map((value, index) => {
          const tint = value === null || value === 0 ? '' : ` style="--trend-cell-tint:${Math.round(4 + value * 0.2)}%"`;
          return `<span class="department-trend-value${value === null ? ' is-empty' : value === 0 ? ' is-zero' : ' is-valued'}" role="cell"${value === null ? '' : ` aria-label="${escapeHtml(group.name)} ${escapeHtml(periods[index].period.name)} ${percentage(value)}"`}${tint}><strong>${value === null ? '—' : percentage(value)}</strong></span>`;
        }).join('');
        return `<div class="department-trend-row" role="row" style="--trend-period-columns:${periods.length}"><span role="cell"><button class="text-button" type="button" data-recap-department="${escapeHtml(group.name)}"${periodAttribute}>${escapeHtml(group.name)}</button></span>${points}${renderTrendChange(values)}</div>`;
      }).join('')}</div>`;
  return `<section class="report-trend department-trend" aria-labelledby="report-trend-title"><div class="section-head"><div><h2 id="report-trend-title">Tren seluruh departemen</h2><p>Capaian dalam rentang periode yang ditampilkan. Kolom perubahan membandingkan dua periode terakhir dalam rentang ini. Tanda — berarti departemen belum memiliki peserta pada periode tersebut.</p></div></div>${trend}</section>${renderDepartmentFollowUp(groups, participants, period)}`;
}

function renderAllGroupTrends(dimension, periods) {
  const label = { leader: 'Leader', leader_individual: 'Leader', gender: 'Ikhwan dan Akhwat', category: 'Jenis LKS' }[dimension] ?? 'Kelompok';
  const leaderToggle = ['leader', 'leader_individual'].includes(dimension) ? `<div class="leader-trend-toggle"><button class="filter-pill${dimension === 'leader_individual' ? ' is-on' : ''}" type="button" data-leader-trend-view="leader_individual" aria-pressed="${dimension === 'leader_individual'}">Individu</button><button class="filter-pill${dimension === 'leader' ? ' is-on' : ''}" type="button" data-leader-trend-view="leader" aria-pressed="${dimension === 'leader'}">Tim</button></div>` : '';
  if (departmentTrendError) return `<section class="report-trend group-trend" aria-labelledby="report-trend-title"><div class="section-head"><div><h2 id="report-trend-title">Tren ${escapeHtml(label)}</h2><p>${escapeHtml(departmentTrendError)} <button class="text-button" type="button" data-retry-department-trend>Coba lagi</button></p></div></div></section>`;
  if (periods.length < 2) return `<section class="report-trend"><h2>Tren ${escapeHtml(label)}</h2>${leaderToggle}${periods.length ? renderTrendWindowNavigation(periods) : ''}<p class="report-trend-empty">Tren tersedia setelah minimal dua periode memiliki data.</p></section>`;
  const groups = new Map();
  periods.forEach((item) => (item.groups?.[dimension] ?? []).forEach((group) => {
    groups.set(group.id, { id: group.id, name: group.name });
  }));
  const preferredOrder = dimension === 'gender' ? ['ikhwan', 'akhwat'] : dimension === 'category' ? ['regular', 'magang'] : [];
  const options = [...groups.values()].sort((left, right) => {
    if (['leader', 'leader_individual'].includes(dimension)) {
      const latest = periods[periods.length - 1].groups?.[dimension] ?? [];
      const a = latest.find((item) => item.id === left.id)?.average_percentage;
      const b = latest.find((item) => item.id === right.id)?.average_percentage;
      if (a == null && b != null) return 1;
      if (a != null && b == null) return -1;
      if (a != null && b != null && percentage(a) !== percentage(b)) return Number(b) - Number(a);
    }
    const leftOrder = preferredOrder.indexOf(left.id);
    const rightOrder = preferredOrder.indexOf(right.id);
    if (leftOrder !== rightOrder) return (leftOrder === -1 ? Infinity : leftOrder) - (rightOrder === -1 ? Infinity : rightOrder);
    return left.name.localeCompare(right.name, 'id');
  });
  if (!options.length) return `<section class="report-trend"><h2>Tren ${escapeHtml(label)}</h2>${leaderToggle}${renderTrendWindowNavigation(periods)}<p class="report-trend-empty">Belum ada data untuk ditampilkan pada tren ini.</p></section>`;
  const windowNavigation = renderTrendWindowNavigation(periods);
  const temporaryChange = ['leader', 'leader_individual'].includes(dimension) && periods.slice(-2).some((item) => item.period.status === 'active');
  const description = dimension === 'leader_individual' ? 'Nilai pribadi Leader pada setiap periode. Tanda — berarti Leader tidak tercatat pada periode tersebut.' : 'Rata-rata capaian dalam rentang periode yang ditampilkan. Tanda — berarti kelompok belum memiliki peserta pada periode tersebut.';
  return `<section class="report-trend group-trend" aria-labelledby="report-trend-title"><div class="section-head"><div><h2 id="report-trend-title">Tren ${escapeHtml(label)}</h2><p>${description} Kolom perubahan membandingkan dua periode terakhir.</p></div>${leaderToggle}</div>${windowNavigation}<p id="trend-scroll-note" class="department-trend-scroll-note">Geser tabel untuk melihat periode lain. Angka menunjukkan capaian; warna hanya membantu membandingkan nilainya.</p><div class="department-trend-table" role="table" aria-label="Tren ${escapeHtml(label)}" aria-describedby="trend-scroll-note" tabindex="0"><div class="department-trend-head" role="row" style="--trend-period-columns:${periods.length}"><span role="columnheader">${escapeHtml(label)}</span>${periods.map((item) => `<span role="columnheader">${escapeHtml(item.period.name)}</span>`).join('')}<span role="columnheader">${temporaryChange ? "Perubahan sementara" : "Perubahan terakhir"}</span></div>${options.map((group) => {
    const values = periods.map((item) => {
      const match = (item.groups?.[dimension] ?? []).find((candidate) => candidate.id === group.id);
      return match ? { value: Math.min(Math.max(Number(match.average_percentage) || 0, 0), 100), count: Number(match.participant_count) } : null;
    });
    const points = values.map((point, index) => {
      const value = point?.value ?? null;
      const tint = value === null || value === 0 ? '' : ` style="--trend-cell-tint:${Math.round(4 + value * 0.2)}%"`;
      return `<span class="department-trend-value${value === null ? ' is-empty' : value === 0 ? ' is-zero' : ' is-valued'}" role="cell"${value === null ? '' : ` aria-label="${escapeHtml(group.name)} ${escapeHtml(periods[index].period.name)} ${percentage(value)}${dimension === 'leader_individual' ? '' : ` dari ${point.count} peserta`}"`}${tint}><strong>${value === null ? '—' : percentage(value)}</strong>${value === null || dimension === 'leader_individual' ? '' : `<small>${point.count} peserta</small>`}</span>`;
    }).join('');
    return `<div class="department-trend-row" role="row" style="--trend-period-columns:${periods.length}"><span role="cell"><strong>${escapeHtml(group.name)}</strong></span>${points}${renderTrendChange(values.map((point) => point?.value ?? null))}</div>`;
  }).join('')}</div></section>`;
}

function renderReportTrend(dimension) {
  const periods = departmentTrendData.slice(-6);
  if (dimension === 'department') return renderAllDepartmentTrends(periods, recapData?.participants ?? []);
  if (['leader', 'gender', 'category'].includes(dimension)) return renderAllGroupTrends(dimension === 'leader' ? leaderTrendView : dimension, periods);
  if (periods.length < 2) return '<p class="report-trend-empty">Tren tersedia setelah minimal dua periode memiliki data.</p>';
  const groups = new Map();
  periods.forEach((item) => (item.groups?.[dimension] ?? []).forEach((group) => {
    if (!groups.has(group.id)) groups.set(group.id, { id: group.id, name: group.name });
  }));
  if (dimension === 'department') {
    departmentTrendDepartmentOptions.forEach((department) => {
      groups.set(department.id, { ...(groups.get(department.id) ?? {}), ...department });
    });
  }
  const options = [...groups.values()];
  if (dimension === 'department') options.sort((left, right) => left.name.localeCompare(right.name, 'id'));
  if (!options.length) return '<p class="report-trend-empty">Belum ada kelompok untuk ditampilkan pada tren ini.</p>';
  if (!options.some((group) => group.id === selectedTrendGroupId)) selectedTrendGroupId = options[0].id;
  const selected = options.find((group) => group.id === selectedTrendGroupId);
  const trendLabel = { department: 'Departemen', leader: 'Leader', gender: 'Gender', category: 'Jenis LKS' }[dimension] ?? 'Kelompok';
  const trendDescription = dimension === 'department'
    ? 'Perubahan capaian enam periode terakhir. Daftar memuat Departemen aktif dan riwayat enam periode terakhir. Tanda — berarti Departemen belum memiliki peserta pada periode tersebut.'
    : 'Perubahan capaian enam periode terakhir. Tanda — berarti kelompok belum memiliki peserta pada periode tersebut.';
  const points = periods.map((item) => {
    const group = (item.groups?.[dimension] ?? []).find((candidate) => candidate.id === selected.id);
    return { label: item.period.name, value: group ? Number(group.average_percentage) || 0 : null };
  });
  return `<section class="report-trend" aria-labelledby="report-trend-title"><div class="section-head"><div><h2 id="report-trend-title">Tren bulanan</h2><p>${trendDescription}</p></div><label class="report-period-control">${trendLabel}<select data-trend-group>${options.map((group) => `<option value="${escapeHtml(group.id)}"${group.id === selected.id ? ' selected' : ''}>${escapeHtml(group.name)}</option>`).join('')}</select></label></div><div class="report-trend-bars" role="list" aria-label="Tren ${escapeHtml(selected.name)}">${points.map((point) => `<div class="report-trend-point" role="listitem"><strong>${point.value === null ? '—' : percentage(point.value)}</strong><span class="report-trend-meter">${point.value === null ? '' : `<i style="height:${Math.max(point.value, 2)}%"></i>`}</span><small>${escapeHtml(point.label)}</small></div>`).join('')}</div></section>`;
}

function renderRecapActivities(participant) {
  return participant.activities?.map((activity) => `<li><span><strong>${escapeHtml(activity.name)}</strong><small>Selesai ${escapeHtml(activity.completed_count)} dari target berlaku ${escapeHtml(activity.target_count)} kali · minimum ${escapeHtml(activity.minimum_target_count)} kali${activity.configured_target_count != null ? ` · target aturan ${escapeHtml(activity.configured_target_count)} kali` : ''}</small></span><span>${statusBadge(activity.status)}<strong>${percentage(activity.percentage)}</strong></span></li>`).join('') ?? '';
}

function openRecapDetail(participantId) {
  const participant = recapData?.participants.find((item) => item.participant_id === participantId);
  if (!participant || !recapData) return;

  const activities = renderRecapActivities(participant);
  const closed = recapData.period.status === 'closed';
  const recommendation = participant.recommendation
    ? `<section class="recommendation-summary"><h4>${closed ? 'Rekomendasi akhir' : 'Arahan periode ini'}</h4>${closed ? '<p>Disimpan saat periode ditutup.</p>' : ''}<p>${escapeHtml(participant.recommendation)}</p></section>`
    : '';
  const personalExport = participant.user_id === viewer?.id && canUsePersonalLks(viewer?.roles ?? [])
    ? `<a class="text-action export-pdf-link" href="${apiBase}/exports/personal/${encodeURIComponent(recapData.period.id)}" data-export-pdf>Preview PDF LKS <svg><use href="#icon-arrow"/></svg></a>`
    : '';

  adminFormDialog.classList.remove('is-period-config', 'is-activity-rules', 'is-activity-rule-focus', 'is-checklist-correction');
  adminFormDialog.dataset.returnView = 'recap';
  adminFormDialogContent.innerHTML = `<section class="admin-modal-form recap-detail-modal"><div class="admin-modal-heading"><div><h2 id="admin-form-dialog-title">Rincian capaian</h2><p>${escapeHtml(participant.name)} · ${escapeHtml(participant.team ?? 'Tanpa tim')} · ${escapeHtml(recapData.period.name)}</p></div><button class="text-button" type="button" data-close-admin-modal>Tutup</button></div><div class="admin-modal-fields"><section class="history-participant-detail"><div class="history-score"><span>Nilai akhir</span><strong>${percentage(participant.final_percentage)}</strong><small>Ambang tuntas ${percentage(participant.passing_threshold)}</small>${statusBadge(participantStatus(participant))}</div>${recommendation}${activities ? `<ul class="history-activity-list">${activities}</ul>` : '<p class="history-empty-detail">Tidak ada aktivitas yang berlaku untuk peserta ini.</p>'}${personalExport}</section></div><div class="admin-modal-actions"><button class="primary-button" type="button" data-close-admin-modal>Tutup</button></div></section>`;
  const participationNote = participationStartNote(participant, recapData.period);
  if (participationNote) adminFormDialogContent.querySelector('.admin-modal-heading p')?.append(participationNote);
  adminFormDialog.showModal();
  adminFormDialog.querySelector('[data-close-admin-modal]')?.focus();
}

function renderReportPdfControls(period, participants) {
  const departments = new Map();
  participants.forEach((participant) => {
    const id = participant.department_id ?? 'unassigned';
    if (!departments.has(id)) departments.set(id, participant.department ?? 'Tanpa departemen');
  });
  const options = [...departments.entries()].sort((a, b) => a[1].localeCompare(b[1], 'id'));
  if (reportPdfState.periodId !== period.id) reportPdfState = { periodId: period.id, type: 'all', department: options[0]?.[0] ?? '' };
  else if (!options.some(([id]) => id === reportPdfState.department)) reportPdfState.department = '';
  const query = new URLSearchParams();
  if (reportPdfState.type !== 'all') query.set('report', reportPdfState.type);
  if (reportPdfState.type === 'department' && reportPdfState.department) query.set('department_id', reportPdfState.department);
  if (reportPdfState.type === 'leaders') query.set('sort', leaderReportSort);
  const noDepartment = reportPdfState.type === 'department' && !reportPdfState.department;
  const typeOptions = [['all', 'Seluruh organisasi'], ['department', 'Per departemen'], ['leaders', 'Seluruh Leader'], ['staff', 'Peringkat Staff Ikhwan dan Akhwat']];
  return `<div class="report-pdf-controls"><label class="report-period-control">Jenis rekap<select data-report-pdf-type>${typeOptions.map(([id, name]) => `<option value="${id}"${reportPdfState.type === id ? ' selected' : ''}>${name}</option>`).join('')}</select></label><label class="report-period-control report-pdf-department"${reportPdfState.type === 'department' ? '' : ' hidden'}>Departemen<select data-report-pdf-department>${reportPdfState.department ? '' : '<option value="" selected>Pilih departemen</option>'}${options.map(([id, name]) => `<option value="${escapeHtml(id)}"${reportPdfState.department === id ? ' selected' : ''}>${escapeHtml(name)}</option>`).join('')}</select></label><a class="primary-button export-pdf-link" href="${apiBase}/admin/exports/periods/${encodeURIComponent(period.id)}/spreadsheet${query.size ? `?${escapeHtml(query.toString())}` : ''}" data-report-pdf-link data-export-spreadsheet${noDepartment ? ' hidden' : ''}>Preview Excel Rekap</a><span data-report-pdf-empty${noDepartment ? '' : ' hidden'}>${options.length ? 'Pilih departemen untuk melanjutkan.' : 'Tidak ada departemen untuk periode ini.'}</span></div>`;
}

function updateReportPdfControls(container) {
  const type = container.querySelector('[data-report-pdf-type]').value;
  const department = container.querySelector('[data-report-pdf-department]').value;
  reportPdfState.type = type;
  reportPdfState.department = department;
  const link = container.querySelector('[data-report-pdf-link]');
  const noDepartment = type === 'department' && !department;
  container.querySelector('.report-pdf-department').hidden = type !== 'department';
  container.querySelector('[data-report-pdf-empty]').hidden = !noDepartment;
  link.hidden = noDepartment;
  const url = new URL(link.href);
  url.search = '';
  if (type !== 'all') url.searchParams.set('report', type);
  if (type === 'department' && department) url.searchParams.set('department_id', department);
  if (type === 'leaders') url.searchParams.set('sort', leaderReportSort);
  link.href = url.toString();
}

document.addEventListener('change', (event) => {
  if (event.target.matches('[data-report-pdf-type], [data-report-pdf-department]')) updateReportPdfControls(event.target.closest('.report-pdf-controls'));
});

function renderRecapViews() {
  const recapPanel = document.querySelector('[data-view-panel="recap"]');
  const departmentPanel = document.querySelector('[data-view-panel="department"]');
  if (!recapData) return;

  const { period, participants } = recapData;
  const isAdmin = viewer?.roles?.includes('admin');
  const isLeader = viewer?.roles?.includes('leader');
  const personalScope = !isAdmin && (!isLeader || recapScope === 'personal');
  const canExportIndividual = viewer?.roles?.includes('admin');
  const canCorrect = viewer?.roles?.includes('admin') && period.status === 'active';
  const recapRows = participants.map((participant, index) => {
    const actions = canExportIndividual
      ? `<span class="organization-row-actions recap-row-actions"><a class="text-button organization-row-action" href="${apiBase}/admin/exports/periods/${encodeURIComponent(period.id)}/participants/${encodeURIComponent(participant.participant_id)}" data-export-pdf>Preview PDF</a>${canCorrect ? `<button class="text-button organization-row-action" type="button" data-open-checklist-correction="${escapeHtml(participant.participant_id)}">Lihat &amp; koreksi</button>` : ''}</span>`
      : `<span class="organization-row-actions recap-row-actions"><button class="text-button organization-row-action" type="button" data-open-recap-detail="${escapeHtml(participant.participant_id)}">Lihat rincian</button></span>`;
    const recommendation = participant.recommendation ? `<details class="recap-recommendation"><summary>Lihat arahan</summary><p>${escapeHtml(participant.recommendation)}</p></details>` : '';
    const department = participant.department ?? 'Tanpa departemen';
    const finalStatus = participantStatus(participant);
    return `<div class="table-row recap-row" data-participant-id="${escapeHtml(participant.participant_id)}" data-member="${escapeHtml(`${participant.name} ${department}`)}" data-status="${escapeHtml(finalStatus)}" data-gender="${escapeHtml(participant.gender)}" data-category="${lksCategory(participant)}" data-department="${escapeHtml(department)}" data-team="${escapeHtml(participant.team ?? '')}"><div class="member-cell"><span class="person-initials tone-${['one', 'two', 'three', 'four'][index % 4]}">${escapeHtml(initials(participant.name))}</span><div><strong>${escapeHtml(participant.name)}</strong><small>${escapeHtml(participant.team ?? 'Tanpa tim')} · Leader: ${escapeHtml(participant.leader ?? 'Belum ditetapkan')}</small></div></div><span class="recap-department"><small>Departemen</small>${escapeHtml(department)}</span><strong class="recap-score"><small>Nilai akhir</small>${percentage(participant.final_percentage)}</strong><span class="recap-status">${statusBadge(finalStatus)}<small>Ambang ${percentage(participant.passing_threshold)}</small>${recommendation}</span>${actions}</div>`;
  }).join('');
  const periodOption = (item) => `<option value="${escapeHtml(item.id)}"${item.id === period.id ? ' selected' : ''}>${escapeHtml(item.name)}${item.status === 'closed' ? ' · Ditutup' : ' · Aktif'}</option>`;
  const activePeriodOptions = recapPeriods.filter((item) => item.status === 'active');
  const closedPeriodOptions = recapPeriods.filter((item) => item.status === 'closed');
  const periodOptions = [
    activePeriodOptions.length ? `<optgroup label="Periode aktif">${activePeriodOptions.map(periodOption).join('')}</optgroup>` : '',
    closedPeriodOptions.length ? `<optgroup label="Riwayat periode">${closedPeriodOptions.map(periodOption).join('')}</optgroup>` : '',
  ].join('');
  const departments = [...new Set(participants.map((participant) => participant.department ?? 'Tanpa departemen'))].sort((left, right) => left.localeCompare(right, 'id'));
  const teams = [...new Set(participants.map((participant) => participant.team).filter(Boolean))].sort((left, right) => left.localeCompare(right, 'id'));
  if (!departments.includes(recapDepartmentFilter)) recapDepartmentFilter = '';
  if (!teams.includes(recapTeamFilter)) recapTeamFilter = '';
  const departmentFilter = canExportIndividual ? `<label class="recap-filter-control recap-department-filter">Departemen<select data-recap-department-select><option value="">Semua departemen</option>${departments.map((department) => `<option value="${escapeHtml(department)}"${department === recapDepartmentFilter ? ' selected' : ''}>${escapeHtml(department)}</option>`).join('')}</select></label>` : '';
  const teamFilter = isLeader && !personalScope && teams.length > 1 ? `<label class="recap-filter-control recap-team-filter">Tim<select data-recap-team-select><option value="">Semua tim</option>${teams.map((team) => `<option value="${escapeHtml(team)}"${team === recapTeamFilter ? ' selected' : ''}>${escapeHtml(team)}</option>`).join('')}</select></label>` : '';
  const focusedParticipant = participants.find((participant) => participant.participant_id === recapMemberFocus);
  if (recapMemberFocus && !focusedParticipant) recapMemberFocus = '';
  const focusNotice = focusedParticipant ? `<p class="recap-focus-note">Menampilkan ${escapeHtml(focusedParticipant.name)}. <button class="text-button" type="button" data-clear-recap-member>Tampilkan semua</button></p>` : '';
  const recapSummary = recapSummaryMarkup(period, participants, personalScope, recapCategoryFilter);
  const title = isAdmin ? 'Perkembangan anggota' : personalScope ? 'Rekap Saya' : 'Perkembangan tim';
  const description = personalScope
    ? `${period.name} · Nilai, aktivitas, dan arahan LKS Anda.`
    : `${period.name} · Rekap anggota dalam bimbingan Anda.`;
  const scopeToggle = isLeader ? `<nav class="history-scope-toggle recap-scope-toggle" aria-label="Cakupan rekap"><button class="filter-pill${personalScope ? '' : ' is-on'}" type="button" data-recap-scope="team" aria-pressed="${!personalScope}">Tim Saya</button><button class="filter-pill${personalScope ? ' is-on' : ''}" type="button" data-recap-scope="personal" aria-pressed="${personalScope}">LKS Saya</button></nav>` : '';
  const periodState = period.status === 'closed' ? '<p class="recap-period-state"><span class="status status-closed">Periode ditutup</span> Data final dan capaian tidak dapat diubah.</p>' : '';
  const pageActions = scopeToggle ? `<div class="recap-page-actions">${scopeToggle}</div>` : '';
  const filters = personalScope ? '' : `<div class="recap-filter-toolbar" role="search" aria-label="Cari dan filter anggota"><label class="search-field"><svg aria-hidden="true"><use href="#icon-search"/></svg><span class="sr-only">Cari anggota</span><input id="member-search" type="search" aria-label="Cari anggota" placeholder="Cari nama anggota" /></label><label class="recap-filter-control">Periode<select data-recap-period>${periodOptions}</select></label>${departmentFilter}${teamFilter}<label class="recap-filter-control">Status<select data-recap-status-select><option value="all">Semua status</option><option value="perlu_perhatian">Perlu perhatian</option><option value="belum_mulai">Belum mulai</option><option value="tuntas">Tuntas</option></select></label><label class="recap-filter-control">Gender<select data-recap-gender-select><option value="all">Semua gender</option><option value="ikhwan">Ikhwan</option><option value="akhwat">Akhwat</option></select></label><button class="text-button recap-filter-reset" type="button" data-reset-recap-filters disabled>Reset filter</button></div>`;

  recapPanel.innerHTML = `<div class="page-intro recap-intro"><div><h2>${title}</h2><p>${escapeHtml(description)}</p>${periodState}</div>${pageActions}</div>${recapSummary}${filters}${personalScope ? '' : '<p class="filter-result-count" id="recap-filter-results" role="status" aria-live="polite"></p>'}${focusNotice}<section class="recap-table${personalScope ? ' is-personal-recap' : ''}" aria-label="${personalScope ? 'Rekap saya' : 'Rekap anggota'}"><div class="table-head"><span>${personalScope ? 'LKS Saya' : 'Santri Karya'}</span><span>Departemen</span><span>Nilai</span><span>Status</span><span>Aksi</span></div><div id="recap-rows">${recapRows || `<p class="empty-search">${personalScope ? 'Belum ada data LKS pada periode ini.' : 'Belum ada anggota dalam cakupan tim pada periode ini.'}</p>`}</div></section><p class="empty-search" id="empty-search" hidden>Tidak ada anggota yang sesuai dengan pencarian atau filter tersebut.</p>`;
  recapPanel.querySelectorAll('.recap-row').forEach((row) => {
    const participant = participants.find((item) => item.participant_id === row.dataset.participantId);
    const note = participationStartNote(participant, period);
    if (note) row.querySelector('.member-cell small')?.append(note);
  });

  if (!personalScope) {
    const recapCategoryControl = `<label class="recap-filter-control">Jenis LKS<select data-recap-category-select><option value="all">Semua jenis LKS</option><option value="regular"${recapCategoryFilter === 'regular' ? ' selected' : ''}>Reguler</option><option value="magang"${recapCategoryFilter === 'magang' ? ' selected' : ''}>Magang</option></select></label>`;
    recapPanel.querySelector('[data-reset-recap-filters]')?.insertAdjacentHTML('beforebegin', recapCategoryControl);
    filterRecapRows();
  }

  if (!viewer?.roles?.includes('admin')) {
    departmentPanel.innerHTML = `<div class="page-intro"><div><h2>Capaian departemen</h2><p>Ringkasan lintas departemen tersedia untuk Admin.</p></div></div><p class="empty-search">Gunakan akun Admin untuk melihat perbandingan capaian tiap departemen.</p>`;
    return;
  }

  const reportGroupsForDimension = reportGroups(participants, selectedReportDimension);
  const reportLabel = reportDimensionLabel(selectedReportDimension);
  const tabs = ['department', 'leader', 'gender', 'category'].map((dimension) => `<button class="report-tab${selectedReportDimension === dimension ? ' is-active' : ''}" type="button" role="tab" aria-selected="${selectedReportDimension === dimension}" data-report-dimension="${dimension}">${reportDimensionLabel(dimension)}</button>`).join('');
  const rankings = selectedReportDimension === 'gender' ? renderParticipantRankings(recapData.rankings) : '';
  const reportHeading = selectedReportDimension === 'leader' ? 'Capaian Leader' : `Capaian ${reportLabel}`;
  const reportExplanation = selectedReportDimension === 'leader' ? 'Nilai pribadi dan rata-rata kelompok. Tim — berarti tidak ada kelompok tercatat. Pilih nama untuk membuka rekap.' : 'Rata-rata nilai akhir per kelompok.';
  const reportPeriodDescription = period.status === 'closed'
    ? `${period.name} · Hasil akhir periode yang sudah ditutup. Pilih tab untuk membandingkan kelompok.`
    : `${period.name} · Capaian sementara yang tercatat hingga hari ini. Pilih tab untuk membandingkan kelompok.`;
  departmentPanel.classList.toggle('leader-capture', selectedReportDimension === 'leader' && leaderCaptureMode);
  departmentPanel.innerHTML = `<div class="page-intro report-intro"><div><h2>Laporan periode</h2><p>${escapeHtml(reportPeriodDescription)}</p></div><div class="report-page-actions"><label class="report-period-control">Periode<select data-recap-period>${periodOptions}</select></label>${renderReportPdfControls(period, participants)}${selectedReportDimension === 'leader' ? `<button class="text-button" type="button" data-leader-capture aria-pressed="${leaderCaptureMode}">${leaderCaptureMode ? 'Tampilan normal' : 'Tampilan ringkas'}</button>` : ''}</div></div><nav class="report-tabs" role="tablist" aria-label="Dimensi laporan">${tabs}</nav><section class="report-overview" aria-live="polite"><div class="section-head${selectedReportDimension === 'leader' ? ' leader-report-heading' : ''}"><div><h2>${escapeHtml(reportHeading)}</h2><p>${escapeHtml(reportExplanation)}</p></div>${selectedReportDimension === 'leader' ? `<label class="report-period-control leader-report-sort">Urutkan berdasarkan<select data-leader-report-sort><option value="individual"${leaderReportSort === 'individual' ? ' selected' : ''}>Individu tertinggi</option><option value="team"${leaderReportSort === 'team' ? ' selected' : ''}>Tim tertinggi</option><option value="name"${leaderReportSort === 'name' ? ' selected' : ''}>Nama A-Z</option></select></label>` : ''}</div>${selectedReportDimension === 'leader' ? renderLeaderIndividuals(participants, period, reportGroupsForDimension, leaderReportSort) : renderReportBars(reportGroupsForDimension, reportLabel, selectedReportDimension)}</section>${rankings}${renderReportTrend(selectedReportDimension)}`;
}

async function loadRecap(periodId = '', { showProgress = true, scope = viewer?.roles?.includes('leader') ? recapScope : 'personal' } = {}) {
  const requestId = ++recapRequest;
  departmentTrendRequest += 1;
  recapAbortController?.abort();
  recapAbortController = new AbortController();
  const { signal } = recapAbortController;
  if (showProgress) showPageProgress('Memuat rekap…');
  try {
    if (viewer?.roles?.includes('leader')) recapScope = scope === 'personal' ? 'personal' : 'team';
    const recapQuery = new URLSearchParams();
    if (periodId) recapQuery.set('period_id', periodId);
    if (!viewer?.roles?.includes('admin')) recapQuery.set('scope', scope);
    const recapUrl = `${apiBase}/recap${recapQuery.size ? `?${recapQuery}` : ''}`;
    const trendUrl = `${apiBase}/department-trends${periodId ? `?period_id=${encodeURIComponent(periodId)}` : ''}`;
    const [response, trendResponse, roleTrendResponse] = await Promise.all([
      fetch(recapUrl, { headers: { Accept: 'application/json' }, credentials: 'same-origin', signal }),
      viewer?.roles?.includes('admin') ? fetch(trendUrl, { headers: { Accept: 'application/json' }, credentials: 'same-origin', signal }) : Promise.resolve(null),
      canUsePersonalLks(viewer?.roles ?? []) ? fetch(`${apiBase}/role-trends`, { headers: { Accept: 'application/json' }, credentials: 'same-origin', signal }) : Promise.resolve(null),
    ]);
    if (response.status === 404 && periodId) {
      if (requestId !== recapRequest) return;
      showToast('Periode yang dipilih sudah tidak tersedia. Menampilkan periode yang tersedia.', 'error');
      return loadRecap('', { showProgress, scope });
    }
    if (!response.ok) throw new Error(await apiError(response));
    if (requestId !== recapRequest) return;
    recapData = (await response.json()).data;
    recapPeriods = recapData.periods ?? [recapData.period];
    if (trendResponse?.ok) {
      const trendPayload = await trendResponse.json();
      departmentTrendData = trendPayload.data ?? [];
      departmentTrendDepartmentOptions = trendPayload.meta?.department_options ?? [];
      departmentTrendMeta = trendPayload.meta?.trend_window ?? null;
      departmentTrendError = '';
    } else {
      departmentTrendData = [];
      departmentTrendDepartmentOptions = [];
      departmentTrendMeta = null;
      departmentTrendError = trendResponse ? 'Tren departemen belum dapat dimuat.' : '';
    }
    roleTrendData = roleTrendResponse?.ok ? (await roleTrendResponse.json()).data : [];
    roleTrendError = roleTrendResponse && !roleTrendResponse.ok
      ? 'Tren belum dapat dimuat. Coba lagi beberapa saat lagi.'
      : '';
    renderPersonalRecap();
    renderRecapViews();
    renderRoleDashboard();
    void loadAdminAnnualHistory();
  } catch (error) {
    if (requestId !== recapRequest || error.name === 'AbortError') return;
    recapData = null;
    renderRecapUnavailable(error.message || 'Data rekap belum dapat dimuat.');
    renderUnavailableDashboard(error.message || 'Data rekap belum dapat dimuat.');
  } finally {
    if (requestId === recapRequest && showProgress) hidePageProgress();
  }
}

async function loadDepartmentTrendWindow(anchorPeriodId, trigger) {
  if (!anchorPeriodId || !viewer?.roles?.includes('admin')) return;
  const requestId = ++departmentTrendRequest;
  setButtonBusy(trigger, true, 'Memuat…');
  try {
    const response = await fetch(`${apiBase}/department-trends?period_id=${encodeURIComponent(anchorPeriodId)}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!response.ok) throw new Error(await apiError(response));
    if (requestId !== departmentTrendRequest) return;
    const payload = await response.json();
    departmentTrendData = payload.data ?? [];
    departmentTrendDepartmentOptions = payload.meta?.department_options ?? [];
    departmentTrendMeta = payload.meta?.trend_window ?? null;
    departmentTrendError = '';
    renderRecapViews();
  } catch (error) {
    if (requestId !== departmentTrendRequest) return;
    departmentTrendError = 'Tren departemen belum dapat dimuat.';
    renderRecapViews();
    showToast(error.message, 'error');
  } finally {
    setButtonBusy(trigger, false);
  }
}

async function persistChecklist(button) {
  if (participantId === null) {
    showToast('Checklist belum dapat diisi pada periode ini.');
    return;
  }
  if (activePeriod?.recording_available !== true) {
    showToast(activePeriod?.recording_enabled ? 'Pencatatan hanya dibuka selama rentang periode.' : 'Pencatatan LKS sedang dijeda oleh Admin.', 'error');
    return;
  }

  const checklistDate = selectedChecklistDate;
  const activityId = button.dataset.activityId;
  const saveKey = checklistSaveErrorKey(activityId, checklistDate);
  const dashboardRequestAtStart = dashboardRequest;
  if (checklistSaveLocks.has(saveKey)) return;

  const complete = !button.classList.contains('quick-check')
    ? !button.closest('.checklist-item').classList.contains('is-done')
    : !button.classList.contains('is-done');
  checklistSaveLocks.add(saveKey);
  setChecklistSaveError(activityId, '', checklistDate);
  setChecklistSaving(activityId, true, checklistDate);
  setSaving(true);

  try {
    const response = await fetch(`${apiBase}/checklists`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) },
      body: JSON.stringify({ period_activity_id: activityId, participant_id: participantId, checklist_date: checklistDate, is_completed: complete }),
    });

    if (!response.ok) throw new Error(await apiError(response));

    const savedChecklist = (await response.json()).data;
    syncChecklist(activityId, savedChecklist.is_completed, checklistDate);
    if (checklistDate === selectedChecklistDate && dashboardRequest === dashboardRequestAtStart) {
      await loadDashboard({ date: checklistDate, reloadRecap: false });
    }
    if (checklistSaveLocks.size === 1) setSaving(false, savedChecklist.is_completed ? 'Dicatat barusan' : 'Perubahan tersimpan');
  } catch (error) {
    if (checklistSaveLocks.size === 1) setSaving(false, 'Gagal disimpan', 'error');
    const message = error.message || 'Perubahan belum tersimpan. Periksa koneksi lalu coba lagi.';
    setChecklistSaveError(activityId, message, checklistDate);
    showToast(message, 'error');
  } finally {
    checklistSaveLocks.delete(saveKey);
    setChecklistSaving(activityId, false, checklistDate);
    setChecklistSaveError(activityId, checklistSaveErrors.get(saveKey) ?? '', checklistDate);
  }
}

quickChecks.addEventListener('click', (event) => {
  const button = event.target.closest('.quick-check[data-activity-id]');
  if (button) persistChecklist(button);
});

fullChecklist.addEventListener('click', (event) => {
  const bulkChecklist = event.target.closest('[data-open-bulk-checklist]');
  if (bulkChecklist) {
    openBulkChecklist(bulkChecklist.dataset.openBulkChecklist);
    return;
  }
  const button = event.target.closest('.square-check[data-activity-id]');
  if (button) persistChecklist(button);
});

document.addEventListener('change', (event) => {
  if (event.target.matches('[data-bulk-checklist-date]')) {
    bulkChecklistState?.invalidDates.delete(event.target.value);
    updateBulkChecklistSelection(event.target.form);
    return;
  }
  if (event.target.matches('[data-bulk-checklist-month]')) showBulkChecklistMonth(event.target.form, event.target.value);
});

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-bulk-checklist-select], [data-bulk-checklist-clear]');
  if (!button) return;
  const form = button.closest('[data-admin-form="bulk-checklist"]');
  if (!form) return;
  bulkChecklistState?.invalidDates.clear();
  if (button.hasAttribute('data-bulk-checklist-select')) setAllBulkChecklistDates(form, true);
  else {
    bulkChecklistState?.selectedDates.clear();
    form.querySelectorAll('[data-bulk-checklist-date]').forEach((input) => { input.checked = false; });
    updateBulkChecklistSelection(form);
  }
});

document.addEventListener('click', async (event) => {
  if (event.target.closest('[data-checklist-today]')) loadDashboard({ date: todayIso(), reloadRecap: false });
  const trigger = event.target.closest('[data-open-menstruation-dispensation]');
  if (trigger) {
    if (!activeParticipant?.id || !activePeriod?.id) {
      setButtonBusy(trigger, true, 'Memuat…');
      const loaded = await loadDashboard({ date: selectedChecklistDate, reloadRecap: false });
      setButtonBusy(trigger, false);
      if (!loaded) return;
    }
    if (!activeParticipant?.id || !activePeriod?.id) {
      showToast('Dispensasi belum tersedia untuk periode aktif ini. Hubungi Admin LKS bila Anda belum terdaftar sebagai peserta.', 'error');
      return;
    }
    try {
      if (!openAdminFormModal('menstruation-dispensation')) {
        showToast('Dialog dispensasi belum dapat dibuka. Coba lagi beberapa saat.', 'error');
      }
    } catch (error) {
      console.error('Dialog dispensasi tidak dapat dibuka.', error);
      showToast('Dialog dispensasi belum dapat dibuka. Muat ulang halaman lalu coba kembali.', 'error');
    }
  }
});

document.addEventListener('click', async (event) => {
  const remove = event.target.closest('[data-delete-menstruation-dispensation]');
  if (!remove) return;
  const confirmed = await confirmAction({ title: 'Hapus dispensasi?', message: 'Tanggal ini akan kembali dihitung untuk aktivitas yang berlaku.', confirmLabel: 'Hapus dispensasi', tone: 'danger' });
  if (!confirmed) return;
  setButtonBusy(remove, true, 'Menghapus…');
  try {
    const response = await fetch(`${apiBase}/menstruation-dispensations/${encodeURIComponent(remove.dataset.deleteMenstruationDispensation)}`, { method: 'DELETE', credentials: 'same-origin', headers: { Accept: 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) } });
    if (!response.ok) throw new Error(await apiError(response));
    adminFormDialog.close();
    showToast('Dispensasi dihapus');
    loadDashboard({ date: selectedChecklistDate, showProgress: false, reloadRecap: true });
  } catch (error) { showToast(error.message || 'Dispensasi belum dapat dihapus.', 'error'); } finally { setButtonBusy(remove, false); }
});

document.addEventListener('click', async (event) => {
  const remove = event.target.closest('[data-delete-admin-dispensation]');
  if (!remove) return;
  const form = remove.closest('[data-admin-form="admin-dispensation"]');
  const reason = form?.elements.reason?.value.trim();
  if (!reason) return setFormError(form, 'Alasan koreksi wajib diisi sebelum dispensasi dihapus.');
  const confirmed = await confirmAction({ title: 'Hapus dispensasi?', message: 'Tanggal ini akan kembali dihitung untuk aktivitas yang berlaku.', confirmLabel: 'Hapus dispensasi', tone: 'danger' });
  if (!confirmed) return;
  setFormError(form);
  setButtonBusy(remove, true, 'Menghapus…');
  try {
    const response = await fetch(`${apiBase}/admin/periods/${encodeURIComponent(form.dataset.periodId)}/participants/${encodeURIComponent(form.dataset.participantId)}/menstruation-dispensations/${encodeURIComponent(remove.dataset.deleteAdminDispensation)}`, { method: 'DELETE', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) }, body: JSON.stringify({ reason }) });
    if (!response.ok) throw await apiFormError(response);
    showToast('Dispensasi berhasil dihapus');
    await loadChecklistCorrectionContext(form.dataset.correctionDate);
  } catch (error) { setFormError(form, error.message || 'Dispensasi belum dapat dihapus.', error.fieldErrors); } finally { setButtonBusy(remove, false); }
});

function displayRole(roles) {
  if (roles.includes('admin')) return 'admin';
  if (roles.includes('leader')) return 'leader';
  return 'santri';
}

function hasConfiguredRole(roles) {
  return roles.some((role) => ['admin', 'leader', 'santri'].includes(role));
}

function canView(view, roles) {
  const isAdmin = roles.includes('admin');
  const isLeader = roles.includes('leader');
  const hasPersonalLks = canUsePersonalLks(roles);
  return {
    dashboard: true,
    account: true,
    lks: hasPersonalLks,
    recap: isAdmin || hasPersonalLks,
    department: isAdmin,
    history: hasPersonalLks,
    settings: isAdmin,
    organization: isAdmin,
    people: isAdmin,
    periods: isAdmin,
    'period-detail': isAdmin,
    activities: isAdmin,
    calendar: isAdmin,
    documents: isAdmin,
  }[view] ?? false;
}

function applyViewerIdentity(currentViewer) {
  const roles = currentViewer.roles ?? [];
  recapScope = roles.includes('leader') ? 'team' : 'personal';
  if (!hasConfiguredRole(roles)) {
    document.querySelector('#account-name').textContent = currentViewer.name;
    document.querySelector('#account-role').textContent = 'Akses belum dikonfigurasi';
    navButtons.forEach((button) => { button.hidden = !['dashboard', 'account'].includes(button.dataset.view); });
    document.querySelectorAll('.nav-admin, .admin-only, [data-role-panel]').forEach((item) => { item.hidden = true; });
    document.querySelector('[data-view-panel="dashboard"]').innerHTML = dashboardNotice(
      'Akses LKS belum siap',
      'Akun Anda belum memiliki peran LKS. Hubungi Admin LKS agar akses Santri Karya dapat diaktifkan, lalu muat ulang halaman ini.',
    );
    openView('dashboard', { scroll: false, load: false });
    finishInitialBoot();
    return;
  }
  const role = displayRole(roles);
  const roleLabels = { santri: 'Santri Karya', leader: 'Leader', admin: 'Admin' };
  document.querySelector('#account-name').textContent = currentViewer.name;
  document.querySelector('#account-role').textContent = roleLabels[role];
  document.querySelectorAll('[data-role-panel]').forEach((panel) => { panel.hidden = panel.dataset.rolePanel !== role; });
  navButtons.forEach((button) => {
    button.hidden = !canView(button.dataset.view, roles);
  });
  document.querySelectorAll('[data-view="recap"] span').forEach((label) => {
    label.textContent = role === 'santri' && !label.closest('.mobile-nav') ? 'Rekap Saya' : 'Rekap';
  });
  document.querySelectorAll('.nav-admin, .admin-only').forEach((item) => { item.hidden = !roles.includes('admin'); });
  historyData = null;
  historyYears = [];
  resetHistoryDetail();
  historyScope = roles.includes('leader') ? 'team' : 'personal';
  historyYear = '';
  adminAnnualHistory = null;
  adminAnnualYear = '';
  adminAnnualYears = [];
  adminAnnualRange = { from: '', to: '' };
  adminAnnualDefaultRange = { from: '', to: '' };
  adminAnnualMatrix = null;
  adminAnnualMatrixTab = 'ikhwan';
  adminAnnualError = '';
  renderHistory();

  const requestedView = viewFromLocation();
  if (requestedView !== 'dashboard' && canOpenView(requestedView, roles)) {
    restorePeriodSelection(requestedView);
    openView(requestedView, { scroll: false, syncLocation: false });
    finishInitialBoot({ hideProgress: false });
    return;
  }
  if (requestedView !== 'dashboard') updateViewLocation('dashboard', { replace: true });
  openView('dashboard', { scroll: false, load: false, syncLocation: false });
  finishInitialBoot();
}

async function logout() {
  setButtonBusy(logoutButton, true, 'Keluar…');
  try {
    const response = await fetch('/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) },
    });
    if (!response.ok) throw new Error('Sesi belum dapat diakhiri. Coba lagi.');
    window.location.assign('/login');
  } catch (error) {
    showToast(error.message, 'error');
    setButtonBusy(logoutButton, false);
  }
}

async function requestLogout() {
  const confirmed = await confirmAction({
    title: 'Keluar dari LKS?',
    message: 'Anda akan keluar dari sesi pada perangkat ini. Masuk kembali diperlukan untuk melanjutkan pencatatan.',
    confirmLabel: 'Keluar',
  });
  if (confirmed) logout();
}

logoutButton.addEventListener('click', requestLogout);

function accountPasswordField(id, name, label, autocomplete, minimumLength = false) {
  return `<label class="account-field">${label}<span class="account-password-control"><input id="${id}" name="${name}" type="password"${minimumLength ? ' minlength="8"' : ''} autocomplete="${autocomplete}" required><button type="button" class="account-password-toggle" data-toggle-account-password="${id}" aria-label="Tampilkan ${label.toLowerCase()}" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.8"/></svg></button></span></label>`;
}

function renderAccount(data) {
  accountData = data;
  const panel = document.querySelector('[data-view-panel="account"]');
  const isAdmin = viewer?.roles?.includes('admin');
  const mustChangePassword = Boolean(data.must_change_password);
  const intro = mustChangePassword
    ? 'Password ini dibuat sementara oleh Admin. Ganti password Anda terlebih dahulu sebelum menggunakan LKS.'
    : isAdmin
    ? 'Kelola identitas akun dan keamanan password Anda. Pengaturan data serta akses akun lain tersedia di menu Pengaturan.'
    : 'Kelola identitas akun dan keamanan password Anda. Penempatan, level jabatan, dan status akun diatur oleh Admin LKS.';
  const requirement = mustChangePassword ? '<p class="account-required-notice" role="alert">Password sementara wajib diganti sebelum Anda dapat membuka atau mencatat LKS.</p>' : '';
  panel.innerHTML = `<div class="page-intro account-intro"><div><h2>Akun Saya</h2><p>${intro}</p>${requirement}</div></div><div class="account-layout">${mustChangePassword ? '' : `<section class="account-section" aria-labelledby="account-profile-title"><div class="account-section-intro"><h2 id="account-profile-title">Informasi akun</h2><p>Nama dan email dipakai untuk identitas serta proses masuk ke LKS.</p></div><form class="account-form" data-account-form="profile"><div class="account-fields"><label class="account-field">Nama<input name="name" maxlength="150" autocomplete="name" value="${escapeHtml(data.name)}" required></label><label class="account-field">Email<input name="email" type="email" maxlength="255" autocomplete="email" value="${escapeHtml(data.email)}" required></label></div><div class="account-actions"><button class="primary-button" type="submit">Simpan informasi</button></div></form></section>`}<section class="account-section" aria-labelledby="account-password-title"><div class="account-section-intro"><h2 id="account-password-title">Ganti password</h2><p>Masukkan password saat ini sebelum memilih password baru.</p></div><form class="account-form" data-account-form="password"><div class="account-fields">${accountPasswordField('account-current-password', 'current_password', 'Password saat ini', 'current-password')}${accountPasswordField('account-password', 'password', 'Password baru', 'new-password', true)}${accountPasswordField('account-password-confirmation', 'password_confirmation', 'Konfirmasi password baru', 'new-password', true)}</div><p class="account-help">Password baru minimal 8 karakter dan harus memuat huruf besar-kecil, angka, serta simbol.</p><div class="account-actions"><button class="primary-button" type="submit">Perbarui password</button></div></form></section></div>`;
  if (mustChangePassword) requestAnimationFrame(() => panel.querySelector('#account-current-password')?.focus());
}

async function loadAccount({ showProgress = false } = {}) {
  const panel = document.querySelector('[data-view-panel="account"]');
  if (showProgress) showPageProgress('Memuat akun…');
  panel.setAttribute('aria-busy', 'true');
  try {
    const response = await fetch(`${apiBase}/account`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!response.ok) throw new Error(await apiError(response));
    renderAccount((await response.json()).data);
  } catch (error) {
    panel.innerHTML = `${dashboardNotice('Akun belum dapat dimuat', error.message || 'Coba lagi beberapa saat lagi.', '<button class="primary-button" type="button" data-account-refresh>Coba lagi</button>')}`;
  } finally {
    panel.removeAttribute('aria-busy');
    if (showProgress) hidePageProgress();
  }
}

async function submitAccountForm(form) {
  const type = form.dataset.accountForm;
  const endpoint = type === 'password' ? '/account/password' : '/account/profile';
  const payload = Object.fromEntries(new FormData(form).entries());
  setFormError(form);
  setFormBusy(form, true, type === 'password' ? 'Memperbarui…' : 'Menyimpan…');
  try {
    const response = await fetch(`${apiBase}${endpoint}`, {
      method: 'PUT', credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw await apiFormError(response);
    const data = (await response.json()).data;
    if (type === 'profile') {
      accountData = { ...accountData, ...data };
      viewer = { ...viewer, name: data.name };
      document.querySelector('#account-name').textContent = data.name;
      renderAccount(accountData);
      showToast('Informasi akun diperbarui');
      return;
    }
    form.reset();
    accountData = { ...accountData, must_change_password: false };
    renderAccount(accountData);
    showToast('Password berhasil diperbarui');
    void loadDashboard({ reloadRecap: false });
  } catch (error) {
    const message = error.message || 'Perubahan akun belum dapat disimpan. Coba lagi.';
    setFormError(form, message, error.fieldErrors);
    showToast(message, 'error');
  } finally {
    setFormBusy(form, false);
  }
}

document.addEventListener('submit', (event) => {
  const annualRangeForm = event.target.closest('[data-admin-annual-range]');
  if (annualRangeForm) {
    event.preventDefault();
    const from = annualRangeForm.elements.from.value;
    const to = annualRangeForm.elements.to.value;
    if (to < from) {
      showToast('Tanggal sampai tidak boleh lebih awal dari tanggal mulai.', 'error');
      return;
    }
    adminAnnualRange = { from, to };
    adminAnnualHistory = null;
    adminAnnualMatrix = null;
    renderRoleDashboard();
    void loadAdminAnnualHistory();
    return;
  }
  const form = event.target.closest('[data-account-form]');
  if (!form) return;
  event.preventDefault();
  submitAccountForm(form);
});

document.addEventListener('click', (event) => {
  const toggle = event.target.closest('[data-toggle-account-password]');
  if (toggle) {
    const input = document.querySelector(`#${CSS.escape(toggle.dataset.toggleAccountPassword)}`);
    if (!input) return;
    const visible = input.type === 'text';
    input.type = visible ? 'password' : 'text';
    toggle.setAttribute('aria-pressed', String(!visible));
    toggle.setAttribute('aria-label', `${visible ? 'Tampilkan' : 'Sembunyikan'} ${input.closest('label')?.childNodes[0]?.textContent?.trim() ?? 'password'}`);
    input.focus({ preventScroll: true });
    return;
  }
  if (event.target.closest('[data-account-refresh]')) loadAccount({ showProgress: true });
});

document.addEventListener('input', (event) => {
  if (event.target.matches('#member-search')) filterRecapRows();
  if (event.target.matches('[data-checklist-date]')) {
    const { value, min, max } = event.target;
    if (!value || (min && value < min) || (max && value > max)) {
      event.target.value = selectedChecklistDate;
      showToast('Tanggal pencatatan hanya tersedia sampai hari ini.', 'error');
      return;
    }
    loadDashboard({ date: value, reloadRecap: false });
  }
});

function filterRecapRows() {
  const search = document.querySelector('#member-search');
  if (!search) return;
  const term = search.value.toLowerCase().trim();
  const status = document.querySelector('[data-recap-status-select]')?.value ?? 'all';
  const gender = document.querySelector('[data-recap-gender-select]')?.value ?? 'all';
  const category = document.querySelector('[data-recap-category-select]')?.value ?? 'all';
  const department = document.querySelector('[data-recap-department-select]')?.value ?? '';
  const team = document.querySelector('[data-recap-team-select]')?.value ?? '';
  const visibleParticipantIds = new Set();
  let visible = 0;
  document.querySelectorAll('#recap-rows .table-row').forEach((row) => {
    const statusMatches = status === 'all'
      || (status === 'perlu_perhatian' && row.dataset.status !== 'tuntas')
      || row.dataset.status === status;
    const matches = row.dataset.member.toLowerCase().includes(term)
      && statusMatches
      && (gender === 'all' || row.dataset.gender === gender)
      && (category === 'all' || row.dataset.category === category)
      && (!department || row.dataset.department === department)
      && (!team || row.dataset.team === team)
      && (!recapMemberFocus || row.dataset.participantId === recapMemberFocus);
    row.hidden = !matches;
    if (matches) {
      visible += 1;
      visibleParticipantIds.add(row.dataset.participantId);
    }
  });
  const empty = document.querySelector('#empty-search');
  if (empty) empty.hidden = visible !== 0;
  const resultCount = document.querySelector('#recap-filter-results');
  if (resultCount) resultCount.textContent = `Menampilkan ${visible} dari ${document.querySelectorAll('#recap-rows .table-row').length} anggota.`;
  if (recapData) refreshRecapSummary(recapData.participants.filter((participant) => visibleParticipantIds.has(participant.participant_id)));
  updateRecapFilterReset();
}

function updateRecapFilterReset() {
  const reset = document.querySelector('[data-reset-recap-filters]');
  if (!reset) return;

  const hasFilter = Boolean(
    document.querySelector('#member-search')?.value
    || document.querySelector('[data-recap-status-select]')?.value !== 'all'
    || document.querySelector('[data-recap-gender-select]')?.value !== 'all'
    || document.querySelector('[data-recap-category-select]')?.value !== 'all'
    || document.querySelector('[data-recap-department-select]')?.value
    || document.querySelector('[data-recap-team-select]')?.value
    || recapMemberFocus,
  );
  reset.disabled = !hasFilter;
}

document.addEventListener('click', (event) => {
  if (event.target.closest('[data-retry-recap]')) {
    loadRecap('', { showProgress: true });
    return;
  }
  const recapDetail = event.target.closest('[data-open-recap-detail]');
  if (recapDetail) {
    openRecapDetail(recapDetail.dataset.openRecapDetail);
    return;
  }
  if (event.target.closest('[data-retry-role-trend]')) {
    loadRecap('', { showProgress: false });
    return;
  }
  if (event.target.closest('[data-retry-department-trend]')) {
    loadRecap(recapData?.period?.id ?? '', { showProgress: false });
    return;
  }
  const trendWindowButton = event.target.closest('[data-department-trend-window]');
  if (trendWindowButton?.dataset.departmentTrendWindow) {
    return loadDepartmentTrendWindow(trendWindowButton.dataset.departmentTrendWindow, trendWindowButton);
  }
  if (event.target.closest('[data-clear-recap-member]')) {
    recapMemberFocus = '';
    filterRecapRows();
    event.target.closest('.recap-focus-note')?.remove();
    return;
  }
  if (event.target.closest('[data-reset-recap-filters]')) {
    const search = document.querySelector('#member-search');
    const status = document.querySelector('[data-recap-status-select]');
    const gender = document.querySelector('[data-recap-gender-select]');
    const category = document.querySelector('[data-recap-category-select]');
    const department = document.querySelector('[data-recap-department-select]');
    const team = document.querySelector('[data-recap-team-select]');
    if (search) search.value = '';
    if (status) status.value = 'all';
    if (gender) gender.value = 'all';
    if (category) category.value = 'all';
    if (department) department.value = '';
    if (team) team.value = '';
    recapDepartmentFilter = '';
    recapTeamFilter = '';
    recapCategoryFilter = '';
    recapMemberFocus = '';
    document.querySelector('.recap-focus-note')?.remove();
    filterRecapRows();
    return;
  }
  const spreadsheetDownload = event.target.closest('[data-download-spreadsheet-preview]');
  if (spreadsheetDownload) {
    const download = document.createElement('a');
    download.href = pdfPreviewObjectUrl;
    download.download = pdfPreviewFilename;
    download.hidden = true;
    document.body.append(download);
    download.click();
    download.remove();
    return;
  }
  const spreadsheetLink = event.target.closest('[data-export-spreadsheet]');
  if (spreadsheetLink) {
    event.preventDefault();
    void previewSpreadsheet(spreadsheetLink);
    return;
  }
  const pdfPreviewDownload = event.target.closest('[data-download-pdf-preview]');
  if (pdfPreviewDownload) {
    downloadPdfPreview();
    return;
  }
  const pdfPreviewClose = event.target.closest('[data-close-pdf-preview]');
  if (pdfPreviewClose) {
    closePdfPreview();
    return;
  }
  const exportLink = event.target.closest('[data-export-pdf]');
  if (exportLink) {
    event.preventDefault();
    void previewPdf(exportLink);
    return;
  }
  if (event.target.closest('[data-leader-capture]')) {
    leaderCaptureMode = !leaderCaptureMode;
    renderRecapViews();
    document.querySelector('[data-leader-capture]')?.focus();
    return;
  }
  const leaderTrendButton = event.target.closest('[data-leader-trend-view]');
  if (leaderTrendButton) {
    leaderTrendView = leaderTrendButton.dataset.leaderTrendView === 'leader' ? 'leader' : 'leader_individual';
    renderRecapViews();
    document.querySelector(`[data-leader-trend-view="${leaderTrendView}"]`)?.focus();
    return;
  }
  const reportTab = event.target.closest('[data-report-dimension]');
  if (reportTab) {
    selectedReportDimension = reportTab.dataset.reportDimension;
    selectedTrendGroupId = '';
    renderRecapViews();
    return;
  }
  if (event.target.closest('[data-admin-annual-refresh]')) {
    adminAnnualHistory = null;
    adminAnnualMatrix = null;
    renderRoleDashboard();
    void loadAdminAnnualHistory();
    return;
  }
  if (event.target.closest('[data-admin-annual-reset]')) {
    adminAnnualRange = { ...adminAnnualDefaultRange };
    adminAnnualHistory = null;
    adminAnnualMatrix = null;
    renderRoleDashboard();
    void loadAdminAnnualHistory();
    return;
  }
  if (event.target.closest('[data-download-admin-annual-statement]')) {
    downloadAdminAnnualStatement();
    return;
  }
  const annualMatrixTab = event.target.closest('[data-admin-annual-matrix-tab]');
  if (annualMatrixTab) {
    adminAnnualMatrixTab = annualMatrixTab.dataset.adminAnnualMatrixTab;
    adminAnnualMatrixSearch = '';
    renderRoleDashboard();
    return;
  }
  const adminAnnualPeriod = event.target.closest('[data-admin-annual-period]');
  if (adminAnnualPeriod) {
    recapMemberFocus = '';
    openView('recap', { load: false });
    loadRecap(adminAnnualPeriod.dataset.adminAnnualPeriod);
    return;
  }
  const departmentAction = event.target.closest('[data-recap-department]');
  if (departmentAction) {
    recapDepartmentFilter = departmentAction.dataset.recapDepartment;
    recapCategoryFilter = ['regular', 'magang'].includes(departmentAction.dataset.recapCategory) ? departmentAction.dataset.recapCategory : '';
    if (departmentAction.dataset.recapPeriodId) {
      recapMemberFocus = '';
      openView('recap', { load: false });
      loadRecap(departmentAction.dataset.recapPeriodId);
      return;
    }
    openView('recap');
    return;
  }
  const recapScopeButton = event.target.closest('[data-recap-scope]');
  if (recapScopeButton) {
    recapScope = recapScopeButton.dataset.recapScope;
    recapMemberFocus = '';
    recapTeamFilter = '';
    return loadRecap('', { showProgress: true, scope: recapScope });
  }
});

document.addEventListener('change', (event) => {
  if (event.target.matches('[data-recap-period]')) loadRecap(event.target.value, { showProgress: false });
  if (event.target.matches('[data-recap-department-select]')) {
    recapDepartmentFilter = event.target.value;
    filterRecapRows();
  }
  if (event.target.matches('[data-recap-team-select]')) {
    recapTeamFilter = event.target.value;
    filterRecapRows();
  }
  if (event.target.matches('[data-recap-category-select]')) {
    recapCategoryFilter = event.target.value;
    filterRecapRows();
  }
  if (event.target.matches('[data-admin-dashboard-category]')) {
    adminDashboardCategoryFilter = event.target.value;
    renderRoleDashboard();
  }
  if (event.target.matches('[data-admin-annual-year]')) {
    adminAnnualYear = event.target.value;
    adminAnnualHistory = null;
    adminAnnualMatrix = null;
    renderRoleDashboard();
    void loadAdminAnnualHistory();
  }
  if (event.target.matches('[data-recap-status-select], [data-recap-gender-select]')) filterRecapRows();
  if (event.target.matches('[data-history-year]')) {
    historyYear = event.target.value;
    resetHistoryDetail();
    historyData = null;
    loadHistory({ showProgress: true });
  }
  if (event.target.matches('[data-history-period-select]')) loadHistoryRecap(event.target.value);
  if (event.target.matches('[data-history-participant-select]')) {
    historyParticipantId = event.target.value;
    renderHistory();
  }
  if (event.target.matches('[data-trend-group]')) {
    selectedTrendGroupId = event.target.value;
    renderRecapViews();
  }
});

document.addEventListener('input', (event) => {
  if (!event.target.matches('[data-admin-annual-matrix-search]')) return;
  const caret = event.target.selectionStart ?? event.target.value.length;
  adminAnnualMatrixSearch = event.target.value;
  renderRoleDashboard();
  const input = document.querySelector('[data-admin-annual-matrix-search]');
  input?.focus();
  input?.setSelectionRange(caret, caret);
});

const settingRoutes = { 'Kelola periode': 'periods', 'Kelola aktivitas': 'activities', 'Kelola Santri': 'people' };
document.querySelectorAll('.settings-grid .text-action').forEach((button) => button.addEventListener('click', () => openView(settingRoutes[button.textContent.trim()])));
document.querySelectorAll('[data-demo]').forEach((button) => button.addEventListener('click', () => showToast(`${button.dataset.demo} tersedia setelah integrasi backend`)));
const adminListState = { organization: { page: 1, search: '', departmentId: '', teamId: '', status: '', level: '', category: '' }, people: { page: 1, search: '', departmentId: '', teamId: '', status: '', level: '', category: '', needsEmploymentStartedOn: false }, periods: { page: 1, search: '' }, activities: { page: 1, search: '', ruleFocus: 'regular' }, calendar: { year: new Date().getFullYear() }, participants: { page: 1, search: '', departmentId: '', teamId: '', checklistStatus: '', category: '' } };
let latestAdminRequest = 0;
let activePeriodParticipants = null;

function adminOptions(items, selected = '') {
  return `<option value="">Pilih</option>${items.map((item) => `<option value="${escapeHtml(item.id)}"${item.id === selected ? ' selected' : ''}>${escapeHtml(item.name)}</option>`).join('')}`;
}

function weekdayValues(value = []) {
  return Array.isArray(value)
    ? value.map(Number)
    : String(value ?? '').replace(/[{}]/g, '').split(',').filter(Boolean).map(Number);
}

function weekdayPicker(selected = [], fieldName = 'allowed_weekdays') {
  const activeDays = weekdayValues(selected);
  const days = [[1, 'Sen'], [2, 'Sel'], [3, 'Rab'], [4, 'Kam'], [5, 'Jum'], [6, 'Sab'], [7, 'Min']];
  return `<fieldset class="weekday-picker"><legend>Jadwal pencatatan</legend><small>Kosongkan semua bila aktivitas dapat dicatat setiap hari.</small><span>${days.map(([value, label]) => `<label><input type="checkbox" name="${fieldName}" value="${value}"${activeDays.includes(value) ? ' checked' : ''}> ${label}</label>`).join('')}</span></fieldset>`;
}

function ruleList(value, fallback) {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== 'string' || value === '') return fallback;
  return value.replace(/[{}]/g, '').split(',').filter(Boolean);
}

function activityRuleLabel(activity) {
  const target = activity.target_count ?? activity.default_target_count;
  const minimum = activity.minimum_target_count ?? activity.default_minimum_target_count ?? target;
  const magangTarget = activity.magang_target_count ?? activity.default_magang_target_count;
  const magangMinimum = activity.magang_minimum_target_count ?? activity.default_magang_minimum_target_count ?? magangTarget;
  const weekly = activity.max_per_week ? ` · maksimal ${activity.max_per_week} kali/pekan` : '';
  const targets = activity.lks_category === 'magang'
    ? `Target Magang ${minimum}–${target} kali`
    : magangTarget
    ? `Reguler ${minimum}–${target} · Magang ${magangMinimum}–${magangTarget} kali`
    : `Target ${minimum}–${target} kali`;
  return `${targets}${weekly} · Jadwal ${activityScheduleLabel(activity)}`;
}

function activityScheduleLabel(activity) {
  const days = [...new Set(weekdayValues(activity.allowed_weekdays))].sort((left, right) => left - right);
  if (!days.length) return 'setiap hari';
  if (days.join(',') === '1,2,3,4,5') return 'Senin–Jumat';
  const labels = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
  return days.map((day) => labels[day - 1]).filter(Boolean).join(', ');
}

function activityAudience(activity) {
  const genders = ruleList(activity.applicable_genders_list ?? activity.applicable_genders, ['ikhwan', 'akhwat']).map((value) => value === 'ikhwan' ? 'Ikhwan' : 'Akhwat').join(', ');
  const levels = ruleList(activity.applicable_levels_list ?? activity.applicable_levels, ['leader', 'staff']).map((value) => value === 'leader' ? 'Leader' : 'Staff').join(', ');
  return `${genders} · ${levels}`;
}

function periodCategoryRules(activity, magang) {
  const prefix = magang ? 'magang_' : '';
  const target = activity[`${prefix}target_count`] ?? activity.target_count;
  const minimum = activity[`${prefix}minimum_target_count`] ?? activity.minimum_target_count ?? target;
  const weekly = activity[`${prefix}max_per_week`];
  const schedule = activityScheduleLabel({ allowed_weekdays: activity[`${prefix}allowed_weekdays`] });
  const genders = ruleList(activity[`${prefix}applicable_genders_list`] ?? activity[`${prefix}applicable_genders`], ['ikhwan', 'akhwat']).map((item) => item === 'ikhwan' ? 'Ikhwan' : 'Akhwat').join(', ') || 'Tidak ada';
  const levels = ruleList(activity[`${prefix}applicable_levels_list`] ?? activity[`${prefix}applicable_levels`], ['leader', 'staff']).map((item) => item === 'leader' ? 'Leader' : 'Staff').join(', ') || 'Tidak ada';
  const active = magang ? activity.magang_is_active : activity.regular_is_active;
  const fallbackNote = magang && activity.magang_minimum_target_count == null ? `<small>Minimum memakai aturan Reguler.${Number(minimum) > Number(target) ? ' Minimum tuntas dibatasi target maksimum.' : ''}</small>` : '';
  const targetLabel = Number(minimum) > Number(target) ? `Maksimum ${escapeHtml(target)} kali; minimum acuan ${escapeHtml(minimum)} kali` : `${escapeHtml(minimum)}–${escapeHtml(target)} kali`;
  return `<div class="period-activity-rule"><strong>${magang ? 'Magang' : 'Reguler'}</strong><dl><div><dt>Status</dt><dd>${active ? 'Aktif' : 'Tidak aktif'}</dd></div><div><dt>Target</dt><dd>${targetLabel}${fallbackNote}</dd></div><div><dt>Batas pekan</dt><dd>${weekly == null ? 'Tidak dibatasi' : `${escapeHtml(weekly)} kali`}</dd></div><div><dt>Jadwal</dt><dd>${escapeHtml(schedule)}</dd></div><div><dt>Sasaran</dt><dd>${escapeHtml(genders)} · ${escapeHtml(levels)}</dd></div><div><dt>Dispensasi</dt><dd>${activity[`${prefix}menstruation_exempt`] ? 'Berlaku' : 'Tidak berlaku'}</dd></div></dl></div>`;
}

function isPeriodActivityActive(activity) {
  return Boolean(activity.is_active || activity.magang_is_active);
}

function isMasterActivityActive(activity) {
  return Boolean(activity.is_active || activity.default_magang_is_active);
}

function periodActivityStatusLabel(activity) {
  const categories = [];
  if (activity.regular_is_active ?? activity.is_active) categories.push('Reguler');
  if (activity.magang_is_active) categories.push('Magang');
  return categories.length ? `Aktif: ${categories.join(' & ')}` : 'Nonaktif';
}

function masterActivityRuleSummary(activity, focus) {
  const target = activity.default_target_count;
  const minimum = activity.default_minimum_target_count ?? target;
  if (!target) return '<span>Belum diatur</span>';
  const magang = focus === 'magang';
  const categoryTarget = magang ? activity.default_magang_target_count ?? Math.max(1, Math.round(target * 0.75)) : target;
  const categoryMinimum = magang ? activity.default_magang_minimum_target_count ?? Math.max(1, Math.round(minimum * 0.75)) : minimum;
  return `<strong>Maksimal ${escapeHtml(categoryTarget)} kali</strong><small>Minimal tuntas ${escapeHtml(categoryMinimum)} kali</small>`;
}

function audiencePicker(genders = ['ikhwan', 'akhwat'], levels = ['leader', 'staff'], genderField = 'applicable_genders', levelField = 'applicable_levels') {
  const selectedGenders = ruleList(genders, ['ikhwan', 'akhwat']);
  const selectedLevels = ruleList(levels, ['leader', 'staff']);
  return `<fieldset class="activity-audience-picker"><legend>Berlaku untuk</legend><span><label><input type="checkbox" name="${genderField}" value="ikhwan"${selectedGenders.includes('ikhwan') ? ' checked' : ''}> Ikhwan</label><label><input type="checkbox" name="${genderField}" value="akhwat"${selectedGenders.includes('akhwat') ? ' checked' : ''}> Akhwat</label></span><span><label><input type="checkbox" name="${levelField}" value="leader"${selectedLevels.includes('leader') ? ' checked' : ''}> Leader</label><label><input type="checkbox" name="${levelField}" value="staff"${selectedLevels.includes('staff') ? ' checked' : ''}> Staff</label></span></fieldset>`;
}

function magangAudiencePicker(genders = ['ikhwan', 'akhwat'], genderField = 'magang_applicable_genders') {
  const selectedGenders = ruleList(genders, ['ikhwan', 'akhwat']);
  return `<fieldset class="activity-audience-picker"><legend>Jenis kelamin peserta</legend><span><label><input type="checkbox" name="${genderField}" value="ikhwan"${selectedGenders.includes('ikhwan') ? ' checked' : ''}> Ikhwan</label><label><input type="checkbox" name="${genderField}" value="akhwat"${selectedGenders.includes('akhwat') ? ' checked' : ''}> Akhwat</label></span><small>Berlaku untuk seluruh peserta Magang (Staff).</small></fieldset>`;
}

function parseHolidayImportEntries(value) {
  const holidays = [];
  const errors = [];
  const dates = new Set();
  String(value ?? '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).forEach((line, index) => {
    const rowNumber = index + 1;
    const values = line.split(',').map((item) => item.trim());
    while (values.at(-1) === '') values.pop();
    const [holiday_date, name, type, ...extra] = values;
    const normalizedType = String(type ?? '').toLowerCase().replace(/[\s-]+/g, '_');
    const parsedDate = new Date(`${holiday_date}T00:00:00Z`);
    const mappedType = ['tanggal_merah', 'public_holiday', 'libur_nasional'].includes(normalizedType)
      ? 'public_holiday'
      : ['cuti_bersama', 'collective_leave'].includes(normalizedType)
        ? 'collective_leave'
        : null;
    const isDate = /^\d{4}-\d{2}-\d{2}$/.test(holiday_date ?? '') && !Number.isNaN(parsedDate.valueOf()) && parsedDate.toISOString().slice(0, 10) === holiday_date;
    if (values.length !== 3 || extra.length || !isDate || !name || !mappedType || dates.has(holiday_date)) {
      errors.push(rowNumber);
      return;
    }
    dates.add(holiday_date);
    holidays.push({ holiday_date, name, type: mappedType });
  });
  return { holidays, errors };
}

function periodActivityConfigurationFields(period) {
  const activities = period.period_activities ?? [];
  if (!activities.length) return '<p class="admin-form-note">Belum ada aktivitas pada periode ini. Tambahkan aktivitas terlebih dahulu.</p>';

  const activityButtons = activities.map((activity, index) => `<button class="period-config-nav-item${index === 0 ? ' is-selected' : ''}" type="button" data-period-config-select="${escapeHtml(activity.id)}" aria-pressed="${index === 0 ? 'true' : 'false'}"><strong>${escapeHtml(activity.activity_name_snapshot)}</strong><small>${periodActivityStatusLabel(activity)} · Pilih untuk atur target dan aturan</small></button>`).join('');
  const activityForms = activities.map((activity, index) => {
    const magangTarget = activity.magang_target_count ?? Math.max(1, Math.round(activity.target_count * 0.75));
    const magangMinimum = activity.magang_minimum_target_count ?? Math.max(1, Math.round((activity.minimum_target_count ?? activity.target_count) * 0.75));
    const regularRules = `<label>Maksimal per pekan<input type="number" min="1" value="${activity.max_per_week ?? ''}" data-max-per-week><small>Kosongkan bila tidak dibatasi.</small></label><label class="admin-modal-checkbox"><input type="checkbox" data-is-active${activity.is_active ? ' checked' : ''}> Aktif untuk Reguler</label><div class="period-weekday-control">${weekdayPicker(activity.allowed_weekdays, 'allowed_weekdays')}</div>${audiencePicker(activity.applicable_genders_list ?? activity.applicable_genders, activity.applicable_levels_list ?? activity.applicable_levels)}<label class="admin-modal-checkbox"><input type="checkbox" data-menstruation-exempt${activity.menstruation_exempt ? ' checked' : ''}> Berlaku dispensasi menstruasi untuk Akhwat</label>`;
    const magangRules = `<label>Maksimal per pekan<input type="number" min="1" value="${activity.magang_max_per_week ?? ''}" data-magang-max-per-week><small>Kosongkan bila tidak dibatasi.</small></label><label class="admin-modal-checkbox"><input type="checkbox" data-magang-is-active${activity.magang_is_active ? ' checked' : ''}> Aktif untuk Magang</label><div class="period-weekday-control">${weekdayPicker(activity.magang_allowed_weekdays, 'magang_allowed_weekdays')}</div>${magangAudiencePicker(activity.magang_applicable_genders_list ?? activity.magang_applicable_genders, 'magang_applicable_genders')}<label class="admin-modal-checkbox"><input type="checkbox" data-magang-menstruation-exempt${activity.magang_menstruation_exempt ? ' checked' : ''}> Berlaku dispensasi menstruasi untuk Akhwat Magang</label>`;
    return `<fieldset class="period-config-row" data-period-activity-id="${escapeHtml(activity.id)}"${index === 0 ? '' : ' disabled hidden'}><legend class="sr-only">Atur ${escapeHtml(activity.activity_name_snapshot)}</legend><div class="period-config-row-title"><strong>${escapeHtml(activity.activity_name_snapshot)}</strong><small>Aturan Reguler dan Magang disimpan terpisah untuk periode ini.</small></div><div class="activity-rule-columns"><section class="activity-rule-card" aria-labelledby="regular-rule-${escapeHtml(activity.id)}"><div class="activity-rule-card-head"><h4 id="regular-rule-${escapeHtml(activity.id)}">Aturan Reguler</h4><p>Berlaku untuk peserta Reguler pada periode ini.</p></div><div class="admin-modal-inline-fields"><label>Target maksimum<input type="number" min="1" value="${activity.target_count}" data-target-count required></label><label>Target minimal<input type="number" min="1" max="${activity.target_count}" value="${activity.minimum_target_count ?? activity.target_count}" data-minimum-target-count required></label></div>${regularRules}</section><section class="activity-rule-card" aria-labelledby="magang-rule-${escapeHtml(activity.id)}"><div class="activity-rule-card-head"><h4 id="magang-rule-${escapeHtml(activity.id)}">Aturan Magang</h4><p>Berlaku untuk peserta Magang pada periode ini.</p></div><div class="admin-modal-inline-fields"><label>Target maksimum<input type="number" min="1" value="${magangTarget}" data-magang-target-count required></label><label>Target minimal<input type="number" min="1" max="${magangTarget}" value="${magangMinimum}" data-magang-minimum-target-count required></label></div>${magangRules}</section></div></fieldset>`;
  }).join('');

  return `<div class="period-config-manager"><aside class="period-config-navigation" aria-label="Daftar aktivitas periode"><p>${activities.length} aktivitas pada periode ini</p><div>${activityButtons}</div></aside><section class="period-config-editor" aria-label="Pengaturan aktivitas"><button class="text-button period-config-back" type="button" data-period-config-back>Kembali ke daftar aktivitas</button><p class="admin-form-note">Perubahan hanya berlaku untuk periode ini dan akan terkunci setelah periode diaktifkan.</p><div class="period-config-list">${activityForms}</div></section></div>`;
}

function masterActivityRuleFields(activity = {}, scope = '') {
  const target = activity.default_target_count ?? '';
  const minimum = activity.default_minimum_target_count ?? '';
  const magangTarget = activity.default_magang_target_count ?? '';
  const magangMinimum = activity.default_magang_minimum_target_count ?? '';
  const magangWeekly = activity.default_magang_max_per_week ?? activity.default_max_per_week ?? '';
  const regularRules = `<label>Maksimal per pekan<input type="number" name="default_max_per_week" min="1" value="${escapeHtml(activity.default_max_per_week ?? '')}"><small>Kosongkan bila tidak ada batas mingguan.</small></label>${weekdayPicker(activity.default_allowed_weekdays, 'default_allowed_weekdays')}${audiencePicker(activity.default_applicable_genders, activity.default_applicable_levels, 'default_applicable_genders', 'default_applicable_levels')}${activity.id ? `<label class="admin-modal-checkbox"><input type="checkbox" name="is_active"${activity.is_active ? ' checked' : ''}> Aktif untuk Reguler</label>` : ''}<label class="admin-modal-checkbox"><input type="checkbox" name="default_menstruation_exempt"${activity.default_menstruation_exempt ? ' checked' : ''}> Berlaku dispensasi menstruasi untuk Akhwat</label>`;
  const magangRules = `<label>Maksimal per pekan<input type="number" name="default_magang_max_per_week" min="1" value="${escapeHtml(magangWeekly)}"><small>Kosongkan bila tidak ada batas mingguan.</small></label>${weekdayPicker(activity.default_magang_allowed_weekdays ?? activity.default_allowed_weekdays, 'default_magang_allowed_weekdays')}${magangAudiencePicker(activity.default_magang_applicable_genders ?? activity.default_applicable_genders, 'default_magang_applicable_genders')}<label class="admin-modal-checkbox"><input type="checkbox" name="default_magang_is_active"${activity.default_magang_is_active === false ? '' : ' checked'}> Aktif untuk Magang</label><label class="admin-modal-checkbox"><input type="checkbox" name="default_magang_menstruation_exempt"${activity.default_magang_menstruation_exempt ? ' checked' : ''}> Berlaku dispensasi menstruasi untuk Akhwat Magang</label>`;
  const regularCard = `<section class="activity-rule-card" aria-labelledby="master-regular-rule"><div class="activity-rule-card-head"><h4 id="master-regular-rule">Aturan Reguler</h4><p>Default untuk peserta Reguler pada periode baru.</p></div><div class="admin-modal-inline-fields"><label>Target maksimum<input type="number" name="default_target_count" min="1" value="${escapeHtml(target)}" data-master-target required></label><label>Target minimal tuntas<input type="number" name="default_minimum_target_count" min="1" max="${escapeHtml(target)}" value="${escapeHtml(minimum)}" data-master-minimum required></label></div>${regularRules}</section>`;
  const magangCard = `<section class="activity-rule-card" aria-labelledby="master-magang-rule"><div class="activity-rule-card-head"><h4 id="master-magang-rule">Aturan Magang</h4><p>Default untuk peserta Magang pada periode baru.</p></div><div class="admin-modal-inline-fields"><label>Target maksimum<input type="number" name="default_magang_target_count" min="1" value="${escapeHtml(magangTarget)}" data-master-target required></label><label>Target minimal tuntas<input type="number" name="default_magang_minimum_target_count" min="1" max="${escapeHtml(magangTarget)}" value="${escapeHtml(magangMinimum)}" data-master-minimum required></label></div>${magangRules}</section>`;
  const cards = scope === 'regular' ? regularCard : scope === 'magang' ? magangCard : `${regularCard}${magangCard}`;
  return `<div class="activity-rule-columns${scope ? ' is-single-rule' : ''}">${cards}</div><p class="admin-form-note">Nilai dibatasi 100%. Aturan Reguler dan Magang berdiri sendiri; snapshot periode lama tidak berubah.</p>`;
}

function paginationControls(meta, list) {
  if (!meta || meta.last_page <= 1) return '';
  const from = ((meta.current_page - 1) * meta.per_page) + 1;
  const to = Math.min(meta.current_page * meta.per_page, meta.total);
  return `<nav class="admin-pagination" aria-label="Navigasi halaman data"><span>Menampilkan ${from}–${to} dari ${meta.total} data</span><div><button class="text-button" type="button" data-admin-page="${list}" data-page="${meta.current_page - 1}"${meta.current_page === 1 ? ' disabled' : ''}>Sebelumnya</button><strong>Halaman ${meta.current_page} / ${meta.last_page}</strong><button class="text-button" type="button" data-admin-page="${list}" data-page="${meta.current_page + 1}"${meta.current_page === meta.last_page ? ' disabled' : ''}>Berikutnya</button></div></nav>`;
}

function adminPanel(title, description, content, actions = '', showRefresh = true) {
  return `<div class="page-intro"><div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(description)}</p></div><div class="admin-page-actions">${actions}${showRefresh ? '<button class="text-button admin-refresh" type="button" data-admin-refresh>Muat ulang data</button>' : ''}</div></div><section class="admin-workbench">${content}</section>`;
}

function renderAdminView(name) {
  const panel = document.querySelector(`[data-view-panel="${name}"]`);
  if (!viewer?.roles?.includes('admin')) {
    panel.innerHTML = adminPanel('Akses terbatas', 'Halaman ini hanya tersedia untuk Admin.', '<p class="admin-empty">Gunakan akun Admin untuk mengelola konfigurasi LKS.</p>');
    return;
  }
  const needsOrganization = ['settings', 'organization', 'people'].includes(name);
  const needsConfiguration = ['settings', 'periods', 'period-detail', 'activities', 'calendar'].includes(name);
  const needsSignatories = ['settings', 'periods', 'period-detail', 'documents'].includes(name);
  if ((needsOrganization && organizationData === null) || (needsConfiguration && configurationData === null) || (needsSignatories && documentSignatoriesData === null)) {
    panel.innerHTML = adminPanel('Memuat konfigurasi', 'Data administrasi sedang disiapkan.', '<p class="admin-empty" role="status">Memuat data…</p>');
    return;
  }

  const organization = organizationData ?? { departments: [], department_options: [], santri: [], santri_options: [], team_leader_options: [] };
  const configuration = configurationData ?? { periods: [], period_options: [], activities: [], activity_options: [] };
  const departmentOptions = organization.department_options ?? organization.departments;
  const teams = departmentOptions.flatMap((department) => department.teams.map((team) => ({ ...team, name: `${department.name} — ${team.name}`, teamName: team.name, departmentName: department.name })));
  const organizationMeta = organization.department_pagination ?? { total: organization.departments.length, current_page: 1, last_page: 1, per_page: 25 };
  const peopleMeta = organization.santri_pagination ?? { total: organization.santri.length, current_page: 1, last_page: 1, per_page: 25 };
  const periodMeta = configuration.period_pagination ?? { total: configuration.periods.length, current_page: 1, last_page: 1, per_page: 25 };
  const activityMeta = configuration.activity_pagination ?? { total: configuration.activities.length, current_page: 1, last_page: 1, per_page: 25 };
  const periodOptions = configuration.period_options ?? configuration.periods;
  const activityOptions = configuration.activity_options ?? configuration.activities;
  if (name === 'settings') {
    panel.innerHTML = adminPanel('Pengaturan LKS', 'Pilih area yang ingin dikelola. Setiap area memisahkan keputusan administrasi agar lebih mudah ditinjau.', `<nav class="admin-hub-list" aria-label="Area pengaturan LKS"><button class="admin-hub-item" type="button" data-go="organization"><span><strong>Struktur Organisasi</strong><small>${organizationMeta.total} departemen · ${teams.length} tim</small></span><span class="admin-hub-action">Kelola <svg aria-hidden="true"><use href="#icon-chevron"/></svg></span></button><button class="admin-hub-item" type="button" data-go="people"><span><strong>Data Santri Karya</strong><small>${peopleMeta.total} Santri Karya terdaftar</small></span><span class="admin-hub-action">Kelola <svg aria-hidden="true"><use href="#icon-chevron"/></svg></span></button><button class="admin-hub-item" type="button" data-go="activities"><span><strong>Aktivitas LKS</strong><small>${activityMeta.total} aktivitas master</small></span><span class="admin-hub-action">Kelola <svg aria-hidden="true"><use href="#icon-chevron"/></svg></span></button><button class="admin-hub-item" type="button" data-go="periods"><span><strong>Periode LKS</strong><small>${periodMeta.total} periode tersimpan</small></span><span class="admin-hub-action">Kelola <svg aria-hidden="true"><use href="#icon-chevron"/></svg></span></button></nav>`);
    const calendarHolidayCount = configuration.calendar_holidays?.length ?? 0;
    panel.querySelector('.admin-hub-list').insertAdjacentHTML('beforeend', `<button class="admin-hub-item" type="button" data-go="calendar"><span><strong>Kalender Kerja</strong><small>${calendarHolidayCount} hari libur pada ${escapeHtml(configuration.calendar_year)}</small></span><span class="admin-hub-action">Kelola <svg aria-hidden="true"><use href="#icon-chevron"/></svg></span></button>`);
    const configuredSignatories = documentSignatoriesData.filter((signatory) => signatory.verification_configured).length;
    panel.querySelector('.admin-hub-list').insertAdjacentHTML('beforeend', `<button class="admin-hub-item" type="button" data-go="documents"><span><strong>Dokumen &amp; Verifikasi</strong><small>${configuredSignatories} dari 2 identitas pejabat siap digunakan</small></span><span class="admin-hub-action">Kelola <svg aria-hidden="true"><use href="#icon-chevron"/></svg></span></button>`);
    return;
  }
  if (name === 'documents') {
    const signatoryRows = documentSignatoriesData.map((signatory) => `<article class="signature-settings-row"><div class="signature-settings-preview"><span>${signatory.verification_configured ? 'Siap diverifikasi' : 'Nama belum diatur'}</span></div><div><strong>${escapeHtml(signatory.title)}</strong><small>${escapeHtml(signatory.name || 'Nama pejabat belum diatur')}</small><small>Nama dan jabatan dicantumkan pada PDF serta disimpan sebagai snapshot periode.</small></div><button class="text-button organization-row-action" type="button" data-open-admin-modal="signatory-edit" data-signatory-id="${escapeHtml(signatory.id)}">Kelola</button></article>`).join('');
    panel.innerHTML = adminPanel('Dokumen & Verifikasi', 'PDF periode tertutup memiliki QR untuk memverifikasi bahwa dokumen diterbitkan oleh sistem. Tidak diperlukan unggahan gambar TTD.', `<nav class="admin-back-link" aria-label="Navigasi pengaturan"><button class="text-button" type="button" data-go="settings">Kembali ke Pengaturan</button></nav><section class="signature-settings-list" aria-label="Identitas pejabat dokumen">${signatoryRows}</section><p class="admin-context-note">QR verifikasi hanya ditampilkan pada LKS dari periode yang sudah ditutup.</p>`);
    return;
  }
  if (name === 'organization') {
    const departments = organization.departments;
    const hasOrganizationSearch = Boolean(adminListState.organization.search);
    const showOrganizationEmpty = organizationMeta.total === 0 && !hasOrganizationSearch;
    const hierarchyRows = departments.map((department) => {
      const departmentActions = `<button class="text-button organization-row-action" type="button" data-open-admin-modal="department-edit" data-organization-id="${escapeHtml(department.id)}">Edit</button><button class="text-button organization-row-action" type="button" data-open-admin-modal="team" data-department-id="${escapeHtml(department.id)}"${department.is_active ? '' : ' disabled'}>Tambah tim</button>${department.is_active ? `<button class="text-button organization-row-action organization-archive-action" type="button" data-archive-organization="department" data-organization-id="${escapeHtml(department.id)}" data-organization-name="${escapeHtml(department.name)}">Arsipkan</button>` : ''}${department.teams.length === 0 && department.santri_profiles_count === 0 ? `<button class="text-button organization-row-action" type="button" data-delete-resource="department" data-resource-id="${escapeHtml(department.id)}" data-resource-name="${escapeHtml(department.name)}">Hapus</button>` : ''}`;
      const departmentRow = `<div class="organization-hierarchy-row organization-department-row" role="row"><span role="cell"><strong>Departemen · ${escapeHtml(department.name)}</strong><small>${department.teams.length} tim · ${department.santri_profiles_count} anggota</small></span><span class="organization-code" role="cell">${escapeHtml(department.code)}</span><span role="cell">${department.santri_profiles_count} anggota</span><span role="cell">—</span><span role="cell">${department.is_active ? 'Aktif' : 'Diarsipkan'}</span><span class="organization-row-actions" role="cell">${departmentActions}</span></div>`;
      const teamRows = department.teams.map((team) => `<div class="organization-hierarchy-row organization-team-child-row" role="row"><span role="cell"><strong>Tim · ${escapeHtml(team.name)}</strong><small>Di dalam departemen: ${escapeHtml(department.name)}</small></span><span class="organization-code" role="cell">${escapeHtml(team.code)}</span><span role="cell">${team.santri_profiles_count} anggota</span><span role="cell">${escapeHtml(team.leader?.name ?? 'Belum ditetapkan')}</span><span role="cell">${team.is_active ? 'Aktif' : 'Diarsipkan'}</span><span class="organization-row-actions" role="cell">${team.is_active ? `<button class="text-button organization-row-action" type="button" data-open-admin-modal="santri" data-team-id="${escapeHtml(team.id)}">Tambah Santri</button>` : ''}<button class="text-button organization-row-action" type="button" data-open-admin-modal="team-edit" data-organization-id="${escapeHtml(team.id)}">Kelola tim</button>${team.is_active ? `<button class="text-button organization-row-action organization-archive-action" type="button" data-archive-organization="team" data-organization-id="${escapeHtml(team.id)}" data-organization-name="${escapeHtml(team.name)}">Arsipkan</button>` : ''}${team.santri_profiles_count === 0 ? `<button class="text-button organization-row-action" type="button" data-delete-resource="team" data-resource-id="${escapeHtml(team.id)}" data-resource-name="${escapeHtml(team.name)}">Hapus</button>` : ''}</span></div>`).join('');
      return `${departmentRow}${teamRows || '<div class="organization-no-team">Belum ada tim. Tambahkan tim dari baris departemen di atas.</div>'}`;
    }).join('');
    const hierarchyContent = showOrganizationEmpty
      ? `<section class="organization-empty-state" aria-labelledby="department-empty-title"><h3 id="department-empty-title">Belum ada departemen</h3><p>Mulai dengan membuat departemen sebagai dasar struktur organisasi. Setelah itu, Anda dapat menambahkan tim di dalamnya.</p><button class="primary-button" type="button" data-open-admin-modal="department">Tambah departemen</button></section>`
      : `<section class="admin-record-section organization-hierarchy-section" aria-labelledby="organization-list-title"><div class="organization-section-head"><div><h3 id="organization-list-title">Struktur Departemen dan Tim</h3><p>${organizationMeta.total} departemen · ${teams.length} tim. Tombol Tambah Santri membuka form akun yang sama dengan Data Santri Karya, dengan Tim ini telah dipilih.</p></div></div><form class="admin-list-search" data-admin-list-search="organization"><label class="sr-only" for="organization-search">Cari departemen atau tim</label><input id="organization-search" name="search" value="${escapeHtml(adminListState.organization.search)}" placeholder="Cari nama atau kode departemen/tim" autocomplete="off"></form>${departments.length ? `<div class="organization-hierarchy-table" role="table" aria-label="Struktur organisasi"><div class="organization-hierarchy-head" role="row"><span role="columnheader">Struktur</span><span role="columnheader">Kode</span><span role="columnheader">Anggota</span><span role="columnheader">Leader Tim</span><span role="columnheader">Status</span><span role="columnheader">Aksi</span></div>${hierarchyRows}</div>${paginationControls(organizationMeta, 'organization')}` : '<p class="admin-empty">Tidak ada unit yang sesuai dengan pencarian.</p>'}</section>`;
    const organizationActions = !showOrganizationEmpty ? '<button class="primary-button" type="button" data-open-admin-modal="department">Tambah departemen</button>' : '';
    panel.innerHTML = adminPanel('Struktur Organisasi', 'Departemen menaungi Tim. Santri Karya cukup ditempatkan pada Tim; Departemen dan Leader Tim mengikuti secara otomatis.', `<nav class="admin-back-link" aria-label="Navigasi pengaturan"><button class="text-button" type="button" data-go="settings">Kembali ke Pengaturan</button></nav>${hierarchyContent}`, organizationActions, !showOrganizationEmpty);
    return;
  }
  if (name === 'people') {
    const hasTeams = teams.length > 0;
    const people = organization.santri;
    const peopleFilters = adminListState.people;
    const selectedPeopleDepartment = departmentOptions.find((department) => department.id === peopleFilters.departmentId);
    const peopleTeams = selectedPeopleDepartment?.teams ?? [];
    const missingEmploymentStartDateCount = Number(organization.santri_missing_employment_started_on_count ?? 0);
    const hasPeopleFilters = Boolean(peopleFilters.search || peopleFilters.departmentId || peopleFilters.teamId || peopleFilters.status || peopleFilters.level || peopleFilters.category || peopleFilters.needsEmploymentStartedOn);
    const showPeopleEmpty = hasTeams && peopleMeta.total === 0 && !hasPeopleFilters;
    const peopleRows = people.map((profile) => {
      const accountIsActive = profile.status === 'active' && profile.user?.is_active;
      const passwordResetAction = accountIsActive
        ? `<button class="text-button organization-row-action" type="button" data-open-admin-modal="santri-password-reset" data-santri-id="${escapeHtml(profile.user_id)}">Atur ulang password</button>`
        : `<button class="text-button organization-row-action" type="button" disabled title="${profile.status === 'active' ? 'Status akses akun belum aktif. Buka Edit untuk menyelaraskan status.' : 'Aktifkan akun sebelum mengatur ulang password'}">Atur ulang password</button>`;
      const categoryDetail = profile.employment_started_on
        ? `LKS ${profile.category === 'magang' ? 'Magang' : 'Reguler'} · Mulai ${formatDate(profile.employment_started_on, true)}`
        : `LKS ${profile.category === 'magang' ? 'Magang' : 'Reguler'} · Perlu tanggal mulai kerja`;
      return `<div class="admin-record-row people-record-row" role="row"><span role="cell"><strong>${escapeHtml(profile.user.name)}</strong><small>${escapeHtml(profile.user.email)}</small></span><span role="cell"><strong>${escapeHtml(profile.department?.name ?? 'Tanpa departemen')}</strong><small>Tim: ${escapeHtml(profile.team?.name ?? 'Belum ditetapkan')} · Leader: ${escapeHtml(profile.team?.leader?.name ?? 'Belum ditetapkan')}</small></span><span role="cell">${accountIsActive ? 'Aktif' : 'Nonaktif'} · ${profile.level === 'leader' ? 'Leader' : 'Staff'}<small class="${profile.employment_started_on ? '' : 'employment-date-missing'}">${categoryDetail}</small></span><span role="cell"><button class="text-button organization-row-action" type="button" data-open-admin-modal="santri-edit" data-santri-id="${escapeHtml(profile.user_id)}">Edit</button>${passwordResetAction}<button class="text-button organization-row-action" type="button" data-delete-resource="santri" data-resource-id="${escapeHtml(profile.user_id)}" data-resource-name="${escapeHtml(profile.user.name)}">Hapus</button></span></div>`;
    }).join('');
    const missingEmploymentStartDateFilter = missingEmploymentStartDateCount || peopleFilters.needsEmploymentStartedOn
      ? `<button class="people-data-quality-filter${peopleFilters.needsEmploymentStartedOn ? ' is-on' : ''}" type="button" data-toggle-people-missing-employment aria-pressed="${peopleFilters.needsEmploymentStartedOn}">Tanggal mulai kerja belum diisi <span>${missingEmploymentStartDateCount} data</span></button>`
      : '';
    const peopleFilterControls = `<form class="admin-list-search people-filter-form" data-admin-list-search="people"><label class="sr-only" for="people-search">Cari Santri Karya</label><input id="people-search" name="search" value="${escapeHtml(peopleFilters.search)}" placeholder="Cari nama, email, tim, atau Leader" autocomplete="off"><label><span class="sr-only">Departemen</span><select name="department_id" data-people-filter="department"><option value="">Semua departemen</option>${departmentOptions.map((department) => `<option value="${escapeHtml(department.id)}"${department.id === peopleFilters.departmentId ? ' selected' : ''}>${escapeHtml(department.name)}</option>`).join('')}</select></label><label><span class="sr-only">Tim</span><select name="team_id" data-people-filter="team"${peopleFilters.departmentId ? '' : ' disabled'}>${peopleFilters.departmentId ? `<option value="">Semua tim</option>${peopleTeams.map((team) => `<option value="${escapeHtml(team.id)}"${team.id === peopleFilters.teamId ? ' selected' : ''}>${escapeHtml(team.name)}</option>`).join('')}` : '<option value="">Pilih departemen terlebih dahulu</option>'}</select></label><label><span class="sr-only">Status akses</span><select name="status" data-people-filter="status"><option value="">Semua status</option><option value="active"${peopleFilters.status === 'active' ? ' selected' : ''}>Aktif</option><option value="inactive"${peopleFilters.status === 'inactive' ? ' selected' : ''}>Nonaktif</option></select></label><label><span class="sr-only">Level jabatan</span><select name="level" data-people-filter="level"><option value="">Semua level</option><option value="leader"${peopleFilters.level === 'leader' ? ' selected' : ''}>Leader</option><option value="staff"${peopleFilters.level === 'staff' ? ' selected' : ''}>Staff</option></select></label>${missingEmploymentStartDateFilter}${hasPeopleFilters ? '<button class="text-button" type="button" data-reset-people-filters>Reset filter</button>' : ''}</form>`;
    const peopleContent = !hasTeams
      ? `<section class="organization-empty-state" aria-labelledby="people-prerequisite-title"><h3 id="people-prerequisite-title">Siapkan tim terlebih dahulu</h3><p>Santri Karya perlu ditempatkan di dalam tim. Buat departemen dan tim sebelum membuat akun Santri Karya.</p><button class="primary-button" type="button" data-go="organization">Kelola struktur organisasi</button></section>`
      : !showPeopleEmpty
        ? `<section class="admin-record-section" aria-labelledby="people-list-title"><div class="organization-section-head"><div><h3 id="people-list-title">Daftar Santri Karya</h3><p>${hasPeopleFilters ? `${peopleMeta.total} Santri Karya ditemukan.` : `${peopleMeta.total} Santri Karya terdaftar.`}</p></div></div>${peopleFilterControls}${people.length ? `<div class="admin-record-table people-record-table" role="table" aria-label="Daftar Santri Karya"><div class="admin-record-head" role="row"><span role="columnheader">Santri Karya</span><span role="columnheader">Penempatan</span><span role="columnheader">Status akses</span><span role="columnheader">Aksi</span></div>${peopleRows}</div>${paginationControls(peopleMeta, 'people')}` : '<p class="admin-empty">Tidak ada Santri Karya yang sesuai dengan filter. Ubah atau reset filter untuk melihat data lain.</p>'}</section>`
        : `<section class="organization-empty-state" aria-labelledby="people-empty-title"><h3 id="people-empty-title">Belum ada Santri Karya</h3><p>Buat akun Santri Karya dan tetapkan timnya. Peserta periode dapat dikelola setelah akun tersedia.</p><button class="primary-button" type="button" data-open-admin-modal="santri">Tambah Santri Karya</button></section>`;
    const peopleActions = hasTeams && !showPeopleEmpty ? '<button class="primary-button" type="button" data-open-admin-modal="santri">Tambah Santri Karya</button>' : '';
    panel.innerHTML = adminPanel('Data Santri Karya', 'Buat akun dan pilih Tim. Departemen serta Leader Tim akan mengikuti pilihan tersebut secara otomatis. Peserta periode dikelola dari Periode LKS.', `<nav class="admin-back-link" aria-label="Navigasi pengaturan"><button class="text-button" type="button" data-go="settings">Kembali ke Pengaturan</button></nav>${peopleContent}`, peopleActions, !showPeopleEmpty && hasTeams);
    const peopleCategoryControl = `<label><span class="sr-only">Jenis LKS</span><select name="category" data-people-filter="category"><option value="">Semua jenis LKS</option><option value="regular"${peopleFilters.category === 'regular' ? ' selected' : ''}>Reguler</option><option value="magang"${peopleFilters.category === 'magang' ? ' selected' : ''}>Magang</option></select></label>`;
    const peopleFilterReset = panel.querySelector('[data-reset-people-filters]');
    if (peopleFilterReset) peopleFilterReset.insertAdjacentHTML('beforebegin', peopleCategoryControl);
    else panel.querySelector('[data-admin-list-search="people"]')?.insertAdjacentHTML('beforeend', peopleCategoryControl);
    return;
  }
  if (name === 'period-detail') {
    const period = periodOptions.find((item) => item.id === selectedPeriodId);
    if (!period) {
      panel.innerHTML = adminPanel('Periode tidak ditemukan', 'Pilih periode dari daftar untuk melanjutkan.', '<button class="primary-button" type="button" data-go="periods">Kembali ke daftar periode</button>', '', false);
      return;
    }
    const participantData = activePeriodParticipants ?? { participants: [], pagination: { total: 0, current_page: 1, last_page: 1, per_page: 25 } };
    const participantMeta = participantData.pagination;
    const participantFilters = adminListState.participants;
    const selectedParticipantDepartment = departmentOptions.find((department) => department.id === participantFilters.departmentId);
    const participantTeams = selectedParticipantDepartment?.teams ?? [];
    const hasParticipantFilters = Boolean(participantFilters.search || participantFilters.departmentId || participantFilters.teamId || participantFilters.checklistStatus || participantFilters.category);
    const activities = (period.period_activities ?? []).map((activity) => ({ ...activity, regular_is_active: activity.is_active, is_active: isPeriodActivityActive(activity) }));
    const missingMasterActivities = activityOptions.filter((activity) => isMasterActivityActive(activity) && Number(activity.default_target_count) > 0 && !activities.some((periodActivity) => periodActivity.activity_code_snapshot === activity.code));
    const availableActivityCount = missingMasterActivities.length;
    const holidays = period.holiday_snapshots ?? [];
    const missingSignatories = ['general_manager', 'kabid_pengembangan_spiritual'].filter((role) => !(documentSignatoriesData ?? []).some((signatory) => signatory.role === role && signatory.name));
    const leaderlessTeams = teams.filter((team) => team.is_active && Number(team.active_santri_profiles_count) > 0 && !team.leader_user_id);
    const participantRows = participantData.participants.map((participant) => {
      const history = (participant.exclusion_history ?? []).map((entry) => `<li>${entry.event === 'period.participant_excluded' ? 'Dikecualikan' : 'Disertakan kembali'} ? ${escapeHtml(entry.actor)} ? ${escapeHtml(formatDateTime(entry.created_at))}<small>${escapeHtml(entry.reason ?? '')}</small></li>`).join('');
      const audit = history ? `<details><summary>Riwayat pengecualian</summary><ul>${history}</ul></details>` : '';
      const review = `<button class="text-button organization-row-action" type="button" data-review-period-participant="${escapeHtml(participant.id)}" data-period-id="${escapeHtml(period.id)}">Lihat catatan harian</button><a class="text-button organization-row-action" href="${apiBase}/admin/exports/periods/${encodeURIComponent(period.id)}/participants/${encodeURIComponent(participant.id)}" data-export-pdf>Preview catatan PDF</a>`;
      const change = period.status !== 'active' ? '' : participant.excluded_from_reports
        ? `<button class="text-button organization-row-action" type="button" data-restore-period-participant="${escapeHtml(participant.id)}" data-period-id="${escapeHtml(period.id)}" data-participant-name="${escapeHtml(participant.name)}">Sertakan kembali</button>`
        : `<button class="text-button organization-row-action" type="button" data-exclude-period-participant="${escapeHtml(participant.id)}" data-period-id="${escapeHtml(period.id)}" data-participant-name="${escapeHtml(participant.name)}">Kecualikan dari perhitungan</button>${participant.checklists_count ? '' : `<button class="text-button organization-row-action organization-archive-action" type="button" data-remove-period-participant="${escapeHtml(participant.id)}" data-period-id="${escapeHtml(period.id)}" data-participant-name="${escapeHtml(participant.name)}">Keluarkan</button>`}`;
      return `<div class="admin-record-row participant-record-row" role="row"><span role="cell"><strong>${escapeHtml(participant.name)}</strong><small>Mulai ${escapeHtml(formatDate(participant.participation_start_date, true))} ? Akun saat ini ${participant.account_active ? 'aktif' : 'nonaktif'}</small></span><span role="cell">${escapeHtml(participant.team ?? 'Tanpa tim')}<small>${escapeHtml(participant.department ?? 'Tanpa departemen')}</small></span><span role="cell">${participant.checklists_count ? `${participant.checklists_count} checklist tercatat` : 'Belum ada checklist'}${participant.excluded_from_reports ? '<small>Dikecualikan dari perhitungan</small>' : ''}${audit}</span><span role="cell">${review}${change}</span></div>`;
    }).join('');
    const activityRows = activities.map((activity) => `<li class="period-activity-row"><div class="period-activity-name"><strong>${escapeHtml(activity.activity_name_snapshot)}</strong><small>${escapeHtml(activity.activity_code_snapshot ?? '')}</small></div>${periodCategoryRules(activity, false)}${periodCategoryRules(activity, true)}<div class="period-activity-actions">${period.status === 'active' ? `<button class="text-button organization-row-action" type="button" data-edit-period-rule="${escapeHtml(activity.id)}" data-rule-category="regular">Edit aturan Reguler</button><button class="text-button organization-row-action" type="button" data-edit-period-rule="${escapeHtml(activity.id)}" data-rule-category="magang">Edit aturan Magang</button>` : ''}<button class="text-button organization-row-action" type="button" data-rule-history="${escapeHtml(activity.id)}" data-period-id="${escapeHtml(period.id)}" aria-label="Riwayat perubahan ${escapeHtml(activity.activity_name_snapshot)}" aria-expanded="false" aria-controls="period-rule-history-${escapeHtml(activity.id)}">Riwayat perubahan</button></div><div class="period-activity-history" id="period-rule-history-${escapeHtml(activity.id)}" data-rule-history-result aria-live="polite"></div></li>`).join('');
    const holidayRows = holidays.map((holiday) => `<div class="admin-record-row period-holiday-record-row" role="row"><span role="cell"><strong>${escapeHtml(formatDate(holiday.holiday_date, true))}</strong></span><span role="cell">${escapeHtml(holiday.name)}</span><span role="cell">${holiday.type === 'collective_leave' ? 'Cuti bersama' : 'Tanggal merah'}<small>Checklist opsional · tidak dinilai</small></span><span role="cell">${period.status === 'draft' ? `<button class="text-button organization-row-action" type="button" data-delete-period-holiday="${escapeHtml(holiday.id)}" data-period-id="${escapeHtml(period.id)}" data-holiday-name="${escapeHtml(holiday.name)}">Hapus</button>` : '<small>Terkunci</small>'}</span></div>`).join('');
    const recordingAction = period.recording_enabled
      ? `<button class="period-recording-action" type="button" data-update-period-recording="${escapeHtml(period.id)}" data-recording-enabled="false">Jeda pencatatan</button>`
      : `<button class="period-recording-action is-resume" type="button" data-update-period-recording="${escapeHtml(period.id)}" data-recording-enabled="true">Lanjutkan pencatatan</button>`;
    const lifecycleAction = period.status === 'active'
      ? `<div class="period-lifecycle-actions"><span class="status ${period.recording_enabled ? 'status-active' : 'status-waiting'}">Pencatatan ${period.recording_enabled ? 'dibuka' : 'dijeda'}</span><div class="period-lifecycle-buttons">${recordingAction}<button class="period-close-action" type="button" data-close-period="${escapeHtml(period.id)}" data-period-name="${escapeHtml(period.name)}">Tutup periode</button></div></div>`
      : period.status === 'draft'
        ? `<div class="organization-row-actions"><button class="text-button organization-row-action" type="button" data-open-admin-modal="period-edit" data-period-id="${escapeHtml(period.id)}">Edit periode</button>${availableActivityCount ? `<button class="text-button organization-row-action" type="button" data-sync-period-activities="${escapeHtml(period.id)}" data-missing-activity-count="${availableActivityCount}">Tambahkan ${availableActivityCount} aktivitas</button>` : ''}<button class="text-button organization-row-action" type="button" data-open-admin-modal="period-config" data-period-id="${escapeHtml(period.id)}">Kelola aktivitas (${activities.length})</button>${availableActivityCount ? `<button class="text-button organization-row-action" type="button" data-open-admin-modal="period-activity" data-period-id="${escapeHtml(period.id)}">Tambah satu aktivitas</button>` : ''}<button class="text-button organization-row-action" type="button" data-activate-period="${escapeHtml(period.id)}">Aktifkan</button></div>`
        : '<span class="status status-closed">Ditutup</span>';
    const thresholdSummary = `<div class="period-threshold-summary"><dt>Ambang tuntas</dt><dd><span>Leader <strong>${escapeHtml(period.final_passing_threshold)}%</strong></span><span>Staff Reguler <strong>${escapeHtml(period.staff_passing_threshold ?? 85)}%</strong></span><span>Staff Magang <strong>${escapeHtml(period.magang_passing_threshold ?? 75)}%</strong></span></dd></div>`;
    const missingActivityNotice = period.status === 'draft' && missingMasterActivities.length
      ? `<p class="admin-context-note"><strong>${missingMasterActivities.length} aktivitas master aktif belum dimasukkan:</strong> ${missingMasterActivities.map((activity) => escapeHtml(activity.name)).join(', ')}. <button class="text-button" type="button" data-sync-period-activities="${escapeHtml(period.id)}" data-missing-activity-count="${missingMasterActivities.length}">Tambahkan semuanya</button></p>`
      : '';
    const legacyMagangActivities = period.status !== 'closed' ? activities.filter((activity) => !ruleList(activity.magang_applicable_levels_list ?? activity.magang_applicable_levels, ['leader', 'staff']).includes('staff')) : [];
    const legacyMagangWarning = legacyMagangActivities.length ? `<p class="admin-context-note"><strong>Aturan Magang lama perlu ditinjau:</strong> ${legacyMagangActivities.map((activity) => escapeHtml(activity.activity_name_snapshot)).join(', ')} belum mencakup Staff. ${period.status === 'draft' ? 'Gunakan Kelola aktivitas untuk meninjau aturan pada draft ini.' : 'Gunakan Edit aturan Magang untuk meninjau dan mengoreksi aturan periode aktif ini bila diperlukan.'}</p>` : '';
    const participantSection = period.status !== 'draft'
      ? `<section class="admin-record-section period-participant-section" aria-labelledby="participant-list-title"><div class="organization-section-head"><div><h3 id="participant-list-title">Peserta periode</h3><p>${hasParticipantFilters ? `${participantMeta.total} peserta ditemukan pada ${escapeHtml(period.name)}.` : `${participantMeta.total} peserta terdaftar pada ${escapeHtml(period.name)}.`}</p></div>${period.status === 'active' ? `<button class="primary-button" type="button" data-open-admin-modal="participant" data-period-id="${escapeHtml(period.id)}">Tambah peserta</button>` : ''}</div><p class="admin-context-note">${period.status === 'active' ? 'Akun nonaktif tetap dihitung sampai dikecualikan di sini. Peserta tanpa checklist dapat dikeluarkan.' : 'Periode ditutup; catatan dan riwayat pengecualian hanya dapat dilihat.'}</p><form class="admin-list-search participant-filter-form" data-admin-list-search="participants"><label class="sr-only" for="participant-search">Cari peserta periode</label><input id="participant-search" name="search" value="${escapeHtml(participantFilters.search)}" placeholder="Cari nama, tim, atau departemen" autocomplete="off"><label><span class="sr-only">Departemen</span><select name="department_id" data-participant-filter="department"><option value="">Semua departemen</option>${departmentOptions.map((department) => `<option value="${escapeHtml(department.id)}"${department.id === participantFilters.departmentId ? ' selected' : ''}>${escapeHtml(department.name)}</option>`).join('')}</select></label><label><span class="sr-only">Tim</span><select name="team_id" data-participant-filter="team"${participantFilters.departmentId ? '' : ' disabled'}>${participantFilters.departmentId ? `<option value="">Semua tim</option>${participantTeams.map((team) => `<option value="${escapeHtml(team.id)}"${team.id === participantFilters.teamId ? ' selected' : ''}>${escapeHtml(team.name)}</option>`).join('')}` : '<option value="">Pilih departemen terlebih dahulu</option>'}</select></label><label><span class="sr-only">Status checklist</span><select name="checklist_status" data-participant-filter="checklist-status"><option value="">Semua checklist</option><option value="none"${participantFilters.checklistStatus === 'none' ? ' selected' : ''}>Belum ada checklist</option><option value="recorded"${participantFilters.checklistStatus === 'recorded' ? ' selected' : ''}>Sudah memiliki checklist</option></select></label><label><span class="sr-only">Jenis LKS</span><select name="category" data-participant-filter="category"><option value="">Semua jenis LKS</option><option value="regular"${participantFilters.category === 'regular' ? ' selected' : ''}>Reguler</option><option value="magang"${participantFilters.category === 'magang' ? ' selected' : ''}>Magang</option></select></label>${hasParticipantFilters ? '<button class="text-button" type="button" data-reset-participant-filters>Reset filter</button>' : ''}</form>${participantData.participants.length ? `<div class="admin-record-table participant-record-table" role="table" aria-label="Peserta ${escapeHtml(period.name)}"><div class="admin-record-head" role="row"><span role="columnheader">Santri Karya</span><span role="columnheader">Penempatan</span><span role="columnheader">Checklist</span><span role="columnheader">Aksi</span></div>${participantRows}</div>${paginationControls(participantMeta, 'participants')}` : `<p class="admin-empty">${hasParticipantFilters ? 'Tidak ada peserta yang sesuai dengan filter. Ubah atau reset filter untuk melihat data lain.' : 'Belum ada peserta pada periode ini.'}</p>`}</section>`
      : '';
    const holidayActions = period.status === 'draft' ? `<button class="primary-button" type="button" data-open-admin-modal="period-holiday" data-period-id="${escapeHtml(period.id)}">Tambah hari libur</button><button class="text-button admin-add-team" type="button" data-open-admin-modal="period-holiday-import" data-period-id="${escapeHtml(period.id)}">Impor daftar</button><button class="text-button admin-add-team" type="button" data-import-period-calendar="${escapeHtml(period.id)}">Salin ulang kalender kerja</button>` : '';
    const holidaySection = `<section class="admin-record-section period-holiday-section" aria-labelledby="period-holiday-title"><div class="organization-section-head"><div><h3 id="period-holiday-title">Hari efektif dan libur</h3><p>${period.status === 'draft' ? 'Hari libur Kalender Kerja dalam rentang periode disalin otomatis saat draft dibuat. Gunakan Salin ulang kalender kerja bila kalender diperbarui.' : 'Snapshot hari libur periode ini sudah terkunci untuk menjaga perhitungan.'}</p></div>${holidayActions}</div>${holidays.length ? `<div class="admin-record-table period-holiday-record-table" role="table" aria-label="Hari efektif dan libur ${escapeHtml(period.name)}"><div class="admin-record-head" role="row"><span role="columnheader">Tanggal</span><span role="columnheader">Keterangan</span><span role="columnheader">Dampak</span><span role="columnheader">Aksi</span></div>${holidayRows}</div>` : `<p class="admin-empty">${period.status === 'draft' ? 'Belum ada hari libur dalam rentang periode ini. Tambahkan secara manual atau salin ulang Kalender Kerja setelah tanggal referensinya tersedia.' : 'Tidak ada hari libur yang dicatat pada periode ini.'}</p>`}</section>`;
    panel.innerHTML = adminPanel(`Kelola periode · ${period.name}`, 'Tinjau konfigurasi dan kelola peserta pada periode ini.', `<nav class="admin-back-link" aria-label="Navigasi pengaturan"><button class="text-button" type="button" data-go="periods">Kembali ke daftar periode</button></nav><section class="period-overview"><div><span class="status status-${escapeHtml(period.status === 'active' ? 'active' : period.status === 'closed' ? 'closed' : 'waiting')}">${escapeHtml(period.status === 'active' ? 'Aktif' : period.status === 'closed' ? 'Ditutup' : 'Draft')}</span><h3>${escapeHtml(period.name)}</h3><p>${escapeHtml(formatDate(period.start_date, true))} — ${escapeHtml(formatDate(period.end_date, true))}</p></div><dl><div><dt>Ambang Leader</dt><dd>${escapeHtml(period.final_passing_threshold)}%</dd></div><div><dt>Ambang Staff</dt><dd>${escapeHtml(period.staff_passing_threshold ?? 85)}%</dd></div><div><dt>Aktivitas aktif</dt><dd>${activities.filter((activity) => activity.is_active).length}</dd></div><div><dt>Hari libur</dt><dd>${holidays.length}</dd></div></dl><div class="period-overview-action">${lifecycleAction}</div></section><section class="period-activity-summary" aria-labelledby="period-activity-title"><div class="organization-section-head"><div><h3 id="period-activity-title">Aktivitas periode</h3><p>Konfigurasi aktivitas terkunci setelah periode diaktifkan.</p></div></div>${missingActivityNotice}${activityRows ? `<ul>${activityRows}</ul>` : '<p class="admin-empty">Belum ada aktivitas pada periode ini.</p>'}</section>${holidaySection}${participantSection}`, '', true);
    if (legacyMagangWarning) panel.querySelector('.period-activity-summary .organization-section-head')?.insertAdjacentHTML('afterend', legacyMagangWarning);
    if (period.status === 'active') panel.querySelector('#period-activity-title')?.nextElementSibling?.replaceChildren('Aturan periode aktif dapat dikoreksi oleh Admin; perubahan dapat memengaruhi nilai sementara.');
    const periodMetrics = panel.querySelector('.period-overview dl');
    if (periodMetrics) {
      periodMetrics.innerHTML = `${thresholdSummary}<div><dt>Aktivitas aktif</dt><dd>${activities.filter((activity) => activity.is_active).length}</dd></div><div><dt>Hari libur</dt><dd>${holidays.length}</dd></div>`;
    }
    if (period.status === 'draft') {
      panel.querySelector('.period-overview')?.insertAdjacentHTML('afterend', `<section class="period-readiness" aria-labelledby="period-readiness-title"><div><h3 id="period-readiness-title">Kesiapan aktivasi</h3><p>Selesaikan yang wajib sebelum periode dikunci aktif.</p></div><ul><li class="${missingSignatories.length ? 'is-blocked' : 'is-ready'}"><strong>Identitas pejabat</strong><span>${missingSignatories.length ? `${missingSignatories.length} pejabat belum lengkap` : 'General Manager dan Kabid siap'}</span>${missingSignatories.length ? '<button class="text-button" type="button" data-go="documents">Kelola dokumen</button>' : ''}</li><li class="${missingMasterActivities.length ? 'is-warning' : activities.filter((activity) => activity.is_active).length ? 'is-ready' : 'is-blocked'}"><strong>Aktivitas periode</strong><span>${missingMasterActivities.length ? `${activities.filter((activity) => activity.is_active).length} digunakan · ${missingMasterActivities.length} belum disalin` : activities.filter((activity) => activity.is_active).length ? `${activities.filter((activity) => activity.is_active).length} aktivitas aktif` : 'Belum ada aktivitas aktif'}</span>${missingMasterActivities.length ? `<button class="text-button" type="button" data-sync-period-activities="${escapeHtml(period.id)}" data-missing-activity-count="${missingMasterActivities.length}">Tambahkan semuanya</button>` : ''}</li><li class="${leaderlessTeams.length ? 'is-warning' : 'is-ready'}"><strong>Leader tim</strong><span>${leaderlessTeams.length ? `${leaderlessTeams.length} tim aktif belum memiliki Leader` : 'Seluruh tim aktif siap'}</span>${leaderlessTeams.length ? '<button class="text-button" type="button" data-go="organization">Kelola tim</button>' : ''}</li></ul></section>`);
    }
    return;
  }
  if (name === 'periods') {
    const hasPeriodSearch = Boolean(adminListState.periods.search);
    const showPeriodEmpty = periodMeta.total === 0 && !hasPeriodSearch;
    const periodRows = configuration.periods.map((period) => {
      const activeActivityCount = period.period_activities.filter(isPeriodActivityActive).length;
      const periodAction = period.status === 'draft'
        ? `<button class="text-button organization-row-action" type="button" data-open-period-detail="${escapeHtml(period.id)}">Tinjau kesiapan</button><button class="text-button organization-row-action" type="button" data-delete-resource="period" data-resource-id="${escapeHtml(period.id)}" data-resource-name="${escapeHtml(period.name)}">Hapus draft</button>`
        : `<button class="text-button organization-row-action" type="button" data-open-period-detail="${escapeHtml(period.id)}">${period.status === 'active' ? 'Kelola periode' : 'Lihat periode'}</button>`;
      const periodStatus = period.status === 'active'
        ? `<span class="status status-active">Aktif</span><small>Pencatatan ${period.recording_enabled ? 'dibuka' : 'dijeda'}</small>`
        : period.status === 'closed' ? '<span class="status status-closed">Ditutup</span>' : '<span class="status status-waiting">Draft</span>';
      return `<div class="admin-record-row period-record-row" role="row"><span role="cell"><strong>${escapeHtml(period.name)}</strong><small>Leader ${period.final_passing_threshold}% · Reguler ${period.staff_passing_threshold ?? 85}% · Magang ${period.magang_passing_threshold ?? 75}%</small></span><span role="cell">${escapeHtml(formatDate(period.start_date, true))} — ${escapeHtml(formatDate(period.end_date, true))}<small>${period.period_activities.length} aktivitas · ${activeActivityCount} aktif</small></span><span role="cell">${periodStatus}</span><span role="cell">${periodAction}</span></div>`;
    }).join('');
    const periodContent = !showPeriodEmpty
      ? `<section class="admin-record-section" aria-labelledby="period-list-title"><div class="organization-section-head"><div><h3 id="period-list-title">Daftar Periode</h3><p>${hasPeriodSearch ? `${periodMeta.total} periode ditemukan.` : `${periodMeta.total} periode tersimpan.`}</p></div></div><form class="admin-list-search" data-admin-list-search="periods"><label class="sr-only" for="period-search">Cari periode LKS</label><input id="period-search" name="search" value="${escapeHtml(adminListState.periods.search)}" placeholder="Cari nama atau status periode" autocomplete="off"></form>${configurationData.periods.length ? `<div class="admin-record-table period-record-table" role="table" aria-label="Daftar periode LKS"><div class="admin-record-head" role="row"><span role="columnheader">Periode</span><span role="columnheader">Rentang dan aktivitas</span><span role="columnheader">Status</span><span role="columnheader">Aksi</span></div>${periodRows}</div>${paginationControls(periodMeta, 'periods')}` : '<p class="admin-empty">Tidak ada periode yang sesuai dengan pencarian.</p>'}</section>`
      : `<section class="organization-empty-state" aria-labelledby="period-empty-title"><h3 id="period-empty-title">Belum ada periode LKS</h3><p>Buat periode draft terlebih dahulu, lalu tambahkan aktivitas dan aktifkan ketika pengaturan sudah siap.</p><button class="primary-button" type="button" data-open-admin-modal="period">Tambah periode</button></section>`;
    const periodActions = !showPeriodEmpty ? '<button class="primary-button" type="button" data-open-admin-modal="period">Tambah periode</button>' : '';
    panel.innerHTML = adminPanel('Periode LKS', 'Buat, siapkan, dan pantau setiap periode LKS dari satu daftar.', `<nav class="admin-back-link" aria-label="Navigasi pengaturan"><button class="text-button" type="button" data-go="settings">Kembali ke Pengaturan</button></nav>${periodContent}`, periodActions, !showPeriodEmpty);
    return;
  }
  if (name === 'calendar') {
    const holidays = configuration.calendar_holidays ?? [];
    const calendarYear = configuration.calendar_year ?? adminListState.calendar.year;
    const rows = holidays.map((holiday) => `<div class="admin-record-row calendar-record-row" role="row"><span role="cell"><strong>${escapeHtml(formatDate(holiday.holiday_date, true))}</strong></span><span role="cell">${escapeHtml(holiday.name)}</span><span role="cell">${holiday.type === 'collective_leave' ? 'Cuti bersama' : 'Tanggal merah'}</span><span role="cell"><button class="text-button organization-row-action" type="button" data-delete-holiday="${escapeHtml(holiday.id)}" data-holiday-name="${escapeHtml(holiday.name)}">Hapus</button></span></div>`).join('');
    const content = `<nav class="admin-back-link" aria-label="Navigasi pengaturan"><button class="text-button" type="button" data-go="settings">Kembali ke Pengaturan</button></nav><section class="admin-record-section" aria-labelledby="calendar-list-title"><div class="organization-section-head"><div><h3 id="calendar-list-title">Hari libur ${escapeHtml(calendarYear)}</h3><p>Tanggal merah dan cuti bersama membuat checklist menjadi opsional dan tidak memengaruhi nilai.</p></div><label class="calendar-year-control">Tahun<input type="number" min="2000" max="2100" value="${escapeHtml(calendarYear)}" data-calendar-year></label></div>${holidays.length ? `<div class="admin-record-table calendar-record-table" role="table" aria-label="Kalender kerja ${escapeHtml(calendarYear)}"><div class="admin-record-head" role="row"><span role="columnheader">Tanggal</span><span role="columnheader">Keterangan</span><span role="columnheader">Jenis</span><span role="columnheader">Aksi</span></div>${rows}</div>` : '<p class="admin-empty">Belum ada hari libur untuk tahun ini. Tambahkan atau impor kalender resmi perusahaan.</p>'}</section>`;
    panel.innerHTML = adminPanel('Kalender Kerja', 'Kelola kalender tahunan sebelum periode diaktifkan. Periode aktif menyimpan snapshot kalendernya sendiri.', content, '<button class="primary-button" type="button" data-open-admin-modal="holiday">Tambah hari libur</button><button class="text-button admin-add-team" type="button" data-open-admin-modal="holiday-import">Impor daftar</button>', true);
    return;
  }
  const drafts = periodOptions.filter((period) => period.status === 'draft');
  const hasActivitySearch = Boolean(adminListState.activities.search);
  const showActivityEmpty = activityMeta.total === 0 && !hasActivitySearch;
  const activityRuleFocus = adminListState.activities.ruleFocus;
  const activityRuleFocusLabel = activityRuleFocus === 'magang' ? 'Magang' : 'Reguler';
  const activityRows = configuration.activities.map((activity) => {
    const assignments = activity.period_activities ?? [];
    const defaultRule = masterActivityRuleSummary(activity, activityRuleFocus);
    const usage = assignments.length
      ? `<span class="activity-usage">${assignments.length} periode</span>`
      : '<span class="activity-usage is-empty">Belum digunakan</span>';
    const hasHistoricalUsage = assignments.some((assignment) => assignment.period?.status !== 'draft');
    const draftPeriodCount = assignments.filter((assignment) => assignment.period?.status === 'draft').length;
    const periodAction = assignments.length === 0
      ? (drafts.length ? '<button class="text-button organization-row-action" type="button" data-go="periods">Kelola periode</button>' : '')
      : (assignments.length === 1 && assignments[0].period_id
        ? `<button class="text-button organization-row-action" type="button" data-open-period-detail="${escapeHtml(assignments[0].period_id)}">Lihat periode</button>`
        : '<button class="text-button organization-row-action" type="button" data-go="periods">Lihat periode</button>');
    const usageNote = hasHistoricalUsage ? '<small>Terkunci oleh periode aktif atau riwayat</small>' : draftPeriodCount ? '<small>Hanya dipakai di draft</small>' : '';
    const deleteAction = !hasHistoricalUsage ? `<button class="text-button organization-row-action" type="button" data-delete-resource="activity" data-resource-id="${escapeHtml(activity.id)}" data-resource-name="${escapeHtml(activity.name)}" data-draft-period-count="${draftPeriodCount}">Hapus</button>` : '';
    const isCategoryActive = activityRuleFocus === 'magang' ? activity.default_magang_is_active !== false : activity.is_active;
    return `<div class="admin-record-row activity-record-row" role="row"><span role="cell"><strong>${escapeHtml(activity.name)}</strong><small>${escapeHtml(activity.code)}</small></span><span class="activity-default-rule" role="cell"><small class="activity-rule-scope">Default ${activityRuleFocusLabel}</small>${defaultRule}</span><span role="cell"><span class="status ${isCategoryActive ? 'status-active' : 'status-closed'}">${isCategoryActive ? 'Aktif' : 'Nonaktif'}</span></span><span role="cell">${usage}${usageNote}</span><span role="cell"><button class="text-button organization-row-action" type="button" data-open-admin-modal="activity-rule-edit" data-activity-id="${escapeHtml(activity.id)}" data-activity-rule-scope="${activityRuleFocus}">Edit default ${activityRuleFocusLabel}</button><button class="text-button organization-row-action" type="button" data-open-admin-modal="activity-edit" data-activity-id="${escapeHtml(activity.id)}">Kelola kode &amp; nama</button>${periodAction}${deleteAction}</span></div>`;
  }).join('');
  const activityRuleFocusControl = `<nav class="history-scope-toggle activity-rule-focus-control" aria-label="Jenis LKS untuk target default"><button class="filter-pill${activityRuleFocus === 'regular' ? ' is-on' : ''}" type="button" data-activity-list-rule-focus="regular" aria-pressed="${activityRuleFocus === 'regular'}">Reguler</button><button class="filter-pill${activityRuleFocus === 'magang' ? ' is-on' : ''}" type="button" data-activity-list-rule-focus="magang" aria-pressed="${activityRuleFocus === 'magang'}">Magang</button></nav>`;
  const activityRuleHeading = activityRuleFocus === 'magang' ? 'Default Magang' : 'Default Reguler';
  const activityContent = !showActivityEmpty
    ? `<section class="admin-record-section" aria-labelledby="activity-list-title"><div class="organization-section-head activity-rule-heading"><div><h3 id="activity-list-title">Daftar Aktivitas</h3><p>${hasActivitySearch ? `${activityMeta.total} aktivitas ditemukan.` : `${activityMeta.total} aktivitas master tersimpan.`}</p></div>${activityRuleFocusControl}</div><form class="admin-list-search" data-admin-list-search="activities"><label class="sr-only" for="activity-search">Cari aktivitas LKS</label><input id="activity-search" name="search" value="${escapeHtml(adminListState.activities.search)}" placeholder="Cari nama atau kode aktivitas" autocomplete="off"></form>${configuration.activities.length ? `<div class="admin-record-table activity-record-table" role="table" aria-label="Daftar aktivitas LKS"><div class="admin-record-head" role="row"><span role="columnheader">Aktivitas</span><span role="columnheader">${activityRuleHeading}</span><span role="columnheader">Status ${activityRuleFocusLabel}</span><span role="columnheader">Pemakaian</span><span role="columnheader">Aksi</span></div>${activityRows}</div>${paginationControls(activityMeta, 'activities')}` : '<p class="admin-empty">Tidak ada aktivitas yang sesuai dengan pencarian.</p>'}${drafts.length ? '<p class="admin-context-note">Aktivitas yang hanya dipakai di draft dapat dihapus. Aktivitas pada periode aktif atau riwayat harus dinonaktifkan agar data LKS tetap terjaga.</p>' : '<p class="admin-context-note">Buat periode draft terlebih dahulu sebelum memasukkan aktivitas ke periode.</p>'}</section>`
    : `<section class="organization-empty-state" aria-labelledby="activity-empty-title"><h3 id="activity-empty-title">Belum ada aktivitas LKS</h3><p>Tambahkan aktivitas master yang akan digunakan dalam periode LKS.</p><button class="primary-button" type="button" data-open-admin-modal="activity">Tambah aktivitas</button></section>`;
  const activityActions = !showActivityEmpty ? '<button class="primary-button" type="button" data-open-admin-modal="activity">Tambah aktivitas</button>' : '';
  panel.innerHTML = adminPanel('Aktivitas & Aturan', 'Aturan default dipakai saat aktivitas dimasukkan ke periode draft. Target periode dapat disesuaikan di sana.', `<nav class="admin-back-link" aria-label="Navigasi pengaturan"><button class="text-button" type="button" data-go="settings">Kembali ke Pengaturan</button></nav>${activityContent}`, activityActions, !showActivityEmpty);
}

async function loadAdminView(name, { dataOnly = false } = {}) {
  if (!viewer?.roles?.includes('admin')) return renderAdminView(name);
  const panel = document.querySelector(`[data-view-panel="${name}"]`);
  const requestId = ++latestAdminRequest;
  const query = new URLSearchParams({
    organization_page: String(adminListState.organization.page),
    organization_search: adminListState.organization.search,
    people_page: String(adminListState.people.page),
    people_search: adminListState.people.search,
    people_department_id: adminListState.people.departmentId,
    people_team_id: adminListState.people.teamId,
    people_status: adminListState.people.status,
    people_level: adminListState.people.level,
    people_category: adminListState.people.category,
    people_needs_employment_started_on: adminListState.people.needsEmploymentStartedOn ? '1' : '',
    period_page: String(adminListState.periods.page),
    period_search: adminListState.periods.search,
    activity_page: String(adminListState.activities.page),
    activity_search: adminListState.activities.search,
    calendar_year: String(adminListState.calendar.year),
  });
  panel.setAttribute('aria-busy', 'true');
  if (!dataOnly) {
    panel.innerHTML = adminPanel('Memuat konfigurasi', 'Data administrasi sedang disiapkan.', '<div class="loading-state" role="status"><span class="loading-spinner" aria-hidden="true"></span><span>Menyiapkan data administrasi…</span></div><div class="loading-lines" aria-hidden="true"><i></i><i></i><i></i></div>');
    showPageProgress('Memuat data administrasi…');
  }
  try {
    const needsSignatories = ['settings', 'periods', 'period-detail', 'documents'].includes(name);
    const [organization, configuration, signatories] = await Promise.all([
      fetch(`${apiBase}/admin/organization?${query}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' }),
      fetch(`${apiBase}/admin/configuration?${query}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' }),
      needsSignatories ? fetch(`${apiBase}/admin/document-signatories`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' }) : Promise.resolve(null),
    ]);
    const [organizationPayload, configurationPayload, signatoriesPayload] = await Promise.all([
      organization.ok ? organization.json() : null,
      configuration.ok ? configuration.json() : null,
      signatories?.ok ? signatories.json() : null,
    ]);
    if (requestId !== latestAdminRequest) return;
    if (organizationPayload) organizationData = organizationPayload.data;
    if (configurationPayload) configurationData = configurationPayload.data;
    if (signatoriesPayload) documentSignatoriesData = signatoriesPayload.data;
    if (name === 'period-detail') {
      const period = (configurationPayload?.data?.period_options ?? []).find((item) => item.id === selectedPeriodId);
      if (period && period.status !== 'draft') {
        const participantFilters = adminListState.participants;
        const participantQuery = new URLSearchParams({ search: participantFilters.search, page: String(participantFilters.page) });
        if (participantFilters.departmentId) participantQuery.set('department_id', participantFilters.departmentId);
        if (participantFilters.teamId) participantQuery.set('team_id', participantFilters.teamId);
        if (participantFilters.checklistStatus) participantQuery.set('checklist_status', participantFilters.checklistStatus);
        if (participantFilters.category) participantQuery.set('category', participantFilters.category);
        const response = await fetch(`${apiBase}/periods/${period.id}/participants?${participantQuery}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
        if (!response.ok) throw new Error(await apiError(response));
        activePeriodParticipants = (await response.json()).data;
      } else {
        activePeriodParticipants = null;
      }
    }
    if (requestId !== latestAdminRequest) return;
    const requiresOrganization = ['settings', 'organization', 'people', 'periods', 'period-detail'].includes(name);
    const requiresConfiguration = ['settings', 'periods', 'period-detail', 'activities', 'calendar'].includes(name);
    if ((requiresOrganization && !organizationPayload) || (requiresConfiguration && !configurationPayload) || (needsSignatories && !signatoriesPayload)) {
      throw new Error('Data untuk halaman ini belum dapat dimuat. Coba lagi.');
    }
    renderAdminView(name);
  } catch (error) {
    if (requestId !== latestAdminRequest) return;
    if (dataOnly) showToast(error.message || 'Data belum dapat dimuat.', 'error');
    else panel.innerHTML = adminPanel('Data belum tersedia', error.message, '<button class="primary-button" type="button" data-admin-refresh>Coba lagi</button>');
  } finally {
    if (requestId !== latestAdminRequest) return;
    panel.removeAttribute('aria-busy');
    if (!dataOnly) hidePageProgress();
  }
}

async function submitAdminForm(form) {
  const formData = new FormData(form);
  const type = form.dataset.adminForm;
  if (type === 'bulk-checklist') return submitBulkChecklistForm(form);
  let payload = Object.fromEntries(formData.entries());
  let method = 'POST';
  const endpoints = { department: '/admin/departments', team: '/admin/teams', santri: '/admin/santri', period: '/admin/periods', activity: '/admin/activities', holiday: '/admin/calendar-holidays', 'holiday-import': '/admin/calendar-holidays/import' };
  let endpoint = type === 'period-activity' ? `/admin/periods/${payload.period_id}/activities` : type === 'participant' ? `/periods/${payload.period_id}/participants/${payload.profile_id}` : endpoints[type];
  if (type === 'active-period-rule') {
    endpoint = `/admin/periods/${encodeURIComponent(form.dataset.periodId)}/activities/${encodeURIComponent(form.dataset.activityId)}/rules/${form.dataset.ruleCategory}`;
    method = 'PATCH';
    payload.rule_version = form.dataset.ruleVersion;
    payload.allowed_weekdays = [...form.querySelectorAll('[name="allowed_weekdays"]:checked')].map((input) => Number(input.value));
    payload.applicable_genders = [...form.querySelectorAll('[name="applicable_genders"]:checked')].map((input) => input.value);
    if (form.dataset.ruleCategory === 'regular') payload.applicable_levels = [...form.querySelectorAll('[name="applicable_levels"]:checked')].map((input) => input.value);
    payload.is_active = form.elements.is_active.checked;
    payload.menstruation_exempt = form.elements.menstruation_exempt.checked;
    payload.max_per_week = payload.max_per_week === '' ? null : Number(payload.max_per_week);
    const confirmed = await confirmAction({ title: 'Simpan aturan periode aktif?', message: 'Perubahan dapat mengubah nilai sementara. Jika aktivitas dinonaktifkan atau sasaran dikurangi, catatan tetap tersimpan tetapi tidak dihitung dan tidak muncul pada formulir koreksi peserta yang tidak lagi termasuk sasaran.', confirmLabel: 'Simpan aturan' });
    if (!confirmed) return;
  }
  if (type === 'signatory-edit') endpoint = `/admin/document-signatories/${payload.signatory_id}`;
  if (type === 'department-edit' || type === 'team-edit') {
    const resource = type === 'department-edit' ? 'departments' : 'teams';
    endpoint = `/admin/${resource}/${form.dataset.organizationId}`;
    method = 'PATCH';
    payload.is_active = form.elements.is_active.checked;
  }
  if (type === 'santri-edit') {
    endpoint = `/admin/santri/${form.dataset.santriId}`;
    method = 'PATCH';
  }
  if (type === 'santri-password-reset') {
    endpoint = `/admin/santri/${form.dataset.santriId}/password`;
    method = 'PATCH';
  }
  if (type === 'menstruation-dispensation') endpoint = '/menstruation-dispensations';
  if (type === 'admin-dispensation') endpoint = `/admin/periods/${form.dataset.periodId}/participants/${form.dataset.participantId}/menstruation-dispensations`;
  if (type === 'period-edit') {
    endpoint = `/admin/periods/${form.dataset.periodId}`;
    method = 'PATCH';
  }
  if (type === 'period-holiday') endpoint = `/admin/periods/${form.dataset.periodId}/holidays`;
  if (type === 'period-holiday-import') endpoint = `/admin/periods/${form.dataset.periodId}/holidays/import`;
  if (type === 'activity-edit') {
    endpoint = `/admin/activities/${form.dataset.activityId}/identity`;
    method = 'PATCH';
  }
  if (type === 'activity-rule-edit') {
    const scope = form.dataset.activityRuleScope;
    const prefix = scope === 'magang' ? 'default_magang_' : 'default_';
    endpoint = `/admin/activities/${form.dataset.activityId}/rules/${scope}`;
    method = 'PATCH';
    payload[`${prefix}menstruation_exempt`] = form.elements[`${prefix}menstruation_exempt`].checked;
    payload[`${prefix}allowed_weekdays`] = [...form.querySelectorAll(`[name="${prefix}allowed_weekdays"]:checked`)].map((input) => Number(input.value));
    payload[`${prefix}applicable_genders`] = [...form.querySelectorAll(`[name="${prefix}applicable_genders"]:checked`)].map((input) => input.value);
    if (scope !== 'magang') payload.default_applicable_levels = [...form.querySelectorAll('[name="default_applicable_levels"]:checked')].map((input) => input.value);
    if (scope === 'magang') payload.default_magang_is_active = form.elements.default_magang_is_active.checked;
    else payload.is_active = form.elements.is_active.checked;
  }
  if (type === 'activity') {
    payload.default_menstruation_exempt = form.elements.default_menstruation_exempt.checked;
    payload.default_magang_menstruation_exempt = form.elements.default_magang_menstruation_exempt.checked;
    payload.default_magang_is_active = form.elements.default_magang_is_active.checked;
    payload.default_allowed_weekdays = [...form.querySelectorAll('[name="default_allowed_weekdays"]:checked')].map((input) => Number(input.value));
    payload.default_magang_allowed_weekdays = [...form.querySelectorAll('[name="default_magang_allowed_weekdays"]:checked')].map((input) => Number(input.value));
    payload.default_applicable_genders = [...form.querySelectorAll('[name="default_applicable_genders"]:checked')].map((input) => input.value);
    payload.default_magang_applicable_genders = [...form.querySelectorAll('[name="default_magang_applicable_genders"]:checked')].map((input) => input.value);
    payload.default_applicable_levels = [...form.querySelectorAll('[name="default_applicable_levels"]:checked')].map((input) => input.value);
    ['default_magang_target_count', 'default_magang_minimum_target_count', 'default_magang_max_per_week'].forEach((key) => {
      if (payload[key] === '') delete payload[key];
    });
  }
  if (type === 'holiday-import') {
    const { holidays, errors } = parseHolidayImportEntries(payload.entries);
    if (errors.length || !holidays.length) return setFormError(form, `Periksa baris ${errors.length ? errors.join(', ') : 'yang diisi'}. Gunakan format: YYYY-MM-DD, Nama hari libur, tanggal merah atau cuti bersama.`);
    payload = { holidays };
  }
  if (type === 'period-holiday-import') {
    const { holidays, errors } = parseHolidayImportEntries(payload.entries);
    if (errors.length || !holidays.length) return setFormError(form, `Periksa baris ${errors.length ? errors.join(', ') : 'yang diisi'}. Gunakan format: YYYY-MM-DD, Nama hari libur, tanggal merah atau cuti bersama.`);
    payload = { holidays };
  }
  if (type === 'checklist-correction') {
    const activities = [...form.querySelectorAll('[data-correction-activity]')]
      .filter((input) => input.checked !== (input.dataset.originalCompleted === 'true'))
      .map((input) => ({ period_activity_id: input.value, is_completed: input.checked }));
    if (!activities.length) return setFormError(form, 'Belum ada perubahan checklist untuk disimpan.');
    endpoint = `/admin/periods/${form.dataset.periodId}/participants/${form.dataset.participantId}/checklists`;
    method = 'PUT';
    payload = {
      checklist_date: payload.checklist_date,
      reason: payload.reason,
      activities,
    };
  }
  if (type === 'period-config') {
    endpoint = `/admin/periods/${form.dataset.periodId}/activities`;
    method = 'PATCH';
    payload = { activities: [...form.querySelectorAll('[data-period-activity-id]')].map((row) => ({
      id: row.dataset.periodActivityId,
      target_count: Number(row.querySelector('[data-target-count]').value),
      minimum_target_count: Number(row.querySelector('[data-minimum-target-count]').value),
      magang_target_count: Number(row.querySelector('[data-magang-target-count]').value),
      magang_minimum_target_count: Number(row.querySelector('[data-magang-minimum-target-count]').value),
      max_per_week: row.querySelector('[data-max-per-week]').value === '' ? null : Number(row.querySelector('[data-max-per-week]').value),
      magang_max_per_week: row.querySelector('[data-magang-max-per-week]').value === '' ? null : Number(row.querySelector('[data-magang-max-per-week]').value),
      is_active: row.querySelector('[data-is-active]').checked,
      magang_is_active: row.querySelector('[data-magang-is-active]').checked,
      allowed_weekdays: [...row.querySelectorAll('[name="allowed_weekdays"]:checked')].map((input) => Number(input.value)),
      magang_allowed_weekdays: [...row.querySelectorAll('[name="magang_allowed_weekdays"]:checked')].map((input) => Number(input.value)),
      applicable_genders: [...row.querySelectorAll('[name="applicable_genders"]:checked')].map((input) => input.value),
      magang_applicable_genders: [...row.querySelectorAll('[name="magang_applicable_genders"]:checked')].map((input) => input.value),
      applicable_levels: [...row.querySelectorAll('[name="applicable_levels"]:checked')].map((input) => input.value),
      menstruation_exempt: row.querySelector('[data-menstruation-exempt]').checked,
      magang_menstruation_exempt: row.querySelector('[data-magang-menstruation-exempt]').checked,
    })) };
  }
  if (type === 'period-activity') {
    payload.allowed_weekdays = [...form.querySelectorAll('[name="allowed_weekdays"]:checked')].map((input) => Number(input.value));
    payload.applicable_genders = [...form.querySelectorAll('[name="applicable_genders"]:checked')].map((input) => input.value);
    payload.applicable_levels = [...form.querySelectorAll('[name="applicable_levels"]:checked')].map((input) => input.value);
    ['magang_target_count', 'magang_minimum_target_count'].forEach((key) => {
      if (payload[key] === '') delete payload[key];
    });
  }
  if (type === 'period-activity' || type === 'participant') { delete payload.period_id; delete payload.profile_id; }
  if (['final_passing_threshold', 'staff_passing_threshold', 'magang_passing_threshold', 'sort_order', 'target_count', 'minimum_target_count', 'magang_target_count', 'magang_minimum_target_count', 'default_target_count', 'default_minimum_target_count', 'default_magang_target_count', 'default_magang_minimum_target_count'].some((key) => key in payload)) Object.keys(payload).forEach((key) => { if (['final_passing_threshold', 'staff_passing_threshold', 'magang_passing_threshold', 'sort_order', 'target_count', 'minimum_target_count', 'magang_target_count', 'magang_minimum_target_count', 'default_target_count', 'default_minimum_target_count', 'default_magang_target_count', 'default_magang_minimum_target_count'].includes(key) && payload[key] !== '') payload[key] = Number(payload[key]); });
  if (type === 'participant') {
    const periodName = form.dataset.periodName || 'periode aktif';
    const participantName = form.elements.profile_id.selectedOptions[0]?.textContent ?? 'Santri Karya ini';
    const confirmed = await confirmAction({ title: 'Masukkan peserta ke periode?', message: `${participantName} akan mulai dapat mengisi checklist pada ${periodName} sejak hari ini. Catatan sebelumnya tidak dibuat mundur.`, confirmLabel: 'Masukkan peserta' });
    if (!confirmed) return;
  }
  if (type === 'santri-edit' && payload.status === 'inactive') {
    const confirmed = await confirmAction({ title: 'Nonaktifkan akun ini?', message: 'Santri Karya tidak dapat masuk atau dipilih untuk penempatan baru. Untuk menghapusnya dari perhitungan periode aktif, kecualikan peserta pada halaman Periode LKS. Data tetap tersimpan.', confirmLabel: 'Nonaktifkan akun', tone: 'danger' });
    if (!confirmed) return;
  }
  if (type === 'santri-password-reset') {
    const confirmed = await confirmAction({ title: 'Atur ulang password?', message: `${form.dataset.santriName} akan menerima password sementara baru dan wajib menggantinya saat masuk kembali. Sesi yang sedang berjalan akan berakhir.`, confirmLabel: 'Atur ulang password' });
    if (!confirmed) return;
  }
  if (type === 'activity-rule-edit' && ((form.dataset.activityRuleScope === 'regular' && !payload.is_active) || (form.dataset.activityRuleScope === 'magang' && !payload.default_magang_is_active))) {
    const category = form.dataset.activityRuleScope === 'magang' ? 'Magang' : 'Reguler';
    const confirmed = await confirmAction({ title: `Nonaktifkan aturan ${category}?`, message: `Aktivitas tidak akan berlaku untuk peserta ${category} pada periode draft baru. Aturan kategori lain dan konfigurasi periode yang sudah ada tidak berubah.`, confirmLabel: `Nonaktifkan ${category}`, tone: 'danger' });
    if (!confirmed) return;
  }
  setFormError(form);
  setFormBusy(form, true, 'Menyimpan…');
  try {
    const multipart = false;
    const response = await fetch(`${apiBase}${endpoint}`, { method, credentials: 'same-origin', headers: { Accept: 'application/json', ...(!multipart ? { 'Content-Type': 'application/json' } : {}), ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) }, body: multipart ? formData : JSON.stringify(payload) });
    if (!response.ok) throw await apiFormError(response);
    const result = await response.json().catch(() => ({}));
    showToast(type === 'santri-password-reset'
      ? 'Password sementara berhasil disimpan'
      : type === 'checklist-correction'
      ? 'Koreksi tersimpan dan nilai telah diperbarui'
      : result.meta?.calendar_review_required
        ? 'Rentang periode berubah. Hari libur referensi telah disesuaikan; tinjau kembali sebelum aktivasi.'
        : 'Data berhasil disimpan');
    if (type === 'admin-dispensation') {
      showToast('Dispensasi berhasil dikoreksi');
      await loadChecklistCorrectionContext(form.dataset.correctionDate);
      return;
    }
    form.closest('dialog')?.close();
    if (type === 'checklist-correction') {
      correctionParticipantId = null;
      loadRecap(recapData?.period?.id ?? '', { showProgress: false });
      return;
    }
    if (type === 'menstruation-dispensation') {
      loadDashboard({ date: selectedChecklistDate, showProgress: false, reloadRecap: true });
      return;
    }
    organizationData = null;
    configurationData = null;
    documentSignatoriesData = null;
    activePeriodParticipants = null;
    const returnView = form.closest('dialog')?.dataset.returnView;
    if (returnView) loadAdminView(returnView, { dataOnly: true });
  } catch (error) {
    const message = error.message || 'Data belum dapat disimpan. Coba lagi.';
    setFormError(form, message, error.fieldErrors);
  } finally { setFormBusy(form, false); }
}

async function submitBulkChecklistForm(form) {
  updateBulkChecklistSelection(form);
  const checklistDates = selectedBulkDates();
  if (!checklistDates.length) return setFormError(form, 'Pilih minimal satu tanggal untuk dicatat.');
  if (checklistDates.length > 7) {
    const confirmed = await confirmAction({
      title: 'Catat banyak tanggal?',
      message: `${checklistDates.length} tanggal akan dicatat sebagai selesai. Pastikan pilihan ini sudah tepat.`,
      confirmLabel: `Catat ${checklistDates.length} tanggal`,
    });
    if (!confirmed) return;
  }

  setFormError(form);
  setFormBusy(form, true, 'Mencatat…');
  try {
    const response = await fetch(`${apiBase}/checklists/bulk`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) },
      body: JSON.stringify({ period_activity_id: form.dataset.activityId, checklist_dates: checklistDates }),
    });
    if (!response.ok) throw await apiFormError(response);
    const result = (await response.json()).data;
    form.closest('dialog')?.close();
    bulkChecklistState = null;
    await loadDashboard({ date: selectedChecklistDate, reloadRecap: false });
    showToast(`${result.recorded} tanggal dicatat${result.skipped ? ` · ${result.skipped} sudah tercatat` : ''}.`);
  } catch (error) {
    setFormError(form, error.message || 'Tanggal belum dapat dicatat. Coba lagi.', error.fieldErrors);
    markBulkChecklistInvalidDates(form, error.fieldErrors);
  } finally {
    setFormBusy(form, false);
  }
}

async function reviewParticipantRecord(periodId, participantId, date) {
  const period = periodOptions.find((item) => item.id === periodId);
  if (!period) return;
  const selectedDate = date || [todayIso(), dateInputValue(period.end_date)].sort()[0];
  if (!adminFormDialog.open) adminFormDialog.showModal();
  adminFormDialogContent.innerHTML = '<div class="admin-modal-form"><p>Memuat catatan…</p></div>';
  try {
    const response = await fetch(`${apiBase}/admin/periods/${encodeURIComponent(periodId)}/participants/${encodeURIComponent(participantId)}/checklists?date=${encodeURIComponent(selectedDate)}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!response.ok) throw new Error(await apiError(response));
    const context = (await response.json()).data;
    const rows = context.activities.map((activity) => `<li><strong>${escapeHtml(activity.name)}</strong> · ${activity.is_completed ? 'Tercatat selesai' : 'Belum dicatat'}</li>`).join('');
    adminFormDialogContent.innerHTML = `<div class="admin-modal-form"><div class="admin-modal-heading"><div><h2 id="admin-form-dialog-title">Catatan harian</h2><p>${escapeHtml(context.participant.name)} · ${escapeHtml(period.name)}</p></div><button class="text-button" type="button" data-close-admin-modal>Tutup</button></div><label>Tanggal pencatatan<input type="date" data-review-participant-date data-period-id="${escapeHtml(periodId)}" data-participant-id="${escapeHtml(participantId)}" min="${escapeHtml(context.minimum_date)}" max="${escapeHtml(context.maximum_date)}" value="${escapeHtml(context.date)}"></label><p>Catatan ini hanya dapat dilihat.</p><ul>${rows || '<li>Tidak ada aktivitas pada tanggal ini.</li>'}</ul></div>`;
    adminFormDialogContent.querySelector('[data-review-participant-date]')?.focus();
  } catch (error) {
    adminFormDialogContent.innerHTML = `<div class="admin-modal-form"><div class="admin-modal-heading"><h2 id="admin-form-dialog-title">Catatan belum dapat dimuat</h2><button class="text-button" type="button" data-close-admin-modal>Tutup</button></div><p role="alert">${escapeHtml(error.message || 'Coba lagi.')}</p></div>`;
  }
}

function renderAdminDispensationManager(context) {
  if (context.participant.gender !== 'akhwat') return '';
  const entries = context.menstruation_dispensations ?? [];
  const entryList = entries.length
    ? `<ul class="correction-dispensation-list">${entries.map((entry) => `<li><span>${escapeHtml(formatDate(entry.start_date, true))}${entry.start_date === entry.end_date ? '' : ` sampai ${escapeHtml(formatDate(entry.end_date, true))}`}</span><button class="text-button" type="button" data-delete-admin-dispensation="${escapeHtml(entry.id)}">Hapus</button></li>`).join('')}</ul>`
    : '<p class="admin-form-note">Belum ada dispensasi tercatat pada periode ini.</p>';
  const summary = entries.length ? `${entries.length} tercatat` : 'Kelola';
  return `<details class="correction-dispensation"><summary><span><strong>Dispensasi menstruasi</strong><small>Khusus peserta Akhwat</small></span><span class="correction-dispensation-summary">${escapeHtml(summary)}<svg aria-hidden="true"><use href="#icon-arrow"/></svg></span></summary><form class="admin-modal-form correction-dispensation-form" data-admin-form="admin-dispensation" data-period-id="${escapeHtml(recapData.period.id)}" data-participant-id="${escapeHtml(context.participant.id)}" data-correction-date="${escapeHtml(context.date)}"><div class="admin-modal-fields correction-dispensation-fields"><p>Gunakan hanya untuk koreksi catatan peserta Akhwat. Alasan dispensasi wajib tersimpan pada audit.</p>${entryList}<div class="admin-modal-inline-fields"><label>Tanggal mulai<input type="date" name="start_date" min="${escapeHtml(context.minimum_date)}" max="${escapeHtml(context.maximum_date)}" required></label><label>Tanggal selesai<input type="date" name="end_date" min="${escapeHtml(context.minimum_date)}" max="${escapeHtml(context.maximum_date)}" required></label></div><label>Alasan dispensasi (wajib)<textarea name="reason" maxlength="1000" required></textarea></label></div><div class="admin-modal-actions"><button class="primary-button" type="submit">Simpan dispensasi</button></div></form></details>`;
}

async function loadChecklistCorrectionContext(date) {
  if (!recapData || !correctionParticipantId) return;
  adminFormDialogContent.setAttribute('aria-busy', 'true');
  try {
    const response = await fetch(`${apiBase}/admin/periods/${encodeURIComponent(recapData.period.id)}/participants/${encodeURIComponent(correctionParticipantId)}/checklists?date=${encodeURIComponent(date)}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!response.ok) throw new Error(await apiError(response));
    const context = (await response.json()).data;
    const completedCount = context.activities.filter((activity) => activity.is_completed).length;
    const rows = context.activities.map((activity) => `<label class="correction-checklist-row"><span><strong>${escapeHtml(activity.name)}</strong><small>${activity.is_completed ? 'Tercatat selesai' : 'Belum dicatat'}</small></span><input type="checkbox" value="${escapeHtml(activity.id)}" data-correction-activity data-original-completed="${activity.is_completed ? 'true' : 'false'}"${activity.is_completed ? ' checked' : ''}><span class="sr-only">${escapeHtml(activity.name)}</span></label>`).join('');
    const auditTrail = context.corrections?.length ? `<section class="correction-audit" aria-label="Riwayat koreksi"><h3>Riwayat koreksi tanggal ini</h3>${context.corrections.map((correction) => `<p><strong>${escapeHtml(correction.activity ?? 'Aktivitas')}</strong> · ${escapeHtml(correction.actor)}<small>${correction.before === null ? 'Belum dicatat' : correction.before ? 'Selesai' : 'Tidak selesai'} → ${correction.after ? 'Selesai' : 'Tidak selesai'} · ${escapeHtml(correction.reason ?? '')}</small></p>`).join('')}</section>` : '';
    adminFormDialog.classList.add('is-checklist-correction');
    adminFormDialogContent.innerHTML = `<div class="checklist-correction-modal"><div class="admin-modal-heading"><div><h2 id="admin-form-dialog-title">Lihat &amp; koreksi catatan</h2><p>${escapeHtml(context.participant.name)} · ${escapeHtml(context.participant.team ?? 'Tanpa tim')} · ${escapeHtml(context.participant.department ?? 'Tanpa departemen')} · ${escapeHtml(formatDate(context.date, true))}</p></div><button class="text-button" type="button" data-close-admin-modal>Tutup</button></div><div class="checklist-correction-modal-body"><form class="admin-modal-form" data-admin-form="checklist-correction" data-period-id="${escapeHtml(recapData.period.id)}" data-participant-id="${escapeHtml(context.participant.id)}"><div class="admin-modal-fields"><label>Tanggal pencatatan<input type="date" name="checklist_date" data-correction-date data-loaded-date="${escapeHtml(context.date)}" min="${escapeHtml(context.minimum_date)}" max="${escapeHtml(context.maximum_date)}" value="${escapeHtml(context.date)}" required></label><section class="correction-checklist" aria-label="Checklist ${escapeHtml(context.participant.name)}"><div class="correction-checklist-heading"><h3>Koreksi aktivitas</h3><span>${completedCount} dari ${context.activities.length} tercatat</span></div><p>Ubah hanya aktivitas yang perlu dikoreksi. Nilai dan status akan dihitung ulang setelah disimpan.</p>${rows || '<p class="admin-form-note">Tidak ada aktivitas yang berlaku untuk peserta ini.</p>'}</section>${auditTrail}<label>Alasan koreksi<textarea name="reason" maxlength="1000" required></textarea><small>Alasan tersimpan pada riwayat audit.</small></label></div><div class="admin-modal-actions"><button class="text-button" type="button" data-close-admin-modal>Batal</button><button class="primary-button" type="submit">Simpan koreksi</button></div></form>${renderAdminDispensationManager(context)}</div></div>`;
    markAdminFormPristine();
    adminFormDialog.querySelector('[data-correction-date]')?.focus();
  } catch (error) {
    adminFormDialogContent.innerHTML = `<div class="admin-modal-form"><div class="admin-modal-heading"><div><h2 id="admin-form-dialog-title">Koreksi checklist</h2><p>Data catatan belum dapat dimuat.</p></div><button class="text-button" type="button" data-close-admin-modal>Tutup</button></div><p class="admin-form-error">${escapeHtml(error.message || 'Coba lagi beberapa saat lagi.')}</p></div>`;
  } finally {
    adminFormDialogContent.removeAttribute('aria-busy');
  }
}

async function openChecklistCorrection(participantId) {
  if (!recapData || recapData.period.status !== 'active') {
    showToast('Koreksi hanya tersedia pada periode aktif.', 'error');
    return;
  }
  correctionParticipantId = participantId;
  const maximumDate = [todayIso(), dateInputValue(recapData.period.end_date)].sort()[0];
  const selectedDate = selectedChecklistDate >= dateInputValue(recapData.period.start_date) && selectedChecklistDate <= maximumDate
    ? selectedChecklistDate
    : maximumDate;
  adminFormDialog.classList.add('is-checklist-correction');
  adminFormDialogContent.innerHTML = '<div class="admin-modal-form"><p class="admin-form-note">Memuat catatan peserta…</p></div>';
  adminFormDialog.dataset.returnView = 'recap';
  adminFormDialog.showModal();
  await loadChecklistCorrectionContext(selectedDate);
}

function adminFormSnapshot(form) {
  return [...form.querySelectorAll('input, select, textarea')]
    .filter((field) => field.type !== 'submit' && field.type !== 'button')
    .map((field) => `${field.name}:${field.type === 'checkbox' ? field.checked : field.value}`)
    .join('|');
}

function markAdminFormPristine() {
  adminFormDialog.querySelectorAll('[data-admin-form]').forEach((form) => {
    form.dataset.initialSnapshot = adminFormSnapshot(form);
  });
}

function hasUnsavedAdminFormChanges() {
  return [...adminFormDialog.querySelectorAll('[data-admin-form]')].some((form) => (
    Boolean(form.dataset.initialSnapshot) && form.dataset.initialSnapshot !== adminFormSnapshot(form)
  ));
}

function hasUnsavedChecklistCorrectionChanges(dateField) {
  const selectedDate = dateField.value;
  dateField.value = dateField.dataset.loadedDate ?? selectedDate;
  const hasChanges = hasUnsavedAdminFormChanges();
  dateField.value = selectedDate;
  return hasChanges;
}

async function requestAdminFormClose() {
  if (!hasUnsavedAdminFormChanges()) {
    adminFormDialog.close();
    return;
  }
  const confirmed = await confirmAction({
    title: 'Batalkan perubahan?',
    message: 'Input yang belum disimpan akan hilang.',
    confirmLabel: 'Buang perubahan',
    tone: 'danger',
  });
  if (confirmed) adminFormDialog.close();
}

adminFormDialog.addEventListener('cancel', async (event) => {
  if (!hasUnsavedAdminFormChanges()) return;
  event.preventDefault();
  await requestAdminFormClose();
});

document.addEventListener('submit', (event) => { if (event.target.matches('[data-admin-form]')) { event.preventDefault(); submitAdminForm(event.target); } });
let adminSearchTimer;
document.addEventListener('click', (event) => {
  const focus = event.target.closest('[data-activity-list-rule-focus]');
  if (!focus) return;
  adminListState.activities.ruleFocus = focus.dataset.activityListRuleFocus;
  renderAdminView('activities');
});
document.addEventListener('input', (event) => {
  const form = event.target.closest('[data-admin-list-search]');
  if (!form || event.target.name !== 'search') return;
  const list = form.dataset.adminListSearch;
  clearTimeout(adminSearchTimer);
  adminSearchTimer = setTimeout(() => {
    adminListState[list].search = event.target.value.trim();
    adminListState[list].page = 1;
    loadAdminView(list === 'participants' ? 'period-detail' : list, { dataOnly: true });
  }, 280);
});
document.addEventListener('submit', (event) => {
  const list = event.target.dataset.adminListSearch;
  if (!list) return;
  event.preventDefault();
  clearTimeout(adminSearchTimer);
  adminListState[list].search = event.target.elements.search.value.trim();
  adminListState[list].page = 1;
  loadAdminView(list === 'participants' ? 'period-detail' : list, { dataOnly: true });
});
document.addEventListener('change', (event) => {
  const sort = event.target.closest('[data-leader-report-sort]');
  if (!sort) return;
  leaderReportSort = ['individual', 'team', 'name'].includes(sort.value) ? sort.value : 'individual';
  const pdfControls = document.querySelector('.report-pdf-controls');
  if (pdfControls) updateReportPdfControls(pdfControls);
  const grid = document.querySelector('.leader-report-grid');
  if (grid && recapData) grid.outerHTML = renderLeaderIndividuals(recapData.participants, recapData.period, reportGroups(recapData.participants, 'leader'), leaderReportSort);
});
document.addEventListener('change', (event) => {
  const filter = event.target.closest('[data-people-filter]');
  if (!filter) return;
  const people = adminListState.people;
  if (filter.dataset.peopleFilter === 'department') {
    people.departmentId = filter.value;
    people.teamId = '';
  } else if (filter.dataset.peopleFilter === 'team') people.teamId = filter.value;
  else if (filter.dataset.peopleFilter === 'status') people.status = filter.value;
  else if (filter.dataset.peopleFilter === 'level') people.level = filter.value;
  else if (filter.dataset.peopleFilter === 'category') people.category = filter.value;
  people.page = 1;
  loadAdminView('people', { dataOnly: true });
});
document.addEventListener('click', (event) => {
  if (event.target.closest('[data-toggle-people-missing-employment]')) {
    adminListState.people.needsEmploymentStartedOn = !adminListState.people.needsEmploymentStartedOn;
    adminListState.people.page = 1;
    loadAdminView('people', { dataOnly: true });
    return;
  }
  if (!event.target.closest('[data-reset-people-filters]')) return;
  adminListState.people = { page: 1, search: '', departmentId: '', teamId: '', status: '', level: '', category: '', needsEmploymentStartedOn: false };
  loadAdminView('people', { dataOnly: true });
});
document.addEventListener('change', (event) => {
  const filter = event.target.closest('[data-participant-filter]');
  if (!filter) return;
  const participants = adminListState.participants;
  if (filter.dataset.participantFilter === 'department') {
    participants.departmentId = filter.value;
    participants.teamId = '';
  } else if (filter.dataset.participantFilter === 'team') participants.teamId = filter.value;
  else if (filter.dataset.participantFilter === 'checklist-status') participants.checklistStatus = filter.value;
  else if (filter.dataset.participantFilter === 'category') participants.category = filter.value;
  participants.page = 1;
  loadAdminView('period-detail', { dataOnly: true });
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('[data-reset-participant-filters]')) return;
  adminListState.participants = { page: 1, search: '', departmentId: '', teamId: '', checklistStatus: '', category: '' };
  loadAdminView('period-detail', { dataOnly: true });
});

function syncMagangJobLevel(form) {
  const employmentStartedOn = form?.querySelector('[name="employment_started_on"]');
  const level = form?.querySelector('[name="level"]');
  if (!employmentStartedOn || !level) return;

  const leaderOption = level.querySelector('option[value="leader"]');
  const startedOn = employmentStartedOn.value;
  const category = employmentCategoryForDate(startedOn);
  const isMagang = category === 'magang';
  if (leaderOption) leaderOption.disabled = isMagang;
  if (isMagang && level.value === 'leader') level.value = 'staff';

  const existingNote = form.querySelector('[data-magang-leader-note]');
  const note = !startedOn
    ? 'Tanggal belum diisi; kategori lama dipertahankan sampai tanggal mulai kerja dilengkapi.'
    : isMagang
      ? 'Saat ini Magang; Magang hanya dapat menjadi Staff.'
      : 'Saat ini Reguler; Leader dapat dipilih bila sesuai struktur Tim.';
  if (existingNote) existingNote.textContent = note;
  else level.insertAdjacentHTML('afterend', `<small data-magang-leader-note>${note}</small>`);
}

function employmentCategoryForDate(startedOn) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startedOn)) return null;
  const [year, month, day] = startedOn.split('-').map(Number);
  const thirdMonth = month + 2;
  const boundaryYear = year + Math.floor(thirdMonth / 12);
  const boundaryMonth = (thirdMonth % 12) + 1;
  const lastDay = new Date(boundaryYear, boundaryMonth, 0).getDate();
  const boundary = `${boundaryYear}-${String(boundaryMonth).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
  return todayIso() < boundary ? 'magang' : 'regular';
}

document.addEventListener('change', (event) => {
  if (!event.target.matches('[data-admin-form="santri"] [name="employment_started_on"], [data-admin-form="santri-edit"] [name="employment_started_on"]')) return;
  syncMagangJobLevel(event.target.form);
});

function openAdminFormModal(type, departmentId = '', returnView = '', activityRuleScope = '') {
  const organization = organizationData ?? { departments: [], department_options: [], santri: [], santri_options: [], team_leader_options: [] };
  const configuration = configurationData ?? { periods: [], period_options: [], activities: [], activity_options: [] };
  const departmentOptions = organization.department_options ?? organization.departments;
  const teams = departmentOptions.flatMap((department) => department.teams.map((team) => ({ ...team, name: `${department.name} — ${team.name}` })));
  const selectedDepartment = departmentOptions.find((department) => department.id === departmentId);
  const selectedTeam = teams.find((team) => team.id === departmentId);
  const periodOptions = configuration.period_options ?? configuration.periods;
  const activityOptions = configuration.activity_options ?? configuration.activities;
  const drafts = periodOptions.filter((period) => period.status === 'draft');
  const activePeriods = periodOptions.filter((period) => period.status === 'active');
  const selectedParticipantPeriod = activePeriods.find((period) => period.id === departmentId) ?? activePeriods[0];
  const participants = (organization.santri_options ?? organization.santri).map((profile) => ({ id: profile.user_id ?? profile.id, name: profile.user.name }));
  const enrolledParticipantIds = new Set((activePeriodParticipants?.participants ?? []).map((participant) => participant.user_id));
  const availableParticipants = participants.filter((participant) => !enrolledParticipantIds.has(participant.id));
  const configuredPeriod = periodOptions.find((period) => period.id === departmentId);
  const selectedProfile = (organization.santri ?? []).find((profile) => profile.user_id === departmentId);
  const lastPasswordReset = selectedProfile?.last_password_reset;
  const lastPasswordResetLinkRequest = selectedProfile?.last_password_reset_link_request;
  const passwordResetHistory = lastPasswordReset ? ` Password terakhir diatur ulang oleh ${escapeHtml(lastPasswordReset.actor_name ?? 'Admin')} pada ${escapeHtml(formatDateTime(lastPasswordReset.created_at))}.` : '';
  const passwordResetLinkRequestHistory = lastPasswordResetLinkRequest ? ` Permintaan tautan reset terakhir diteruskan ke mailer pada ${escapeHtml(formatDateTime(lastPasswordResetLinkRequest.created_at))}. Periksa Brevo untuk status pengiriman.` : '';
  const teamLeaderOptions = (organization.team_leader_options ?? []).filter((profile) => profile.team_id === selectedTeam?.id).map((profile) => ({ id: profile.user_id, name: profile.user.name }));
  const selectedJobLevel = selectedProfile?.level === 'leader' ? 'leader' : 'staff';
  const selectedActivity = activityOptions.find((activity) => activity.id === departmentId);
  const selectedActivityUsage = (configuration.activities ?? []).find((activity) => activity.id === departmentId) ?? selectedActivity;
  const activityCodeLocked = Boolean((selectedActivityUsage?.period_activities ?? []).length);
  const selectedSignatory = (documentSignatoriesData ?? []).find((signatory) => signatory.id === departmentId);
  const activeActivityOptions = activityOptions.filter(isMasterActivityActive);
  const activeTeamOptions = teams.filter((team) => team.is_active);
  const santriTeamField = selectedTeam
    ? `<label>Tim penempatan<input type="hidden" name="team_id" value="${escapeHtml(selectedTeam.id)}" data-fixed-team-id><select disabled data-fixed-team-selection>${adminOptions(activeTeamOptions, selectedTeam.id)}</select><small>Dipilih dari Struktur Organisasi. Departemen dan Leader Tim akan mengikuti Tim ini secara otomatis.</small><button class="text-button" type="button" data-unlock-team-selection>Ubah tim</button></label>`
    : `<label>Tim penempatan<select name="team_id" required>${adminOptions(activeTeamOptions)}</select><small>Departemen dan Leader Tim mengikuti Tim yang dipilih secara otomatis.</small></label>`;
  const configuredActivityCodes = new Set((configuredPeriod?.period_activities ?? []).map((activity) => activity.activity_code_snapshot));
  const availablePeriodActivityOptions = activeActivityOptions.filter((activity) => !configuredActivityCodes.has(activity.code));
  const definitions = {
    department: {
      title: 'Tambah departemen', description: 'Tambahkan unit utama untuk penempatan Santri Karya.', submitLabel: 'Simpan departemen',
      fields: '<label>Kode<input name="code" maxlength="30" autocomplete="off" required></label><label>Nama departemen<input name="name" maxlength="100" autocomplete="organization" required></label>',
    },
    team: {
      title: 'Tambah tim', description: 'Pilih departemen induk, lalu simpan Tim. Setelahnya, tambahkan anggota dari baris Tim agar penempatan tidak perlu diisi dua kali.', submitLabel: 'Simpan tim',
      fields: `<label>Departemen<select name="department_id" required>${adminOptions(departmentOptions.filter((department) => department.is_active), departmentId)}</select></label><label>Kode<input name="code" maxlength="30" autocomplete="off" required></label><label>Nama tim<input name="name" maxlength="100" autocomplete="organization" required></label>`,
    },
    'department-edit': selectedDepartment ? {
      title: `Kelola departemen · ${escapeHtml(selectedDepartment.name)}`, description: 'Perubahan nama dan kode berlaku untuk penempatan berikutnya. Departemen hanya dapat diarsipkan setelah seluruh tim aktifnya diarsipkan.', submitLabel: 'Simpan perubahan',
      fields: `<label>Kode<input name="code" maxlength="30" value="${escapeHtml(selectedDepartment.code)}" required></label><label>Nama departemen<input name="name" maxlength="100" value="${escapeHtml(selectedDepartment.name)}" required></label><label class="admin-modal-checkbox"><input type="checkbox" name="is_active"${selectedDepartment.is_active ? ' checked' : ''}> Departemen aktif</label>`,
    } : null,
    'team-edit': selectedTeam ? {
      title: `Kelola tim · ${escapeHtml(selectedTeam.name)}`, description: 'Pilih satu Leader Tim agar seluruh anggota mengikuti akses dan catatan LKS yang sama. Anggota tidak perlu ditempatkan ulang di sini.', submitLabel: 'Simpan perubahan',
      fields: `<label>Kode<input name="code" maxlength="30" value="${escapeHtml(selectedTeam.code)}" required></label><label>Nama tim<input name="name" maxlength="100" value="${escapeHtml(selectedTeam.name)}" required></label><label>Leader Tim<select name="leader_user_id">${adminOptions(teamLeaderOptions, selectedTeam.leader_user_id ?? '')}</select><small>Pilih Santri Karya aktif dengan level jabatan Leader dari tim ini.</small></label><label class="admin-modal-checkbox"><input type="checkbox" name="is_active"${selectedTeam.is_active ? ' checked' : ''}> Tim aktif</label>`,
    } : null,
    santri: {
      title: selectedTeam ? `Tambah Santri Baru ke Tim · ${escapeHtml(selectedTeam.name)}` : 'Tambah Santri Karya', description: selectedTeam ? 'Form ini membuat akun Santri Karya yang sama dengan menu Data Santri Karya. Penempatannya mengikuti Tim yang dipilih dari Struktur Organisasi.' : 'Pilih Tim untuk akun baru. Departemen dan Leader Tim akan mengikuti pilihan tersebut secara otomatis.', submitLabel: 'Buat akun Santri',
      fields: `<label>Nama<input name="name" maxlength="150" autocomplete="name" required></label><label>Email<input type="email" name="email" autocomplete="email" required></label><label>Password sementara<input type="password" name="temporary_password" minlength="8" maxlength="255" autocomplete="new-password" required><small>Minimal 8 karakter dengan huruf besar-kecil, angka, dan simbol.</small></label><label>Konfirmasi password sementara<input type="password" name="temporary_password_confirmation" minlength="8" maxlength="255" autocomplete="new-password" required></label><div class="admin-modal-inline-fields"><label>Gender<select name="gender" required><option value="ikhwan">Ikhwan</option><option value="akhwat">Akhwat</option></select></label><label>Jenis LKS<select name="category" required><option value="regular" selected>Reguler</option><option value="magang">Magang</option></select><small>Menentukan target aktivitas pada periode baru.</small></label></div>${santriTeamField}<label>Level jabatan<select name="level" required><option value="staff" selected>Staff</option><option value="leader">Leader</option></select><small>Untuk menetapkan Leader Tim, pilih akun Leader dari menu Kelola tim.</small></label>`,
    },
    'santri-edit': selectedProfile ? {
      title: `Kelola Santri Karya · ${escapeHtml(selectedProfile.user.name)}`, description: `Perubahan penempatan dan jenis LKS berlaku untuk periode berikutnya. Riwayat periode yang sudah berjalan tetap menggunakan snapshot sebelumnya. Leader mengikuti Tim yang dipilih.${passwordResetHistory}`, submitLabel: 'Simpan perubahan',
      fields: `<label>Nama<input name="name" maxlength="150" autocomplete="name" value="${escapeHtml(selectedProfile.user.name)}" required></label><label>Email<input type="email" name="email" autocomplete="email" value="${escapeHtml(selectedProfile.user.email)}" required></label><div class="admin-modal-inline-fields"><label>Gender<select name="gender" required><option value="ikhwan"${selectedProfile.gender === 'ikhwan' ? ' selected' : ''}>Ikhwan</option><option value="akhwat"${selectedProfile.gender === 'akhwat' ? ' selected' : ''}>Akhwat</option></select></label><label>Jenis LKS<select name="category" required><option value="regular"${selectedProfile.category !== 'magang' ? ' selected' : ''}>Reguler</option><option value="magang"${selectedProfile.category === 'magang' ? ' selected' : ''}>Magang</option></select><small>Menentukan target aktivitas pada periode berikutnya.</small></label></div><label>Tim<select name="team_id" required>${adminOptions(teams.filter((team) => team.is_active), selectedProfile.team_id)}</select><small>Leader Tim diatur dari pengaturan Tim.</small></label><label>Level jabatan<select name="level" required><option value="staff"${selectedJobLevel === 'staff' ? ' selected' : ''}>Staff</option><option value="leader"${selectedJobLevel === 'leader' ? ' selected' : ''}>Leader</option></select></label><label>Status akun<select name="status" required><option value="active"${selectedProfile.status === 'active' ? ' selected' : ''}>Aktif</option><option value="inactive"${selectedProfile.status === 'inactive' ? ' selected' : ''}>Nonaktif</option></select></label>`,
    } : null,
    'santri-password-reset': selectedProfile ? {
      title: `Atur ulang password · ${escapeHtml(selectedProfile.user.name)}`, description: 'Simpan password sementara baru melalui saluran yang aman. Santri Karya wajib menggantinya saat masuk kembali; sesi yang sedang berjalan akan berakhir.', submitLabel: 'Simpan password sementara',
      fields: '<label>Password sementara baru<input type="password" name="password" minlength="8" maxlength="255" autocomplete="new-password" required><small>Minimal 8 karakter dengan huruf besar-kecil, angka, dan simbol.</small></label><label>Konfirmasi password sementara<input type="password" name="password_confirmation" minlength="8" maxlength="255" autocomplete="new-password" required></label>',
    } : null,
    'signatory-edit': selectedSignatory ? {
      title: `Kelola identitas pejabat · ${escapeHtml(selectedSignatory.title)}`, description: 'Nama pejabat dicantumkan pada PDF dan disimpan sebagai snapshot saat periode diaktifkan. Tidak diperlukan unggahan TTD.', submitLabel: 'Simpan identitas pejabat',
      fields: `<input type="hidden" name="signatory_id" value="${escapeHtml(selectedSignatory.id)}"><label>Nama pejabat<input name="name" maxlength="150" value="${escapeHtml(selectedSignatory.name ?? '')}" required></label>`,
    } : null,
    period: {
      title: 'Tambah periode LKS', description: 'Periode dibuat sebagai draft agar aktivitas dapat disiapkan sebelum diaktifkan.', submitLabel: 'Simpan periode draft',
      fields: '<label>Nama periode<input name="name" placeholder="Oktober 2026" maxlength="100" required></label><div class="admin-modal-inline-fields"><label>Tanggal mulai<input type="date" name="start_date" required></label><label>Tanggal selesai<input type="date" name="end_date" required></label></div><div class="admin-modal-inline-fields period-threshold-fields"><label>Ambang Leader (%)<input type="number" name="final_passing_threshold" min="0" max="100" value="90" required></label><label>Ambang Staff Reguler (%)<input type="number" name="staff_passing_threshold" min="0" max="100" value="85" required></label><label>Ambang Staff Magang (%)<input type="number" name="magang_passing_threshold" min="0" max="100" value="75" required></label></div><p class="admin-form-note">Nilai akhir dibandingkan dengan ambang berdasarkan level jabatan dan jenis LKS peserta.</p>',
    },
    'period-edit': configuredPeriod ? {
      title: `Kelola periode · ${escapeHtml(configuredPeriod.name)}`, description: 'Periode draft dapat disesuaikan sebelum diaktifkan. Setelah aktif, rentang dan ambang nilai dikunci untuk menjaga konsistensi perhitungan.', submitLabel: 'Simpan perubahan',
      fields: `<label>Nama periode<input name="name" maxlength="100" value="${escapeHtml(configuredPeriod.name)}" required></label><div class="admin-modal-inline-fields"><label>Tanggal mulai<input type="date" name="start_date" value="${escapeHtml(dateInputValue(configuredPeriod.start_date))}" required></label><label>Tanggal selesai<input type="date" name="end_date" value="${escapeHtml(dateInputValue(configuredPeriod.end_date))}" required></label></div><div class="admin-modal-inline-fields period-threshold-fields"><label>Ambang Leader (%)<input type="number" name="final_passing_threshold" min="0" max="100" value="${escapeHtml(configuredPeriod.final_passing_threshold)}" required></label><label>Ambang Staff Reguler (%)<input type="number" name="staff_passing_threshold" min="0" max="100" value="${escapeHtml(configuredPeriod.staff_passing_threshold ?? 85)}" required></label><label>Ambang Staff Magang (%)<input type="number" name="magang_passing_threshold" min="0" max="100" value="${escapeHtml(configuredPeriod.magang_passing_threshold ?? 75)}" required></label></div>`,
    } : null,
    activity: {
      title: 'Tambah aktivitas LKS', description: 'Aktivitas master dapat dipakai kembali pada periode draft berikutnya.', submitLabel: 'Simpan aktivitas',
      fields: '<label>Kode<input name="code" maxlength="50" autocomplete="off" required></label><label>Nama aktivitas<input name="name" maxlength="150" required></label><p class="admin-form-note">Urutan aktivitas diatur otomatis oleh sistem. Target dan status aktif diatur saat aktivitas dimasukkan ke periode draft.</p>',
    },
    'activity-edit': selectedActivity ? {
      title: `Kelola kode & nama · ${escapeHtml(selectedActivity.name)}`, description: 'Aturan Reguler dan Magang diubah dari tombol Edit default pada daftar. Snapshot aktivitas pada periode aktif atau tertutup tetap terjaga.', submitLabel: 'Simpan perubahan',
      fields: `<label>Kode<input name="code" maxlength="50" autocomplete="off" value="${escapeHtml(selectedActivity.code)}"${activityCodeLocked ? ' readonly aria-describedby="activity-code-lock-note"' : ''} required>${activityCodeLocked ? '<small id="activity-code-lock-note">Kode dikunci karena sudah dipakai pada periode. Nama masih dapat diperbarui.</small>' : ''}</label><label>Nama aktivitas<input name="name" maxlength="150" value="${escapeHtml(selectedActivity.name)}" required></label>`,
    } : null,
    'activity-rule-edit': selectedActivity ? {
      title: '', description: '', submitLabel: 'Simpan default', fields: '',
    } : null,
    'period-activity': configuredPeriod ? {
      title: `Tambah aktivitas · ${escapeHtml(configuredPeriod.name)}`, description: 'Hanya aktivitas master yang belum ada di periode ini yang dapat ditambahkan.', submitLabel: 'Tambahkan aktivitas',
      fields: availablePeriodActivityOptions.length ? `<input type="hidden" name="period_id" value="${escapeHtml(configuredPeriod.id)}"><label>Aktivitas<select name="activity_id" required>${adminOptions(availablePeriodActivityOptions)}</select></label><div class="admin-modal-inline-fields"><label>Target Reguler maksimum<input type="number" name="target_count" min="1" required></label><label>Target Reguler minimal tuntas<input type="number" name="minimum_target_count" min="1" required></label></div><div class="admin-modal-inline-fields"><label>Target Magang maksimum<input type="number" name="magang_target_count" min="1"><small>Kosongkan untuk memakai 75% dari target Reguler.</small></label><label>Target Magang minimal tuntas<input type="number" name="magang_minimum_target_count" min="1"><small>Kosongkan untuk memakai 75% dari minimum Reguler.</small></label></div><label>Maksimal per pekan<input type="number" name="max_per_week" min="1"><small>Kosongkan bila tidak ada batas mingguan.</small></label>${weekdayPicker()}${audiencePicker()}` : '<p class="admin-form-note">Semua aktivitas master aktif sudah ada di periode ini. Ubah aturannya melalui Kelola aktivitas.</p>',
    } : null,
    'period-config': configuredPeriod ? {
      title: `Atur aktivitas · ${escapeHtml(configuredPeriod.name)}`, description: `Capaian tiap aktivitas dibatasi 100%. Nilai akhir adalah rata-rata aktivitas aktif dan dinyatakan Tuntas pada ${configuredPeriod.final_passing_threshold}%.`, submitLabel: 'Simpan pengaturan aktivitas',
      fields: `<div class="period-config-list">${configuredPeriod.period_activities.map((activity) => `<fieldset class="period-config-row" data-period-activity-id="${escapeHtml(activity.id)}"><div><strong>${escapeHtml(activity.activity_name_snapshot)}</strong><small>Rumus: min(checklist selesai ÷ target, 100%)</small></div><label>Target<input type="number" min="1" value="${activity.target_count}" data-target-count required></label><label class="admin-modal-checkbox"><input type="checkbox" data-is-active${activity.is_active ? ' checked' : ''}> Aktif</label><div class="period-weekday-control">${weekdayPicker(activity.allowed_weekdays)}</div></fieldset>`).join('') || '<p class="admin-form-note">Tambahkan aktivitas ke periode ini terlebih dahulu dari halaman Aktivitas LKS.</p>'}</div>`,
    } : null,
    participant: {
      title: `Tambah peserta · ${escapeHtml(selectedParticipantPeriod?.name ?? 'Periode aktif')}`, description: 'Peserta mulai dapat mengisi checklist sejak dimasukkan. Catatan sebelumnya tidak dibuat mundur.', submitLabel: 'Masukkan peserta',
      fields: `<input type="hidden" name="period_id" value="${escapeHtml(selectedParticipantPeriod?.id ?? '')}"><label>Santri Karya<select name="profile_id" required>${adminOptions(availableParticipants)}</select></label><p class="admin-form-note">Pilih akun yang dibuat setelah periode aktif dimulai atau yang belum tercatat sebagai peserta.</p>`,
    },
  };
  if (type === 'menstruation-dispensation' && activeParticipant && activePeriod) {
    const entries = activeParticipant.menstruation_dispensations ?? [];
    const exemptActivityCount = Number(activeParticipant.menstruation_exempt_activity_count) || 0;
    const categoryLabel = activeParticipant.category === 'magang' ? 'Magang' : 'Reguler';
    const impactNote = exemptActivityCount > 0
      ? `Catatan ini pribadi. Kategori ${categoryLabel}: target ${exemptActivityCount} aktivitas akan disesuaikan; dispensasi tidak memberi checklist atau nilai otomatis.`
      : `Catatan ini pribadi. Kategori ${categoryLabel}: belum ada aktivitas yang akan disesuaikan; hubungi Admin LKS bila konfigurasi perlu diperbarui.`;
    const entryList = entries.length
      ? `<ul class="admin-form-note">${entries.map((entry) => `<li>${escapeHtml(formatDate(entry.start_date, true))}${entry.start_date === entry.end_date ? '' : ` sampai ${escapeHtml(formatDate(entry.end_date, true))}`} <button class="text-button" type="button" data-delete-menstruation-dispensation="${escapeHtml(entry.id)}">Hapus</button></li>`).join('')}</ul>`
      : '<p class="admin-form-note">Belum ada dispensasi tercatat pada periode ini.</p>';
    definitions['menstruation-dispensation'] = {
      title: 'Dispensasi menstruasi',
      description: impactNote,
      submitLabel: 'Simpan dispensasi',
      fields: `<div class="admin-modal-inline-fields"><label>Tanggal mulai<input type="date" name="start_date" min="${escapeHtml(dateInputValue(activeParticipant.participation_start_date))}" max="${escapeHtml(dateInputValue(activePeriod.end_date < todayIso() ? activePeriod.end_date : todayIso()))}" required></label><label>Tanggal selesai<input type="date" name="end_date" min="${escapeHtml(dateInputValue(activeParticipant.participation_start_date))}" max="${escapeHtml(dateInputValue(activePeriod.end_date < todayIso() ? activePeriod.end_date : todayIso()))}" required></label></div>${entryList}`,
    };
  }
  if (type === 'period-activity') {
    definitions['period-activity'].description = 'Tentukan target maksimum, batas tuntas, jadwal, dan sasaran aktivitas untuk periode draft ini.';
  }
  if (type === 'period-config' && configuredPeriod) {
    definitions['period-config'].fields = periodActivityConfigurationFields(configuredPeriod);
    definitions['period-config'].description = `Nilai aktivitas dibatasi 100%. Nilai akhir adalah rata-rata aktivitas yang berlaku untuk peserta; ambang Leader ${configuredPeriod.final_passing_threshold}%, Staff Reguler ${configuredPeriod.staff_passing_threshold ?? 85}%, dan Staff Magang ${configuredPeriod.magang_passing_threshold ?? 75}%.`;
  }
  if (type === 'santri') {
    definitions.santri.description = 'Tanggal mulai kerja menentukan Jenis LKS otomatis: tiga bulan pertama Magang, lalu Reguler. Departemen dan Leader Tim mengikuti pilihan Tim.';
    definitions.santri.fields = `<label>Nama<input name="name" maxlength="150" autocomplete="name" required></label><label>Email<input type="email" name="email" autocomplete="email" required></label><label>Password sementara<input type="password" name="temporary_password" minlength="8" maxlength="255" autocomplete="new-password" required><small>Minimal 8 karakter dengan huruf besar-kecil, angka, dan simbol.</small></label><label>Konfirmasi password sementara<input type="password" name="temporary_password_confirmation" minlength="8" maxlength="255" autocomplete="new-password" required></label><div class="admin-modal-inline-fields"><label>Gender<select name="gender" required><option value="ikhwan">Ikhwan</option><option value="akhwat">Akhwat</option></select></label><label>Tanggal mulai kerja<input type="date" name="employment_started_on" max="${todayIso()}" required><small>Tiga bulan pertama memakai aturan Magang.</small></label></div>${santriTeamField}<label>Level jabatan<select name="level" required><option value="staff" selected>Staff</option><option value="leader">Leader</option></select><small>Magang hanya dapat menjadi Staff. Untuk menetapkan Leader Tim, gunakan menu Kelola tim.</small></label>`;
  }
  if (type === 'santri-edit' && selectedProfile) {
    definitions['santri-edit'].description = `Tanggal mulai kerja menentukan Jenis LKS otomatis untuk snapshot periode berikutnya. Riwayat periode berjalan dan tertutup tetap utuh.${passwordResetHistory}${passwordResetLinkRequestHistory}`;
    definitions['santri-edit'].fields = `<label>Nama<input name="name" maxlength="150" autocomplete="name" value="${escapeHtml(selectedProfile.user.name)}" required></label><label>Email<input type="email" name="email" autocomplete="email" value="${escapeHtml(selectedProfile.user.email)}" required></label><div class="admin-modal-inline-fields"><label>Gender<select name="gender" required><option value="ikhwan"${selectedProfile.gender === 'ikhwan' ? ' selected' : ''}>Ikhwan</option><option value="akhwat"${selectedProfile.gender === 'akhwat' ? ' selected' : ''}>Akhwat</option></select></label><label>Tanggal mulai kerja<input type="date" name="employment_started_on" max="${todayIso()}" value="${escapeHtml(dateInputValue(selectedProfile.employment_started_on))}"><small>${selectedProfile.current_lks_category === 'magang' ? 'Saat ini Magang.' : 'Saat ini Reguler.'} Kosongkan hanya untuk mempertahankan data lama tanpa tanggal.</small></label></div><label>Tim<select name="team_id" required>${adminOptions(teams.filter((team) => team.is_active), selectedProfile.team_id)}</select><small>Leader Tim diatur dari pengaturan Tim.</small></label><label>Level jabatan<select name="level" required><option value="staff"${selectedJobLevel === 'staff' ? ' selected' : ''}>Staff</option><option value="leader"${selectedJobLevel === 'leader' ? ' selected' : ''}>Leader</option></select></label><label>Status akun<select name="status" required><option value="active"${selectedProfile.status === 'active' ? ' selected' : ''}>Aktif</option><option value="inactive"${selectedProfile.status === 'inactive' ? ' selected' : ''}>Nonaktif</option></select></label>`;
  }
  if (type === 'activity') {
    definitions.activity.fields = `<label>Kode<input name="code" maxlength="50" autocomplete="off" required></label><label>Nama aktivitas<input name="name" maxlength="150" required></label>${masterActivityRuleFields()}`;
    definitions.activity.description = 'Atur rumus default untuk periode baru. Periode yang sudah aktif tetap memakai snapshot aturannya.';
  }
  if (type === 'activity-edit' && selectedActivity) {
    definitions['activity-edit'].fields = `<label>Kode<input name="code" maxlength="50" autocomplete="off" value="${escapeHtml(selectedActivity.code)}"${activityCodeLocked ? ' readonly aria-describedby="activity-code-lock-note"' : ''} required>${activityCodeLocked ? '<small id="activity-code-lock-note">Kode dikunci karena sudah dipakai pada periode. Nama masih dapat diperbarui.</small>' : ''}</label><label>Nama aktivitas<input name="name" maxlength="150" value="${escapeHtml(selectedActivity.name)}" required></label>`;
    definitions['activity-edit'].description = 'Aturan Reguler dan Magang diubah dari tombol Edit default pada daftar. Snapshot aktivitas pada periode aktif atau tertutup tetap terjaga.';
  }
  if (type === 'activity-rule-edit' && selectedActivity) {
    const scope = activityRuleScope === 'magang' ? 'magang' : 'regular';
    const label = scope === 'magang' ? 'Magang' : 'Reguler';
    definitions['activity-rule-edit'].title = `Edit default ${label}`;
    definitions['activity-rule-edit'].description = `Aktivitas: ${escapeHtml(selectedActivity.name)}. Perubahan hanya untuk default ${label} pada periode baru. Snapshot periode aktif atau tertutup tetap terjaga.`;
    definitions['activity-rule-edit'].fields = `<p class="admin-form-note">Kode aktivitas: ${escapeHtml(selectedActivity.code)}. Untuk mengubah kode atau nama, gunakan Kelola kode &amp; nama.</p>${masterActivityRuleFields(selectedActivity, scope)}`;
  }
  definitions.holiday = {
    title: 'Tambah hari libur', description: 'Hari libur hanya berlaku untuk periode yang diaktifkan setelah kalender ini disiapkan.', submitLabel: 'Simpan hari libur',
    fields: '<label>Tanggal<input type="date" name="holiday_date" required></label><label>Nama hari libur<input name="name" maxlength="150" placeholder="Contoh: Hari Kemerdekaan" required></label><label>Jenis<select name="type" required><option value="public_holiday">Tanggal merah</option><option value="collective_leave">Cuti bersama</option></select></label>',
  };
  definitions['holiday-import'] = {
    title: 'Impor kalender kerja', description: 'Masukkan satu hari libur per baris. Data dengan tanggal sama akan diperbarui, bukan digandakan.', submitLabel: 'Impor kalender',
    fields: '<label>Daftar hari libur<textarea name="entries" rows="8" required placeholder="2026-01-01, Tahun Baru, tanggal merah&#10;2026-03-20, Cuti bersama Idulfitri, cuti bersama"></textarea><small>Format: YYYY-MM-DD, Nama hari libur, tanggal merah atau cuti bersama. Koma di akhir baris boleh diabaikan.</small></label>',
  };
  definitions['period-holiday'] = configuredPeriod ? {
    title: `Tambah hari libur · ${escapeHtml(configuredPeriod.name)}`, description: 'Tanggal hanya dapat berada dalam rentang periode ini. Checklist pada tanggal tersebut opsional dan tidak memengaruhi nilai.', submitLabel: 'Simpan hari libur',
    fields: `<label>Tanggal<input type="date" name="holiday_date" min="${escapeHtml(dateInputValue(configuredPeriod.start_date))}" max="${escapeHtml(dateInputValue(configuredPeriod.end_date))}" required></label><label>Nama hari libur<input name="name" maxlength="150" placeholder="Contoh: Hari Kemerdekaan" required></label><label>Jenis<select name="type" required><option value="public_holiday">Tanggal merah</option><option value="collective_leave">Cuti bersama</option></select></label>`,
  } : null;
  definitions['period-holiday-import'] = configuredPeriod ? {
    title: `Impor hari libur · ${escapeHtml(configuredPeriod.name)}`, description: `Masukkan tanggal antara ${escapeHtml(formatDate(configuredPeriod.start_date, true))} dan ${escapeHtml(formatDate(configuredPeriod.end_date, true))}. Tanggal yang sama diperbarui, bukan digandakan.`, submitLabel: 'Impor daftar',
    fields: '<label>Daftar hari libur<textarea name="entries" rows="8" required placeholder="2026-10-01, Hari libur nasional, tanggal merah&#10;2026-10-02, Cuti bersama, cuti bersama"></textarea><small>Format: YYYY-MM-DD, Nama hari libur, tanggal merah atau cuti bersama. Koma di akhir baris boleh diabaikan.</small></label>',
  } : null;
  const definition = definitions[type];
  if (!definition) return false;
  const disableSubmit = (type === 'period-config' && configuredPeriod.period_activities.length === 0) || (type === 'period-activity' && availablePeriodActivityOptions.length === 0) || (type === 'participant' && (!selectedParticipantPeriod || availableParticipants.length === 0));
  adminFormDialogContent.innerHTML = `<form class="admin-modal-form" data-admin-form="${type}"${['period-config', 'period-edit', 'period-holiday', 'period-holiday-import'].includes(type) ? ` data-period-id="${escapeHtml(departmentId)}"` : ''}${type === 'participant' ? ` data-period-name="${escapeHtml(selectedParticipantPeriod?.name ?? '')}"` : ''}${type === 'department-edit' || type === 'team-edit' ? ` data-organization-id="${escapeHtml(departmentId)}"` : ''}${['santri-edit', 'santri-password-reset'].includes(type) ? ` data-santri-id="${escapeHtml(departmentId)}"` : ''}${type === 'santri-password-reset' ? ` data-santri-name="${escapeHtml(selectedProfile?.user?.name ?? 'Santri Karya ini')}"` : ''}${['activity-edit', 'activity-rule-edit'].includes(type) ? ` data-activity-id="${escapeHtml(departmentId)}"` : ''}${type === 'activity-rule-edit' ? ` data-activity-rule-scope="${escapeHtml(activityRuleScope === 'magang' ? 'magang' : 'regular')}"` : ''}><div class="admin-modal-heading"><div><h2 id="admin-form-dialog-title">${definition.title}</h2><p>${definition.description}</p></div><button class="text-button" type="button" data-close-admin-modal>Tutup</button></div><div class="admin-modal-fields">${definition.fields}</div><div class="admin-modal-actions"><button class="text-button" type="button" data-close-admin-modal>Batal</button><button class="primary-button" type="submit"${disableSubmit ? ' disabled' : ''}>${definition.submitLabel}</button></div></form>`;
  if (type === 'santri' || type === 'santri-edit') syncMagangJobLevel(adminFormDialog.querySelector('[data-admin-form]'));
  adminFormDialog.classList.toggle('is-period-config', type === 'period-config');
  adminFormDialog.classList.toggle('is-activity-rules', ['activity', 'activity-edit', 'activity-rule-edit'].includes(type));
  adminFormDialog.classList.toggle('is-activity-rule-focus', type === 'activity-rule-edit');
  adminFormDialog.classList.remove('is-checklist-correction');
  adminFormDialog.dataset.returnView = returnView;
  adminFormDialog.showModal();
  markAdminFormPristine();
  adminFormDialog.querySelector('input, select')?.focus();
  return true;
}

function openActivePeriodRule(activityId, category) {
  const period = (configurationData?.period_options ?? configurationData?.periods ?? []).find((item) => item.id === selectedPeriodId);
  const activity = period?.period_activities?.find((item) => item.id === activityId);
  if (!activity || period.status !== 'active') return;
  const magang = category === 'magang';
  const prefix = magang ? 'magang_' : '';
  const target = activity[`${prefix}target_count`] ?? activity.target_count;
  const minimum = activity[`${prefix}minimum_target_count`] ?? activity.minimum_target_count ?? target;
  const audience = magang
    ? magangAudiencePicker(activity.magang_applicable_genders_list ?? activity.magang_applicable_genders, 'applicable_genders')
    : audiencePicker(activity.applicable_genders_list ?? activity.applicable_genders, activity.applicable_levels_list ?? activity.applicable_levels);
  adminFormDialogContent.innerHTML = `<form class="admin-modal-form" data-admin-form="active-period-rule" data-period-id="${escapeHtml(period.id)}" data-activity-id="${escapeHtml(activity.id)}" data-rule-category="${escapeHtml(category)}"><div class="admin-modal-heading"><div><h2 id="admin-form-dialog-title">Edit aturan ${magang ? 'Magang' : 'Reguler'}</h2><p>${escapeHtml(activity.activity_name_snapshot)} · ${escapeHtml(period.name)}. Perubahan berlaku untuk periode ini.</p></div><button class="text-button" type="button" data-close-admin-modal>Tutup</button></div><div class="admin-modal-fields"><div class="admin-modal-inline-fields"><label>Target maksimum<input type="number" name="target_count" min="1" value="${escapeHtml(target)}" required></label><label>Target minimal tuntas<input type="number" name="minimum_target_count" min="1" value="${escapeHtml(minimum)}" required></label></div><label>Maksimal per pekan<input type="number" name="max_per_week" min="1" value="${escapeHtml(activity[`${prefix}max_per_week`] ?? '')}"><small>Kosongkan bila tidak ada batas mingguan.</small></label>${weekdayPicker(activity[`${prefix}allowed_weekdays`])}${audience}<label class="admin-modal-checkbox"><input type="checkbox" name="is_active"${activity[magang ? 'magang_is_active' : 'is_active'] ? ' checked' : ''}> Aktivitas berlaku</label><label class="admin-modal-checkbox"><input type="checkbox" name="menstruation_exempt"${activity[`${prefix}menstruation_exempt`] ? ' checked' : ''}> Berlaku dispensasi menstruasi untuk Akhwat</label><label>Alasan perubahan<textarea name="reason" maxlength="1000" required></textarea></label></div><div class="admin-modal-actions"><button class="text-button" type="button" data-close-admin-modal>Batal</button><button class="primary-button" type="submit">Simpan perubahan</button></div></form>`;
  adminFormDialog.classList.remove('is-period-config', 'is-activity-rules', 'is-activity-rule-focus', 'is-checklist-correction');
  adminFormDialogContent.querySelector('[data-admin-form]').dataset.ruleVersion = activity[magang ? 'magang_rule_version' : 'regular_rule_version'];
  if (magang && activity.magang_minimum_target_count == null) {
    adminFormDialogContent.querySelector('[name="minimum_target_count"]')?.insertAdjacentHTML('afterend', `<small>Minimum Magang belum diatur; nilai ini memakai aturan Reguler.${Number(minimum) > Number(target) ? ' Sesuaikan agar tidak melebihi target maksimum sebelum menyimpan.' : ''}</small>`);
  }
  adminFormDialog.dataset.returnView = 'period-detail';
  adminFormDialog.showModal();
  markAdminFormPristine();
  adminFormDialog.querySelector('input')?.focus();
}

document.addEventListener('click', async (event) => {
  const retryHistory = event.target.closest('[data-rule-history-retry]');
  const historyButton = retryHistory ? retryHistory.closest('.period-activity-row')?.querySelector('[data-rule-history]') : event.target.closest('[data-rule-history]');
  if (historyButton) {
    const result = historyButton.closest('li')?.querySelector('[data-rule-history-result]');
    if (!result) return;
    if (!retryHistory && historyButton.getAttribute('aria-expanded') === 'true') {
      result.innerHTML = '';
      historyButton.setAttribute('aria-expanded', 'false');
      return;
    }
    historyButton.setAttribute('aria-expanded', 'true');
    result.textContent = 'Memuat riwayat perubahan…';
    setButtonBusy(historyButton, true, 'Memuat…');
    try {
      const response = await fetch(`${apiBase}/admin/periods/${encodeURIComponent(historyButton.dataset.periodId)}/activities/${encodeURIComponent(historyButton.dataset.ruleHistory)}/rule-history`, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(await apiError(response));
      const entries = (await response.json()).data;
      const labels = { target_count: 'Target maksimum', minimum_target_count: 'Target minimal', max_per_week: 'Maksimal per pekan', allowed_weekdays: 'Jadwal', applicable_genders: 'Jenis kelamin', applicable_levels: 'Level', menstruation_exempt: 'Dispensasi menstruasi', is_active: 'Aktivitas berlaku' };
      const value = (item) => item === null || item === undefined ? 'Tidak diatur' : typeof item === 'boolean' ? (item ? 'Ya' : 'Tidak') : String(item).replace(/[{}]/g, '');
      result.innerHTML = entries.length ? `<p class="admin-form-note">Maksimal 20 perubahan terbaru.</p>${entries.map((entry) => {
        const keys = Object.keys(entry.after ?? {});
        const category = keys.some((key) => key.startsWith('magang_')) ? 'Magang' : 'Reguler';
        const changes = keys.filter((key) => JSON.stringify(entry.before?.[key]) !== JSON.stringify(entry.after[key])).map((key) => `<li>${escapeHtml(labels[key.replace(/^magang_/, '')] ?? key)}: ${escapeHtml(value(entry.before?.[key]))} → ${escapeHtml(value(entry.after[key]))}</li>`).join('');
        const time = entry.created_at ? new Date(entry.created_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : 'Waktu tidak tersedia';
        return `<section><strong>${escapeHtml(category)} · ${escapeHtml(entry.actor)} · ${escapeHtml(time)}</strong><p>Alasan: ${escapeHtml(entry.reason ?? '—')}</p><ul>${changes || '<li>Tidak ada perubahan nilai.</li>'}</ul></section>`;
      }).join('')}` : '<p class="admin-form-note">Belum ada koreksi aturan yang tercatat.</p>';
    } catch (error) {
      result.innerHTML = `<p>${escapeHtml(error.message || 'Riwayat belum dapat dimuat.')}</p><button class="text-button organization-row-action" type="button" data-rule-history-retry>Coba lagi</button>`;
    } finally { setButtonBusy(historyButton, false); }
    return;
  }
  const periodRule = event.target.closest('[data-edit-period-rule]');
  if (periodRule) {
    openActivePeriodRule(periodRule.dataset.editPeriodRule, periodRule.dataset.ruleCategory);
    return;
  }
  const activitySelection = event.target.closest('[data-period-config-select]');
  if (activitySelection) {
    const manager = activitySelection.closest('.period-config-manager');
    const selectedId = activitySelection.dataset.periodConfigSelect;
    manager?.querySelectorAll('[data-period-config-select]').forEach((button) => {
      const selected = button.dataset.periodConfigSelect === selectedId;
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    manager?.querySelectorAll('[data-period-activity-id]').forEach((row) => {
      const selected = row.dataset.periodActivityId === selectedId;
      row.hidden = !selected;
      row.disabled = !selected;
    });
    manager?.classList.add('is-editing');
    manager?.querySelector(`[data-period-activity-id="${CSS.escape(selectedId)}"] input, [data-period-activity-id="${CSS.escape(selectedId)}"] select`)?.focus();
    return;
  }
  const activityBack = event.target.closest('[data-period-config-back]');
  if (activityBack) {
    activityBack.closest('.period-config-manager')?.classList.remove('is-editing');
    return;
  }
  const unlockTeamSelection = event.target.closest('[data-unlock-team-selection]');
  if (unlockTeamSelection) {
    const form = unlockTeamSelection.closest('form');
    const selection = form?.querySelector('[data-fixed-team-selection]');
    form?.querySelector('[data-fixed-team-id]')?.remove();
    if (selection) {
      selection.disabled = false;
      selection.name = 'team_id';
      selection.required = true;
      selection.focus();
    }
    unlockTeamSelection.remove();
    return;
  }
  const trigger = event.target.closest('[data-open-admin-modal]');
  if (trigger) {
    openAdminFormModal(
      trigger.dataset.openAdminModal,
      trigger.dataset.departmentId ?? trigger.dataset.periodId ?? trigger.dataset.organizationId ?? trigger.dataset.santriId ?? trigger.dataset.activityId ?? trigger.dataset.signatoryId ?? trigger.dataset.teamId,
      trigger.closest('[data-view-panel]')?.dataset.viewPanel,
      trigger.dataset.activityRuleScope,
    );
    return;
  }
  if (event.target.closest('[data-close-admin-modal]')) await requestAdminFormClose();
});
document.addEventListener('input', (event) => {
  if (event.target.matches('[data-master-target]')) {
    const minimum = event.target.closest('.activity-rule-card')?.querySelector('[data-master-minimum]');
    if (minimum) minimum.max = event.target.value;
    return;
  }
  if (!event.target.matches('[data-target-count], [data-magang-target-count]')) return;
  const minimum = event.target.closest('[data-period-activity-id]')?.querySelector(event.target.matches('[data-magang-target-count]') ? '[data-magang-minimum-target-count]' : '[data-minimum-target-count]');
  if (minimum) minimum.max = event.target.value;
});
document.addEventListener('click', (event) => {
  const correction = event.target.closest('[data-open-checklist-correction]');
  if (correction) openChecklistCorrection(correction.dataset.openChecklistCorrection);
});
document.addEventListener('change', async (event) => {
  if (event.target.matches('[data-review-participant-date]')) {
    const field = event.target;
    if (field.value && field.checkValidity()) await reviewParticipantRecord(field.dataset.periodId, field.dataset.participantId, field.value);
    return;
  }
  if (!event.target.matches('input[data-correction-date]')) return;
  const dateField = event.target;
  const previousDate = dateField.dataset.loadedDate ?? dateField.value;
  if (dateField.value === previousDate) return;
  if (hasUnsavedChecklistCorrectionChanges(dateField)) {
    const confirmed = await confirmAction({
      title: 'Ganti tanggal?',
      message: 'Koreksi dan alasan yang belum disimpan akan hilang.',
      confirmLabel: 'Buang perubahan',
      tone: 'danger',
    });
    if (!confirmed) {
      dateField.value = previousDate;
      return;
    }
  }
  loadChecklistCorrectionContext(dateField.value);
});
document.addEventListener('change', (event) => {
  if (!event.target.matches('[data-calendar-year]')) return;
  const year = Number(event.target.value);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return;
  adminListState.calendar.year = year;
  configurationData = null;
  loadAdminView('calendar', { dataOnly: true });
});
document.addEventListener('click', async (event) => {
  const page = event.target.closest('[data-admin-page]');
  if (page) {
    const list = page.dataset.adminPage;
    const nextPage = Number(page.dataset.page);
    if (!page.disabled && adminListState[list] && nextPage > 0) {
      adminListState[list].page = nextPage;
      return loadAdminView(list === 'participants' ? 'period-detail' : list, { dataOnly: true });
    }
  }
  const periodDetail = event.target.closest('[data-open-period-detail]');
  if (periodDetail) {
    selectedPeriodId = periodDetail.dataset.openPeriodDetail;
    adminListState.participants = { page: 1, search: '', departmentId: '', teamId: '', checklistStatus: '', category: '' };
    activePeriodParticipants = null;
    openView('period-detail');
    return;
  }
  const participantExclusion = event.target.closest('[data-exclude-period-participant]');
  if (participantExclusion) {
    const reason = window.prompt(`Alasan mengecualikan ${participantExclusion.dataset.participantName} dari perhitungan periode ini (akun harus nonaktif):`);
    if (reason === null) return;
    if (!reason.trim()) return showToast('Alasan pengecualian wajib diisi.', 'error');
    const confirmed = await confirmAction({ title: 'Kecualikan dari perhitungan?', message: 'Peserta tidak akan dihitung pada laporan periode ini. Akun dan seluruh catatan tetap tersimpan.', confirmLabel: 'Kecualikan peserta', tone: 'danger' });
    if (!confirmed) return;
    setButtonBusy(participantExclusion, true, 'Menyimpan…');
    try {
      const response = await fetch(`${apiBase}/periods/${participantExclusion.dataset.periodId}/participants/${participantExclusion.dataset.excludePeriodParticipant}/exclude`, { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) }, body: JSON.stringify({ reason: reason.trim() }) });
      if (!response.ok) throw new Error(await apiError(response));
      showToast('Peserta dikecualikan dari perhitungan periode.');
      activePeriodParticipants = null;
      if (recapData?.period?.id === participantExclusion.dataset.periodId) void loadRecap(recapData.period.id, { showProgress: false });
      return loadAdminView('period-detail', { dataOnly: true });
    } catch (error) { showToast(error.message || 'Peserta belum dapat dikecualikan.', 'error'); } finally { setButtonBusy(participantExclusion, false); }
  }
  const participantReview = event.target.closest('[data-review-period-participant]');
  if (participantReview) return reviewParticipantRecord(participantReview.dataset.periodId, participantReview.dataset.reviewPeriodParticipant);
  const participantRestore = event.target.closest('[data-restore-period-participant]');
  if (participantRestore) {
    const reason = window.prompt(`Alasan menyertakan kembali ${participantRestore.dataset.participantName} dalam perhitungan:`);
    if (reason === null) return;
    if (!reason.trim()) return showToast('Alasan wajib diisi.', 'error');
    const confirmed = await confirmAction({ title: 'Sertakan kembali?', message: 'Nilai peserta akan kembali memengaruhi laporan periode ini. Akun tetap mengikuti statusnya saat ini.', confirmLabel: 'Sertakan kembali' });
    if (!confirmed) return;
    setButtonBusy(participantRestore, true, 'Menyimpan…');
    try {
      const response = await fetch(`${apiBase}/periods/${encodeURIComponent(participantRestore.dataset.periodId)}/participants/${encodeURIComponent(participantRestore.dataset.restorePeriodParticipant)}/restore`, { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) }, body: JSON.stringify({ reason: reason.trim() }) });
      if (!response.ok) throw new Error(await apiError(response));
      showToast('Peserta disertakan kembali dalam perhitungan.');
      activePeriodParticipants = null;
      if (recapData?.period?.id === participantRestore.dataset.periodId) void loadRecap(recapData.period.id, { showProgress: false });
      return loadAdminView('period-detail', { dataOnly: true });
    } catch (error) { showToast(error.message || 'Peserta belum dapat disertakan kembali.', 'error'); } finally { setButtonBusy(participantRestore, false); }
  }
  const participantRemoval = event.target.closest('[data-remove-period-participant]');
  if (participantRemoval) {
    const confirmed = await confirmAction({ title: 'Keluarkan peserta dari periode?', message: `${participantRemoval.dataset.participantName} tidak lagi dapat mengisi checklist periode ini. Riwayat checklist yang sudah tercatat tidak dapat dikeluarkan.`, confirmLabel: 'Keluarkan peserta', tone: 'danger' });
    if (!confirmed) return;
    setButtonBusy(participantRemoval, true, 'Mengeluarkan…');
    try {
      const response = await fetch(`${apiBase}/periods/${participantRemoval.dataset.periodId}/participants/${participantRemoval.dataset.removePeriodParticipant}`, { method: 'DELETE', credentials: 'same-origin', headers: { Accept: 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) } });
      if (!response.ok) throw new Error(await apiError(response));
      showToast('Peserta dikeluarkan dari periode');
      activePeriodParticipants = null;
      return loadAdminView('period-detail', { dataOnly: true });
    } catch (error) { showToast(error.message || 'Peserta belum dapat dikeluarkan.', 'error'); } finally { setButtonBusy(participantRemoval, false); }
  }
  const refresh = event.target.closest('[data-admin-refresh]');
  if (refresh) {
    setButtonBusy(refresh, true, 'Memuat…');
    return loadAdminView(refresh.closest('[data-view-panel]').dataset.viewPanel, { dataOnly: true });
  }
  const periodActivitySync = event.target.closest('[data-sync-period-activities]');
  if (periodActivitySync) {
    const count = Number(periodActivitySync.dataset.missingActivityCount);
    const confirmed = await confirmAction({ title: `Tambahkan ${count} aktivitas master?`, message: 'Aktivitas yang belum ada akan disalin dengan aturan default saat ini. Konfigurasi aktivitas periode yang sudah ada tidak berubah.', confirmLabel: 'Tambahkan aktivitas' });
    if (!confirmed) return;
    setButtonBusy(periodActivitySync, true, 'Menambahkan…');
    try {
      const response = await fetch(`${apiBase}/admin/periods/${periodActivitySync.dataset.syncPeriodActivities}/activities/sync`, { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) } });
      if (!response.ok) throw new Error(await apiError(response));
      const { data } = await response.json();
      configurationData = null;
      await loadAdminView('period-detail', { dataOnly: true });
      showToast(data.added_count ? `${data.added_count} aktivitas ditambahkan ke periode` : 'Semua aktivitas master aktif sudah ada di periode ini');
    } catch (error) { showToast(error.message || 'Aktivitas belum dapat ditambahkan.', 'error'); } finally { setButtonBusy(periodActivitySync, false); }
    return;
  }
  const importReferenceCalendar = event.target.closest('[data-import-period-calendar]');
  if (importReferenceCalendar) {
    const confirmed = await confirmAction({ title: 'Salin ulang kalender kerja?', message: 'Hari libur Kalender Kerja dalam rentang periode akan disalin. Data dengan tanggal yang sama akan diperbarui dari referensi.', confirmLabel: 'Salin kalender' });
    if (!confirmed) return;
    setButtonBusy(importReferenceCalendar, true, 'Menyalin…');
    try {
      const response = await fetch(`${apiBase}/admin/periods/${importReferenceCalendar.dataset.importPeriodCalendar}/holidays/import-reference`, { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) } });
      if (!response.ok) throw new Error(await apiError(response));
      const { data } = await response.json();
      showToast(data.count ? `${data.count} hari libur disalin ke periode` : 'Tidak ada hari libur referensi dalam rentang periode ini');
      configurationData = null;
      return loadAdminView('period-detail', { dataOnly: true });
    } catch (error) { showToast(error.message || 'Kalender referensi belum dapat disalin.', 'error'); } finally { setButtonBusy(importReferenceCalendar, false); }
  }
  const periodHolidayDeletion = event.target.closest('[data-delete-period-holiday]');
  if (periodHolidayDeletion) {
    const confirmed = await confirmAction({ title: 'Hapus hari libur periode?', message: `${periodHolidayDeletion.dataset.holidayName} tidak lagi menjadi tanggal opsional pada periode ini.`, confirmLabel: 'Hapus hari libur', tone: 'danger' });
    if (!confirmed) return;
    setButtonBusy(periodHolidayDeletion, true, 'Menghapus…');
    try {
      const response = await fetch(`${apiBase}/admin/periods/${periodHolidayDeletion.dataset.periodId}/holidays/${periodHolidayDeletion.dataset.deletePeriodHoliday}`, { method: 'DELETE', credentials: 'same-origin', headers: { Accept: 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) } });
      if (!response.ok) throw new Error(await apiError(response));
      showToast('Hari libur periode berhasil dihapus');
      configurationData = null;
      return loadAdminView('period-detail', { dataOnly: true });
    } catch (error) { showToast(error.message || 'Hari libur periode belum dapat dihapus.', 'error'); } finally { setButtonBusy(periodHolidayDeletion, false); }
  }
  const holidayDeletion = event.target.closest('[data-delete-holiday]');
  if (holidayDeletion) {
    const confirmed = await confirmAction({ title: 'Hapus hari libur?', message: `${holidayDeletion.dataset.holidayName} akan dihapus dari kalender. Periode yang sudah aktif tetap menggunakan snapshot kalendernya.`, confirmLabel: 'Hapus hari libur', tone: 'danger' });
    if (!confirmed) return;
    setButtonBusy(holidayDeletion, true, 'Menghapus…');
    try {
      const response = await fetch(`${apiBase}/admin/calendar-holidays/${holidayDeletion.dataset.deleteHoliday}`, { method: 'DELETE', credentials: 'same-origin', headers: { Accept: 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) } });
      if (!response.ok) throw new Error(await apiError(response));
      showToast('Hari libur berhasil dihapus');
      configurationData = null;
      return loadAdminView('calendar', { dataOnly: true });
    } catch (error) { showToast(error.message || 'Hari libur belum dapat dihapus.', 'error'); } finally { setButtonBusy(holidayDeletion, false); }
  }
  const deletion = event.target.closest('[data-delete-resource]');
  if (deletion) {
    const resource = deletion.dataset.deleteResource;
    if (resource === 'santri') {
      setButtonBusy(deletion, true, 'Memeriksa…');
      try {
        const previewResponse = await fetch(`${apiBase}/admin/santri/${encodeURIComponent(deletion.dataset.resourceId)}/deletion-preview`, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
        if (!previewResponse.ok) throw new Error(await apiError(previewResponse));
        const impact = (await previewResponse.json()).data;
        if (impact.leads_team) return showToast('Pilih Leader Tim pengganti sebelum menghapus akun ini.', 'error');
        const confirmed = await confirmAction({ title: 'Hapus akun permanen?', message: `${deletion.dataset.resourceName}: ${impact.period_count} periode, ${impact.checklist_count} checklist, ${impact.dispensation_count} dispensasi, dan ${impact.verification_count} verifikasi akan dihapus. Laporan periode aktif dan terdahulu akan berubah. Data peserta lain tetap tersimpan.`, confirmLabel: 'Lanjutkan', tone: 'danger' });
        if (!confirmed) return;
        const reasonChoice = window.prompt('Pilih alasan penghapusan: 1. Keluar perusahaan, 2. Kesalahan data, 3. Lainnya. Masukkan angka 1, 2, atau 3:');
        if (reasonChoice === null) return;
        const reason = { '1': 'Keluar perusahaan', '2': 'Kesalahan data', '3': 'Lainnya' }[reasonChoice.trim()];
        if (!reason) return showToast('Pilih alasan dengan angka 1, 2, atau 3.', 'error');
        const confirmation = window.prompt('Ketik email akun yang akan dihapus untuk mengonfirmasi:');
        if (confirmation === null) return;
        const response = await fetch(`${apiBase}/admin/santri/${encodeURIComponent(deletion.dataset.resourceId)}`, { method: 'DELETE', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) }, body: JSON.stringify({ confirmation: confirmation.trim(), reason: reason.trim() }) });
        if (!response.ok) throw new Error(await apiError(response));
        showToast('Akun dan data terkait berhasil dihapus.');
        organizationData = null;
        recapData = null;
        return loadAdminView('people', { dataOnly: true });
      } catch (error) { showToast(error.message || 'Akun belum dapat dihapus.', 'error'); } finally { setButtonBusy(deletion, false); }
    }
    const labels = { department: 'departemen', team: 'tim', santri: 'akun Santri Karya', activity: 'aktivitas', period: 'periode draft' };
    const viewByResource = { department: 'organization', team: 'organization', santri: 'people', activity: 'activities', period: 'periods' };
    const endpoints = { department: 'departments', team: 'teams', santri: 'santri', activity: 'activities', period: 'periods' };
    const label = labels[resource];
    const draftPeriodCount = Number(deletion.dataset.draftPeriodCount || 0);
    const message = resource === 'activity' && draftPeriodCount
      ? `${deletion.dataset.resourceName} akan dihapus dari master dan ${draftPeriodCount} periode draft. Periode aktif dan riwayat tidak dapat diubah.`
      : `${deletion.dataset.resourceName} akan dihapus permanen. Tindakan ini hanya berhasil bila data belum memiliki riwayat pemakaian.`;
    const confirmed = await confirmAction({ title: `Hapus ${label}?`, message, confirmLabel: `Hapus ${label}`, tone: 'danger' });
    if (!confirmed) return;
    setButtonBusy(deletion, true, 'Menghapus…');
    try {
      const response = await fetch(`${apiBase}/admin/${endpoints[resource]}/${deletion.dataset.resourceId}`, { method: 'DELETE', credentials: 'same-origin', headers: { Accept: 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) } });
      if (!response.ok) throw new Error(await apiError(response));
      showToast(`${label.charAt(0).toUpperCase()}${label.slice(1)} berhasil dihapus`);
      organizationData = null;
      configurationData = null;
      return loadAdminView(viewByResource[resource], { dataOnly: true });
    } catch (error) { showToast(error.message || 'Data belum dapat dihapus.', 'error'); } finally { setButtonBusy(deletion, false); }
  }
  const archive = event.target.closest('[data-archive-organization]');
  if (archive) {
    const type = archive.dataset.archiveOrganization;
    const unitName = archive.dataset.organizationName;
    const confirmed = await confirmAction({ title: `Arsipkan ${type === 'department' ? 'departemen' : 'tim'}?`, message: `${unitName} tidak akan tersedia untuk penempatan baru. Data historis tetap tersimpan.`, confirmLabel: 'Arsipkan', tone: 'danger' });
    if (!confirmed) return;
    setButtonBusy(archive, true, 'Mengarsipkan…');
    try {
      const response = await fetch(`${apiBase}/admin/${type === 'department' ? 'departments' : 'teams'}/${archive.dataset.organizationId}`, { method: 'PATCH', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) }, body: JSON.stringify({ is_active: false }) });
      if (!response.ok) throw new Error(await apiError(response));
      showToast(`${type === 'department' ? 'Departemen' : 'Tim'} berhasil diarsipkan`);
      organizationData = null;
      configurationData = null;
      return loadAdminView('organization', { dataOnly: true });
    } catch (error) { showToast(error.message, 'error'); } finally { setButtonBusy(archive, false); }
  }
  const activate = event.target.closest('[data-activate-period]');
  if (!activate) return;
  const period = (configurationData?.period_options ?? configurationData?.periods ?? []).find((item) => item.id === activate.dataset.activatePeriod);
  const missingSignatories = ['general_manager', 'kabid_pengembangan_spiritual'].filter((role) => !(documentSignatoriesData ?? []).some((signatory) => signatory.role === role && signatory.name));
  if (missingSignatories.length) {
    showToast('Lengkapi nama General Manager serta Kabid. Pengembangan Spiritual sebelum aktivasi.', 'error');
    return openView('documents');
  }
  const configuredCodes = new Set((period?.period_activities ?? []).map((activity) => activity.activity_code_snapshot));
  const missingActivities = (configurationData?.activity_options ?? configurationData?.activities ?? []).filter((activity) => isMasterActivityActive(activity) && !configuredCodes.has(activity.code));
  const missingActivityMessage = missingActivities.length
    ? `Aktivitas master aktif yang belum dimasukkan: ${missingActivities.map((activity) => activity.name).join(', ')}. Kelola aktivitas terlebih dahulu bila aktivitas tersebut harus berlaku pada periode ini.`
    : 'Periode ini akan menjadi periode LKS aktif dan digunakan untuk pencatatan checklist peserta.';
  const confirmed = await confirmAction({ title: missingActivities.length ? 'Aktivitas periode belum lengkap' : 'Aktifkan periode ini?', message: missingActivityMessage, confirmLabel: missingActivities.length ? `Aktifkan tanpa ${missingActivities.length} aktivitas` : 'Aktifkan periode', tone: missingActivities.length ? 'danger' : 'default' });
  if (!confirmed) return;
  setButtonBusy(activate, true, 'Mengaktifkan…');
  try {
    const response = await fetch(`${apiBase}/periods/${activate.dataset.activatePeriod}/activate`, { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) } });
    if (!response.ok) throw new Error(await apiError(response));
    configurationData = null;
    activePeriodParticipants = null;
    const refreshView = activate.closest('[data-view-panel]')?.dataset.viewPanel === 'period-detail' ? 'period-detail' : 'periods';
    await loadAdminView(refreshView, { dataOnly: true });
    showToast('Periode berhasil diaktifkan. Konfigurasi terkunci dan peserta dapat mulai mencatat LKS.');
    void loadDashboard();
  } catch (error) { showToast(error.message, 'error'); } finally { setButtonBusy(activate, false); }
});

document.addEventListener('click', async (event) => {
  const recording = event.target.closest('[data-update-period-recording]');
  if (!recording) return;
  const enabled = recording.dataset.recordingEnabled === 'true';
  const confirmed = await confirmAction({
    title: enabled ? 'Lanjutkan pencatatan?' : 'Jeda pencatatan?',
    message: enabled
      ? 'Santri dapat kembali mengisi checklist selama tanggal saat ini masih berada dalam rentang periode.'
      : 'Santri tidak dapat mengubah checklist sampai pencatatan dilanjutkan. Data dan rekap tetap dapat ditinjau.',
    confirmLabel: enabled ? 'Lanjutkan pencatatan' : 'Jeda pencatatan',
    tone: 'default',
  });
  if (!confirmed) return;
  setButtonBusy(recording, true, enabled ? 'Melanjutkan…' : 'Menjeda…');
  try {
    const response = await fetch(`${apiBase}/periods/${recording.dataset.updatePeriodRecording}/recording`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) },
      body: JSON.stringify({ recording_enabled: enabled }),
    });
    if (!response.ok) throw new Error(await apiError(response));
    configurationData = null;
    activePeriodParticipants = null;
    await loadAdminView('period-detail', { dataOnly: true });
    showToast(enabled ? 'Pencatatan dilanjutkan.' : 'Pencatatan dijeda.');
    void loadDashboard();
  } catch (error) { showToast(error.message, 'error'); } finally { setButtonBusy(recording, false); }
});

document.addEventListener('click', async (event) => {
  const closePeriod = event.target.closest('[data-close-period]');
  if (closePeriod) {
    const periodName = closePeriod.dataset.periodName;
    const confirmed = await confirmAction({ title: 'Tutup periode ini?', message: `${periodName} akan dikunci sebagai riwayat. Checklist dan konfigurasi periode tidak dapat diubah lagi.`, confirmLabel: 'Tutup periode', tone: 'danger' });
    if (!confirmed) return;
    setButtonBusy(closePeriod, true, 'Menutup…');
    try {
      const response = await fetch(`${apiBase}/periods/${closePeriod.dataset.closePeriod}/close`, { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}) } });
      if (!response.ok) throw new Error(await apiError(response));
      showToast('Periode ditutup dan dipindahkan ke riwayat');
      configurationData = null;
      historyData = null;
      resetHistoryDetail();
      openView('periods');
      loadHistory();
    } catch (error) { showToast(error.message, 'error'); } finally { setButtonBusy(closePeriod, false); }
    return;
  }

  const historyPeriod = event.target.closest('button[data-history-period]');
  if (historyPeriod) return loadHistoryRecap(historyPeriod.dataset.historyPeriod, historyPeriod);
  const historyParticipant = event.target.closest('[data-history-participant]');
  if (historyParticipant) {
    historyParticipantId = historyParticipant.dataset.historyParticipant;
    renderHistory();
    return;
  }
  const historyScopeButton = event.target.closest('[data-history-scope]');
  if (historyScopeButton) {
    historyScope = historyScopeButton.dataset.historyScope;
    historyData = null;
    historyYears = [];
    resetHistoryDetail();
    historyYear = '';
    return loadHistory({ showProgress: true });
  }
  if (event.target.closest('[data-history-retry]') && historyDetailPeriodId) {
    return loadHistoryRecap(historyDetailPeriodId);
  }
  if (event.target.closest('[data-history-refresh]')) {
    resetHistoryDetail();
    return loadHistory();
  }
  if (event.target.closest('[data-download-history-statement]')) return downloadHistoryStatement();
});

async function loadDashboard({ date = selectedChecklistDate, reloadRecap = true, showProgress = false } = {}) {
  const requestId = ++dashboardRequest;
  dashboardAbortController?.abort();
  dashboardAbortController = new AbortController();
  if (showProgress) showPageProgress();
  try {
    const response = await fetch(`${apiBase}/dashboard?date=${encodeURIComponent(date)}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: dashboardAbortController.signal });
    if (!response.ok) throw new Error('Data LKS belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.');
    if (requestId !== dashboardRequest) return;
    const data = (await response.json()).data;
    if (requestId !== dashboardRequest) return false;
    const applied = applyDashboard(data);
    if (applied && reloadRecap) loadRecap('', { scope: viewer?.roles?.includes('leader') ? 'team' : 'personal' });
    return applied;
  } catch (error) {
    if (requestId !== dashboardRequest || error.name === 'AbortError') return false;
    setChecklistEmpty('Data LKS belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.');
    if (document.body.classList.contains('is-booting')) {
      openView('dashboard', { scroll: false, load: false });
      finishInitialBoot();
    }
    showToast(error.message, 'error');
    return false;
  } finally {
    if (requestId === dashboardRequest && showProgress) hidePageProgress();
  }
}

updateTodayProgress();
loadDashboard();
