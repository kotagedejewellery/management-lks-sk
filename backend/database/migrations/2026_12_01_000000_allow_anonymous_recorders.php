<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE lks_checklists ALTER COLUMN recorded_by_user_id DROP NOT NULL');
        DB::statement('ALTER TABLE period_menstruation_dispensations ALTER COLUMN recorded_by_user_id DROP NOT NULL');
    }

    public function down(): void
    {
        throw new RuntimeException('Rollback tidak didukung karena catatan peserta lain dapat memiliki pencatat anonim.');
    }
};
