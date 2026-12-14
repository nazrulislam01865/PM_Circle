<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('admin_roles', function (Blueprint $table): void {
            $table->unsignedSmallInteger('level')->default(1);
            $table->boolean('is_system')->default(false);
        });

        // Never promote a previously user-created role merely because it is named Admin.
        foreach (DB::table('admin_roles')->whereRaw('LOWER(name) = ?', ['admin'])->get() as $legacy) {
            $suffix = 0;
            do {
                $name = 'Legacy Admin role '.$legacy->id.($suffix ? ' ('.$suffix.')' : '');
                $suffix++;
            } while (DB::table('admin_roles')->whereRaw('LOWER(name) = ?', [strtolower($name)])->exists());
            DB::table('admin_roles')->where('id', $legacy->id)->update(['name' => $name]);
        }
        $admin = DB::table('admin_roles')->insertGetId([
            'name' => 'Admin', 'level' => 100, 'is_system' => true, 'permissions' => '[]',
            'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('users')->where('is_admin', true)->whereNull('admin_role_id')->update(['admin_role_id' => $admin]);

        // A consolidated Manage grant is broader than an old individual settings grant.
        // Preserve it only when all old component grants were present; otherwise require review.
        foreach (DB::table('admin_roles')->where('is_system', false)->get() as $role) {
            $old = json_decode($role->permissions, true, 512, JSON_THROW_ON_ERROR);
            $keys = array_values(array_filter($old, fn ($key) => ! preg_match('/^(course_catalog|course_reviews|course_ai|pmp_public|pmp_ai)\./', $key)));
            if (! array_diff(['courses.view', 'course_catalog.view', 'course_catalog.manage', 'course_reviews.view', 'course_reviews.manage', 'course_ai.view', 'course_ai.manage'], $old)) {
                $keys[] = 'courses.manage';
            }
            // Existing question-bank Manage did not authorize public-page or AI settings.
            if (in_array('pmp_bank.manage', $old, true) && array_diff(['pmp_public.view', 'pmp_public.edit_all', 'pmp_ai.view', 'pmp_ai.manage'], $old)) {
                $keys = array_values(array_diff($keys, ['pmp_bank.manage']));
            }
            DB::table('admin_roles')->where('id', $role->id)->update(['permissions' => json_encode(array_values(array_unique($keys)), JSON_THROW_ON_ERROR)]);
        }
    }

    public function down(): void
    {
        throw new RuntimeException('Role hierarchy upgrade cannot be safely reversed automatically. Restore the pre-upgrade database backup and matching code if necessary.');
    }
};
