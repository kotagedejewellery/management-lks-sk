<?php

namespace Tests\Feature\Lks;

use App\Models\LksPeriod;
use App\Models\LksChecklist;
use App\Models\PeriodActivity;
use App\Models\PeriodParticipantSnapshot;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;
use ZipArchive;

class PeriodSpreadsheetTest extends TestCase
{
    use DatabaseTransactions;

    public function test_preview_and_excel_exclude_leaders_and_group_staff_by_department(): void
    {
        $admin = User::factory()->create();
        $admin->roles()->attach(Role::query()->where('code', 'admin')->firstOrFail());
        $period = LksPeriod::query()->create(['name' => 'Uji', 'start_date' => '2026-11-01', 'end_date' => '2026-11-30', 'status' => 'closed', 'final_passing_threshold' => 90, 'created_by' => $admin->id, 'signatories_snapshot' => [['role' => 'general_manager', 'title' => 'General Manager', 'name' => 'Pejabat Uji']]]);
        $activity = PeriodActivity::query()->create(['period_id' => $period->id, 'activity_code_snapshot' => 'TEST', 'activity_name_snapshot' => 'Aktivitas', 'target_count' => 1, 'minimum_target_count' => 1, 'weight' => 1, 'is_active' => true, 'sort_order' => 1]);
        $departments = ['Selling' => (string) Str::uuid(), 'Operation' => (string) Str::uuid()];
        $groupLeader = User::factory()->create(['name' => 'Leader Kelompok']);
        foreach ([['Leader X', 'leader', 'Selling'], ['Zara', 'staff', 'Selling'], ['Andi', 'staff', 'Operation']] as [$name, $level, $department]) {
            $user = User::factory()->create(['name' => $name]);
            $participant = PeriodParticipantSnapshot::query()->create(['period_id' => $period->id, 'user_id' => $user->id, 'participant_name_snapshot' => $name, 'gender_snapshot' => 'ikhwan', 'level_snapshot' => $level, 'category_snapshot' => 'regular', 'department_id_snapshot' => $departments[$department], 'department_name_snapshot' => $department, 'participation_start_date' => '2026-11-01']);
            if ($name === 'Andi') $participant->update(['leader_user_id_snapshot' => $groupLeader->id, 'leader_name_snapshot' => $groupLeader->name]);
            if ($level === 'leader') LksChecklist::query()->create(['period_participant_id' => $participant->id, 'period_activity_id' => $activity->id, 'checklist_date' => '2026-11-02', 'is_completed' => true, 'recorded_by_user_id' => $user->id]);
        }
        $excluded = User::factory()->create(['name' => 'Dikecualikan']);
        PeriodParticipantSnapshot::query()->create(['period_id' => $period->id, 'user_id' => $excluded->id, 'participant_name_snapshot' => $excluded->name, 'gender_snapshot' => 'ikhwan', 'level_snapshot' => 'staff', 'category_snapshot' => 'regular', 'department_id_snapshot' => $departments['Selling'], 'department_name_snapshot' => 'Selling', 'participation_start_date' => '2026-11-01', 'excluded_from_reports' => true]);
        $url = '/api/lks/admin/exports/periods/'.$period->id.'/spreadsheet';
        $response = $this->actingAs($admin)->getJson($url)->assertOk();
        $rows = $response->json('data.rows');
        $contents = json_encode($rows, JSON_THROW_ON_ERROR);
        $this->assertStringNotContainsString('Leader X', $contents);
        $this->assertStringNotContainsString('Dikecualikan', $contents);
        $this->assertLessThan(strpos($contents, 'Selling'), strpos($contents, 'Operation'));
        $this->assertStringContainsString('Andi', $contents);
        $this->assertStringContainsString('Zara', $contents);
        $summary = collect($rows)->first(fn ($row) => $row[0] === 'Jumlah Staff');
        $this->assertSame(2, $summary[1]);
        $this->assertEquals(0, $summary[3]);
        $this->assertStringContainsString('Pejabat Uji', $contents);
        $this->assertStringContainsString('General Manager', $contents);
        $this->assertStringContainsString('2026-11-01', $contents);
        $this->assertStringContainsString('2026-11-30', $contents);
        $this->assertStringContainsString(config('lks-export.organization_name'), $contents);
        $file = tempnam(sys_get_temp_dir(), 'lks-xlsx-test-');
        try {
            file_put_contents($file, base64_decode($response->json('data.xlsx'), true));
            $zip = new ZipArchive();
            $this->assertTrue($zip->open($file));
            $sheet = $zip->getFromName('xl/worksheets/sheet1.xml');
            $this->assertStringContainsString('Andi', $sheet);
            $this->assertStringNotContainsString('Leader X', $sheet);
            $this->assertStringContainsString('<c t="n">', $sheet);
            foreach (['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/worksheets/sheet1.xml'] as $entry) {
                $xml = new \DOMDocument();
                $this->assertTrue($xml->loadXML($zip->getFromName($entry)), $entry.' harus berupa XML yang valid');
            }
            $sheetXml = new \DOMDocument();
            $sheetXml->loadXML($sheet);
            $actualRows = [];
            foreach ($sheetXml->getElementsByTagName('row') as $sheetRow) {
                $cells = [];
                foreach ($sheetRow->getElementsByTagName('c') as $cell) $cells[] = $cell->textContent;
                $actualRows[] = $cells;
            }
            $this->assertSame(array_map(fn ($row) => array_map(fn ($value) => (string) ($value ?? ''), $row), $rows), $actualRows);
            $zip->close();
        } finally {
            unlink($file);
        }
        $departmentResponse = $this->getJson($url.'?report=department&department_id='.$departments['Selling'])->assertOk();
        $this->assertStringContainsString('selling', $departmentResponse->json('data.filename'));
        $operationResponse = $this->getJson($url.'?report=department&department_id='.$departments['Operation'])->assertOk();
        $this->assertNotSame($departmentResponse->json('data.filename'), $operationResponse->json('data.filename'));
        $departmentRows = json_encode($departmentResponse->json('data.rows'));
        $this->assertStringContainsString('Leader X', $departmentRows);
        $this->assertStringContainsString('Zara', $departmentRows);
        $this->assertStringNotContainsString('Andi', $departmentRows);
        $leaderRows = json_encode($this->getJson($url.'?report=leaders')->assertOk()->json('data.rows'));
        $this->assertStringContainsString('Leader X', $leaderRows);
        $this->assertStringContainsString('Leader Kelompok', $leaderRows);
        $this->assertStringNotContainsString('Zara', $leaderRows);
        $groupRow = collect(json_decode($leaderRows, true))->first(fn ($row) => $row[0] === 'Leader Kelompok');
        $this->assertSame('—', $groupRow[4]);
        $this->assertEquals(0, $groupRow[5]);
        $this->assertSame(0, $groupRow[8]);
        $this->assertSame(1, $groupRow[9]);
        $staffRows = json_encode($this->getJson($url.'?report=staff')->assertOk()->json('data.rows'));
        $this->assertStringNotContainsString('Leader X', $staffRows);
        $this->assertStringContainsString('Zara', $staffRows);
        $this->getJson($url.'?report=department&department_id='.Str::uuid())->assertNotFound();
        $this->getJson($url.'?report=invalid')->assertUnprocessable();
        $period->update(['status' => 'active']);
        $activeRows = $this->getJson($url)->assertOk()->json('data.rows');
        $this->assertNotNull(collect($activeRows)->first(fn ($row) => in_array('Capaian sementara', $row, true)));
        $staff = User::factory()->create();
        $this->actingAs($staff)->getJson($url)->assertForbidden();
    }
}
