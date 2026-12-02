# Graph Report - lks-santri-karya  (2026-12-02)

## Corpus Check
- 193 files · ~116,042 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 28 file(s) not represented in the graph (top: (none) 18, .css 5, .example 1)

## Summary
- 1711 nodes · 3711 edges · 155 communities (84 shown, 71 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 32 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `5ab35050`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- LksCoreTest
- frontend/app.js
- package.json
- PeriodActivity
- 4. Tabel master identitas dan organisasi
- Product Requirements Document
- LksChecklist
- Illuminate\Http\JsonResponse
- ChecklistRecordingService.php
- escapeHtml
- task
- PeriodParticipantSnapshot
- spin
- leader-report.test.cjs
- multiselect
- Database Design — LKS Santri Karya
- openAdminFormModal
- PasswordResetTest.php
- Architecture System — LKS Santri Karya
- OrganizationController.php
- Illuminate\Support\Facades\DB
- PeriodConfigurationController.php
- Panduan Admin Menyiapkan LKS
- Illuminate\Database\Schema\Blueprint
- 2026_11_06_000000_add_menstruation_dispensations_to_lks.php
- PeriodController.php
- personal-checklist-history.test.cjs
- AuditLog
- personal-checklist-dialog.browser.test.cjs
- LksExportController.php
- Illuminate\Http\Request
- RecapController.php
- MenstruationDispensationController.php
- EmailVerificationTest
- PeriodMenstruationDispensation
- LksPeriod
- Tech Stack — LKS Santri Karya
- artisan
- applyViewerIdentity
- UniqueEmailAddress
- Closure
- LksExportController
- scripts
- loadRecap
- Product
- Illuminate\Foundation\Testing\RefreshDatabase
- FortifyServiceProvider.php
- composer.json
- require-dev
- Illuminate\Support\Collection
- TestCase
- require
- AppServiceProvider.php
- Panduan Kerja Proyek LKS Santri Karya
- User
- PasswordValidationRules
- settings.php
- Illuminate\Support\Facades\Schema
- Referensi Rumus LKS
- report-pdf-controls.test.cjs
- 2026_10_15_000000_add_magang_targets_to_lks_rules.php
- ⚡security.blade.php
- .syncActivePeriodParticipantsToTeamLeader
- 2026_10_08_010000_add_recommendation_snapshot_to_period_participant_snapshots.php
- config
- persistChecklist
- 2025_08_14_170933_add_two_factor_columns_to_users_table.php
- Illuminate\Database\Eloquent\Concerns\HasUuids
- applyDashboard
- UserFactory.php
- FortifyServiceProvider
- Illuminate\Support\Str
- PasswordResetTest
- 0001_01_01_000002_create_jobs_table.php
- 2026_09_29_000001_create_lks_configuration_tables.php
- 2026_09_29_000002_create_lks_records_and_audit_tables.php
- Frontend Design — LKS Santri Karya
- Frontend Design — LKS Santri Karya
- bootstrap/app.php
- psr-4
- laravel
- logging.php
- 2026-09-29T06-52-35Z__frontend-index-html.md
- 2026_10_07_030000_add_staff_passing_threshold_to_lks_periods.php
- Illuminate\Http\Response
- LksCoreTest.php
- DocumentSignatoryController.php
- test-personal-history.sh
- AuthenticationTest
- 2026_11_06_010000_separate_magang_rules_and_add_employment_start_dates.php
- Panduan Brevo untuk Email Reset Password
- Ekspor PDF LKS
- 2026_10_08_000000_create_document_signatories_table.php
- ⚡two-factor-setup-modal.blade.php
- console.php
- Logout.php
- ⚡profile.blade.php
- header.blade.php
- sidebar.blade.php
- card.blade.php
- simple.blade.php
- split.blade.php
- ⚡appearance.blade.php
- ⚡delete-user-form.blade.php
- ⚡recovery-codes.blade.php
- Dashboard reporting
- ChecklistController
- Controller
- .snapshot
- ScopedPeriodPdfTest.php
- SecurityTest
- 2026_09_29_000003_apply_approved_lks_policy_schema.php
- GenericFailedPasswordResetLinkResponse
- 2026_10_09_000000_add_must_change_password_to_users_table.php
- 2026_10_15_000001_create_lks_document_verifications_table.php

## God Nodes (most connected - your core abstractions)
1. `LksCoreTest` - 113 edges
2. `User` - 103 edges
3. `LksPeriod` - 96 edges
4. `PeriodParticipantSnapshot` - 81 edges
5. `PeriodActivity` - 63 edges
6. `escapeHtml()` - 51 edges
7. `SantriProfile` - 45 edges
8. `TestCase` - 41 edges
9. `LksScoreCalculator` - 39 edges
10. `AuditLog` - 38 edges

## Surprising Connections (you probably didn't know these)
- `2. Prinsip arsitektur` --references--> `LksScoreCalculator`  [INFERRED]
  docs/Architecture System.md → backend/app/Services/LksScoreCalculator.php
- `4.4 Reporting` --references--> `LksScoreCalculator`  [INFERRED]
  docs/Architecture System.md → backend/app/Services/LksScoreCalculator.php
- `7. Rumus perhitungan` --references--> `LksScoreCalculator`  [INFERRED]
  docs/Database Design.md → backend/app/Services/LksScoreCalculator.php
- `Supporting Evidence` --references--> `todayIso()`  [INFERRED]
  .impeccable/critique/2026-09-29T06-52-35Z__frontend-index-html.md → frontend/app.js
- `1. Keputusan utama` --references--> `PrototypeDashboardController`  [INFERRED]
  docs/Tech Stack.md → backend/app/Http/Controllers/PrototypeDashboardController.php

## Import Cycles
- None detected.

## Communities (155 total, 71 thin omitted)

### Community 0 - "LksCoreTest"
Cohesion: 0.06
Nodes (6): Department, LksActivity, SantriProfile, Team, LksCoreTest, SantriProfileCategoryTest

### Community 1 - "frontend/app.js"
Cohesion: 0.05
Nodes (55): activePeriodActivities, adminAnnualDefaultRange, adminAnnualRange, adminAnnualYears, adminFormDialog, adminFormDialogContent, adminListState, breadcrumb (+47 more)

### Community 2 - "package.json"
Cohesion: 0.06
Nodes (30): dependencies, concurrently, @laravel/passkeys, laravel-vite-plugin, tailwindcss, @tailwindcss/vite, vite, vite-plus (+22 more)

### Community 3 - "PeriodActivity"
Cohesion: 0.12
Nodes (6): {closure#1}(), {closure#2}(), {closure#3}(), {closure#4}(), {closure#5}(), PeriodActivity

### Community 4 - "4. Tabel master identitas dan organisasi"
Cohesion: 0.18
Nodes (7): 4.1 `users`, 4.2 `roles`, 4.3 `user_roles`, 4.4 `departments`, 4.6 `santri_profiles`, 4. Tabel master identitas dan organisasi, Illuminate\Database\Eloquent\Casts\Attribute

### Community 5 - "Product Requirements Document"
Cohesion: 0.07
Nodes (29): 10. Halaman LKS individu, 11. Rekap, 12. Alur utama, 13. Functional requirements, 14. Business rules, 15. Halaman minimum, 16. Dashboard, 17. Non-functional requirements (+21 more)

### Community 6 - "LksChecklist"
Cohesion: 0.16
Nodes (4): LksChecklist, {closure#2}(), {closure#6}(), {closure#7}()

### Community 8 - "ChecklistRecordingService.php"
Cohesion: 0.19
Nodes (10): ChecklistRecordingService, {closure#1}(), {closure#2}(), {closure#3}(), {closure#4}(), {closure#5}(), {closure#6}(), {closure#7}() (+2 more)

### Community 9 - "escapeHtml"
Cohesion: 0.13
Nodes (43): dashboardNotice(), dashboardSummaryData(), departmentFollowUpActivityNames(), departmentReportGroups(), escapeHtml(), formatDate(), initials(), lksCategory() (+35 more)

### Community 11 - "PeriodParticipantSnapshot"
Cohesion: 0.16
Nodes (5): PeriodParticipantSnapshot, {closure#11}(), LksScoreCalculator, EffectiveActivityTargetTest, PeriodActivityRuleTest

### Community 13 - "leader-report.test.cjs"
Cohesion: 0.09
Nodes (21): assert, context, fs, genderTrend, grid, html, leaders, missingLeader (+13 more)

### Community 15 - "Database Design — LKS Santri Karya"
Cohesion: 0.11
Nodes (18): 10. Kebijakan integritas dan penghapusan, 11. Keputusan kebijakan yang disetujui, 1. Tujuan desain, 2. ERD, 3. Aturan relasi dan snapshot, 5.1 `lks_periods`, 5.2 `lks_activities`, 5.3 `period_activities` (+10 more)

### Community 16 - "openAdminFormModal"
Cohesion: 0.14
Nodes (23): activityAudience(), activityScheduleLabel(), adminFormSnapshot(), adminOptions(), adminPanel(), audiencePicker(), formatDateTime(), isMasterActivityActive() (+15 more)

### Community 17 - "PasswordResetTest.php"
Cohesion: 0.20
Nodes (3): Illuminate\Auth\Notifications\ResetPassword, Illuminate\Foundation\Http\Middleware\PreventRequestForgery, Illuminate\Support\Facades\Notification

### Community 18 - "Architecture System — LKS Santri Karya"
Cohesion: 0.09
Nodes (21): 10. Batas evolusi, 1. Ringkasan arsitektur, 2. Prinsip arsitektur, 3. Batas modul, 4.1 Identity & Access, 4.2 Organization, 4.3 LKS Domain, 4.4 Reporting (+13 more)

### Community 19 - "OrganizationController.php"
Cohesion: 0.05
Nodes (3): {closure#19}(), {closure#32}(), {closure#33}()

### Community 21 - "Illuminate\Support\Facades\DB"
Cohesion: 0.08
Nodes (8): {closure#1}(), {closure#2}(), {closure#1}(), {closure#1}(), {closure#1}(), Illuminate\Database\Migrations\Migration, Illuminate\Support\Facades\DB, Illuminate\Support\Facades\Storage

### Community 22 - "PeriodConfigurationController.php"
Cohesion: 0.08
Nodes (10): {closure#11}(), {closure#13}(), {closure#14}(), {closure#16}(), {closure#23}(), {closure#5}(), {closure#7}(), {closure#8}() (+2 more)

### Community 23 - "Panduan Admin Menyiapkan LKS"
Cohesion: 0.11
Nodes (18): 10. Uji siap pakai dari database bersih, 1. Buka Pengaturan, 2. Isi Struktur Organisasi, 3. Buat akun Santri Karya, 4. Atur Aktivitas LKS dan aturan default, 5. Isi Kalender Kerja, 6. Kelola Dokumen dan Tanda Tangan, 7. Buat dan lengkapi periode Draft (+10 more)

### Community 24 - "Illuminate\Database\Schema\Blueprint"
Cohesion: 0.11
Nodes (17): {closure#1}(), {closure#2}(), {closure#3}(), {closure#1}(), {closure#2}(), {closure#3}(), {closure#4}(), {closure#5}() (+9 more)

### Community 25 - "2026_11_06_000000_add_menstruation_dispensations_to_lks.php"
Cohesion: 0.33
Nodes (3): {closure#1}(), {closure#2}(), {closure#3}()

### Community 26 - "PeriodController.php"
Cohesion: 0.05
Nodes (7): {closure#10}(), {closure#19}(), ActivatePeriodRequest, AddPeriodParticipantRequest, StoreBulkChecklistRequest, StoreChecklistRequest, Illuminate\Foundation\Http\FormRequest

### Community 27 - "personal-checklist-history.test.cjs"
Cohesion: 0.09
Nodes (19): assert, beforeStart, context, controls, dateInput, dialog, fs, history (+11 more)

### Community 28 - "AuditLog"
Cohesion: 0.11
Nodes (14): {closure#38}(), {closure#40}(), {closure#24}(), {closure#11}(), AuditLog, {closure#10}(), {closure#11}(), {closure#12}() (+6 more)

### Community 29 - "personal-checklist-dialog.browser.test.cjs"
Cohesion: 0.09
Nodes (22): assert, browser, code, context, css, directory, fixture, fs (+14 more)

### Community 30 - "LksExportController.php"
Cohesion: 0.11
Nodes (7): {closure#10}(), {closure#4}(), BaconQrCode\Renderer\Image\SvgImageBackEnd, BaconQrCode\Renderer\ImageRenderer, BaconQrCode\Renderer\RendererStyle\RendererStyle, BaconQrCode\Writer, Barryvdh\DomPDF\Facade\Pdf

### Community 32 - "RecapController.php"
Cohesion: 0.10
Nodes (4): {closure#18}(), {closure#3}(), {closure#5}(), {closure#8}()

### Community 33 - "MenstruationDispensationController.php"
Cohesion: 0.25
Nodes (3): {closure#1}(), {closure#2}(), MenstruationDispensationController

### Community 34 - "EmailVerificationTest"
Cohesion: 0.18
Nodes (4): EmailVerificationTest, Illuminate\Auth\Events\Verified, Illuminate\Support\Facades\Event, Illuminate\Support\Facades\URL

### Community 35 - "PeriodMenstruationDispensation"
Cohesion: 0.18
Nodes (6): {closure#35}(), {closure#25}(), PeriodHolidaySnapshot, PeriodMenstruationDispensation, PersonalChecklistHistoryTest, Illuminate\Foundation\Testing\DatabaseTransactions

### Community 36 - "LksPeriod"
Cohesion: 0.19
Nodes (3): PeriodController, LksPeriod, PeriodActivationService

### Community 37 - "Tech Stack — LKS Santri Karya"
Cohesion: 0.14
Nodes (13): 2. Mengapa stack ini, 3. Paket dan kemampuan platform, 4. Standar engineering, 5. Lingkungan lokal, 6. Deployment awal, 7. Batas evolusi, Backend, CSS kustom + grafik HTML (+5 more)

### Community 39 - "applyViewerIdentity"
Cohesion: 0.24
Nodes (12): applyViewerIdentity(), canOpenView(), canView(), displayRole(), hasConfiguredRole(), openLocationView(), renderUnavailableDashboard(), resetHistoryDetail() (+4 more)

### Community 40 - "UniqueEmailAddress"
Cohesion: 0.24
Nodes (3): ProfileValidationRules, UniqueEmailAddress, Illuminate\Contracts\Validation\ValidationRule

### Community 41 - "Closure"
Cohesion: 0.19
Nodes (7): EnsurePasswordChanged, EnsureUserIsActive, ThrottlePasswordResetRequests, Closure, Illuminate\Support\Facades\Auth, Illuminate\Support\Facades\RateLimiter, Symfony\Component\HttpFoundation\Response

### Community 43 - "scripts"
Cohesion: 0.15
Nodes (13): scripts, ci:check, dev, lint, lint:check, post-autoload-dump, post-create-project-cmd, post-root-package-install (+5 more)

### Community 44 - "loadRecap"
Cohesion: 0.16
Nodes (29): accountPasswordField(), apiError(), apiFormError(), confirmAction(), downloadPdfPreview(), finishInitialBoot(), hidePageProgress(), loadAccount() (+21 more)

### Community 45 - "Product"
Cohesion: 0.15
Nodes (12): Accessibility & Inclusion, Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Positioning, Product (+4 more)

### Community 46 - "Illuminate\Foundation\Testing\RefreshDatabase"
Cohesion: 0.14
Nodes (6): PasswordConfirmationTest, DashboardTest, ExampleTest, ExampleTest, Illuminate\Foundation\Testing\RefreshDatabase, PHPUnit\Framework\TestCase

### Community 47 - "FortifyServiceProvider.php"
Cohesion: 0.19
Nodes (13): {closure#1}(), {closure#10}(), {closure#11}(), {closure#2}(), {closure#3}(), {closure#4}(), {closure#5}(), {closure#6}() (+5 more)

### Community 48 - "composer.json"
Cohesion: 0.17
Nodes (11): autoload-dev, psr-4, description, keywords, license, minimum-stability, name, prefer-stable (+3 more)

### Community 49 - "require-dev"
Cohesion: 0.17
Nodes (12): require-dev, fakerphp/faker, larastan/larastan, laravel/pail, laravel/pao, laravel/pint, laravel/sail, mockery/mockery (+4 more)

### Community 50 - "Illuminate\Support\Collection"
Cohesion: 0.14
Nodes (8): {closure#6}(), {closure#13}(), {closure#20}(), {closure#22}(), LksParticipantRanking, {closure#12}(), LksParticipantRankingTest, Illuminate\Support\Collection

### Community 51 - "TestCase"
Cohesion: 0.11
Nodes (8): RegistrationTest, TwoFactorChallengeTest, TestCase, IndividualPdfTemplateTest, Illuminate\Contracts\Validation\UncompromisedVerifier, Illuminate\Foundation\Testing\TestCase, Laravel\Fortify\Features, Livewire\Livewire

### Community 52 - "require"
Cohesion: 0.20
Nodes (10): require, barryvdh/laravel-dompdf, laravel/chisel, laravel/fortify, laravel/framework, laravel/tinker, livewire/blaze, livewire/flux (+2 more)

### Community 53 - "AppServiceProvider.php"
Cohesion: 0.24
Nodes (7): ActiveUserProvider, {closure#1}(), {closure#2}(), Carbon\CarbonImmutable, Illuminate\Auth\EloquentUserProvider, Illuminate\Support\Facades\Date, Illuminate\Validation\Rules\Password

### Community 54 - "Panduan Kerja Proyek LKS Santri Karya"
Cohesion: 0.20
Nodes (9): Detail guardrail implementasi, Keselamatan data, Panduan Kerja Proyek LKS Santri Karya, Performa, Prioritas ketika aturan bertentangan, Prosedur minimum, Skill dan alat tambahan, Urutan kerja wajib (+1 more)

### Community 55 - "User"
Cohesion: 0.09
Nodes (14): User, LksPeriodPolicy, PeriodParticipantSnapshotPolicy, ProfileUpdateTest, Illuminate\Database\Eloquent\Attributes\Fillable, Illuminate\Database\Eloquent\Attributes\Hidden, Illuminate\Database\Eloquent\Builder, Illuminate\Database\Eloquent\Factories\HasFactory (+6 more)

### Community 56 - "PasswordValidationRules"
Cohesion: 0.24
Nodes (6): CreateNewUser, ResetUserPassword, PasswordValidationRules, Illuminate\Support\Facades\Validator, Laravel\Fortify\Contracts\CreatesNewUsers, Laravel\Fortify\Contracts\ResetsUserPasswords

### Community 58 - "Illuminate\Support\Facades\Schema"
Cohesion: 0.11
Nodes (6): {closure#1}(), {closure#2}(), {closure#1}(), {closure#1}(), {closure#1}(), Illuminate\Support\Facades\Schema

### Community 59 - "Referensi Rumus LKS"
Cohesion: 0.20
Nodes (9): Aktivitas dan rumus matriks, Aturan tambahan sistem, Catatan validasi spreadsheet, Parameter aktivitas dan cakupan kelompok, Penerapan pada sistem, Referensi Rumus LKS, Rumus lembar kendali individu, Rumus rekap organisasi (+1 more)

### Community 60 - "report-pdf-controls.test.cjs"
Cohesion: 0.11
Nodes (18): assert, container, context, department, elements, empty, fs, html (+10 more)

### Community 61 - "2026_10_15_000000_add_magang_targets_to_lks_rules.php"
Cohesion: 0.29
Nodes (4): {closure#1}(), {closure#2}(), {closure#3}(), {closure#4}()

### Community 62 - "⚡security.blade.php"
Cohesion: 0.25
Nodes (7): pages, partials.settings-heading, closeDeleteModal, confirmDelete({{ $passkey[, deletePasskey, disable, $dispatch(

### Community 65 - "config"
Cohesion: 0.29
Nodes (7): pestphp/pest-plugin, php-http/discovery, config, allow-plugins, optimize-autoloader, preferred-install, sort-packages

### Community 66 - "persistChecklist"
Cohesion: 0.24
Nodes (11): activityRuleLabel(), checkIcon(), checklistSaveErrorKey(), persistChecklist(), recordingUnavailableLabel(), recordingUnavailableReason(), renderFullCheck(), renderQuickCheck() (+3 more)

### Community 68 - "Illuminate\Database\Eloquent\Concerns\HasUuids"
Cohesion: 0.07
Nodes (8): LksDocumentVerification, {closure#1}(), 4.5 `teams`, Illuminate\Database\Eloquent\Concerns\HasUuids, Illuminate\Database\Eloquent\Model, Illuminate\Database\Eloquent\Relations\BelongsTo, Illuminate\Database\Eloquent\Relations\HasMany, self

### Community 69 - "applyDashboard"
Cohesion: 0.17
Nodes (18): applyDashboard(), bulkChecklistMonths(), canUsePersonalLks(), dateInputValue(), localDateValue(), openBulkChecklist(), openChecklistCorrection(), renderPersonalRecap() (+10 more)

### Community 70 - "UserFactory.php"
Cohesion: 0.27
Nodes (4): UserFactory, Illuminate\Database\Eloquent\Factories\Factory, Illuminate\Support\Facades\Hash, static

### Community 71 - "FortifyServiceProvider"
Cohesion: 0.24
Nodes (3): AppServiceProvider, FortifyServiceProvider, Illuminate\Support\ServiceProvider

### Community 72 - "Illuminate\Support\Str"
Cohesion: 0.18
Nodes (5): DatabaseSeeder, Illuminate\Database\Console\Seeds\WithoutModelEvents, Illuminate\Database\Seeder, Illuminate\Support\Str, Pdo\Mysql

### Community 74 - "0001_01_01_000002_create_jobs_table.php"
Cohesion: 0.33
Nodes (3): {closure#1}(), {closure#2}(), {closure#3}()

### Community 75 - "2026_09_29_000001_create_lks_configuration_tables.php"
Cohesion: 0.33
Nodes (3): {closure#1}(), {closure#2}(), {closure#3}()

### Community 76 - "2026_09_29_000002_create_lks_records_and_audit_tables.php"
Cohesion: 0.33
Nodes (3): {closure#1}(), {closure#2}(), {closure#3}()

### Community 77 - "Frontend Design — LKS Santri Karya"
Cohesion: 0.33
Nodes (5): App shell and navigation, Direction contract, Frontend Design — LKS Santri Karya, Responsive and state rules, Screen inventory

### Community 78 - "Frontend Design — LKS Santri Karya"
Cohesion: 0.33
Nodes (5): App shell and navigation, Direction contract, Frontend Design — LKS Santri Karya, Responsive and state rules, Screen inventory

### Community 79 - "bootstrap/app.php"
Cohesion: 0.32
Nodes (6): {closure#1}(), {closure#2}(), {closure#3}(), Illuminate\Foundation\Application, Illuminate\Foundation\Configuration\Exceptions, Illuminate\Foundation\Configuration\Middleware

### Community 80 - "psr-4"
Cohesion: 0.40
Nodes (5): autoload, psr-4, App\\, Database\\Factories\\, Database\\Seeders\\

### Community 81 - "laravel"
Cohesion: 0.40
Nodes (5): extra, laravel, post-create-project, dont-discover, installer

### Community 82 - "logging.php"
Cohesion: 0.40
Nodes (4): Monolog\Handler\NullHandler, Monolog\Handler\StreamHandler, Monolog\Handler\SyslogUdpHandler, Monolog\Processor\PsrLogMessageProcessor

### Community 83 - "2026-09-29T06-52-35Z__frontend-index-html.md"
Cohesion: 0.29
Nodes (6): Design Health Score, Design Specificity Verdict, Persona Red Flags, Priority Issues, Proposed Direction, Supporting Evidence

### Community 85 - "Illuminate\Http\Response"
Cohesion: 0.22
Nodes (4): PrototypeDashboardController, 1. Keputusan utama, Illuminate\Http\Response, Illuminate\Support\Facades\File

### Community 86 - "LksCoreTest.php"
Cohesion: 0.24
Nodes (4): {closure#1}(), {closure#14}(), DocumentSignatory, {closure#6}()

### Community 90 - "2026_11_06_010000_separate_magang_rules_and_add_employment_start_dates.php"
Cohesion: 0.33
Nodes (3): {closure#1}(), {closure#2}(), {closure#3}()

### Community 91 - "Panduan Brevo untuk Email Reset Password"
Cohesion: 0.40
Nodes (4): Konfigurasi production, Panduan Brevo untuk Email Reset Password, Persiapan di Brevo, Terapkan dan verifikasi

### Community 92 - "Ekspor PDF LKS"
Cohesion: 0.40
Nodes (4): Akses dan preview, Dokumen dan verifikasi QR, Ekspor PDF LKS, Rekomendasi otomatis

### Community 93 - "2026_10_08_000000_create_document_signatories_table.php"
Cohesion: 0.33
Nodes (3): {closure#1}(), {closure#2}(), {closure#3}()

### Community 94 - "⚡two-factor-setup-modal.blade.php"
Cohesion: 0.50
Nodes (3): confirmTwoFactor, resetVerification, showVerificationIfNecessary

### Community 96 - "Logout.php"
Cohesion: 0.47
Nodes (4): Logout, Illuminate\Http\RedirectResponse, Illuminate\Support\Facades\Session, Livewire\Features\SupportRedirects\Redirector

### Community 106 - "Dashboard reporting"
Cohesion: 0.50
Nodes (3): Authentication, Dashboard reporting, Typography and product identity

### Community 146 - "Controller"
Cohesion: 0.11
Nodes (7): Controller, AccountController, DashboardController, DocumentVerificationController, RecapController, {closure#1}(), Illuminate\Validation\ValidationException

### Community 149 - "ScopedPeriodPdfTest.php"
Cohesion: 0.28
Nodes (4): Role, ScopedPeriodPdfTest, Illuminate\Database\Eloquent\Relations\BelongsToMany, Illuminate\Support\Facades\View

### Community 151 - "2026_09_29_000003_apply_approved_lks_policy_schema.php"
Cohesion: 0.29
Nodes (4): {closure#1}(), {closure#2}(), {closure#3}(), {closure#4}()

### Community 152 - "GenericFailedPasswordResetLinkResponse"
Cohesion: 0.40
Nodes (3): GenericFailedPasswordResetLinkResponse, Illuminate\Support\Facades\Password, Laravel\Fortify\Contracts\FailedPasswordResetLinkRequestResponse

## Knowledge Gaps
- **326 isolated node(s):** `$schema`, `name`, `type`, `description`, `keywords` (+321 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 706 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **71 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `User` connect `User` to `LksCoreTest`, `4. Tabel master identitas dan organisasi`, `ChecklistRecordingService.php`, `PasswordResetTest.php`, `Controller`, `OrganizationController.php`, `ScopedPeriodPdfTest.php`, `SecurityTest`, `AuditLog`, `Illuminate\Http\Request`, `EmailVerificationTest`, `PeriodMenstruationDispensation`, `LksPeriod`, `UniqueEmailAddress`, `Illuminate\Foundation\Testing\RefreshDatabase`, `FortifyServiceProvider.php`, `TestCase`, `PasswordValidationRules`, `Illuminate\Database\Eloquent\Concerns\HasUuids`, `UserFactory.php`, `PasswordResetTest`, `LksCoreTest.php`, `AuthenticationTest`?**
  _High betweenness centrality (0.089) - this node is a cross-community bridge._
- **Why does `LksPeriod` connect `LksPeriod` to `LksCoreTest`, `PeriodActivity`, `LksChecklist`, `Illuminate\Http\JsonResponse`, `PeriodParticipantSnapshot`, `ChecklistController`, `Controller`, `DashboardController.php`, `.snapshot`, `PeriodConfigurationController.php`, `ScopedPeriodPdfTest.php`, `PeriodController.php`, `AuditLog`, `LksExportController.php`, `RecapController.php`, `MenstruationDispensationController.php`, `PeriodMenstruationDispensation`, `LksExportController`, `Illuminate\Support\Collection`, `TestCase`, `User`, `Illuminate\Database\Eloquent\Concerns\HasUuids`, `Illuminate\Http\Response`, `LksCoreTest.php`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Why does `LksScoreCalculator` connect `PeriodParticipantSnapshot` to `RecapController.php`, `LksPeriod`, `Tech Stack — LKS Santri Karya`, `LksChecklist`, `LksExportController`, `Database Design — LKS Santri Karya`, `Controller`, `Illuminate\Support\Collection`, `DashboardController.php`, `Architecture System — LKS Santri Karya`, `LksCoreTest.php`, `PeriodController.php`, `LksExportController.php`?**
  _High betweenness centrality (0.057) - this node is a cross-community bridge._
- **What connects `$schema`, `name`, `type` to the rest of the system?**
  _326 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `LksCoreTest` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `frontend/app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.04658197217180883 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06439393939393939 - nodes in this community are weakly interconnected._