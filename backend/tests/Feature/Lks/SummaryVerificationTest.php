<?php

namespace Tests\Feature\Lks;

use App\Http\Controllers\Lks\LksExportController;
use App\Models\LksDocumentVerification;
use App\Models\LksPeriod;
use App\Models\LksSummaryVerification;
use App\Models\PeriodParticipantSnapshot;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Tests\TestCase;

class SummaryVerificationTest extends TestCase
{
    use DatabaseTransactions;

    public function test_summary_versions_timezone_and_legacy_records(): void
    {
        $user = User::factory()->create();
        $period = LksPeriod::query()->create(['name' => 'Uji', 'start_date' => '2026-11-01', 'end_date' => '2026-11-30', 'status' => 'closed', 'created_by' => $user->id]);
        $participant = PeriodParticipantSnapshot::query()->create(['period_id' => $period->id, 'user_id' => $user->id, 'participant_name_snapshot' => $user->name, 'gender_snapshot' => 'ikhwan', 'level_snapshot' => 'staff', 'category_snapshot' => 'regular', 'participation_start_date' => '2026-11-01']);
        $issued = Carbon::parse('2026-11-30 20:30:00', 'UTC');
        $individual = LksDocumentVerification::query()->create(['period_id' => $period->id, 'participant_id' => $participant->id, 'public_token' => Str::random(40), 'document_code' => 'LKS-INDIVIDUAL', 'issued_at' => $issued]);
        $create = fn (?string $scope) => LksSummaryVerification::query()->create(['period_id' => $period->id, 'report_title' => 'Rekap Leader', 'content_fingerprint' => hash('sha256', Str::random()), 'scope_key' => $scope, 'public_token' => Str::random(40), 'document_code' => 'LKS-'.Str::upper(Str::random(10)), 'issued_at' => $issued]);
        $first = $create(hash('sha256', 'leader'));
        $other = $create(hash('sha256', 'staff'));
        $this->get(route('lks.verification.show', $individual))->assertOk()->assertSee('1 Desember 2026, 03:30 WIB');
        $this->get(route('lks.verification.summary', $first))->assertOk()->assertSee('1 Desember 2026, 03:30 WIB')->assertSee('Belum ada rekap sejenis');
        $newer = $create($first->scope_key);
        $this->get(route('lks.verification.summary', $first))->assertOk()->assertSee('Ada rekap sejenis yang diterbitkan setelah');
        $this->get(route('lks.verification.summary', $newer))->assertOk()->assertSee('Belum ada rekap sejenis');
        $this->get(route('lks.verification.summary', $other))->assertOk()->assertSee('Belum ada rekap sejenis');
        $legacy = $create(null);
        $this->get(route('lks.verification.summary', $legacy))->assertOk()->assertSee('belum dapat dibandingkan');
    }

    public function test_logo_change_issues_a_new_verification(): void
    {
        $user = User::factory()->create();
        $period = LksPeriod::query()->create(['name' => 'Uji logo', 'start_date' => '2026-11-01', 'end_date' => '2026-11-30', 'status' => 'closed', 'created_by' => $user->id]);
        $dir = sys_get_temp_dir().'/lks-logo-'.Str::random(16);
        mkdir($dir.'/brand', 0700, true);
        $logo = $dir.'/brand/yayasan-riyadhul-jannah.png';
        $originalPublic = app()->publicPath();
        app()->usePublicPath($dir);
        try {
            $controller = app(LksExportController::class);
            $method = new \ReflectionMethod($controller, 'summaryVerification');
            file_put_contents($logo, 'logo-pertama');
            $first = $method->invoke($controller, $period, 'Rekap Leader', ['leaders', null], ['data']);
            $same = $method->invoke($controller, $period, 'Rekap Leader', ['leaders', null], ['data']);
            $this->assertSame($first->id, $same->id);
            file_put_contents($logo, 'logo-kedua');
            $second = $method->invoke($controller, $period, 'Rekap Leader', ['leaders', null], ['data']);
            $this->assertNotSame($first->id, $second->id);
            $this->assertSame($first->scope_key, $second->scope_key);
        } finally {
            app()->usePublicPath($originalPublic);
            unlink($logo);
            rmdir($dir.'/brand');
            rmdir($dir);
        }
    }
}
