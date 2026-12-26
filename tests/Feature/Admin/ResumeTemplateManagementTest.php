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

    private function seedLegacy(User $admin): void
    {
        DB::table('resume_builder_templates')->insert(['template_key'=>'custom-delivery-v1', 'definition'=>json_encode($this->definition(), JSON_THROW_ON_ERROR), 'created_by'=>$admin->id, 'created_at'=>now(), 'updated_at'=>now()]);
    }

    public function test_existing_legacy_template_remains_selectable_and_json_upload_is_disabled(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($admin)->postJson('/pmwayadmin/resume-templates', ['template' => $this->file($this->definition())])->assertUnprocessable()->assertJsonValidationErrors('template');
        $this->seedLegacy($admin);
        $this->get('/pmwayadmin/resume-templates')->assertOk()->assertInertia(fn ($page) => $page->has('templates', 7)->where('templates.6.id', 'custom-delivery-v1'));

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
        $this->getJson('/pmwayadmin/resume-templates')->assertForbidden();
    }

    public function test_admin_can_review_a_word_template_before_publishing(): void
    {
        if (!class_exists(\ZipArchive::class) || !class_exists(\DOMDocument::class) || !is_executable((string)config('resume-native.renderer'))) {
            $this->markTestSkipped('Native DOCX integration requires PHP ZIP/DOM and the configured isolated renderer.');
        }
        \Illuminate\Support\Facades\Storage::fake('local');
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $file = fn () => new UploadedFile(public_path('downloads/pmwaypoint-resume-template.docx'), 'project-manager.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', null, true);
        $response = $this->actingAs($admin)->postJson('/pmwayadmin/resume-templates/analyze', ['template' => $file()]);
        $response->assertOk()->assertJsonPath('mode', 'native-variables')->assertJsonPath('definition.style', 'native-word');
        $this->assertStringStartsWith('%PDF-', base64_decode($response->json('pdf')));
        $this->assertDatabaseCount('resume_builder_templates', 0);
        $payload = ['template'=>$file(), 'name'=>'Project Manager', 'category'=>'Professional', 'description'=>'Original Word design'];
        $this->postJson('/pmwayadmin/resume-templates', $payload)->assertUnprocessable()->assertJsonValidationErrors('rights_confirmed');
        $this->post('/pmwayadmin/resume-templates', [...$payload, 'template'=>$file(), 'rights_confirmed'=>true])->assertRedirect()->assertSessionHasNoErrors();
        $key = DB::table('resume_builder_templates')->value('template_key');
        \Illuminate\Support\Facades\Storage::disk('local')->assertExists('resume-native/'.$key.'/template.docx');
        \Illuminate\Support\Facades\Storage::disk('local')->assertExists('resume-native/'.$key.'/source.docx');
        $source = \Illuminate\Support\Facades\Storage::disk('local')->get('resume-native/'.$key.'/source.docx');
        $this->assertSame(hash_file('sha256', public_path('downloads/pmwaypoint-resume-template.docx')), DB::table('resume_builder_templates')->value('source_sha256'));
        $this->assertSame(file_get_contents(public_path('downloads/pmwaypoint-resume-template.docx')), $source);
        $this->assertNotEmpty(DB::table('resume_builder_templates')->value('analysis_report'));
        $this->get('/pmwayadmin/resume-templates')->assertInertia(fn ($page) => $page->has('templates', 7)->where('templates.6.style', 'native-word'));
        $this->get('/pmwayadmin/resume-templates/'.$key.'/assets/thumbnail')->assertOk()->assertHeader('Content-Type','image/png');
        $this->get('/pmwayadmin/resume-templates/'.$key.'/assets/sample')->assertOk()->assertHeader('Content-Type','application/pdf');
    }

    public function test_admin_can_remove_templates_without_removing_the_default(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($admin);
        $this->seedLegacy($admin);
        $this->delete('/pmwayadmin/resume-templates/custom-delivery-v1')->assertRedirect()->assertSessionHasNoErrors();
        $this->assertNotNull(DB::table('resume_builder_templates')->where('template_key', 'custom-delivery-v1')->value('archived_at'));
        $this->delete('/pmwayadmin/resume-templates/modern-professional')->assertRedirect()->assertSessionHasNoErrors();
        $this->get('/pmwayadmin/resume-templates')->assertInertia(fn ($page) => $page->has('templates', 5)->where('templates.0.id', 'oxford-classic'));
        $this->delete('/pmwayadmin/resume-templates/oxford-classic')->assertSessionHasErrors('template');
        $member = User::factory()->create();
        $this->actingAs($member)->deleteJson('/pmwayadmin/resume-templates/agile-technical')->assertForbidden();
    }

    public function test_delegated_course_contributor_cannot_upload_templates(): void
    {
        $role = AdminRole::query()->where('name', 'Course Contributor')->sole();
        $staff = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'admin_role_id' => $role->id]);
        $this->actingAs($staff)->postJson('/pmwayadmin/resume-templates', ['template' => $this->file($this->definition())])->assertForbidden();
        $this->postJson('/pmwayadmin/resume-templates/analyze', ['template' => $this->file($this->definition())])->assertForbidden();
        $this->postJson('/pmwayadmin/resume-templates', ['definition' => json_encode($this->definition(), JSON_THROW_ON_ERROR)])->assertForbidden();
        $this->assertDatabaseCount('resume_builder_templates', 0);
    }
}
