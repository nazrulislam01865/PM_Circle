<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('learning_courses', function (Blueprint $table): void {
            $table->foreignId('created_by')->nullable()->index()->constrained('users')->nullOnDelete();
        });
        // Preserve already granted access, rather than silently reducing existing staff roles.
        // Snapshot of v1 -> v2 grants: no runtime config dependency in this migration.
        $map = [
            'course_catalog.manage' => ['course_catalog.view', 'course_catalog.manage'],
            'course_reviews.manage' => ['course_reviews.view', 'course_reviews.manage'],
            'course_ai.manage' => ['course_ai.view', 'course_ai.manage'],
            'coming_soon.manage' => ['coming_soon.view', 'coming_soon.manage'],
            'events.manage' => ['events.view', 'events.create', 'events.edit_all', 'events.manage', 'events.publish'],
            'support.manage' => ['support.view', 'support.edit_all'],
            'moderation.manage' => ['moderation.view', 'moderation.manage'],
            'reactions.manage' => ['reactions.view', 'reactions.create', 'reactions.edit_all', 'reactions.manage', 'reactions.upload'],
            'achievements.manage' => ['achievements.view', 'achievements.create', 'achievements.edit_all', 'achievements.delete', 'achievements.publish'],
            'profile_rewards.manage' => ['profile_rewards.view', 'profile_rewards.manage'],
            'legal.manage' => ['legal.view', 'legal.edit_all', 'legal.publish'],
            'homepage.manage' => ['homepage.view', 'homepage.edit_all', 'homepage.upload'],
            'public_pages.manage' => ['public_pages.view', 'public_pages.edit_all'],
            'insights.manage' => ['insights.view', 'insights.create', 'insights.edit_all', 'insights.delete', 'insights.manage', 'insights.upload', 'insights.publish'],
            'branding.manage' => ['branding.view', 'branding.edit_all'],
            'footer.manage' => ['footer.view', 'footer.edit_all'],
            'interview.manage' => ['interview.view', 'interview.create', 'interview.edit_all', 'interview.delete', 'interview.export', 'interview.manage', 'interview.upload'],
            'pmp_bank.manage' => ['pmp_bank.view', 'pmp_bank.create', 'pmp_bank.edit_all', 'pmp_bank.export', 'pmp_bank.manage', 'pmp_bank.upload', 'pmp_bank.publish'],
            'pmp_public.manage' => ['pmp_public.view', 'pmp_public.edit_all'],
            'visibility.manage' => ['visibility.view', 'visibility.manage'],
            'navigation.manage' => ['navigation.view', 'navigation.create', 'navigation.edit_all'],
            'member_access.manage' => ['member_access.view', 'member_access.manage'],
            'membership.manage' => ['membership.view', 'membership.assign', 'membership.manage'],
            'master.manage' => ['master.view', 'master.create', 'master.edit_all', 'master.delete'],
            'ai_workspace.manage' => ['ai_workspace.view', 'ai_workspace.create', 'ai_workspace.edit_all', 'ai_workspace.delete', 'ai_workspace.link', 'ai_workspace.manage', 'ai_workspace.publish'],
            'ai_usage.manage' => ['ai_usage.view', 'ai_usage.assign', 'ai_usage.manage'],
            'pmp_ai.manage' => ['pmp_ai.view', 'pmp_ai.manage'],
            'daily.manage' => ['daily.view', 'daily.create', 'daily.edit_all', 'daily.assign', 'daily.manage', 'daily.upload', 'daily.publish'],
            'editorial.manage' => ['editorial.view', 'editorial.create', 'editorial.edit_all', 'editorial.publish'],
            'ai_credits.manage' => ['ai_credits.view', 'ai_credits.assign', 'ai_credits.manage', 'ai_credits.publish'],
            'staff.manage' => ['roles.view', 'roles.create', 'roles.edit_all', 'access.view', 'access.manage', 'staff.view', 'staff.create', 'staff.edit_all', 'staff.assign'],
            'courses.prepare' => ['courses.view', 'courses.create', 'courses.edit_all', 'courses.upload', 'courses.export'],
            'courses.publish' => ['courses.view', 'courses.publish'],
            'courses.delete' => ['courses.view', 'courses.delete'],
        ];
        foreach (DB::table('admin_roles')->select('id', 'permissions')->cursor() as $role) {
            $old = json_decode($role->permissions, true, 64, JSON_THROW_ON_ERROR);
            $expanded = [];
            foreach ($old as $key) {
                array_push($expanded, ...($map[$key] ?? [$key]));
            }
            DB::table('admin_roles')->where('id', $role->id)->update(['permissions' => json_encode(array_values(array_unique($expanded)), JSON_THROW_ON_ERROR)]);
        }
    }

    public function down(): void
    {
        // A reverse conversion would silently widen granular grants. Require an explicit backup restore.
        throw new RuntimeException('Restore the pre-upgrade database backup to roll back administrative permissions.');
    }
};
