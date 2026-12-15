<?php

namespace Tests\Feature\Admin;

use App\Domain\Identity\Services\ResumeAssistantProfile;
use App\Models\AdminRole;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class ResumeTemplateManagementTest extends TestCase
{
    use RefreshDatabase;

    private function definition(): array
    {
        return [
            'id' => 'custom-delivery-v1', 'name' => 'Delivery Manager', 'category' => 'Professional',
            'description' => 'Experience-first CV', 'style' => 'modern',
            'sections' => ['experience', 'education'], 'hiddenFields' => ['experience' => ['soft']],
        ];
    }

    private function file(array $definition): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('template.json', json_encode($definition, JSON_THROW_ON_ERROR));
    }

    public function test_admin_can_publish_unique_definition_and_member_can_select_and_export_it(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($admin)->get('/admin/resume-templates')->assertOk()->assertInertia(fn ($page) => $page->has('templates', 6));
        $this->post('/admin/resume-templates', ['template' => $this->file($this->definition())])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseHas('resume_builder_templates', ['template_key' => 'custom-delivery-v1', 'created_by' => $admin->id]);
        $this->get('/admin/resume-templates')->assertOk()->assertInertia(fn ($page) => $page->has('templates', 7)->where('templates.6.id', 'custom-delivery-v1'));
        $this->post('/admin/resume-templates', ['template' => $this->file($this->definition())])->assertSessionHasErrors('template');
        $this->post('/admin/resume-templates', ['template' => $this->file(array_replace($this->definition(), ['id' => 'custom-invalid', 'style' => 'html']))])->assertSessionHasErrors('template');
        $this->assertDatabaseCount('resume_builder_templates', 1);

        config()->set('pmwaypoint.temporary_paid_access_enabled', true);
        $member = User::factory()->create(['onboarding_step' => 3]);
        DB::table('temporary_memberships')->insert(['user_id' => $member->id, 'plan_code' => 'pro', 'months' => 1, 'starts_at' => now(), 'ends_at' => now()->addMonthNoOverflow(), 'created_at' => now(), 'updated_at' => now()]);
        $this->actingAs($member)->get('/dashboard/resume-assistant')->assertOk()->assertInertia(fn ($page) => $page->has('templates', 7));
        $snapshot = app(ResumeAssistantProfile::class)->snapshot($member);
        $document = $snapshot['document'];
        $document['experience'] = [['title' => 'Example Company', 'subtitle' => 'Manager', 'soft' => 'Hidden skill sentinel']];
        $document['research'] = [['title' => 'Hidden research sentinel']];
        $payload = [...$snapshot['fields'], 'version' => $snapshot['version'], 'document' => $document, 'action' => 'draft', 'template_id' => 'custom-delivery-v1'];
        $this->post('/dashboard/resume-assistant', $payload)->assertRedirect()->assertSessionHasNoErrors();
        $this->get('/dashboard/resume-assistant')->assertInertia(fn ($page) => $page->where('draft.template_id', 'custom-delivery-v1')->where('draft.document.research.0.title', 'Hidden research sentinel'));
        $this->postJson('/dashboard/resume-assistant/export', [...$payload, 'format' => 'pdf'])->assertOk()->assertSee('Example Company')->assertDontSee('Hidden skill sentinel')->assertDontSee('Hidden research sentinel');
        $this->getJson('/admin/resume-templates')->assertForbidden();
    }

    public function test_delegated_course_contributor_cannot_upload_templates(): void
    {
        $role = AdminRole::query()->where('name', 'Course Contributor')->sole();
        $staff = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'admin_role_id' => $role->id]);
        $this->actingAs($staff)->postJson('/admin/resume-templates', ['template' => $this->file($this->definition())])->assertForbidden();
        $this->assertDatabaseCount('resume_builder_templates', 0);
    }
}
