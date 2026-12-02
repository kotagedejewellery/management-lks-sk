<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('lks_summary_verifications', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('period_id')->constrained('lks_periods')->cascadeOnDelete();
            $table->string('report_title');
            $table->char('content_fingerprint', 64);
            $table->string('public_token', 40)->unique();
            $table->string('document_code', 20)->unique();
            $table->timestampTz('issued_at');
            $table->timestampsTz();
            $table->unique(['period_id', 'content_fingerprint']);
        });
    }

    public function down(): void
    {
        throw new RuntimeException('Summary verification records cannot be removed by rollback.');
    }
};
