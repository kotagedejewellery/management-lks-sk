<?php

namespace Tests\Unit;

use App\Models\LksPeriod;
use App\Models\PeriodActivity;
use App\Models\PeriodParticipantSnapshot;
use App\Services\LksScoreCalculator;
use App\Services\ChecklistRecordingService;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class EffectiveActivityTargetTest extends TestCase
{
    public function test_weekly_capacity_also_limits_participants_from_period_start(): void
    {
        $period = new LksPeriod(['start_date' => '2026-11-01', 'end_date' => '2026-11-30', 'target_proration_enabled' => true]);
        $period->forceFill(['weekly_target_capacity_enabled' => true]);
        $activity = new PeriodActivity(['target_count' => 20, 'minimum_target_count' => 20, 'max_per_week' => 1]);
        $participant = new PeriodParticipantSnapshot(['participation_start_date' => '2026-11-01']);

        $target = (new LksScoreCalculator())->effectiveTargets($activity, $period, [], $participant);
        $this->assertSame(6, $target['target_count']);
        $this->assertSame(6, $target['minimum_target_count']);
    }

    public function test_closed_legacy_period_keeps_full_participant_target(): void
    {
        $period = new LksPeriod(['status' => 'closed', 'start_date' => '2026-11-01', 'end_date' => '2026-11-30']);
        $activity = new PeriodActivity(['target_count' => 20, 'minimum_target_count' => 20, 'max_per_week' => 1]);
        $participant = new PeriodParticipantSnapshot(['participation_start_date' => '2026-11-01']);

        $this->assertSame(20, (new LksScoreCalculator())->effectiveTargets($activity, $period, [], $participant)['target_count']);
    }

    public function test_weekly_limit_caps_a_prorated_target_to_the_recordable_capacity(): void
    {
        $period = new LksPeriod(['start_date' => '2026-11-01', 'end_date' => '2026-11-29', 'target_proration_enabled' => true]);
        $period->forceFill(['weekly_target_capacity_enabled' => true]);
        $activity = new PeriodActivity(['target_count' => 8, 'minimum_target_count' => 8, 'max_per_week' => 1, 'menstruation_exempt' => false]);
        $participant = new PeriodParticipantSnapshot(['participation_start_date' => '2026-11-23']);

        $targets = (new LksScoreCalculator())->effectiveTargets($activity, $period, [], $participant);
        $blocked = (new ChecklistRecordingService())->weeklyLimitReached($participant, $activity, Carbon::parse('2026-11-24'), ['2026-11-23']);

        $this->assertSame(1, $targets['target_count']);
        $this->assertSame(1, $targets['minimum_target_count']);
        $this->assertTrue($blocked);
    }

    public function test_closed_legacy_period_preserves_the_original_prorated_target(): void
    {
        $period = new LksPeriod(['status' => 'closed', 'start_date' => '2026-11-01', 'end_date' => '2026-11-29', 'target_proration_enabled' => true]);
        $activity = new PeriodActivity(['target_count' => 8, 'minimum_target_count' => 8, 'max_per_week' => 1]);
        $participant = new PeriodParticipantSnapshot(['participation_start_date' => '2026-11-23']);

        $this->assertSame(2, (new LksScoreCalculator())->effectiveTargets($activity, $period, [], $participant)['target_count']);
    }

    public function test_weekly_capacity_uses_magang_schedule_holidays_and_dispensation(): void
    {
        $period = new LksPeriod(['start_date' => '2026-11-01', 'end_date' => '2026-11-29', 'target_proration_enabled' => true]);
        $period->forceFill(['weekly_target_capacity_enabled' => true]);
        $activity = new PeriodActivity([
            'target_count' => 20, 'minimum_target_count' => 20, 'max_per_week' => 8,
            'magang_target_count' => 12, 'magang_minimum_target_count' => 12,
            'magang_max_per_week' => 2, 'magang_allowed_weekdays' => '{1,2,3,4,5}',
        ]);
        $participant = new PeriodParticipantSnapshot(['category_snapshot' => 'magang', 'participation_start_date' => '2026-11-23']);

        $result = (new LksScoreCalculator())->effectiveTargets($activity, $period, ['2026-11-23', '2026-11-24'], $participant, ['2026-11-25', '2026-11-26']);
        $this->assertSame(1, $result['target_count']);
        $this->assertSame(1, $result['minimum_target_count']);
    }

    public function test_weekly_capacity_remains_active_after_closure_and_uses_magang_weekly_limit(): void
    {
        $period = new LksPeriod(['status' => 'closed', 'start_date' => '2026-11-01', 'end_date' => '2026-11-29', 'target_proration_enabled' => true]);
        $period->forceFill(['weekly_target_capacity_enabled' => true]);
        $activity = new PeriodActivity([
            'target_count' => 20, 'minimum_target_count' => 20, 'max_per_week' => 8,
            'magang_target_count' => 20, 'magang_minimum_target_count' => 10,
            'magang_max_per_week' => 1, 'magang_allowed_weekdays' => '{1,2,3,4,5}',
        ]);
        $participant = new PeriodParticipantSnapshot(['category_snapshot' => 'magang', 'participation_start_date' => '2026-11-16']);

        $result = (new LksScoreCalculator())->effectiveTargets($activity, $period, ['2026-11-16'], $participant, ['2026-11-23']);
        $this->assertSame(2, $result['target_count']);
        $this->assertSame(2, $result['minimum_target_count']);
    }

    public function test_weekday_holidays_reduce_the_effective_target_and_keep_the_same_completion_ratio(): void
    {
        $period = new LksPeriod([
            'start_date' => '2026-10-01',
            'end_date' => '2026-10-31',
        ]);
        $activity = new PeriodActivity([
            'target_count' => 20,
            'minimum_target_count' => 14,
            'allowed_weekdays' => '{1,2,3,4,5}',
        ]);

        $result = (new LksScoreCalculator())->effectiveTargets($activity, $period, [
            '2026-10-01', '2026-10-02', '2026-10-05',
        ]);

        $this->assertSame(19, $result['target_count']);
        $this->assertSame(14, $result['minimum_target_count']);
        $this->assertSame('regular', $result['category']);
    }

    public function test_magang_participant_uses_the_magang_targets(): void
    {
        $period = new LksPeriod([
            'start_date' => '2026-10-01',
            'end_date' => '2026-10-31',
        ]);
        $activity = new PeriodActivity([
            'target_count' => 20,
            'minimum_target_count' => 14,
            'magang_target_count' => 15,
            'magang_minimum_target_count' => 11,
        ]);
        $participant = new PeriodParticipantSnapshot(['category_snapshot' => 'magang']);

        $result = (new LksScoreCalculator())->effectiveTargets($activity, $period, [], $participant);

        $this->assertSame(15, $result['target_count']);
        $this->assertSame(11, $result['minimum_target_count']);
        $this->assertSame('magang', $result['category']);
    }

    public function test_late_participant_target_is_prorated_to_their_remaining_eligible_days(): void
    {
        $period = new LksPeriod([
            'start_date' => '2026-10-01',
            'end_date' => '2026-10-31',
            'target_proration_enabled' => true,
        ]);
        $activity = new PeriodActivity([
            'target_count' => 20,
            'minimum_target_count' => 14,
            'allowed_weekdays' => '{1,2,3,4,5}',
        ]);
        $participant = new PeriodParticipantSnapshot([
            'participation_start_date' => '2026-10-16',
        ]);

        $result = (new LksScoreCalculator())->effectiveTargets($activity, $period, [], $participant);

        $this->assertSame(10, $result['target_count']);
        $this->assertSame(7, $result['minimum_target_count']);
    }

    public function test_existing_closed_period_keeps_its_non_prorated_target(): void
    {
        $period = new LksPeriod([
            'start_date' => '2026-10-01',
            'end_date' => '2026-10-31',
            'target_proration_enabled' => false,
        ]);
        $activity = new PeriodActivity([
            'target_count' => 20,
            'minimum_target_count' => 14,
            'allowed_weekdays' => '{1,2,3,4,5}',
        ]);
        $participant = new PeriodParticipantSnapshot([
            'participation_start_date' => '2026-10-16',
        ]);

        $result = (new LksScoreCalculator())->effectiveTargets($activity, $period, [], $participant);

        $this->assertSame(20, $result['target_count']);
        $this->assertSame(14, $result['minimum_target_count']);
    }

    public function test_missing_proration_policy_keeps_the_existing_target_until_its_migration_is_applied(): void
    {
        $period = new LksPeriod([
            'start_date' => '2026-10-01',
            'end_date' => '2026-10-31',
        ]);
        $activity = new PeriodActivity([
            'target_count' => 20,
            'minimum_target_count' => 14,
            'allowed_weekdays' => '{1,2,3,4,5}',
        ]);
        $participant = new PeriodParticipantSnapshot([
            'participation_start_date' => '2026-10-16',
        ]);

        $result = (new LksScoreCalculator())->effectiveTargets($activity, $period, [], $participant);

        $this->assertSame(20, $result['target_count']);
        $this->assertSame(14, $result['minimum_target_count']);
    }

    public function test_menstruation_dispensation_reduces_only_the_configured_activity_target(): void
    {
        $period = new LksPeriod([
            'start_date' => '2026-10-01',
            'end_date' => '2026-10-31',
        ]);
        $activity = new PeriodActivity([
            'target_count' => 20,
            'minimum_target_count' => 14,
            'allowed_weekdays' => '{1,2,3,4,5}',
            'menstruation_exempt' => true,
        ]);
        $participant = new PeriodParticipantSnapshot(['gender_snapshot' => 'akhwat']);

        $result = (new LksScoreCalculator())->effectiveTargets($activity, $period, [], $participant, [
            '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09',
        ]);

        $this->assertSame(16, $result['target_count']);
        $this->assertSame(12, $result['minimum_target_count']);
    }
}
