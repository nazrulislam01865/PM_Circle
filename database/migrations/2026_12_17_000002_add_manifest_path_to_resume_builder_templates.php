<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Some installations ran the earlier metadata migration with this column included.
        if (! Schema::hasColumn('resume_builder_templates', 'manifest_path')) {
            Schema::table('resume_builder_templates', function (Blueprint $table): void {
                $table->string('manifest_path', 180)->nullable();
            });
        }
    }

    public function down(): void
    {
        Schema::table('resume_builder_templates', function (Blueprint $table): void {
            $table->dropColumn('manifest_path');
        });
    }
};
