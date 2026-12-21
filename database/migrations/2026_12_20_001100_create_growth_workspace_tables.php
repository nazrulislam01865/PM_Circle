<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('member_growth_article_reads', function (Blueprint $table): void {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('issue_id')->constrained('newsletter_issues')->cascadeOnDelete();
            $table->timestamp('first_read_at');
            $table->primary(['user_id', 'issue_id']);
            $table->index(['user_id', 'first_read_at']);
        });
        // Catalog definitions are not earned badges or seeded member activity.
        Schema::create('growth_milestone_definitions', function (Blueprint $table): void {
            $table->string('code', 40)->primary();
            $table->string('name', 100);
            $table->json('criteria');
            $table->unsignedSmallInteger('position');
            $table->boolean('enabled')->default(true);
        });
        $definitions = [
            ['first-challenge', 'First challenge', ['challenge' => 1]],
            ['learning-explorer', 'Learning explorer', ['news' => 1, 'challenge' => 1]],
            ['community-contributor', 'Community contributor', ['community' => 1]],
            ['weekly-habit', 'Weekly habit', ['habitDays' => 7]],
            ['curious-reader', 'Curious reader', ['news' => 1]],
            ['growth-mindset', 'Growth mindset', ['challenge' => 1, 'news' => 1, 'community' => 1]],
        ];
        foreach ($definitions as $index => [$code, $name, $criteria]) {
            DB::table('growth_milestone_definitions')->insert(['code' => $code, 'name' => $name, 'criteria' => json_encode($criteria, JSON_THROW_ON_ERROR), 'position' => $index]);
        }
        Schema::create('member_growth_habits', function (Blueprint $table): void {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('day');
            $table->string('habit', 24);
            $table->primary(['user_id', 'day', 'habit']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('growth_milestone_definitions');
        Schema::dropIfExists('member_growth_habits');
        Schema::dropIfExists('member_growth_article_reads');
    }
};
