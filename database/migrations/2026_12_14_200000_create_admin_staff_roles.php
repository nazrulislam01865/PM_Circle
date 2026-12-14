<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('admin_roles', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 100)->unique();
            $table->json('permissions');
            $table->timestamps();
        });
        Schema::table('users', function (Blueprint $table): void {
            $table->foreignId('admin_role_id')->nullable()->index()->constrained('admin_roles')->restrictOnDelete();
        });
        DB::table('admin_roles')->insert([
            'name' => 'Course Contributor',
            'permissions' => json_encode(['courses.view', 'courses.prepare'], JSON_THROW_ON_ERROR),
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        // Never silently turn delegated staff into unrestricted administrators.
        if (DB::table('users')->whereNotNull('admin_role_id')->exists()) {
            throw new RuntimeException('Reassign or disable delegated staff before rolling back admin access.');
        }
        Schema::table('users', fn (Blueprint $table) => $table->dropConstrainedForeignId('admin_role_id'));
        Schema::dropIfExists('admin_roles');
    }
};
