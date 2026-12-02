<?php

namespace Tests\Feature\Lks;

use App\Models\LksChecklist;
use App\Models\LksPeriod;
use App\Models\PeriodActivity;
use App\Models\PeriodHolidaySnapshot;
use App\Models\PeriodMenstruationDispensation;
use App\Models\PeriodParticipantSnapshot;
use App\Models\Role;
use App\Models\User;
use App\Services\PeriodActivationService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PersonalChecklistHistoryTest extends TestCase
{
    use DatabaseTransactions;

    public function test_weekly_capacity_is_preserved_when_an_active_period_closes(): void
    {
        $user = User::factory()->create();
        $period = LksPeriod::query()->create([
            'name' => 'Periode uji', 'start_date' => '2026-11-01', 'end_date' => '2026-11-29',
            'status' => 'active', 'final_passing_threshold' => 90, 'created_by' => $user->id,
            'target_proration_enabled' => true,
        ]);
        $participant = PeriodParticipantSnapshot::query()->create([
            'period_id' => $period->id, 'user_id' => $user->id, 'participant_name_snapshot' => $user->name,
            'gender_snapshot' => 'ikhwan', 'level_snapshot' => 'staff', 'category_snapshot' => 'regular',
            'participation_start_date' => '2026-11-23',
        ]);
        $activity = PeriodActivity::query()->create([
            'period_id' => $period->id, 'activity_code_snapshot' => 'TEST', 'activity_name_snapshot' => 'Aktivitas uji',
            'target_count' => 8, 'minimum_target_count' => 8, 'max_per_week' => 1,
            'weight' => 1, 'is_active' => true, 'sort_order' => 1,
        ]);
        LksChecklist::query()->create([
            'period_participant_id' => $participant->id, 'period_activity_id' => $activity->id,
            'checklist_date' => '2026-11-23', 'is_completed' => true, 'recorded_by_user_id' => $user->id,
        ]);

        $url = route('api.lks.recap', ['period_id' => $period->id]);
        $this->assertTrue($period->fresh()->weekly_target_capacity_enabled);
        $this->actingAs($user)->getJson($url)->assertOk()
            ->assertJsonPath('data.participants.0.activities.0.target_count', 1)
            ->assertJsonPath('data.participants.0.final_percentage', 100);

        $admin = User::factory()->create();
        $admin->roles()->attach(Role::query()->where('code', 'admin')->firstOrFail());
        app(PeriodActivationService::class)->close($admin, $period);
        $this->assertNotNull($participant->fresh()->recommendation_snapshot);
        $this->actingAs($user)->getJson($url)->assertOk()
            ->assertJsonPath('data.participants.0.activities.0.target_count', 1)
            ->assertJsonPath('data.participants.0.final_percentage', 100);
        $this->assertDatabaseHas('lks_checklists', ['id' => $participant->checklists()->firstOrFail()->id, 'is_completed' => true]);
    }

    public function test_dashboard_and_recap_use_the_same_target_with_dispensation(): void
    {
        Carbon::setTestNow('2026-11-29 12:00:00');
        try {
            $user = User::factory()->create();
            $period = LksPeriod::query()->create([
                'name' => 'November', 'start_date' => '2026-11-01', 'end_date' => '2026-11-30',
                'status' => 'active', 'recording_enabled' => true, 'target_proration_enabled' => true,
                'final_passing_threshold' => 90, 'created_by' => $user->id,
            ]);
            $participant = PeriodParticipantSnapshot::query()->create([
                'period_id' => $period->id, 'user_id' => $user->id, 'participant_name_snapshot' => $user->name,
                'gender_snapshot' => 'akhwat', 'level_snapshot' => 'staff', 'category_snapshot' => 'regular',
                'participation_start_date' => '2026-11-16',
            ]);
            PeriodActivity::query()->create([
                'period_id' => $period->id, 'activity_code_snapshot' => 'TEST', 'activity_name_snapshot' => 'Aktivitas uji',
                'target_count' => 20, 'minimum_target_count' => 20, 'max_per_week' => 1,
                'menstruation_exempt' => true, 'weight' => 1, 'is_active' => true, 'sort_order' => 1,
            ]);
            PeriodMenstruationDispensation::query()->create([
                'period_participant_id' => $participant->id, 'start_date' => '2026-11-23', 'end_date' => '2026-11-29',
                'recorded_by_user_id' => $user->id,
            ]);

            $this->actingAs($user)->getJson(route('api.lks.dashboard', ['date' => '2026-11-16']))
                ->assertOk()
                ->assertJsonPath('data.activities.0.target_count', 2)
                ->assertJsonPath('data.personal_summary.activities.0.target_count', 2);
            $this->actingAs($user)->getJson(route('api.lks.recap', ['period_id' => $period->id]))
                ->assertOk()->assertJsonPath('data.participants.0.activities.0.target_count', 2);
        } finally {
            Carbon::setTestNow();
        }
    }

    public function test_weekly_capacity_migration_preserves_closed_period_policy(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            $this->markTestSkipped('Requires PostgreSQL temporary table semantics.');
        }
        DB::statement('CREATE TEMP TABLE lks_periods (id integer primary key, name text, status text) ON COMMIT DROP');
        DB::table('lks_periods')->insert([
            ['id' => 1, 'name' => 'historis', 'status' => 'closed'],
            ['id' => 2, 'name' => 'berjalan', 'status' => 'active'],
            ['id' => 3, 'name' => 'rencana', 'status' => 'draft'],
        ]);
        $migration = require database_path('migrations/2026_12_02_000002_add_weekly_target_capacity_to_lks_periods.php');
        $migration->up();
        DB::table('lks_periods')->insert(['id' => 4, 'name' => 'baru', 'status' => 'draft']);
        $rows = DB::table('lks_periods')->orderBy('id')->get();
        $this->assertSame(['historis', 'berjalan', 'rencana', 'baru'], $rows->pluck('name')->all());
        $this->assertSame([false, true, true, true], $rows->map(fn ($row) => (bool) $row->weekly_target_capacity_enabled)->all());
    }

    public function test_recap_shows_configured_and_prorated_magang_targets(): void
    {
        $user = User::factory()->create();
        $period = LksPeriod::query()->create([
            'name' => 'November', 'start_date' => '2026-11-01', 'end_date' => '2026-11-30',
            'status' => 'closed', 'final_passing_threshold' => 90, 'created_by' => $user->id,
            'target_proration_enabled' => true,
        ]);
        PeriodParticipantSnapshot::query()->create([
            'period_id' => $period->id, 'user_id' => $user->id, 'participant_name_snapshot' => $user->name,
            'gender_snapshot' => 'ikhwan', 'level_snapshot' => 'staff', 'category_snapshot' => 'magang',
            'participation_start_date' => '2026-11-16',
        ]);
        PeriodActivity::query()->create([
            'period_id' => $period->id, 'activity_code_snapshot' => 'TEST', 'activity_name_snapshot' => 'Aktivitas uji',
            'target_count' => 20, 'minimum_target_count' => 20, 'magang_target_count' => 10,
            'magang_minimum_target_count' => 10, 'magang_is_active' => true, 'weight' => 1, 'is_active' => true, 'sort_order' => 1,
        ]);

        $this->actingAs($user)->getJson(route('api.lks.recap', ['period_id' => $period->id]))
            ->assertOk()
            ->assertJsonPath('data.participants.0.activities.0.configured_target_count', 10)
            ->assertJsonPath('data.participants.0.activities.0.target_count', 5)
            ->assertJsonPath('data.participants.0.activities.0.completed_count', 0)
            ->assertJsonPath('data.participants.0.activities.0.percentage', 0);
    }

    public function test_santri_can_read_only_own_checklists_in_closed_periods(): void
    {
        $user = User::factory()->create();
        $other = User::factory()->create();
        $period = LksPeriod::query()->create([
            'name' => 'November', 'start_date' => '2026-11-01', 'end_date' => '2026-11-30',
            'status' => 'closed', 'final_passing_threshold' => 90, 'created_by' => $user->id,
        ]);
        $participant = PeriodParticipantSnapshot::query()->create([
            'period_id' => $period->id, 'user_id' => $user->id, 'participant_name_snapshot' => $user->name,
            'gender_snapshot' => 'ikhwan', 'level_snapshot' => 'staff', 'category_snapshot' => 'regular',
            'participation_start_date' => '2026-11-01',
        ]);
        $activity = PeriodActivity::query()->create([
            'period_id' => $period->id, 'activity_code_snapshot' => 'TEST', 'activity_name_snapshot' => 'Aktivitas uji',
            'target_count' => 1, 'minimum_target_count' => 1, 'weight' => 1, 'is_active' => true, 'sort_order' => 1,
        ]);
        LksChecklist::query()->create([
            'period_participant_id' => $participant->id, 'period_activity_id' => $activity->id,
            'checklist_date' => '2026-11-02', 'is_completed' => true, 'recorded_by_user_id' => $user->id,
        ]);

        $url = '/api/lks/periods/'.$period->id.'/my-checklists?date=2026-11-02';
        $this->actingAs($user)->getJson($url)->assertOk()
            ->assertJsonPath('data.activities.0.name', 'Aktivitas uji')
            ->assertJsonPath('data.activities.0.status', 'completed');
        $this->actingAs($other)->getJson($url)->assertNotFound();
        PeriodParticipantSnapshot::query()->create([
            'period_id' => $period->id, 'user_id' => $other->id, 'participant_name_snapshot' => $other->name,
            'gender_snapshot' => 'ikhwan', 'level_snapshot' => 'staff', 'category_snapshot' => 'regular',
            'participation_start_date' => '2026-11-01',
        ]);
        $this->actingAs($other)->getJson($url.'&participant_id='.$participant->id)->assertOk()
            ->assertJsonPath('data.activities.0.status', 'not_recorded');
        $this->actingAs($user)->getJson('/api/lks/periods/'.$period->id.'/my-checklists?date=2026-11-03')
            ->assertOk()->assertJsonPath('data.activities.0.status', 'not_recorded');
        LksChecklist::query()->where('period_participant_id', $participant->id)->update(['is_completed' => false]);
        $this->actingAs($user)->getJson($url)->assertJsonPath('data.activities.0.status', 'not_completed');
        LksChecklist::query()->where('period_participant_id', $participant->id)->update(['is_completed' => true]);
        $participant->update(['gender_snapshot' => 'akhwat', 'category_snapshot' => 'magang', 'participation_start_date' => '2026-11-03']);
        $activity->update(['magang_is_active' => true, 'magang_menstruation_exempt' => true]);
        PeriodMenstruationDispensation::query()->create([
            'period_participant_id' => $participant->id, 'start_date' => '2026-11-02', 'end_date' => '2026-11-02',
            'recorded_by_user_id' => $user->id,
        ]);
        PeriodHolidaySnapshot::query()->create([
            'period_id' => $period->id, 'holiday_date' => '2026-11-02', 'name' => 'Libur', 'type' => 'holiday',
        ]);
        $this->actingAs($user)->getJson($url)->assertOk()
            ->assertJsonPath('data.before_participation', true)
            ->assertJsonPath('data.holiday', true)
            ->assertJsonPath('data.activities.0.status', 'completed')
            ->assertJsonPath('data.activities.0.scheduled', false)
            ->assertJsonPath('data.activities.0.dispensation', true)
            ->assertJsonPath('data.activities.0.excluded_from_score', true);
        $this->actingAs($user)->getJson('/api/lks/periods/'.$period->id.'/my-checklists?date=2026-12-01')
            ->assertUnprocessable();
        $period->update(['status' => 'active']);
        $this->actingAs($user)->getJson($url)->assertNotFound();
    }
}
