# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Laravel 13 on PHP 8.4+, Blade with JavaScript vanilla and CSS kustom, PostgreSQL, Pest, Docker Compose, and Nginx/PHP-FPM deployment. Grafik laporan menggunakan CSS/HTML; Livewire, Tailwind, dan Chart.js bukan bagian runtime saat ini.

## Users

- Santri Karya records daily spiritual activities and needs a fast way to understand personal progress, score, and completion status.
- Leaders monitor the members assigned to them and need a clear, limited recap of each member's result.
- Administrators configure people, organizational structure, LKS periods, activities, and targets, then review organization-wide results.

## Product Purpose

LKS Santri Karya replaces a manual Google Sheets checklist and recap process with a browser-based system for recording daily spiritual activities, calculating achievement automatically, and reporting results from individual to department level.

## Positioning

The product preserves the existing LKS mechanism while making daily input, automatic calculation, scoped access, historical records, and organizational recap part of one controlled workflow.

## Operating Context

LKS operates in recurring, generally monthly periods. A Santri Karya checks completed activities by date, while leaders and administrators consume current-period and historical recaps. The application must work on desktop and smartphone browsers.

## Capabilities and Constraints

- Admin may exclude an inactive participant from an active period's aggregate reports with an audit reason. Participant and checklist records remain available; the exclusion stays effective after the period closes.
- Admin may restore an excluded participant during the active period with an audit reason. Personal records remain accessible after account reactivation, while aggregate reports continue to respect the period exclusion. Admin can review daily records and exclusion history in active or closed periods.
- A participant with exclusion or restoration history remains in the period roster to preserve its audit trail, even when they have no checklist records.
- Admin may permanently delete a Santri account and its LKS records after reviewing the affected periods and confirming the account email. Recalculated historical reports reflect the remaining participants; another participant's records are preserved.

- The first release includes login, personal LKS, history, role-scoped recaps, organization data, period settings, and activity settings.
- The first release excludes gamification, AI, complex notifications, external integrations, multilevel approvals, rewards, and social features.
- The approved calculation baseline is capped activity achievement and equal default weights. Each period stores final thresholds: Leader 90%, Staff Reguler 85%, and Staff Magang 75% by default.
- The period report limits individual ranking cards to Staff; its gender report shows up to three highest and three lowest Staff separately for Ikhwan and Akhwat. The Leader tab combines individual Leader scores and their team averages and supports sorting by individual score, team average, or name, and individual or team trends ordered by the latest displayed score. Changes involving an active period are labelled temporary; department and category reports remain aggregate comparisons.
- Admin annual reporting keeps the organization summary and adds a closed-period snapshot matrix for Staff Ikhwan, Staff Akhwat, Leader, and Department. Each matrix row shows only periods in which the subject was present, its average across those periods, the period count, and its range-specific average rank; an absent period is never treated as zero. Participant rows name their most recent department within the selected range and can be searched locally by participant or department. Its CSV labels percentage columns with `(%)` and exports numeric values for spreadsheet analysis.
- The Admin trend matrix for Department, Leader, gender, and LKS category presents up to six periods per window. Admin can move to the preceding or following window without changing the selected report period or follow-up cards; window order is stable even when periods share a start date. Missing participants remain `—`, while 0% remains an actual result. Leader, gender, and category cells also retain their participant count.
- Individual LKS PDFs can be previewed before download. The first individual PDF generated for a closed period issues one reusable verification record; it never changes the period calculation or snapshot.
- Admin can preview and download an Excel period recap for Staff across the organization grouped by department, one snapshot department, all Leader participants and assigned teams without an individual score, or Staff Ikhwan and Akhwat rankings. Organization totals and departmental summaries exclude Leaders. Rankings use existing Staff-only top and bottom rules; active-period reports identify results as temporary. Excel reports include organization, period dates and signatory information without QR verification.
- Period activation preserves participant and period configuration snapshots. Admin may correct one activity category's rules in an active period with a reason and a visible audit entry; stale forms and changes that conflict with recorded schedules or weekly limits, including when an exemption is disabled or removed, are rejected. A separate recording control lets an administrator pause or resume Santri checklist input without changing that lifecycle. Closed periods remain read-only.
- Santri checklist input is read-only when an active period is paused or its date range has ended. Admin may correct a valid historical date while the period remains active; a closed period is read-only for everyone.
- A participant added after a period starts records only from their snapshot participation date. Their target and minimum target are prorated to their remaining eligible dates; the addition is rejected when no eligible activity date remains. Previously closed periods retain their original non-prorated calculation.
- For all participants in the active period and later periods, effective targets cannot exceed the number of eligible entries allowed by the weekly limit. The adjusted minimum retains its proportion, rounded up. Previously closed periods retain their prior calculation; the chosen rule stays with the period after closure.
- A Santri Karya with an employment start date uses Magang rules until the three-month anniversary and Reguler rules from that anniversary onward; when the calendar date is absent, the anniversary is the last day of that month. Existing profiles without that date retain their stored category until an administrator supplies the date.
- Each activity has independent Reguler and Magang rules for target, weekly limit, schedule, gender audience, active status, and menstruation dispensation. Magang always applies at Staff level; Admin edits one category default at a time, while the other category and active or closed period snapshots never change. An activity code becomes permanent after it is used in any period; its name may still be corrected and the change is audited.
- Santri see an amber, textual dashboard reminder only when no applicable activity has been recorded today. Santri retain personal closed-period history without an annual statement or annual CSV, including a read-only view of their own dated checklist records. Leaders receive a yearly team statement and team CSV only from Riwayat Tim; its percentage column is exported as a spreadsheet number. The Admin dashboard adds an organization-wide final-period statement for a selected end-date range, downloadable as CSV, and routes a selected period to the existing authorized recap.
- For an Akhwat participant, a recorded menstrual dispensation reduces the effective target only for activities explicitly configured for that purpose. It never creates checklist credit or an automatic score, is private to the participant and Admin, and cannot change an active or closed period's existing activity snapshot. Overlapping ranges are rejected; Admin corrections require an audit reason.
- Recommendations are deterministic, warm, and data-specific: they state the current score or threshold gap and name at most two activities needing attention. When every activity meets its minimum but the final threshold is still missed, the two lowest activities are named instead. Closed-period recommendations remain immutable snapshots.
- An Administrator can set a new temporary password for an active Santri Karya account when login recovery is needed. Existing account sessions end, the account must change it at the next entry, and every newly created or changed password must contain at least eight characters with mixed case, letters, numbers, symbols, and no known compromise; hashes already stored are never altered solely because this policy changes. Email identity is case-insensitive: legacy accounts remain discoverable regardless of letter case, while newly saved email addresses are canonical lowercase and cannot be duplicated by capitalization. Self-service password-reset requests never reveal whether an email is registered; active-account requests are audit-recorded without the token or password, are visible to Admin as accepted by the mailer rather than delivered to an inbox, and are limited per email and source IP.

## Brand Commitments

The product name is LKS Santri Karya. Individual LKS PDFs use the supplied original Yayasan Riyadhul Jannah Indonesia and Kotagede Jewellery logos as document identity. No broader web visual identity, palette, or typography has been provided; future web UI work must establish those choices through the Impeccable workflow rather than inventing a permanent brand direction here.

## Evidence on Hand

- Approved source requirements: `docs/PRD.md`.
- Supplied document-logo assets: Yayasan Riyadhul Jannah Indonesia and Kotagede Jewellery.

## Product Principles

1. Daily recording should be quicker than maintaining a spreadsheet row.
2. Calculations and completion status must be explainable from the underlying checklist and target.
3. Access follows responsibility: personal data for Santri, assigned members for leaders, full configuration and reporting for administrators.
4. A completed period remains historically truthful even when master data changes later.
5. The first release solves the established LKS workflow without adding motivational or social mechanics.

## Accessibility & Inclusion

The web interface must be responsive for smartphone and desktop use, keyboard-operable, readable at browser zoom, and communicate completion state with text in addition to color.

Previously issued closed-period recap PDFs retain their issuance QR and public verification. Excel recaps do not create or contain QR verification records. Public verification of earlier PDFs does not prove document integrity or certify signatures.

Public recap verification indicates when a later recap of the same scope has been issued; it cannot establish whether underlying data changed before another issuance. Records without a stored scope are labelled incomparable. Verification times are displayed in Asia/Jakarta.
# Penjelasan target pada rekap

- Rincian Rekap dan Riwayat menunjukkan target aturan periode, target berlaku dan jumlah selesai per aktivitas agar capaian dapat ditelusuri. Ini tidak mengubah rumus atau data historis.

