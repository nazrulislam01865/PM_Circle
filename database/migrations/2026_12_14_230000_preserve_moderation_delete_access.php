<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Existing moderation managers already had the right to archive reports.
        // Preserve that right when exposing Delete as an independent action.
        DB::table('admin_roles')->where('is_system', false)->select('id', 'permissions')->chunkById(100, function ($roles): void {
            foreach ($roles as $role) {
                $keys = json_decode($role->permissions, true, 512, JSON_THROW_ON_ERROR);
                if (in_array('moderation.view', $keys, true) && in_array('moderation.manage', $keys, true) && ! in_array('moderation.delete', $keys, true)) {
                    $keys[] = 'moderation.delete';
                    DB::table('admin_roles')->where('id', $role->id)->update(['permissions' => json_encode($keys, JSON_THROW_ON_ERROR)]);
                }
            }
        });
    }

    public function down(): void
    {
        // Reverting would make Manage implicitly authorize archive again.
        throw new RuntimeException('Restore the pre-upgrade database backup and matching code to revert this permission split.');
    }
};
