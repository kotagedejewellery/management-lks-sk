<?php

namespace App\Http\Controllers\Lks;

use App\Http\Controllers\Controller;
use App\Models\DocumentSignatory;
use App\Models\LksDocumentVerification;
use App\Models\LksPeriod;
use App\Models\LksSummaryVerification;
use App\Models\PeriodParticipantSnapshot;
use App\Services\LksParticipantRanking;
use App\Services\LksScoreCalculator;
use Barryvdh\DomPDF\Facade\Pdf;
use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

class LksExportController extends Controller
{
    public function personal(Request $request, LksPeriod $period, LksScoreCalculator $calculator)
    {
        $this->ensureExportable($period);
        abort_if($request->user()->isAdmin(), 403);

        $participant = $period->participants()
            ->where('user_id', $request->user()->getKey())
            ->firstOrFail();

        return $this->individualPdf($period, $participant, $calculator);
    }

    public function participant(Request $request, LksPeriod $period, PeriodParticipantSnapshot $participant, LksScoreCalculator $calculator)
    {
        abort_unless($request->user()->isAdmin(), 403);
        $this->ensureExportable($period);
        abort_unless($participant->period_id === $period->getKey(), 404);

        return $this->individualPdf($period, $participant, $calculator);
    }

    public function summary(Request $request, LksPeriod $period, LksScoreCalculator $calculator, LksParticipantRanking $ranking)
    {
        abort_unless($request->user()->isAdmin(), 403);
        $this->ensureExportable($period);

        $scores = $calculator->calculatePeriod($period);
        $filters = $request->validate([
            'report' => ['nullable', 'in:all,department,leaders,staff'],
            'department_id' => ['required_if:report,department', 'nullable', 'string', 'max:36'],
            'sort' => ['nullable', 'in:individual,team,name'],
        ]);
        $report = $filters['report'] ?? 'all';
        if ($report !== 'all') {
            $departmentId = $filters['department_id'] ?? null;
            $departmentScores = $report === 'department'
                ? $scores->filter(fn (array $score): bool => ($score['department_id'] ?? 'unassigned') === $departmentId)->values()
                : collect();
            if ($report === 'department' && $departmentScores->isEmpty()) {
                abort(404);
            }
            $selected = $report === 'department' ? $departmentScores : ($report === 'leaders' ? $scores->where('level', 'leader')->values() : collect());
            $columns = $report === 'department' ? $period->periodActivities()
                ->where(fn ($query) => $query->where('is_active', true)->orWhere('magang_is_active', true))
                ->orderBy('sort_order')->get()->map(fn ($activity): array => ['id' => $activity->getKey(), 'name' => $activity->activity_name_snapshot])->values() : collect();
            if ($report === 'department') {
                $selected = $selected->map(fn (array $score): array => $this->reportRow($score, $columns));
            }
            $teamAverages = $scores->groupBy(fn (array $score): string => $score['leader_user_id'] ?? 'unassigned')
                ->map(fn (Collection $group): float => round($group->avg('final_percentage') ?? 0, 2));
            if ($report === 'leaders') {
                $sort = $filters['sort'] ?? 'individual';
                $collator = class_exists(\Collator::class) ? new \Collator('id') : null;
                $selected = $selected->sort(function (array $left, array $right) use ($sort, $teamAverages, $collator): int {
                    if ($sort !== 'name') {
                        $a = $sort === 'team' ? $teamAverages->get($left['user_id']) : $left['final_percentage'];
                        $b = $sort === 'team' ? $teamAverages->get($right['user_id']) : $right['final_percentage'];
                        if ($a === null && $b !== null) return 1;
                        if ($a !== null && $b === null) return -1;
                        if ($a !== null && $b !== null && round((float) $a, 1) !== round((float) $b, 1)) return (float) $b <=> (float) $a;
                    }
                    return $collator ? $collator->compare($left['name'], $right['name']) : strcasecmp($left['name'], $right['name']);
                })->values();
            }
            $title = match ($report) {
                'department' => 'Rekap Departemen: '.($departmentScores->first()['department'] ?? 'Tanpa departemen'),
                'leaders' => 'Rekap Leader',
                'staff' => 'Peringkat Staff Ikhwan dan Akhwat',
            };
            $rankings = $ranking->forScores($scores);
            $signatories = $this->signatoriesForPeriod($period);
            $verification = $this->summaryVerification($period, $title, [$report, $departmentId], [
                $report, $departmentId, $report === 'leaders' ? ($filters['sort'] ?? 'individual') : null,
                $selected, $columns, $report === 'staff' ? $rankings : [],
                $report === 'leaders' ? $teamAverages->only($selected->pluck('user_id')->all()) : [], $signatories,
            ]);
            return Pdf::loadView('pdf.lks-scoped-summary', [
                'period' => $period, 'title' => $title, 'report' => $report, 'rows' => $selected, 'activityColumns' => $columns,
                'rankings' => $rankings, 'teamAverages' => $teamAverages,
                'organizationName' => config('lks-export.organization_name'), 'logoPath' => $this->logoPath(), 'generatedAt' => now()->format('d-m-Y H:i'),
                'signatories' => $signatories, 'signatureDate' => $this->signatureDate($period),
                'verification' => $verification, 'verificationQrDataUri' => $verification ? $this->verificationQrDataUri(route('lks.verification.summary', $verification)) : null,
            ])->setPaper('a4', 'landscape')->download($this->fileName('rekap-lks', $period->name.'-'.$title));
        }
        $activityColumns = $period->periodActivities()
            ->where(fn ($query) => $query->where('is_active', true)->orWhere('magang_is_active', true))
            ->orderBy('sort_order')
            ->get()
            ->map(fn ($activity): array => ['id' => $activity->getKey(), 'name' => $activity->activity_name_snapshot])
            ->values();
        $rows = $scores->map(fn (array $score): array => $this->reportRow($score, $activityColumns));
        $rankings = $ranking->forScores($scores);
        $signatories = $this->signatoriesForPeriod($period);
        $verification = $this->summaryVerification($period, 'Rekap seluruh organisasi', ['all', null], [$rows, $activityColumns, $rankings, $signatories]);

        return Pdf::loadView('pdf.lks-period-summary', [
            'period' => $period,
            'organizationName' => config('lks-export.organization_name'),
            'logoPath' => $this->logoPath(),
            'summary' => [
                'participant_count' => $rows->count(),
                'average_percentage' => round($rows->avg('final_percentage') ?? 0, 2),
                'tuntas_count' => $rows->where('final_status', 'tuntas')->count(),
                'belum_tuntas_count' => $rows->where('final_status', 'belum_tuntas')->count(),
                'departments' => $calculator->departmentSummary($scores)->sortByDesc('average_percentage')->values(),
            ],
            'activityColumns' => $activityColumns,
            'rows' => $rows,
            'rankings' => $rankings,
            'signatories' => $signatories,
            'verification' => $verification,
            'verificationQrDataUri' => $verification ? $this->verificationQrDataUri(route('lks.verification.summary', $verification)) : null,
            'signatureDate' => $this->signatureDate($period),
            'generatedAt' => now()->format('d-m-Y H:i'),
        ])->setPaper('a4', 'landscape')->download($this->fileName('rekap-lks', $period->name));
    }

    private function individualPdf(LksPeriod $period, PeriodParticipantSnapshot $participant, LksScoreCalculator $calculator)
    {
        $score = $calculator->calculate($participant);
        $signatories = $this->signatoriesForPeriod($period);
        $verification = $period->status === 'closed'
            ? $this->issueVerification($period, $participant)
            : null;

        return Pdf::loadView('pdf.lks-individual', [
            'period' => $period,
            'organizationName' => config('lks-export.organization_name'),
            'logoPath' => $this->logoPath(),
            'kotagedeJewelleryLogoPath' => $this->kotagedeJewelleryLogoPath(),
            'report' => $this->reportRow($score),
            'signatories' => $signatories,
            'signatureDate' => $this->signatureDate($period),
            'generatedAt' => now()->format('d-m-Y H:i'),
            'verification' => $verification,
            'verificationQrDataUri' => $verification === null ? null : $this->verificationQrDataUri(route('lks.verification.show', $verification)),
        ])->setPaper('a4', 'portrait')->download($this->fileName('lks', $period->name.'-'.$score['name']));
    }

    private function issueVerification(LksPeriod $period, PeriodParticipantSnapshot $participant): LksDocumentVerification
    {
        return LksDocumentVerification::query()->firstOrCreate(
            ['period_id' => $period->getKey(), 'participant_id' => $participant->getKey()],
            function (): array {
                $token = Str::lower(Str::random(40));

                return [
                    'public_token' => $token,
                    'document_code' => 'LKS-'.Str::upper(Str::random(10)),
                    'issued_at' => now(),
                ];
            },
        );
    }

    private function summaryVerification(LksPeriod $period, string $title, array $scope, array $content): ?LksSummaryVerification
    {
        if ($period->status !== 'closed') return null;

        $logoPath = $this->logoPath();
        $logoHash = $logoPath === null ? null : hash_file('sha256', $logoPath);
        $fingerprint = hash('sha256', json_encode([$title, $period->name, $period->start_date->toDateString(), $period->end_date->toDateString(), config('lks-export.organization_name'), $this->signatureDate($period), $logoHash, $content], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
        $scopeKey = hash('sha256', json_encode($scope, JSON_THROW_ON_ERROR));

        return LksSummaryVerification::query()->firstOrCreate(
            ['period_id' => $period->getKey(), 'content_fingerprint' => $fingerprint],
            ['report_title' => $title, 'scope_key' => $scopeKey, 'public_token' => Str::lower(Str::random(40)), 'document_code' => 'LKS-'.Str::upper(Str::random(10)), 'issued_at' => now()],
        );
    }

    private function verificationQrDataUri(string $url): string
    {
        $renderer = new ImageRenderer(new RendererStyle(96), new SvgImageBackEnd());
        $svg = (new Writer($renderer))->writeString($url);

        return 'data:image/svg+xml;base64,'.base64_encode($svg);
    }

    /** @param array<string, mixed> $score
     *  @param Collection<int, array{id: string, name: string}> $activityColumns
     *  @return array<string, mixed>
     */
    private function reportRow(array $score, ?Collection $activityColumns = null): array
    {
        $activities = collect($score['activities']);
        $byActivity = $activities->keyBy('id');
        $columns = $activityColumns ?? $activities->map(fn (array $activity): array => ['id' => $activity['id'], 'name' => $activity['name']]);
        $totalScore = round($activities->sum('percentage'), 2);

        return [
            ...$score,
            'activities' => $columns->map(fn (array $activity): ?array => $byActivity->get($activity['id']))->all(),
            'total_score' => $totalScore,
            'maximum_score' => $activities->count() * 100,
            'level_label' => $score['level'] ?? null,
        ];
    }

    /** @return list<array{role: string, title: string, name: string}> */
    private function signatoriesForPeriod(LksPeriod $period): array
    {
        $snapshot = collect($period->signatories_snapshot ?? []);
        $signatories = $snapshot->isNotEmpty()
            ? $snapshot
            : DocumentSignatory::query()
                ->orderByRaw("CASE role WHEN 'general_manager' THEN 1 ELSE 2 END")
                ->get(['role', 'title', 'name'])
                ->map(fn (DocumentSignatory $signatory): array => $signatory->only(['role', 'title', 'name']));

        return $signatories
            ->map(fn (array $signatory): array => [
                'role' => $signatory['role'],
                'title' => $signatory['title'],
                'name' => $signatory['name'] ?: 'Belum dikonfigurasi',
            ])->all();
    }

    private function signatureDate(LksPeriod $period): string
    {
        return config('lks-export.document_location').', '.$period->end_date->copy()->locale('id')->translatedFormat('j F Y');
    }

    private function logoPath(): ?string
    {
        $path = public_path('brand/yayasan-riyadhul-jannah.png');

        return is_file($path) ? $path : null;
    }

    private function kotagedeJewelleryLogoPath(): ?string
    {
        $path = public_path('brand/kotagede-jewellery.png');

        return is_file($path) ? $path : null;
    }

    private function ensureExportable(LksPeriod $period): void
    {
        abort_unless(in_array($period->status, ['active', 'closed'], true), 404);
    }

    private function fileName(string $prefix, string $name): string
    {
        return Str::slug("{$prefix}-{$name}").'.pdf';
    }
}
