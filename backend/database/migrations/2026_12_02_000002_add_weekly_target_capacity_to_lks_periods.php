<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lks_periods', function (Blueprint $table): void {
            $table->boolean('weekly_target_capacity_enabled')->default(true);
        });

        DB::table('lks_periods')->where('status', 'closed')->update(['weekly_target_capacity_enabled' => false]);
    }

    public function down(): void
    {
        throw new \LogicException('Kebijakan target mingguan bersifat forward-only untuk menjaga hasil periode.');
    }
};
