<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('ai_member_period_limits', function (Blueprint $table): void {
            $table->id();
            $table->string('audience', 64); // free, or member:<id>; avoids nullable unique keys.
            $table->foreignId('user_id')->nullable()->constrained('users')->cascadeOnDelete();
            $table->string('feature', 64);
            $table->string('period', 12);
            $table->unsignedInteger('responses');
            $table->unsignedBigInteger('output_tokens')->nullable();
            $table->timestamps();
            $table->unique(['audience', 'feature'], 'ai_member_period_policy_key');
        });
        // A Free plan starts with one successful review per local day. Keep non-default
        // site settings; never overwrite the older setting or existing member data.
        $legacy = DB::table('daily_challenge_settings')->where('id',1)->value('max_reviews_per_user_daily');
        DB::table('ai_member_period_limits')->insert([
            'audience'=>'free', 'user_id'=>null, 'feature'=>'daily_challenge_review','period'=>'day',
            'responses'=>$legacy !== null && (int)$legacy !== 10 ? max(0,(int)$legacy) : 1,
            'output_tokens'=>null,'created_at'=>now(),'updated_at'=>now(),
        ]);
        Schema::table('ai_requests', function (Blueprint $table): void {
            $table->index(['user_id', 'created_at', 'feature_code'], 'ai_member_window_lookup');
        });
    }

    public function down(): void
    {
        Schema::table('ai_requests', fn (Blueprint $table) => $table->dropIndex('ai_member_window_lookup'));
        Schema::dropIfExists('ai_member_period_limits');
    }
};
