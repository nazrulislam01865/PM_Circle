<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('resume_builder_templates', function (Blueprint $table): void {
            $table->timestamp('archived_at')->nullable();
        });
    }

    public function down(): void
    {
        // Built-in archive markers must not become duplicate published templates.
        \Illuminate\Support\Facades\DB::table('resume_builder_templates')->whereNotNull('archived_at')->where('template_key', 'not like', 'custom-%')->delete();
        Schema::table('resume_builder_templates', fn (Blueprint $table) => $table->dropColumn('archived_at'));
    }
};
