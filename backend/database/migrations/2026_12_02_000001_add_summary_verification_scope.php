<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lks_summary_verifications', function (Blueprint $table): void {
            $table->char('scope_key', 64)->nullable();
        });
        DB::statement('ALTER TABLE lks_summary_verifications ADD COLUMN issuance_order BIGSERIAL');
        Schema::table('lks_summary_verifications', function (Blueprint $table): void {
            $table->index(['period_id', 'scope_key', 'issuance_order'], 'summary_verification_scope_order');
        });
    }

    public function down(): void
    {
        throw new RuntimeException('Summary verification history cannot be removed by rollback.');
    }
};
