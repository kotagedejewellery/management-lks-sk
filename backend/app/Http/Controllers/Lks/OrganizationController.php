<?php

namespace App\Http\Controllers\Lks;

use App\Concerns\PasswordValidationRules;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Department;
use App\Models\PeriodParticipantSnapshot;
use App\Models\Role;
use App\Models\SantriProfile;
use App\Models\Team;
use App\Models\User;
use App\Rules\UniqueEmailAddress;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class OrganizationController extends Controller
{
    use PasswordValidationRules;

    public function index(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);
        $search = trim((string) $request->query('people_search'));
        $departmentId = (string) $request->query('people_department_id', '');
        $teamId = (string) $request->query('people_team_id', '');
        $status = (string) $request->query('people_status', '');
        $level = (string) $request->query('people_level', '');
        $category = (string) $request->query('people_category', '');
        $needsEmploymentStartDate = $request->boolean('people_needs_employment_started_on');
        $regularBoundary = today()->subMonthsNoOverflow(3);
        $santriQuery = SantriProfile::query()
            ->with(['user:id,name,email,is_active', 'user.roles:id,code', 'department:id,name', 'team:id,name,leader_user_id', 'team.leader:id,name'])
            ->when($departmentId !== '', fn ($query) => $query->where('department_id', $departmentId))
            ->when($teamId !== '', fn ($query) => $query->where('team_id', $teamId))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('status', $status))
            ->when(in_array($level, ['leader', 'staff'], true), fn ($query) => $query->where('level', $level))
            ->when($category === 'magang', fn ($query) => $query->where(fn ($categoryQuery) => $categoryQuery
                ->whereDate('employment_started_on', '>', $regularBoundary)
                ->orWhere(fn ($legacy) => $legacy->whereNull('employment_started_on')->where('category', 'magang'))))
            ->when($category === 'regular', fn ($query) => $query->where(fn ($categoryQuery) => $categoryQuery
                ->whereDate('employment_started_on', '<=', $regularBoundary)
                ->orWhere(fn ($legacy) => $legacy->whereNull('employment_started_on')->where(fn ($fallback) => $fallback->where('category', 'regular')->orWhereNull('category')))))
            ->when($needsEmploymentStartDate, fn ($query) => $query->whereNull('employment_started_on'))
            ->when($search !== '', fn ($query) => $query->where(function ($peopleQuery) use ($search) {
                $peopleQuery
                    ->whereHas('user', fn ($userQuery) => $userQuery
                        ->where('name', 'ilike', "%{$search}%")
                        ->orWhere('email', 'ilike', "%{$search}%"))
                    ->orWhereHas('department', fn ($departmentQuery) => $departmentQuery
                        ->where('name', 'ilike', "%{$search}%"))
                    ->orWhereHas('team', fn ($teamQuery) => $teamQuery
                        ->where('name', 'ilike', "%{$search}%")
                        ->orWhereHas('leader', fn ($leaderQuery) => $leaderQuery->where('name', 'ilike', "%{$search}%")));
            }))
            ->orderBy('created_at', 'desc');
        $santri = $santriQuery->paginate(25, ['*'], 'people_page');
        $lastPasswordResets = AuditLog::query()
            ->where('event', 'santri.password_reset')
            ->where('auditable_type', (new SantriProfile)->getMorphClass())
            ->whereIn('auditable_id', $santri->pluck('user_id'))
            ->with('actor:id,name')
            ->latest('created_at')
            ->get()
            ->unique('auditable_id')
            ->keyBy('auditable_id');
        $lastPasswordResetLinkRequests = AuditLog::query()
            ->where('event', 'password_reset.link_requested')
            ->where('auditable_type', (new User)->getMorphClass())
            ->whereIn('auditable_id', $santri->pluck('user_id'))
            ->latest('created_at')
            ->get()
            ->unique('auditable_id')
            ->keyBy('auditable_id');
        $santri->getCollection()->each(function (SantriProfile $profile) use ($lastPasswordResets, $lastPasswordResetLinkRequests): void {
            $lastPasswordReset = $lastPasswordResets->get($profile->getKey());
            $lastPasswordResetLinkRequest = $lastPasswordResetLinkRequests->get($profile->user_id);
            $profile->setAttribute('category', $profile->current_lks_category);
            $profile->setAttribute('last_password_reset', $lastPasswordReset === null ? null : [
                'created_at' => $lastPasswordReset->created_at->toISOString(),
                'actor_name' => $lastPasswordReset->actor?->name,
            ]);
            $profile->setAttribute('last_password_reset_link_request', $lastPasswordResetLinkRequest === null ? null : [
                'created_at' => $lastPasswordResetLinkRequest->created_at->toISOString(),
                'delivery' => $lastPasswordResetLinkRequest->after_data['delivery'] ?? null,
            ]);
        });
        $organizationSearch = trim((string) $request->query('organization_search'));
        $departments = Department::query()
            ->with(['teams' => fn ($query) => $query->with(['leader:id,name'])->withCount('santriProfiles')->orderBy('name')])
            ->withCount('santriProfiles')
            ->when($organizationSearch !== '', fn ($query) => $query->where(fn ($organizationQuery) => $organizationQuery
                ->where('name', 'ilike', "%{$organizationSearch}%")
                ->orWhere('code', 'ilike', "%{$organizationSearch}%")
                ->orWhereHas('teams', fn ($teamQuery) => $teamQuery
                    ->where('name', 'ilike', "%{$organizationSearch}%")
                    ->orWhere('code', 'ilike', "%{$organizationSearch}%"))))
            ->orderBy('name')
            ->paginate(25, ['*'], 'organization_page');

        return response()->json(['data' => [
            'departments' => $departments->items(),
            'department_pagination' => $this->pagination($departments),
            'department_options' => Department::query()->with(['teams' => fn ($query) => $query
                ->with('leader:id,name')
                ->withCount(['santriProfiles as active_santri_profiles_count' => fn ($profiles) => $profiles->where('status', 'active')])
                ->select('id', 'department_id', 'leader_user_id', 'code', 'name', 'is_active')])->orderBy('name')->get(),
            'team_leader_options' => SantriProfile::query()->where('status', 'active')->where('level', 'leader')->where(fn ($query) => $query
                ->whereDate('employment_started_on', '<=', $regularBoundary)
                ->orWhere(fn ($legacy) => $legacy->whereNull('employment_started_on')->where(fn ($category) => $category->where('category', 'regular')->orWhereNull('category'))))
                ->with('user:id,name')->orderBy('created_at')->get(['user_id', 'team_id']),
            'santri' => $santri->items(),
            'santri_pagination' => $this->pagination($santri),
            'santri_missing_employment_started_on_count' => SantriProfile::query()->whereNull('employment_started_on')->count(),
            'santri_options' => SantriProfile::query()->where('status', 'active')->with('user:id,name')->orderBy('created_at', 'desc')->get(),
        ]]);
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

    public function storeDepartment(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);
        $department = Department::create($request->validate([
            'code' => ['required', 'string', 'max:30', 'unique:departments,code'],
            'name' => ['required', 'string', 'max:100'],
        ]));

        return response()->json(['data' => $department], 201);
    }

    public function storeTeam(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);
        $team = Team::create($request->validate([
            'department_id' => ['required', 'uuid', 'exists:departments,id'],
            'code' => ['required', 'string', 'max:30', 'unique:teams,code'],
            'name' => ['required', 'string', 'max:100'],
        ]));

        return response()->json(['data' => $team], 201);
    }

    public function updateDepartment(Request $request, Department $department): JsonResponse
    {
        $this->ensureAdmin($request);
        $wasActive = $department->is_active;
        $data = $request->validate([
            'code' => ['sometimes', 'required', 'string', 'max:30', Rule::unique('departments', 'code')->ignore($department)],
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (($data['is_active'] ?? true) === false && $department->teams()->where('is_active', true)->exists()) {
            throw ValidationException::withMessages(['is_active' => 'Arsipkan atau nonaktifkan seluruh tim aktif di departemen ini terlebih dahulu.']);
        }

        $department->update($data);
        if (array_key_exists('is_active', $data) && $wasActive !== $department->is_active) {
            AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => $department->is_active ? 'department.reactivated' : 'department.archived', 'auditable_type' => $department->getMorphClass(), 'auditable_id' => $department->getKey(), 'before_data' => ['is_active' => $wasActive], 'after_data' => ['is_active' => $department->is_active]]);
        }

        return response()->json(['data' => $department->refresh()]);
    }

    public function updateTeam(Request $request, Team $team): JsonResponse
    {
        $this->ensureAdmin($request);
        $wasActive = $team->is_active;
        $data = $request->validate([
            'code' => ['sometimes', 'required', 'string', 'max:30', Rule::unique('teams', 'code')->ignore($team)],
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'leader_user_id' => ['nullable', 'uuid', 'exists:users,id'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (($data['is_active'] ?? true) === false && $team->santriProfiles()->where('status', 'active')->exists()) {
            throw ValidationException::withMessages(['is_active' => 'Pindahkan atau nonaktifkan seluruh Santri Karya aktif di tim ini terlebih dahulu.']);
        }

        $previousLeader = $team->leader_user_id;
        if (array_key_exists('leader_user_id', $data)) {
            $this->ensureTeamLeader($team, $data['leader_user_id']);
        }
        $leaderChanged = array_key_exists('leader_user_id', $data) && $previousLeader !== $data['leader_user_id'];

        DB::transaction(function () use ($request, $team, $data, $leaderChanged, $previousLeader, $wasActive): void {
            $team->update($data);
            if ($leaderChanged) {
                $this->syncProfilesToTeamLeader($team);
                $activeParticipantCount = $this->syncActivePeriodParticipantsToTeamLeader($team);
                AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => 'team.leader_changed', 'auditable_type' => $team->getMorphClass(), 'auditable_id' => $team->getKey(), 'before_data' => ['leader_user_id' => $previousLeader], 'after_data' => ['leader_user_id' => $team->leader_user_id, 'active_participant_count' => $activeParticipantCount]]);
            }
            if (array_key_exists('is_active', $data) && $wasActive !== $team->is_active) {
                AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => $team->is_active ? 'team.reactivated' : 'team.archived', 'auditable_type' => $team->getMorphClass(), 'auditable_id' => $team->getKey(), 'before_data' => ['is_active' => $wasActive], 'after_data' => ['is_active' => $team->is_active]]);
            }
        });

        return response()->json(['data' => $team->refresh()]);
    }

    public function destroyDepartment(Request $request, Department $department): Response
    {
        $this->ensureAdmin($request);
        if ($department->teams()->exists() || $department->santriProfiles()->exists()
            || PeriodParticipantSnapshot::query()->where('department_id_snapshot', $department->getKey())->exists()) {
            throw ValidationException::withMessages(['department' => 'Departemen yang sudah memiliki tim, Santri Karya, atau riwayat periode tidak dapat dihapus. Arsipkan departemen ini sebagai gantinya.']);
        }

        $before = $department->only(['id', 'code', 'name']);
        DB::transaction(function () use ($request, $department, $before): void {
            AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => 'department.deleted', 'auditable_type' => $department->getMorphClass(), 'auditable_id' => $department->getKey(), 'before_data' => $before]);
            $department->delete();
        });

        return response()->noContent();
    }

    public function destroyTeam(Request $request, Team $team): Response
    {
        $this->ensureAdmin($request);
        if ($team->santriProfiles()->exists()
            || PeriodParticipantSnapshot::query()->where('team_id_snapshot', $team->getKey())->exists()) {
            throw ValidationException::withMessages(['team' => 'Tim yang sudah memiliki Santri Karya atau riwayat periode tidak dapat dihapus. Arsipkan tim ini sebagai gantinya.']);
        }

        $before = $team->only(['id', 'code', 'name', 'department_id']);
        DB::transaction(function () use ($request, $team, $before): void {
            AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => 'team.deleted', 'auditable_type' => $team->getMorphClass(), 'auditable_id' => $team->getKey(), 'before_data' => $before]);
            $team->delete();
        });

        return response()->noContent();
    }

    public function storeSantri(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);
        $request->merge(['email' => User::normalizeEmail((string) $request->input('email'))]);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:255', new UniqueEmailAddress],
            'temporary_password' => [...$this->passwordRules(), 'max:255'],
            'gender' => ['required', 'in:ikhwan,akhwat'],
            'team_id' => ['required', 'uuid', 'exists:teams,id'],
            'category' => ['nullable', Rule::in(['regular', 'magang'])],
            'employment_started_on' => ['required', 'date', 'before_or_equal:today'],
            'level' => ['required', Rule::in(['staff', 'leader'])],
        ]);
        $data['category'] ??= 'regular';
        $this->ensureMagangIsStaff($this->categoryForEmploymentDate($data), $data['level']);

        $team = Team::query()->findOrFail($data['team_id']);
        $roleIds = $this->requiredRoleIds(['santri', 'leader']);

        $profile = DB::transaction(function () use ($data, $team, $roleIds): SantriProfile {
            $user = new User([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => $data['temporary_password'],
            ]);
            $user->email_verified_at = now();
            $user->must_change_password = true;
            $user->save();

            $user->roles()->sync($data['level'] === 'leader'
                ? [$roleIds['santri'], $roleIds['leader']]
                : [$roleIds['santri']]);

            return SantriProfile::create([
                'user_id' => $user->getKey(),
                'gender' => $data['gender'],
                'department_id' => $team->department_id,
                'team_id' => $team->getKey(),
                'leader_user_id' => $team->leader_user_id,
                'category' => $data['category'],
                'employment_started_on' => $data['employment_started_on'],
                'level' => $data['level'],
                'status' => 'active',
            ]);
        });

        return response()->json(['data' => $profile->load(['user:id,name,email', 'department:id,name', 'team:id,name', 'leader:id,name'])], 201);
    }

    public function updateSantri(Request $request, SantriProfile $profile): JsonResponse
    {
        $this->ensureAdmin($request);
        $request->merge(['email' => User::normalizeEmail((string) $request->input('email'))]);
        $previousStatus = $profile->status;
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:255', new UniqueEmailAddress($profile->user_id)],
            'gender' => ['required', 'in:ikhwan,akhwat'],
            'team_id' => ['required', 'uuid', 'exists:teams,id'],
            'category' => ['nullable', Rule::in(['regular', 'magang'])],
            'employment_started_on' => ['nullable', 'date', 'before_or_equal:today'],
            'level' => ['required', Rule::in(['staff', 'leader'])],
            'status' => ['required', 'in:active,inactive'],
        ]);
        $data['category'] ??= $profile->category ?? 'regular';
        $this->ensureMagangIsStaff($this->categoryForEmploymentDate($data, $profile), $data['level']);

        $team = Team::query()->where('is_active', true)->find($data['team_id']);
        if ($team === null) {
            throw ValidationException::withMessages(['team_id' => 'Pilih tim yang masih aktif untuk penempatan Santri Karya.']);
        }

        if ($data['level'] === 'staff' && Team::query()->where('leader_user_id', $profile->getKey())->exists()) {
            throw ValidationException::withMessages(['level' => 'Pilih Leader Tim pengganti sebelum mengubah level jabatan menjadi Staff.']);
        }

        if ($data['status'] === 'inactive' && Team::query()->where('leader_user_id', $profile->getKey())->exists()) {
            throw ValidationException::withMessages(['status' => 'Pilih Leader Tim pengganti sebelum menonaktifkan akun ini.']);
        }

        if (Team::query()->where('leader_user_id', $profile->getKey())->where('id', '!=', $team->getKey())->exists()) {
            throw ValidationException::withMessages(['team_id' => 'Pilih Leader Tim pengganti sebelum memindahkan akun ini ke tim lain.']);
        }

        $roleIds = $this->requiredRoleIds(['santri', 'leader']);

        $profile = DB::transaction(function () use ($data, $team, $profile, $roleIds): SantriProfile {
            $profile->load('user');
            $profile->user->name = $data['name'];
            $profile->user->email = $data['email'];
            $profile->user->is_active = $data['status'] === 'active';
            $profile->user->save();

            $profile->update([
                'gender' => $data['gender'],
                'department_id' => $team->department_id,
                'team_id' => $team->getKey(),
                'leader_user_id' => $team->leader_user_id === $profile->getKey() ? null : $team->leader_user_id,
                'category' => $data['category'],
                'employment_started_on' => $data['employment_started_on'] ?? $profile->employment_started_on,
                'level' => $data['level'],
                'status' => $data['status'],
            ]);

            $profile->user->roles()->syncWithoutDetaching([$roleIds['santri']]);

            if ($data['level'] === 'leader') {
                $profile->user->roles()->syncWithoutDetaching([$roleIds['leader']]);
            } else {
                $profile->user->roles()->detach($roleIds['leader']);
            }

            return $profile->refresh();
        });
        if ($previousStatus !== $profile->status) {
            AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => $profile->status === 'active' ? 'santri.reactivated' : 'santri.deactivated', 'auditable_type' => $profile->getMorphClass(), 'auditable_id' => $profile->getKey(), 'before_data' => ['status' => $previousStatus], 'after_data' => ['status' => $profile->status]]);
        }

        return response()->json(['data' => $profile->load(['user:id,name,email,is_active', 'user.roles:id,code', 'department:id,name', 'team:id,name', 'leader:id,name'])]);
    }

    public function resetSantriPassword(Request $request, SantriProfile $profile): JsonResponse
    {
        $this->ensureAdmin($request);
        $data = $request->validate([
            'password' => [...$this->passwordRules(), 'max:255'],
        ]);

        $profile->loadMissing('user');
        $user = $profile->user;
        if ($profile->status !== 'active' || $user === null || ! $user->is_active) {
            throw ValidationException::withMessages(['santri' => 'Aktifkan akun Santri Karya sebelum mengatur ulang password.']);
        }

        $previousMustChangePassword = $user->must_change_password;
        DB::transaction(function () use ($data, $request, $profile, $user, $previousMustChangePassword): void {
            $user->password = $data['password'];
            $user->must_change_password = true;
            $user->remember_token = Str::random(60);
            $user->save();
            DB::table('sessions')->where('user_id', $user->getAuthIdentifier())->delete();

            AuditLog::create([
                'actor_user_id' => $request->user()->getKey(),
                'event' => 'santri.password_reset',
                'auditable_type' => $profile->getMorphClass(),
                'auditable_id' => $profile->getKey(),
                'before_data' => ['must_change_password' => $previousMustChangePassword],
                'after_data' => ['must_change_password' => true],
            ]);
        });

        return response()->json(['data' => ['must_change_password' => true]]);
    }

    public function santriDeletionPreview(Request $request, User $user): JsonResponse
    {
        $this->ensureAdmin($request);
        abort_unless(SantriProfile::query()->where('user_id', $user->getKey())->exists(), 404);
        abort_if($user->getKey() === $request->user()->getKey() || $user->isAdmin(), 403);

        $participants = PeriodParticipantSnapshot::query()->where('user_id', $user->getKey())->select('id');

        return response()->json(['data' => [
            'period_count' => (clone $participants)->count(),
            'checklist_count' => DB::table('lks_checklists')->whereIn('period_participant_id', clone $participants)->count(),
            'dispensation_count' => DB::table('period_menstruation_dispensations')->whereIn('period_participant_id', clone $participants)->count(),
            'verification_count' => DB::table('lks_document_verifications')->whereIn('participant_id', clone $participants)->count(),
            'leads_team' => Team::query()->where('leader_user_id', $user->getKey())->exists(),
            'member_snapshot_count' => PeriodParticipantSnapshot::query()->where('leader_user_id_snapshot', $user->getKey())->where('user_id', '!=', $user->getKey())->count(),
            'other_checklist_recording_count' => DB::table('lks_checklists')->where('recorded_by_user_id', $user->getKey())->whereNotIn('period_participant_id', clone $participants)->count(),
            'other_dispensation_recording_count' => DB::table('period_menstruation_dispensations')->where('recorded_by_user_id', $user->getKey())->whereNotIn('period_participant_id', clone $participants)->count(),
        ]]);
    }

    public function destroySantri(Request $request, User $user): Response
    {
        $this->ensureAdmin($request);
        $profile = SantriProfile::query()->where('user_id', $user->getKey())->first();
        if ($profile === null) {
            throw ValidationException::withMessages(['santri' => 'Profil Santri Karya untuk akun ini sudah tidak tersedia. Muat ulang data dan coba kembali.']);
        }
        if ($user->getKey() === $request->user()->getKey() || $user->isAdmin()) {
            throw ValidationException::withMessages(['santri' => 'Akun Admin tidak dapat dihapus dari Pengaturan Santri Karya.']);
        }
        $data = $request->validate(['confirmation' => ['required', 'string'], 'reason' => ['required', Rule::in(['Keluar perusahaan', 'Kesalahan data', 'Lainnya'])]]);
        if ($data['confirmation'] !== $user->email) {
            throw ValidationException::withMessages(['confirmation' => 'Email konfirmasi tidak sesuai.']);
        }
        DB::transaction(function () use ($request, $user, $data): void {
            $periodIds = PeriodParticipantSnapshot::query()->where('user_id', $user->getKey())->orderBy('period_id')->pluck('period_id');
            \App\Models\LksPeriod::query()->whereIn('id', $periodIds)->orderBy('id')->lockForUpdate()->get();
            $participantIds = PeriodParticipantSnapshot::query()->where('user_id', $user->getKey())->orderBy('id')->lockForUpdate()->pluck('id');
            $user = User::query()->whereKey($user->getKey())->lockForUpdate()->firstOrFail();
            if (Team::query()->where('leader_user_id', $user->getKey())->exists()) {
                throw ValidationException::withMessages(['santri' => 'Pilih Leader Tim pengganti sebelum menghapus akun ini.']);
            }
            $checklistIds = DB::table('lks_checklists')->whereIn('period_participant_id', $participantIds)->pluck('id');
            $dispensationIds = DB::table('period_menstruation_dispensations')->whereIn('period_participant_id', $participantIds)->pluck('id');
            $types = [User::class => [$user->getKey()], SantriProfile::class => [$user->getKey()], PeriodParticipantSnapshot::class => $participantIds, \App\Models\LksChecklist::class => $checklistIds, \App\Models\PeriodMenstruationDispensation::class => $dispensationIds];
            foreach ($types as $type => $ids) {
                AuditLog::query()->where('auditable_type', (new $type)->getMorphClass())->whereIn('auditable_id', $ids)->delete();
            }
            AuditLog::query()->where('auditable_type', (new \App\Models\PeriodMenstruationDispensation)->getMorphClass())
                ->where(function ($query) use ($participantIds) {
                    $query->whereIn('before_data->period_participant_id', $participantIds)->orWhereIn('after_data->period_participant_id', $participantIds);
                })->delete();
            AuditLog::query()->where('event', 'team.leader_changed')->where(function ($query) use ($user) {
                $query->where('before_data->leader_user_id', $user->getKey())->orWhere('after_data->leader_user_id', $user->getKey());
            })->get()->each(function (AuditLog $entry) use ($user): void {
                foreach (['before_data', 'after_data'] as $field) {
                    $value = $entry->{$field};
                    if (is_array($value) && ($value['leader_user_id'] ?? null) === $user->getKey()) {
                        $value['leader_user_id'] = null;
                        $entry->{$field} = $value;
                    }
                }
                $entry->save();
            });
            AuditLog::query()->where('auditable_type', (new \App\Models\LksChecklist)->getMorphClass())->where(function ($query) use ($user) {
                $query->where('before_data->recorded_by_user_id', $user->getKey())->orWhere('after_data->recorded_by_user_id', $user->getKey());
            })->get()->each(function (AuditLog $entry) use ($user): void {
                foreach (['before_data', 'after_data'] as $field) {
                    $value = $entry->{$field};
                    if (is_array($value) && ($value['recorded_by_user_id'] ?? null) === $user->getKey()) {
                        $value['recorded_by_user_id'] = null;
                        $entry->{$field} = $value;
                    }
                }
                $entry->save();
            });
            DB::table('lks_checklists')->where('recorded_by_user_id', $user->getKey())->whereNotIn('period_participant_id', $participantIds)->update(['recorded_by_user_id' => null]);
            DB::table('period_menstruation_dispensations')->where('recorded_by_user_id', $user->getKey())->whereNotIn('period_participant_id', $participantIds)->update(['recorded_by_user_id' => null]);
            DB::table('period_participant_snapshots')->where('leader_user_id_snapshot', $user->getKey())->where('user_id', '!=', $user->getKey())->update(['leader_user_id_snapshot' => null, 'leader_name_snapshot' => null]);
            DB::table('lks_checklists')->whereIn('period_participant_id', $participantIds)->delete();
            DB::table('period_menstruation_dispensations')->whereIn('period_participant_id', $participantIds)->delete();
            DB::table('period_participant_snapshots')->whereIn('id', $participantIds)->delete();
            DB::table('sessions')->where('user_id', $user->getKey())->delete();
            DB::table('password_reset_tokens')->where('email', $user->email)->delete();
            $user->delete();
            AuditLog::create(['actor_user_id' => $request->user()->getKey(), 'event' => 'santri.deleted', 'auditable_type' => 'account_deletion', 'auditable_id' => Str::uuid(), 'reason' => $data['reason'], 'after_data' => ['period_count' => $participantIds->count(), 'checklist_count' => $checklistIds->count(), 'dispensation_count' => $dispensationIds->count()]]);
        }, 3);

        return response()->noContent();
    }

    /** @param array<int, string> $roleCodes
     *  @return array<string, string>
     */
    private function requiredRoleIds(array $roleCodes): array
    {
        $roleNames = ['admin' => 'Admin', 'leader' => 'Leader', 'santri' => 'Santri Karya'];
        $roleIds = [];

        foreach ($roleCodes as $code) {
            $roleIds[$code] = Role::query()->firstOrCreate(
                ['code' => $code],
                ['name' => $roleNames[$code]],
            )->getKey();
        }

        return $roleIds;
    }

    private function ensureAdmin(Request $request): void
    {
        abort_unless($request->user()?->isAdmin(), 403);
    }

    private function ensureTeamLeader(Team $team, ?string $leaderUserId): void
    {
        if ($leaderUserId === null) {
            return;
        }

        $isEligible = $team->santriProfiles()
            ->where('user_id', $leaderUserId)
            ->where('status', 'active')
            ->where('level', 'leader')
            ->where(fn ($query) => $query
                ->whereDate('employment_started_on', '<=', today()->subMonthsNoOverflow(3))
                ->orWhere(fn ($legacy) => $legacy->whereNull('employment_started_on')->where(fn ($category) => $category->where('category', 'regular')->orWhereNull('category'))))
            ->exists();

        if (! $isEligible) {
            throw ValidationException::withMessages(['leader_user_id' => 'Pilih Santri Karya Reguler aktif dengan level jabatan Leader dari tim ini.']);
        }
    }

    private function ensureMagangIsStaff(string $category, string $level): void
    {
        if ($category === 'magang' && $level === 'leader') {
            throw ValidationException::withMessages([
                'category' => 'Santri Karya Magang tidak dapat menjadi Leader. Pilih Staff atau ubah jenis LKS menjadi Reguler.',
            ]);
        }
    }

    /** @param array<string, mixed> $data */
    private function categoryForEmploymentDate(array $data, ?SantriProfile $profile = null): string
    {
        $startedOn = $data['employment_started_on'] ?? $profile?->employment_started_on;
        if ($startedOn === null) {
            return $data['category'] === 'magang' ? 'magang' : 'regular';
        }

        return Carbon::parse($startedOn)->startOfDay()->addMonthsNoOverflow(3)->isFuture() ? 'magang' : 'regular';
    }

    private function syncProfilesToTeamLeader(Team $team): void
    {
        $profiles = $team->santriProfiles();
        if ($team->leader_user_id === null) {
            $profiles->update(['leader_user_id' => null]);
            return;
        }

        $profiles->where('user_id', '!=', $team->leader_user_id)->update(['leader_user_id' => $team->leader_user_id]);
        $team->santriProfiles()->where('user_id', $team->leader_user_id)->update(['leader_user_id' => null]);
    }

    private function syncActivePeriodParticipantsToTeamLeader(Team $team): int
    {
        $team->load('leader:id,name');

        return PeriodParticipantSnapshot::query()
            ->where('team_id_snapshot', $team->getKey())
            ->whereHas('period', fn ($period) => $period->where('status', 'active'))
            ->update([
                'leader_user_id_snapshot' => $team->leader?->getKey(),
                'leader_name_snapshot' => $team->leader?->name,
            ]);
    }
}
