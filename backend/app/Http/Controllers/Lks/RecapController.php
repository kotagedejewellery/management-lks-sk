<?php

namespace App\Http\Controllers\Lks;

use App\Http\Controllers\Controller;
use App\Models\Department;
use App\Models\LksPeriod;
use App\Services\LksParticipantRanking;
use App\Services\LksScoreCalculator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class RecapController extends Controller
{
    public function __invoke(Request $request, LksScoreCalculator $calculator, LksParticipantRanking $ranking): JsonResponse
    {
        $viewer = $request->user();
        $personalScope = $request->query('scope') === 'personal' && ! $viewer->isAdmin();
        $periods = LksPeriod::query()->whereIn('status', ['active', 'closed']);

        if ($personalScope || (! $viewer->isAdmin() && ! $viewer->hasRole('leader'))) {
            $periods->whereHas('participants', fn ($participants) => $participants->where('user_id', $viewer->getKey()));
        } elseif (! $viewer->isAdmin() && $viewer->hasRole('leader')) {
            $periods->whereHas('participants', fn ($participants) => $participants
                ->where('leader_user_id_snapshot', $viewer->getKey())
                ->where('user_id', '!=', $viewer->getKey()));
        }

        $periodOptions = (clone $periods)
            ->orderByRaw("case when status = 'active' then 0 else 1 end")
            ->orderByDesc('end_date')
            ->get(['id', 'name', 'status', 'start_date', 'end_date'])
            ->map(fn (LksPeriod $period): array => [
                'id' => $period->getKey(),
                'name' => $period->name,
                'status' => $period->status,
            ])
            ->values();

        $period = isset($request->period_id)
            ? $periods->findOrFail($request->period_id)
            : $periods
                ->orderByRaw("case when status = 'active' then 0 else 1 end")
                ->orderByDesc('end_date')
                ->firstOrFail();

        if ($viewer->isAdmin()) {
            $scores = $calculator->calculatePeriod($period);
        } elseif ($personalScope || ! $viewer->hasRole('leader')) {
            $scores = $calculator->calculatePeriod($period, userId: $viewer->getKey());
        } elseif ($viewer->hasRole('leader')) {
            $scores = $calculator->calculatePeriod($period, leaderUserId: $viewer->getKey());
        }

        $activitiesById = $period->periodActivities->keyBy('id');
        $scores = $scores->map(function (array $score) use ($activitiesById): array {
            $score['activities'] = $score['activities']->map(function (array $activity) use ($activitiesById, $score): array {
                $rule = $activitiesById->get($activity['id']);
                $activity['configured_target_count'] = $score['category'] === 'magang'
                    ? ($rule->magang_target_count ?? $rule->target_count)
                    : $rule->target_count;

                return $activity;
            });

            return $score;
        });

        return response()->json(['data' => [
            'period' => [
                'id' => $period->getKey(),
                'name' => $period->name,
                'status' => $period->status,
                'start_date' => $period->start_date->toDateString(),
                'end_date' => $period->end_date->toDateString(),
                'closed_at' => $period->closed_at?->toIso8601String(),
                'leader_passing_threshold' => $period->final_passing_threshold,
                'staff_passing_threshold' => $period->staff_passing_threshold,
                'magang_passing_threshold' => $period->magang_passing_threshold,
            ],
            'periods' => $periodOptions,
            'participants' => $scores->values(),
            'rankings' => $ranking->forScores($scores),
            'summary' => [
                'participant_count' => $scores->count(),
                'average_percentage' => round($scores->avg('final_percentage') ?? 0, 2),
                'tuntas_count' => $scores->where('final_status', 'tuntas')->count(),
                'belum_tuntas_count' => $scores->where('final_status', 'belum_tuntas')->count(),
                'departments' => $viewer->isAdmin() ? $calculator->departmentSummary($scores) : [],
                'recording_started_count' => $scores->filter(fn (array $score): bool => collect($score['activities'])->sum('completed_count') > 0)->count(),
                'activity_averages' => $viewer->isAdmin() ? $this->activityAverages($scores)->values() : [],
            ],
        ]]);
    }

    public function departmentTrends(Request $request, LksScoreCalculator $calculator): JsonResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);
        $selectedPeriodId = $request->validate(['period_id' => ['nullable', 'uuid']])['period_id'] ?? null;

        $departmentOptions = Department::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name'])
            ->map(fn (Department $department): array => ['id' => $department->getKey(), 'name' => $department->name])
            ->values();

        $periodQuery = LksPeriod::query()
            ->whereIn('status', ['active', 'closed']);
        $allPeriodQuery = clone $periodQuery;

        if ($selectedPeriodId !== null) {
            $selectedPeriod = (clone $periodQuery)->findOrFail($selectedPeriodId);
            $periodQuery->where(function ($query) use ($selectedPeriod): void {
                $query
                    ->where('start_date', '<', $selectedPeriod->start_date)
                    ->orWhere(function ($query) use ($selectedPeriod): void {
                        $query
                            ->where('start_date', $selectedPeriod->start_date)
                            ->where('id', '<=', $selectedPeriod->getKey());
                    });
            });
        }

        $periods = $periodQuery
            ->orderByDesc('start_date')
            ->orderByDesc('id')
            ->limit(6)
            ->get()
            ->sortBy(fn (LksPeriod $period): string => $period->start_date->toDateString().'|'.$period->getKey());

        $oldestPeriod = $periods->first();
        $newestPeriod = $periods->last();
        $olderAnchorId = $oldestPeriod
            ? (clone $allPeriodQuery)->where(function ($query) use ($oldestPeriod): void {
                $query
                    ->where('start_date', '<', $oldestPeriod->start_date)
                    ->orWhere(function ($query) use ($oldestPeriod): void {
                        $query
                            ->where('start_date', $oldestPeriod->start_date)
                            ->where('id', '<', $oldestPeriod->getKey());
                    });
            })->orderByDesc('start_date')->orderByDesc('id')->value('id')
            : null;
        $newerAnchorId = $newestPeriod
            ? (clone $allPeriodQuery)->where(function ($query) use ($newestPeriod): void {
                $query
                    ->where('start_date', '>', $newestPeriod->start_date)
                    ->orWhere(function ($query) use ($newestPeriod): void {
                        $query
                            ->where('start_date', $newestPeriod->start_date)
                            ->where('id', '>', $newestPeriod->getKey());
                    });
            })->orderBy('start_date')->orderBy('id')->limit(6)->pluck('id')->last()
            : null;

        $trends = $periods
            ->map(function (LksPeriod $period) use ($calculator): array {
                $scores = $calculator->calculatePeriod($period);

                return [
                    'period' => [
                        'id' => $period->getKey(),
                        'name' => $period->name,
                        'status' => $period->status,
                        'start_date' => $period->start_date->toDateString(),
                        'end_date' => $period->end_date->toDateString(),
                    ],
                    'departments' => $calculator->departmentSummary($scores)->values(),
                    'groups' => [
                        'department' => $this->groupSummary($scores, 'department')->values(),
                        'leader' => $this->groupSummary($scores, 'leader')->values(),
                        'leader_individual' => $scores->filter(fn (array $score): bool => $score['level'] === 'leader')
                            ->map(fn (array $score): array => [
                                'id' => $score['user_id'], 'name' => $score['name'],
                                'average_percentage' => $score['final_percentage'], 'participant_count' => 1,
                            ])->values(),
                        'gender' => $this->groupSummary($scores, 'gender')->values(),
                        'category' => $this->groupSummary($scores, 'category')->values(),
                    ],
                ];
            })
            ->values();

        return response()->json([
            'data' => $trends,
            'meta' => [
                'department_options' => $departmentOptions,
                'trend_window' => [
                    'total_periods' => (clone $allPeriodQuery)->count(),
                    'older_anchor_id' => $olderAnchorId,
                    'newer_anchor_id' => $newerAnchorId,
                ],
            ],
        ]);
    }

    public function roleTrends(Request $request, LksScoreCalculator $calculator): JsonResponse
    {
        $viewer = $request->user();
        abort_if($viewer->isAdmin(), 403);

        $leaderScope = $viewer->hasRole('leader');
        $periods = LksPeriod::query()->whereIn('status', ['active', 'closed']);

        if ($leaderScope) {
            $periods->whereHas('participants', fn ($participants) => $participants
                ->where('leader_user_id_snapshot', $viewer->getKey())
                ->where('user_id', '!=', $viewer->getKey()));
        } else {
            $periods->whereHas('participants', fn ($participants) => $participants->where('user_id', $viewer->getKey()));
        }

        $trends = $periods->orderByDesc('start_date')
            ->limit(6)
            ->get()
            ->sortBy('start_date')
            ->map(function (LksPeriod $period) use ($calculator, $leaderScope, $viewer): array {
                $scores = $leaderScope
                    ? $calculator->calculatePeriod($period, leaderUserId: $viewer->getKey())
                    : $calculator->calculatePeriod($period, userId: $viewer->getKey());

                return [
                    'period' => [
                        'id' => $period->getKey(),
                        'name' => $period->name,
                        'status' => $period->status,
                        'start_date' => $period->start_date->toDateString(),
                        'end_date' => $period->end_date->toDateString(),
                    ],
                    'participant_count' => $scores->count(),
                    'average_percentage' => $scores->isEmpty() ? null : round($scores->avg('final_percentage'), 2),
                ];
            })
            ->values();

        return response()->json(['data' => $trends]);
    }

    /** @return Collection<int, array{id: string, name: string, participant_count: int, average_percentage: float, tuntas_count: int}> */
    private function groupSummary(Collection $scores, string $dimension): Collection
    {
        return $scores->groupBy(function (array $score) use ($dimension): string {
            return match ($dimension) {
                'leader' => $score['leader_user_id'] ?? 'unassigned',
                'gender' => $score['gender'] ?? 'unknown',
                'category' => $score['category'] ?? 'regular',
                default => $score['department_id'] ?? 'unassigned',
            };
        })->map(function (Collection $group, string $id) use ($dimension): array {
            $first = $group->first();
            $name = match ($dimension) {
                'leader' => $first['leader'] ?? 'Belum ditetapkan',
                'gender' => ['ikhwan' => 'Ikhwan', 'akhwat' => 'Akhwat'][$id] ?? 'Tidak dicatat',
                'category' => $id === 'magang' ? 'Magang' : 'Reguler',
                default => $first['department'] ?? 'Tanpa departemen',
            };

            return [
                'id' => $id,
                'name' => $name,
                'participant_count' => $group->count(),
                'average_percentage' => round($group->avg('final_percentage') ?? 0, 2),
                'tuntas_count' => $group->where('final_status', 'tuntas')->count(),
            ];
        })->sortByDesc('average_percentage')->values();
    }

    /** @return Collection<int, array{id: string, name: string, average_percentage: float, participant_count: int}> */
    private function activityAverages(Collection $scores): Collection
    {
        return $scores->flatMap(fn (array $score) => $score['activities'])
            ->groupBy('id')
            ->map(function (Collection $activities, string $id): array {
                $first = $activities->first();

                return [
                    'id' => $id,
                    'name' => $first['name'],
                    'average_percentage' => round($activities->avg('percentage') ?? 0, 2),
                    'participant_count' => $activities->count(),
                ];
            })
            ->sortBy('average_percentage')
            ->values();
    }
}
