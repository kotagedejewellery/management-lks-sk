<?php

namespace App\Http\Controllers\Lks;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\CalendarHoliday;
use App\Models\LksActivity;
use App\Models\LksPeriod;
use App\Models\PeriodActivity;
use App\Models\PeriodHolidaySnapshot;
use App\Models\PeriodMenstruationDispensation;
use Illuminate\Support\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PeriodConfigurationController extends Controller
{
    private const MAGANG_APPLICABLE_LEVELS = ['staff'];

    public function index(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);
        $periodSearch = trim((string) $request->query('period_search', ''));
        $activitySearch = trim((string) $request->query('activity_search', ''));
        $calendarYear = (int) $request->query('calendar_year', now()->year);
        $calendarYear = $calendarYear >= 2000 && $calendarYear <= 2100 ? $calendarYear : now()->year;
        $periods = LksPeriod::query()
            ->with(['periodActivities', 'holidaySnapshots'])
            ->when($periodSearch !== '', fn ($query) => $query->where(function ($query) use ($periodSearch) {
                $query->where('name', 'ilike', "%{$periodSearch}%")
                    ->orWhere('status', 'ilike', "%{$periodSearch}%");
            }))
            ->latest('start_date')
            ->paginate(25, ['*'], 'period_page');
        $activities = LksActivity::query()
            ->with(['periodActivities.period'])
            ->when($activitySearch !== '', fn ($query) => $query->where(function ($query) use ($activitySearch) {
                $query->where('name', 'ilike', "%{$activitySearch}%")
                    ->orWhere('code', 'ilike', "%{$activitySearch}%");
            }))
            ->orderBy('sort_order')
            ->orderBy('name')
            ->paginate(25, ['*'], 'activity_page');

        return response()->json(['data' => [
            'periods' => $periods->items(),
            'period_pagination' => $this->pagination($periods),
            'period_options' => LksPeriod::query()->with(['periodActivities', 'holidaySnapshots'])->latest('start_date')->get(),
            'activities' => $activities->items(),
            'activity_pagination' => $this->pagination($activities),
            'activity_options' => LksActivity::query()->orderBy('sort_order')->orderBy('name')->get(),
            'calendar_year' => $calendarYear,
            'calendar_holidays' => CalendarHoliday::query()
                ->whereYear('holiday_date', $calendarYear)
                ->orderBy('holiday_date')
                ->get(),
        ]]);
    }

    public function storePeriod(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'final_passing_threshold' => ['nullable', 'numeric', 'between:0,100'],
            'staff_passing_threshold' => ['nullable', 'numeric', 'between:0,100'],
            'magang_passing_threshold' => ['nullable', 'numeric', 'between:0,100'],
        ]);
        $data['staff_passing_threshold'] ??= 85;
        $data['magang_passing_threshold'] ??= 75;
        $data['created_by'] = $request->user()->getKey();

        $period = DB::transaction(function () use ($data): LksPeriod {
            $period = LksPeriod::create($data);

            LksActivity::query()
                ->where(fn ($query) => $query->where('is_active', true)->orWhere('default_magang_is_active', true))
                ->whereNotNull('default_target_count')
                ->orderBy('sort_order')
                ->each(function (LksActivity $activity) use ($period): void {
                    $this->snapshotMasterActivity($period, $activity);
                });

            CalendarHoliday::query()
                ->whereBetween('holiday_date', [$period->start_date, $period->end_date])
                ->orderBy('holiday_date')
                ->each(fn (CalendarHoliday $holiday) => $period->holidaySnapshots()->create([
                    'holiday_date' => $holiday->holiday_date,
                    'name' => $holiday->name,
                    'type' => $holiday->type,
                ]));

            return $period;
        });

        return response()->json(['data' => $period->load(['periodActivities', 'holidaySnapshots'])], 201);
    }

    public function syncPeriodActivities(Request $request, LksPeriod $period): JsonResponse
    {
        $this->ensureAdmin($request);
        if ($period->status !== 'draft') {
            throw ValidationException::withMessages(['period' => 'Aktivitas master hanya dapat disinkronkan ke periode draft.']);
        }

        $addedCount = DB::transaction(function () use ($period, $request): int {
            $added = LksActivity::query()
                ->where(fn ($query) => $query->where('is_active', true)->orWhere('default_magang_is_active', true))
                ->whereNotNull('default_target_count')
                ->whereNotIn('code', $period->periodActivities()->select('activity_code_snapshot'))
                ->orderBy('sort_order')
                ->get()
                ->filter(fn (LksActivity $activity): bool => $this->snapshotMasterActivity($period, $activity)->wasRecentlyCreated)
                ->count();

            if ($added > 0) {
                AuditLog::create([
                    'actor_user_id' => $request->user()->getKey(),
                    'event' => 'period.activities.synced',
                    'auditable_type' => $period->getMorphClass(),
                    'auditable_id' => $period->getKey(),
                    'after_data' => ['added_count' => $added],
                ]);
            }

            return $added;
        });

        return response()->json(['data' => ['added_count' => $addedCount]]);
    }

    public function storeActivity(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);
        $data = $request->validate([
            'code' => ['required', 'string', 'max:50', 'unique:lks_activities,code'],
            'name' => ['required', 'string', 'max:150'],
            'description' => ['nullable', 'string'],
            'default_target_count' => ['required', 'integer', 'min:1'],
            'default_minimum_target_count' => ['required', 'integer', 'min:1'],
            'default_magang_target_count' => ['nullable', 'integer', 'min:1'],
            'default_magang_minimum_target_count' => ['nullable', 'integer', 'min:1'],
            'default_max_per_week' => ['nullable', 'integer', 'min:1'],
            'default_magang_max_per_week' => ['nullable', 'integer', 'min:1'],
            'default_allowed_weekdays' => ['nullable', 'array'],
            'default_allowed_weekdays.*' => ['integer', 'between:1,7', 'distinct'],
            'default_magang_allowed_weekdays' => ['nullable', 'array'],
            'default_magang_allowed_weekdays.*' => ['integer', 'between:1,7', 'distinct'],
            'default_applicable_genders' => ['required', 'array', 'min:1'],
            'default_applicable_genders.*' => ['in:ikhwan,akhwat', 'distinct'],
            'default_magang_applicable_genders' => ['nullable', 'array', 'min:1'],
            'default_magang_applicable_genders.*' => ['in:ikhwan,akhwat', 'distinct'],
            'default_applicable_levels' => ['required', 'array', 'min:1'],
            'default_applicable_levels.*' => ['in:leader,staff', 'distinct'],
            'default_magang_applicable_levels' => ['nullable', 'array', 'min:1'],
            'default_magang_applicable_levels.*' => ['in:leader,staff', 'distinct'],
            'default_menstruation_exempt' => ['nullable', 'boolean'],
            'default_magang_menstruation_exempt' => ['nullable', 'boolean'],
            'default_magang_is_active' => ['nullable', 'boolean'],
        ]);
        $data['default_menstruation_exempt'] ??= false;
        $data['default_magang_applicable_levels'] = self::MAGANG_APPLICABLE_LEVELS;
        $this->ensureMinimumDoesNotExceedTarget($data['default_minimum_target_count'], $data['default_target_count']);
        $this->completeMagangTargets($data, 'default_');
        $this->completeMagangRules($data, 'default_');
        $data = $this->serializeMasterRules($data);
        $data['sort_order'] = ((int) LksActivity::query()->max('sort_order')) + 1;
        $activity = LksActivity::create($data);

        return response()->json(['data' => $activity], 201);
    }

    public function updatePeriod(Request $request, LksPeriod $period): JsonResponse
    {
        $this->ensureAdmin($request);
        if ($period->status !== 'draft') {
            throw ValidationException::withMessages(['period' => 'Hanya periode draft yang dapat diubah.']);
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'final_passing_threshold' => ['required', 'numeric', 'between:0,100'],
            'staff_passing_threshold' => ['required', 'numeric', 'between:0,100'],
            'magang_passing_threshold' => ['nullable', 'numeric', 'between:0,100'],
        ]);
        $data['magang_passing_threshold'] ??= $period->magang_passing_threshold ?? 75;
        $rangeChanged = $period->start_date->toDateString() !== $data['start_date']
            || $period->end_date->toDateString() !== $data['end_date'];

        DB::transaction(function () use ($period, $data, $rangeChanged): void {
            $period->update($data);
            if (! $rangeChanged) {
                return;
            }

            $period->holidaySnapshots()
                ->whereNotBetween('holiday_date', [$period->start_date, $period->end_date])
                ->delete();

            CalendarHoliday::query()
                ->whereBetween('holiday_date', [$period->start_date, $period->end_date])
                ->each(fn (CalendarHoliday $holiday) => $period->holidaySnapshots()->firstOrCreate(
                    ['holiday_date' => $holiday->holiday_date],
                    ['name' => $holiday->name, 'type' => $holiday->type],
                ));
        });

        return response()->json([
            'data' => $period->refresh()->load('periodActivities'),
            'meta' => ['calendar_review_required' => $rangeChanged],
        ]);
    }

    public function updateActivity(Request $request, LksActivity $activity): JsonResponse
    {
        $this->ensureAdmin($request);
        $wasActive = $activity->is_active;
        $identityBefore = $activity->only(['code', 'name']);
        $data = $request->validate([
            'code' => ['required', 'string', 'max:50', Rule::unique('lks_activities', 'code')->ignore($activity)],
            'name' => ['required', 'string', 'max:150'],
            'is_active' => ['required', 'boolean'],
            'default_target_count' => ['required', 'integer', 'min:1'],
            'default_minimum_target_count' => ['required', 'integer', 'min:1'],
            'default_magang_target_count' => ['nullable', 'integer', 'min:1'],
            'default_magang_minimum_target_count' => ['nullable', 'integer', 'min:1'],
            'default_max_per_week' => ['nullable', 'integer', 'min:1'],
            'default_magang_max_per_week' => ['nullable', 'integer', 'min:1'],
            'default_allowed_weekdays' => ['nullable', 'array'],
            'default_allowed_weekdays.*' => ['integer', 'between:1,7', 'distinct'],
            'default_magang_allowed_weekdays' => ['nullable', 'array'],
            'default_magang_allowed_weekdays.*' => ['integer', 'between:1,7', 'distinct'],
            'default_applicable_genders' => ['required', 'array', 'min:1'],
            'default_applicable_genders.*' => ['in:ikhwan,akhwat', 'distinct'],
            'default_magang_applicable_genders' => ['nullable', 'array', 'min:1'],
            'default_magang_applicable_genders.*' => ['in:ikhwan,akhwat', 'distinct'],
            'default_applicable_levels' => ['required', 'array', 'min:1'],
            'default_applicable_levels.*' => ['in:leader,staff', 'distinct'],
            'default_magang_applicable_levels' => ['nullable', 'array', 'min:1'],
            'default_magang_applicable_levels.*' => ['in:leader,staff', 'distinct'],
            'default_menstruation_exempt' => ['nullable', 'boolean'],
            'default_magang_menstruation_exempt' => ['nullable', 'boolean'],
            'default_magang_is_active' => ['nullable', 'boolean'],
        ]);
        $this->ensureActivityCodeIsMutable($activity, $data['code']);
        $data['default_menstruation_exempt'] ??= $activity->default_menstruation_exempt;
        $data['default_magang_applicable_levels'] = self::MAGANG_APPLICABLE_LEVELS;
        $this->ensureMinimumDoesNotExceedTarget($data['default_minimum_target_count'], $data['default_target_count']);
        $this->completeMagangTargets($data, 'default_');
        $this->completeMagangRules($data, 'default_');
        $data = $this->serializeMasterRules($data);
        $activity->update($data);
        $this->recordActivityIdentityChange($request, $activity, $identityBefore);
        if ($wasActive !== $activity->is_active) {
            AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => $activity->is_active ? 'activity.reactivated' : 'activity.deactivated', 'auditable_type' => $activity->getMorphClass(), 'auditable_id' => $activity->getKey(), 'before_data' => ['is_active' => $wasActive], 'after_data' => ['is_active' => $activity->is_active]]);
        }

        return response()->json(['data' => $activity->refresh()]);
    }

    public function updateActivityIdentity(Request $request, LksActivity $activity): JsonResponse
    {
        $this->ensureAdmin($request);
        $data = $request->validate([
            'code' => ['required', 'string', 'max:50', Rule::unique('lks_activities', 'code')->ignore($activity)],
            'name' => ['required', 'string', 'max:150'],
        ]);
        $before = $activity->only(['code', 'name']);
        $this->ensureActivityCodeIsMutable($activity, $data['code']);
        $activity->update($data);
        $this->recordActivityIdentityChange($request, $activity, $before);

        return response()->json(['data' => $activity->refresh()]);
    }

    public function updateActivityRule(Request $request, LksActivity $activity, string $category): JsonResponse
    {
        $this->ensureAdmin($request);

        if ($category === 'magang') {
            $data = $request->validate([
                'default_magang_target_count' => ['required', 'integer', 'min:1'],
                'default_magang_minimum_target_count' => ['required', 'integer', 'min:1'],
                'default_magang_max_per_week' => ['nullable', 'integer', 'min:1'],
                'default_magang_allowed_weekdays' => ['nullable', 'array'],
                'default_magang_allowed_weekdays.*' => ['integer', 'between:1,7', 'distinct'],
                'default_magang_applicable_genders' => ['required', 'array', 'min:1'],
                'default_magang_applicable_genders.*' => ['in:ikhwan,akhwat', 'distinct'],
                'default_magang_applicable_levels' => ['required', 'array', 'min:1'],
                'default_magang_applicable_levels.*' => ['in:leader,staff', 'distinct'],
                'default_magang_menstruation_exempt' => ['nullable', 'boolean'],
                'default_magang_is_active' => ['nullable', 'boolean'],
            ]);
            $data['default_magang_menstruation_exempt'] ??= $activity->default_magang_menstruation_exempt;
            $data['default_magang_is_active'] ??= $activity->default_magang_is_active;
            $data['default_magang_applicable_levels'] = self::MAGANG_APPLICABLE_LEVELS;
            $this->ensureMinimumDoesNotExceedTarget($data['default_magang_minimum_target_count'], $data['default_magang_target_count']);
            $activity->update($this->serializeRuleArrays($data, [
                'default_magang_allowed_weekdays', 'default_magang_applicable_genders', 'default_magang_applicable_levels',
            ]));

            return response()->json(['data' => $activity->refresh()]);
        }

        $wasActive = $activity->is_active;
        $data = $request->validate([
            'default_target_count' => ['required', 'integer', 'min:1'],
            'default_minimum_target_count' => ['required', 'integer', 'min:1'],
            'default_max_per_week' => ['nullable', 'integer', 'min:1'],
            'default_allowed_weekdays' => ['nullable', 'array'],
            'default_allowed_weekdays.*' => ['integer', 'between:1,7', 'distinct'],
            'default_applicable_genders' => ['required', 'array', 'min:1'],
            'default_applicable_genders.*' => ['in:ikhwan,akhwat', 'distinct'],
            'default_applicable_levels' => ['required', 'array', 'min:1'],
            'default_applicable_levels.*' => ['in:leader,staff', 'distinct'],
            'default_menstruation_exempt' => ['nullable', 'boolean'],
            'is_active' => ['required', 'boolean'],
        ]);
        $data['default_menstruation_exempt'] ??= $activity->default_menstruation_exempt;
        $this->ensureMinimumDoesNotExceedTarget($data['default_minimum_target_count'], $data['default_target_count']);
        $activity->update($this->serializeRuleArrays($data, [
            'default_allowed_weekdays', 'default_applicable_genders', 'default_applicable_levels',
        ]));
        if ($wasActive !== $activity->is_active) {
            AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => $activity->is_active ? 'activity.reactivated' : 'activity.deactivated', 'auditable_type' => $activity->getMorphClass(), 'auditable_id' => $activity->getKey(), 'before_data' => ['is_active' => $wasActive], 'after_data' => ['is_active' => $activity->is_active]]);
        }

        return response()->json(['data' => $activity->refresh()]);
    }

    public function storeCalendarHoliday(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);
        $data = $request->validate([
            'holiday_date' => ['required', 'date', 'unique:calendar_holidays,holiday_date'],
            'name' => ['required', 'string', 'max:150'],
            'type' => ['required', Rule::in(['public_holiday', 'collective_leave'])],
        ]);
        $holiday = CalendarHoliday::create($data);
        AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => 'calendar_holiday.created', 'auditable_type' => $holiday->getMorphClass(), 'auditable_id' => $holiday->getKey(), 'after_data' => $holiday->only(['holiday_date', 'name', 'type'])]);

        return response()->json(['data' => $holiday], 201);
    }

    public function importCalendarHolidays(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);
        $data = $request->validate([
            'holidays' => ['required', 'array', 'min:1', 'max:366'],
            'holidays.*.holiday_date' => ['required', 'date', 'distinct'],
            'holidays.*.name' => ['required', 'string', 'max:150'],
            'holidays.*.type' => ['required', Rule::in(['public_holiday', 'collective_leave'])],
        ]);

        DB::transaction(function () use ($request, $data): void {
            $holidays = collect($data['holidays'])
                ->map(fn (array $holiday) => CalendarHoliday::query()->updateOrCreate(['holiday_date' => $holiday['holiday_date']], $holiday));
            AuditLog::create([
                'actor_user_id' => $request->user()->getKey(),
                'event' => 'calendar_holiday.imported',
                'auditable_type' => CalendarHoliday::class,
                'auditable_id' => $holidays->first()->getKey(),
                'after_data' => ['count' => $holidays->count(), 'holiday_ids' => $holidays->map(fn (CalendarHoliday $holiday) => $holiday->getKey())->all()],
            ]);
        });

        return response()->json(['data' => ['count' => count($data['holidays'])]]);
    }

    public function destroyCalendarHoliday(Request $request, CalendarHoliday $holiday): Response
    {
        $this->ensureAdmin($request);
        $before = $holiday->only(['holiday_date', 'name', 'type']);
        $holidayId = $holiday->getKey();
        $holidayType = $holiday->getMorphClass();
        $holiday->delete();
        AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => 'calendar_holiday.deleted', 'auditable_type' => $holidayType, 'auditable_id' => $holidayId, 'before_data' => $before]);

        return response()->noContent();
    }

    public function storePeriodHoliday(Request $request, LksPeriod $period): JsonResponse
    {
        $this->ensureAdmin($request);
        $this->ensureDraftPeriod($period);
        $data = $request->validate([
            'holiday_date' => ['required', 'date', Rule::unique('period_holiday_snapshots', 'holiday_date')->where('period_id', $period->getKey())],
            'name' => ['required', 'string', 'max:150'],
            'type' => ['required', Rule::in(['public_holiday', 'collective_leave'])],
        ]);
        $this->ensureDateIsWithinPeriod($period, $data['holiday_date']);
        $holiday = $period->holidaySnapshots()->create($data);
        AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => 'period_holiday.created', 'auditable_type' => $holiday->getMorphClass(), 'auditable_id' => $holiday->getKey(), 'after_data' => $holiday->only(['holiday_date', 'name', 'type'])]);

        return response()->json(['data' => $holiday], 201);
    }

    public function importPeriodHolidays(Request $request, LksPeriod $period): JsonResponse
    {
        $this->ensureAdmin($request);
        $this->ensureDraftPeriod($period);
        $data = $request->validate([
            'holidays' => ['required', 'array', 'min:1', 'max:366'],
            'holidays.*.holiday_date' => ['required', 'date', 'distinct'],
            'holidays.*.name' => ['required', 'string', 'max:150'],
            'holidays.*.type' => ['required', Rule::in(['public_holiday', 'collective_leave'])],
        ]);

        foreach ($data['holidays'] as $holiday) {
            $this->ensureDateIsWithinPeriod($period, $holiday['holiday_date']);
        }

        DB::transaction(function () use ($request, $period, $data): void {
            foreach ($data['holidays'] as $holiday) {
                $period->holidaySnapshots()->updateOrCreate(['holiday_date' => $holiday['holiday_date']], $holiday);
            }
            AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => 'period_holiday.imported', 'auditable_type' => $period->getMorphClass(), 'auditable_id' => $period->getKey(), 'after_data' => ['count' => count($data['holidays'])]]);
        });

        return response()->json(['data' => ['count' => count($data['holidays'])]]);
    }

    public function importReferenceCalendar(Request $request, LksPeriod $period): JsonResponse
    {
        $this->ensureAdmin($request);
        $this->ensureDraftPeriod($period);
        $holidays = CalendarHoliday::query()
            ->whereBetween('holiday_date', [$period->start_date, $period->end_date])
            ->orderBy('holiday_date')
            ->get(['holiday_date', 'name', 'type']);

        DB::transaction(function () use ($request, $period, $holidays): void {
            foreach ($holidays as $holiday) {
                $period->holidaySnapshots()->updateOrCreate(
                    ['holiday_date' => $holiday->holiday_date],
                    ['name' => $holiday->name, 'type' => $holiday->type],
                );
            }
            AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => 'period_holiday.reference_imported', 'auditable_type' => $period->getMorphClass(), 'auditable_id' => $period->getKey(), 'after_data' => ['count' => $holidays->count()]]);
        });

        return response()->json(['data' => ['count' => $holidays->count()]]);
    }

    public function destroyPeriodHoliday(Request $request, LksPeriod $period, PeriodHolidaySnapshot $holiday): Response
    {
        $this->ensureAdmin($request);
        $this->ensureDraftPeriod($period);
        abort_unless($holiday->period_id === $period->getKey(), 404);
        $before = $holiday->only(['holiday_date', 'name', 'type']);
        $holidayId = $holiday->getKey();
        $holiday->delete();
        AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => 'period_holiday.deleted', 'auditable_type' => $holiday->getMorphClass(), 'auditable_id' => $holidayId, 'before_data' => $before]);

        return response()->noContent();
    }

    public function destroyPeriod(Request $request, LksPeriod $period): Response
    {
        $this->ensureAdmin($request);
        if ($period->status !== 'draft') {
            throw ValidationException::withMessages(['period' => 'Hanya periode draft yang dapat dihapus. Periode aktif atau tertutup disimpan sebagai riwayat.']);
        }
        if ($period->participants()->exists() || $period->periodActivities()->whereHas('checklists')->exists()) {
            throw ValidationException::withMessages(['period' => 'Periode yang sudah memiliki peserta atau checklist tidak dapat dihapus.']);
        }

        $before = $period->only(['id', 'name', 'start_date', 'end_date', 'status']);
        DB::transaction(function () use ($request, $period, $before): void {
            $period->periodActivities()->delete();
            AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => 'period.deleted', 'auditable_type' => $period->getMorphClass(), 'auditable_id' => $period->getKey(), 'before_data' => $before]);
            $period->delete();
        });

        return response()->noContent();
    }

    public function destroyActivity(Request $request, LksActivity $activity): Response
    {
        $this->ensureAdmin($request);
        if ($activity->periodActivities()->whereHas('period', fn ($query) => $query->where('status', '!=', 'draft'))->exists()) {
            throw ValidationException::withMessages(['activity' => 'Aktivitas yang dipakai pada periode aktif atau riwayat tidak dapat dihapus. Nonaktifkan aktivitas ini sebagai gantinya.']);
        }

        $draftPeriodActivities = $activity->periodActivities()->whereHas('period', fn ($query) => $query->where('status', 'draft'));
        if ((clone $draftPeriodActivities)->whereHas('checklists')->exists()) {
            throw ValidationException::withMessages(['activity' => 'Aktivitas yang sudah memiliki checklist tidak dapat dihapus.']);
        }
        $draftPeriodIds = $draftPeriodActivities->pluck('period_id')->all();

        $before = $activity->only(['id', 'code', 'name']);
        DB::transaction(function () use ($request, $activity, $before, $draftPeriodIds): void {
            $activity->periodActivities()->whereIn('period_id', $draftPeriodIds)->delete();
            AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => 'activity.deleted', 'auditable_type' => $activity->getMorphClass(), 'auditable_id' => $activity->getKey(), 'before_data' => $before, 'after_data' => ['removed_from_draft_period_ids' => $draftPeriodIds]]);
            $activity->delete();
        });

        return response()->noContent();
    }

    public function storePeriodActivity(Request $request, LksPeriod $period): JsonResponse
    {
        $this->ensureAdmin($request);
        if ($period->status !== 'draft') {
            throw ValidationException::withMessages(['period' => 'Aktivitas hanya dapat diatur pada periode draft.']);
        }

        $data = $request->validate([
            'activity_id' => ['required', 'uuid', 'exists:lks_activities,id'],
            'target_count' => ['required', 'integer', 'min:1'],
            'minimum_target_count' => ['nullable', 'integer', 'min:1'],
            'magang_target_count' => ['nullable', 'integer', 'min:1'],
            'magang_minimum_target_count' => ['nullable', 'integer', 'min:1'],
            'max_per_week' => ['nullable', 'integer', 'min:1'],
            'magang_max_per_week' => ['nullable', 'integer', 'min:1'],
            'allowed_weekdays' => ['nullable', 'array'],
            'allowed_weekdays.*' => ['integer', 'between:1,7', 'distinct'],
            'magang_allowed_weekdays' => ['nullable', 'array'],
            'magang_allowed_weekdays.*' => ['integer', 'between:1,7', 'distinct'],
            'applicable_genders' => ['nullable', 'array', 'min:1'],
            'applicable_genders.*' => ['in:ikhwan,akhwat', 'distinct'],
            'magang_applicable_genders' => ['nullable', 'array', 'min:1'],
            'magang_applicable_genders.*' => ['in:ikhwan,akhwat', 'distinct'],
            'applicable_levels' => ['nullable', 'array', 'min:1'],
            'applicable_levels.*' => ['in:leader,staff', 'distinct'],
            'magang_applicable_levels' => ['nullable', 'array', 'min:1'],
            'magang_applicable_levels.*' => ['in:leader,staff', 'distinct'],
            'menstruation_exempt' => ['nullable', 'boolean'],
            'magang_menstruation_exempt' => ['nullable', 'boolean'],
            'magang_is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:32767'],
        ]);
        $data['minimum_target_count'] ??= $data['target_count'];
        $this->ensureMinimumDoesNotExceedTarget($data['minimum_target_count'], $data['target_count']);
        $this->completeMagangTargets($data);
        $data['magang_applicable_levels'] = self::MAGANG_APPLICABLE_LEVELS;
        $activity = LksActivity::query()->findOrFail($data['activity_id']);
        $data['menstruation_exempt'] ??= $activity->default_menstruation_exempt;
        $this->completeMagangRules($data);

        if ($period->periodActivities()->where('activity_code_snapshot', $activity->code)->exists()) {
            throw ValidationException::withMessages(['activity_id' => 'Aktivitas ini sudah ada pada periode.']);
        }

        $periodActivity = PeriodActivity::create([
            'period_id' => $period->getKey(),
            'activity_id' => $activity->getKey(),
            'activity_code_snapshot' => $activity->code,
            'activity_name_snapshot' => $activity->name,
            'target_count' => $data['target_count'],
            'minimum_target_count' => $data['minimum_target_count'],
            'magang_target_count' => $data['magang_target_count'],
            'magang_minimum_target_count' => $data['magang_minimum_target_count'],
            'max_per_week' => $data['max_per_week'] ?? null,
            'magang_max_per_week' => $data['magang_max_per_week'],
            'allowed_weekdays' => isset($data['allowed_weekdays'])
                ? '{'.implode(',', $data['allowed_weekdays']).'}'
                : null,
            'applicable_genders' => isset($data['applicable_genders'])
                ? '{'.implode(',', $data['applicable_genders']).'}'
                : null,
            'applicable_levels' => isset($data['applicable_levels'])
                ? '{'.implode(',', $data['applicable_levels']).'}'
                : null,
            'menstruation_exempt' => $data['menstruation_exempt'],
            'magang_allowed_weekdays' => isset($data['magang_allowed_weekdays']) ? '{'.implode(',', $data['magang_allowed_weekdays']).'}' : null,
            'magang_applicable_genders' => isset($data['magang_applicable_genders']) ? '{'.implode(',', $data['magang_applicable_genders']).'}' : null,
            'magang_applicable_levels' => isset($data['magang_applicable_levels']) ? '{'.implode(',', $data['magang_applicable_levels']).'}' : null,
            'magang_menstruation_exempt' => $data['magang_menstruation_exempt'],
            'magang_is_active' => $data['magang_is_active'],
            'weight' => 1,
            'sort_order' => $data['sort_order'] ?? 0,
        ]);

        return response()->json(['data' => $periodActivity], 201);
    }

    public function updatePeriodActivities(Request $request, LksPeriod $period): JsonResponse
    {
        $this->ensureAdmin($request);
        if ($period->status !== 'draft') {
            throw ValidationException::withMessages(['period' => 'Aktivitas hanya dapat diatur pada periode draft.']);
        }

        $data = $request->validate([
            'activities' => ['required', 'array', 'min:1'],
            'activities.*.id' => ['required', 'uuid', 'distinct'],
            'activities.*.target_count' => ['required', 'integer', 'min:1'],
            'activities.*.minimum_target_count' => ['required', 'integer', 'min:1'],
            'activities.*.magang_target_count' => ['nullable', 'integer', 'min:1'],
            'activities.*.magang_minimum_target_count' => ['nullable', 'integer', 'min:1'],
            'activities.*.max_per_week' => ['nullable', 'integer', 'min:1'],
            'activities.*.magang_max_per_week' => ['nullable', 'integer', 'min:1'],
            'activities.*.is_active' => ['required', 'boolean'],
            'activities.*.magang_is_active' => ['nullable', 'boolean'],
            'activities.*.allowed_weekdays' => ['nullable', 'array'],
            'activities.*.allowed_weekdays.*' => ['integer', 'between:1,7', 'distinct'],
            'activities.*.magang_allowed_weekdays' => ['nullable', 'array'],
            'activities.*.magang_allowed_weekdays.*' => ['integer', 'between:1,7', 'distinct'],
            'activities.*.applicable_genders' => ['required', 'array', 'min:1'],
            'activities.*.applicable_genders.*' => ['in:ikhwan,akhwat', 'distinct'],
            'activities.*.magang_applicable_genders' => ['nullable', 'array', 'min:1'],
            'activities.*.magang_applicable_genders.*' => ['in:ikhwan,akhwat', 'distinct'],
            'activities.*.applicable_levels' => ['required', 'array', 'min:1'],
            'activities.*.applicable_levels.*' => ['in:leader,staff', 'distinct'],
            'activities.*.magang_applicable_levels' => ['nullable', 'array', 'min:1'],
            'activities.*.magang_applicable_levels.*' => ['in:leader,staff', 'distinct'],
            'activities.*.menstruation_exempt' => ['nullable', 'boolean'],
            'activities.*.magang_menstruation_exempt' => ['nullable', 'boolean'],
        ]);

        $periodActivities = $period->periodActivities()->whereIn('id', collect($data['activities'])->pluck('id'))->get()->keyBy('id');
        if ($periodActivities->count() !== count($data['activities'])) {
            throw ValidationException::withMessages(['activities' => 'Satu atau lebih aktivitas tidak termasuk dalam periode ini.']);
        }
        $before = $periodActivities->map(fn (PeriodActivity $activity) => [
            'id' => $activity->getKey(),
            'target_count' => $activity->target_count,
            'minimum_target_count' => $activity->minimum_target_count,
            'magang_target_count' => $activity->magang_target_count,
            'magang_minimum_target_count' => $activity->magang_minimum_target_count,
            'max_per_week' => $activity->max_per_week,
            'magang_max_per_week' => $activity->magang_max_per_week,
            'is_active' => $activity->is_active,
            'magang_is_active' => $activity->magang_is_active,
            'allowed_weekdays' => $activity->allowedWeekdays(),
            'magang_allowed_weekdays' => $activity->magangAllowedWeekdays(),
            'applicable_genders' => $activity->applicableGenders(),
            'magang_applicable_genders' => $activity->magangApplicableGenders(),
            'applicable_levels' => $activity->applicableLevels(),
            'magang_applicable_levels' => $activity->magangApplicableLevels(),
            'menstruation_exempt' => $activity->menstruation_exempt,
            'magang_menstruation_exempt' => $activity->magang_menstruation_exempt,
        ])->values()->all();

        foreach ($data['activities'] as $activity) {
            $this->ensureMinimumDoesNotExceedTarget($activity['minimum_target_count'], $activity['target_count']);
            $this->completeMagangTargets($activity);
            $activity['magang_applicable_levels'] = self::MAGANG_APPLICABLE_LEVELS;
            $activity['menstruation_exempt'] ??= $periodActivities[$activity['id']]->menstruation_exempt;
            $this->completeMagangRules($activity);
            $periodActivities[$activity['id']]->update([
                'target_count' => $activity['target_count'],
                'minimum_target_count' => $activity['minimum_target_count'],
                'magang_target_count' => $activity['magang_target_count'],
                'magang_minimum_target_count' => $activity['magang_minimum_target_count'],
                'max_per_week' => $activity['max_per_week'] ?? null,
                'magang_max_per_week' => $activity['magang_max_per_week'],
                'is_active' => $activity['is_active'],
                'magang_is_active' => $activity['magang_is_active'],
                'allowed_weekdays' => isset($activity['allowed_weekdays'])
                    ? '{'.implode(',', $activity['allowed_weekdays']).'}'
                    : null,
                'applicable_genders' => '{'.implode(',', $activity['applicable_genders']).'}',
                'applicable_levels' => '{'.implode(',', $activity['applicable_levels']).'}',
                'menstruation_exempt' => $activity['menstruation_exempt'],
                'magang_allowed_weekdays' => isset($activity['magang_allowed_weekdays']) ? '{'.implode(',', $activity['magang_allowed_weekdays']).'}' : null,
                'magang_applicable_genders' => '{'.implode(',', $activity['magang_applicable_genders']).'}',
                'magang_applicable_levels' => '{'.implode(',', $activity['magang_applicable_levels']).'}',
                'magang_menstruation_exempt' => $activity['magang_menstruation_exempt'],
            ]);
        }

        AuditLog::create([
            'actor_user_id' => $request->user()->getKey(),
            'event' => 'period.activities.updated',
            'auditable_type' => $period->getMorphClass(),
            'auditable_id' => $period->getKey(),
            'before_data' => ['activities' => $before],
            'after_data' => ['activities' => $data['activities']],
        ]);

        return response()->json(['data' => $period->fresh()->load('periodActivities')]);
    }

    public function activityRuleHistory(Request $request, LksPeriod $period, PeriodActivity $activity): JsonResponse
    {
        $this->ensureAdmin($request);
        abort_unless($activity->period_id === $period->getKey(), 404);
        $history = AuditLog::query()->with('actor:id,name')
            ->where('event', 'period.activity_rule_corrected')
            ->where('auditable_type', $activity->getMorphClass())
            ->where('auditable_id', $activity->getKey())
            ->latest('created_at')->limit(20)->get()
            ->map(fn (AuditLog $entry) => [
                'actor' => $entry->actor?->name ?? 'Admin', 'created_at' => $entry->created_at?->toIso8601String(),
                'reason' => $entry->reason, 'before' => $entry->before_data, 'after' => $entry->after_data,
            ]);

        return response()->json(['data' => $history]);
    }

    public function correctActiveActivityRule(Request $request, LksPeriod $period, PeriodActivity $activity, string $category): JsonResponse
    {
        $this->ensureAdmin($request);
        $data = $request->validate([
            'rule_version' => ['required', 'string', 'size:64'],
            'target_count' => ['required', 'integer', 'min:1'],
            'minimum_target_count' => ['required', 'integer', 'min:1', 'lte:target_count'],
            'max_per_week' => ['nullable', 'integer', 'min:1'],
            'allowed_weekdays' => ['present', 'array'],
            'allowed_weekdays.*' => ['integer', 'between:1,7', 'distinct'],
            'applicable_genders' => ['required', 'array', 'min:1'],
            'applicable_genders.*' => ['in:ikhwan,akhwat', 'distinct'],
            'applicable_levels' => [$category === 'regular' ? 'required' : 'nullable', 'array', 'min:1'],
            'applicable_levels.*' => ['in:leader,staff', 'distinct'],
            'is_active' => ['required', 'boolean'],
            'menstruation_exempt' => ['required', 'boolean'],
            'reason' => ['required', 'string', 'max:1000'],
        ]);

        $updated = DB::transaction(function () use ($request, $period, $activity, $category, $data): PeriodActivity {
            $period = LksPeriod::query()->lockForUpdate()->findOrFail($period->getKey());
            if ($period->status !== 'active') {
                throw ValidationException::withMessages(['period' => 'Koreksi hanya tersedia untuk periode aktif.']);
            }
            $participants = $period->participants()->orderBy('id')->lockForUpdate()->with('menstruationDispensations')->get();
            $activity = PeriodActivity::query()->lockForUpdate()->findOrFail($activity->getKey());
            abort_unless($activity->period_id === $period->getKey(), 404);
            $magang = $category === 'magang';
            $prefix = $magang ? 'magang_' : '';
            if (! hash_equals($activity->ruleVersion($magang), $data['rule_version'])) {
                throw ValidationException::withMessages(['rule_version' => 'Aturan telah diubah Admin lain. Tutup formulir, muat ulang data, lalu coba kembali.']);
            }
            $before = $activity->only([$prefix.'target_count', $prefix.'minimum_target_count', $prefix.'max_per_week', $prefix.'allowed_weekdays', $prefix.'applicable_genders', $prefix.'applicable_levels', $prefix.'menstruation_exempt', $magang ? 'magang_is_active' : 'is_active']);
            $oldDays = $magang ? $activity->magangAllowedWeekdays() : $activity->allowedWeekdays();
            $newDays = array_map('intval', $data['allowed_weekdays']);
            sort($oldDays);
            sort($newDays);
            $oldLimit = $magang ? $activity->magang_max_per_week : $activity->max_per_week;
            $newLimit = $data['max_per_week'] ?? null;
            $checkWeekly = $newLimit !== null && ((string) $oldLimit !== (string) $newLimit || ($activity->{$prefix.'menstruation_exempt'} && ! $data['menstruation_exempt']));
            if ($oldDays !== $newDays || $checkWeekly) {
                $holidayDates = $period->holidaySnapshots()->pluck('holiday_date')->map(fn ($date) => Carbon::parse($date)->toDateString())->all();
                foreach ($participants as $participant) {
                    if (($participant->category_snapshot === 'magang') !== $magang) continue;
                    $dispensationDates = $data['menstruation_exempt'] ? PeriodMenstruationDispensation::datesFor($participant) : [];
                    $weekly = [];
                    foreach ($activity->checklists()->where('period_participant_id', $participant->getKey())->where('is_completed', true)->get() as $checklist) {
                        $date = $checklist->checklist_date;
                        if ($oldDays !== $newDays && $newDays !== [] && ! in_array($date->isoWeekday(), $newDays, true)) {
                            throw ValidationException::withMessages(['allowed_weekdays' => 'Jadwal baru bertentangan dengan checklist '.$participant->participant_name_snapshot.' pada '.$date->format('d/m/Y').'. Periksa catatan sebelum mengubah jadwal.']);
                        }
                        if (in_array($date->toDateString(), $holidayDates, true) || in_array($date->toDateString(), $dispensationDates, true)) continue;
                        $week = $date->copy()->startOfWeek()->toDateString();
                        $weekly[$week] = ($weekly[$week] ?? 0) + 1;
                    }
                    foreach ($weekly as $week => $count) {
                        if ($checkWeekly && $count > (int) $newLimit) {
                            throw ValidationException::withMessages(['max_per_week' => 'Batas mingguan bertentangan dengan '.$count.' checklist '.$participant->participant_name_snapshot.' pada pekan mulai '.Carbon::parse($week)->format('d/m/Y').'. Periksa catatan sebelum mengubah aturan.']);
                        }
                    }
                }
            }
            $values = [
                $prefix.'target_count' => $data['target_count'],
                $prefix.'minimum_target_count' => $data['minimum_target_count'],
                $prefix.'max_per_week' => $newLimit,
                $prefix.'allowed_weekdays' => $newDays === [] ? null : '{'.implode(',', $newDays).'}',
                $prefix.'applicable_genders' => '{'.implode(',', $data['applicable_genders']).'}',
                $prefix.'applicable_levels' => '{'.implode(',', $magang ? self::MAGANG_APPLICABLE_LEVELS : $data['applicable_levels']).'}',
                $prefix.'menstruation_exempt' => $data['menstruation_exempt'],
                $magang ? 'magang_is_active' : 'is_active' => $data['is_active'],
            ];
            $activity->update($values);
            AuditLog::create([
                'actor_user_id' => $request->user()->getKey(), 'event' => 'period.activity_rule_corrected',
                'auditable_type' => $activity->getMorphClass(), 'auditable_id' => $activity->getKey(),
                'before_data' => $before, 'after_data' => $activity->fresh()->only(array_keys($values)), 'reason' => $data['reason'],
            ]);
            return $activity->fresh();
        });

        return response()->json(['data' => $updated]);
    }

    /** @return array<string, int> */
    private function pagination($paginator): array
    {
        return [
            'current_page' => $paginator->currentPage(),
            'last_page' => $paginator->lastPage(),
            'per_page' => $paginator->perPage(),
            'total' => $paginator->total(),
        ];
    }

    private function ensureAdmin(Request $request): void
    {
        abort_unless($request->user()?->isAdmin(), 403);
    }

    private function ensureDraftPeriod(LksPeriod $period): void
    {
        if ($period->status !== 'draft') {
            throw ValidationException::withMessages(['period' => 'Hari efektif dan libur hanya dapat diatur pada periode draft.']);
        }
    }

    private function ensureDateIsWithinPeriod(LksPeriod $period, string $date): void
    {
        if ($date < $period->start_date->toDateString() || $date > $period->end_date->toDateString()) {
            throw ValidationException::withMessages(['holiday_date' => 'Tanggal hari libur harus berada dalam rentang periode LKS.']);
        }
    }

    private function ensureActivityCodeIsMutable(LksActivity $activity, string $code): void
    {
        if ($activity->code !== $code && $activity->periodActivities()->exists()) {
            throw ValidationException::withMessages(['code' => 'Kode aktivitas yang sudah dipakai pada periode tidak dapat diubah.']);
        }
    }

    /** @param array{code: string, name: string} $before */
    private function recordActivityIdentityChange(Request $request, LksActivity $activity, array $before): void
    {
        $after = $activity->only(['code', 'name']);
        if ($before === $after) {
            return;
        }

        AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => 'activity.identity.updated', 'auditable_type' => $activity->getMorphClass(), 'auditable_id' => $activity->getKey(), 'before_data' => $before, 'after_data' => $after]);
    }

    private function ensureMinimumDoesNotExceedTarget(int $minimum, int $target): void
    {
        if ($minimum > $target) {
            throw ValidationException::withMessages(['minimum_target_count' => 'Target minimal tidak boleh melebihi target periode.']);
        }
    }

    /** @param array<string, mixed> $data */
    private function completeMagangTargets(array &$data, string $prefix = ''): void
    {
        $targetKey = $prefix.'target_count';
        $minimumKey = $prefix.'minimum_target_count';
        $magangTargetKey = $prefix.'magang_target_count';
        $magangMinimumKey = $prefix.'magang_minimum_target_count';

        $data[$magangTargetKey] ??= $this->seventyFivePercent((int) $data[$targetKey]);
        $data[$magangMinimumKey] ??= $this->seventyFivePercent((int) $data[$minimumKey]);
        $this->ensureMinimumDoesNotExceedTarget((int) $data[$magangMinimumKey], (int) $data[$magangTargetKey]);
    }

    private function seventyFivePercent(int $value): int
    {
        // Nilai pecahan dibulatkan ke bilangan terdekat agar target tetap dapat dicatat sebagai angka utuh.
        return max(1, (int) round($value * 0.75, 0, PHP_ROUND_HALF_UP));
    }

    private function snapshotMasterActivity(LksPeriod $period, LksActivity $activity): PeriodActivity
    {
        return $period->periodActivities()->firstOrCreate(
            ['activity_code_snapshot' => $activity->code],
            [
                'activity_id' => $activity->getKey(),
                'activity_name_snapshot' => $activity->name,
                'target_count' => $activity->default_target_count,
                'minimum_target_count' => $activity->default_minimum_target_count,
                'magang_target_count' => $activity->default_magang_target_count ?? $this->seventyFivePercent((int) $activity->default_target_count),
                'magang_minimum_target_count' => $activity->default_magang_minimum_target_count ?? $this->seventyFivePercent((int) $activity->default_minimum_target_count),
                'max_per_week' => $activity->default_max_per_week,
                'magang_max_per_week' => $activity->default_magang_max_per_week,
                'allowed_weekdays' => $activity->default_allowed_weekdays,
                'magang_allowed_weekdays' => $activity->default_magang_allowed_weekdays,
                'applicable_genders' => $activity->default_applicable_genders,
                'magang_applicable_genders' => $activity->default_magang_applicable_genders,
                'applicable_levels' => $activity->default_applicable_levels,
                'magang_applicable_levels' => '{'.implode(',', self::MAGANG_APPLICABLE_LEVELS).'}',
                'menstruation_exempt' => $activity->default_menstruation_exempt,
                'magang_menstruation_exempt' => $activity->default_magang_menstruation_exempt,
                'is_active' => $activity->is_active,
                'magang_is_active' => $activity->default_magang_is_active,
                'weight' => 1,
                'sort_order' => $activity->sort_order,
            ],
        );
    }

    /** @param array<string, mixed> $data
     *  @return array<string, mixed>
     */
    private function serializeMasterRules(array $data): array
    {
        foreach (['default_allowed_weekdays', 'default_applicable_genders', 'default_applicable_levels', 'default_magang_allowed_weekdays', 'default_magang_applicable_genders', 'default_magang_applicable_levels'] as $field) {
            $data[$field] = isset($data[$field]) ? '{'.implode(',', $data[$field]).'}' : null;
        }

        return $data;
    }

    /** @param array<string, mixed> $data
     *  @param list<string> $fields
     *  @return array<string, mixed>
     */
    private function serializeRuleArrays(array $data, array $fields): array
    {
        foreach ($fields as $field) {
            $data[$field] = isset($data[$field]) ? '{'.implode(',', $data[$field]).'}' : null;
        }

        return $data;
    }

    /** @param array<string, mixed> $data */
    private function completeMagangRules(array &$data, string $prefix = ''): void
    {
        foreach ([
            'max_per_week', 'allowed_weekdays', 'applicable_genders', 'applicable_levels',
            'menstruation_exempt', 'is_active',
        ] as $field) {
            $magangField = $prefix.'magang_'.$field;
            $regularField = $prefix.$field;
            if (! array_key_exists($magangField, $data)) {
                $data[$magangField] = $data[$regularField] ?? match ($field) {
                    'is_active' => true,
                    'menstruation_exempt' => false,
                    default => null,
                };
            }
        }
    }
}
