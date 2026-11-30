<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('period_participant_snapshots', function (Blueprint $table): void {
            $table->boolean('excluded_from_reports')->default(false);
        });
    }

    public function down(): void
    {
        throw new RuntimeException('Rollback pengecualian peserta tidak didukung karena dapat mengubah laporan historis.');
    }
};
