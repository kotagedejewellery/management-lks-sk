<?php

namespace Tests\Feature\Lks;

use App\Models\LksChecklist;
use App\Models\LksPeriod;
use App\Models\PeriodActivity;
use App\Models\PeriodHolidaySnapshot;
use App\Models\PeriodMenstruationDispensation;
use App\Models\PeriodParticipantSnapshot;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class PersonalChecklistHistoryTest extends TestCase
{
    use DatabaseTransactions;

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
