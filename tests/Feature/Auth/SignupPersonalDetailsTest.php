<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class SignupPersonalDetailsTest extends TestCase
{
    use RefreshDatabase;

    public function test_personal_fields_are_required_and_invalid_values_are_rejected(): void
    {
        $this->withoutVite();
        $user = User::factory()->create(['onboarding_step' => 1]);
        $this->actingAs($user);
        $this->postJson('/join/step/2', ['first_name' => 'Test', 'last_name' => 'Member', 'company' => '  '])
            ->assertUnprocessable()->assertJsonValidationErrors(['gender', 'date_of_birth', 'company', 'profession']);
        $this->postJson('/join/step/2', ['first_name' => 'Test', 'last_name' => 'Member', 'gender' => 'Other', 'date_of_birth' => now()->addDay()->toDateString()])
            ->assertUnprocessable()->assertJsonValidationErrors(['gender', 'date_of_birth']);
        $this->assertEquals(1, $user->fresh()->onboarding_step);
    }

    public function test_simplified_signup_keeps_existing_professional_data(): void
    {
        $this->withoutVite();
        $user = User::factory()->create(['onboarding_step' => 1]);
        $user->profile()->updateOrCreate(['user_id' => $user->id], ['role' => 'Project Manager', 'years_experience' => 5]);
        $user->certifications()->create(['name' => 'PMP', 'credential_number' => 'TEST-123']);
        $this->actingAs($user)->post('/join/step/2', [
            'first_name' => 'Test', 'last_name' => 'Member', 'gender' => 'Female', 'date_of_birth' => '1995-05-14',
            'company' => ' Example Builders ', 'profession' => 'Program Manager',
        ])->assertRedirect(route('join.plan'));
        $user->refresh();
        $this->assertSame('Female', $user->account_preferences['signup_personal']['gender']);
        $this->assertSame('1995-05-14', $user->account_preferences['signup_personal']['date_of_birth']);
        $this->assertSame('Program Manager', $user->profile->role);
        $this->assertSame('Example Builders', $user->profile->editor_details['current_organization']);
        $this->assertEquals(5, $user->profile->years_experience);
        $this->assertTrue($user->certifications()->where('name', 'PMP')->exists());
    }
    public function test_signup_rejects_resume_upload_and_preserves_existing_resume(): void
    {
        $this->withoutVite();
        Storage::fake('local');
        $user = User::factory()->create(['onboarding_step' => 1]);
        $path = 'quarantine/resumes/existing.pdf';
        Storage::disk('local')->put($path, 'existing');
        $user->profile()->updateOrCreate(['user_id' => $user->id], ['resume_path' => $path]);
        $data = ['first_name' => 'Test', 'last_name' => 'Member', 'gender' => 'Male', 'date_of_birth' => '1995-05-14', 'company' => 'Example Builders', 'profession' => 'Project Manager'];
        $this->actingAs($user)->from('/join/step/2')->post('/join/step/2', $data + [
            'resume' => UploadedFile::fake()->create('new.pdf', 20, 'application/pdf'),
        ])->assertSessionHasErrors('resume');
        $this->assertEquals(1, $user->fresh()->onboarding_step);
        $this->post('/join/step/2', $data)->assertRedirect(route('join.plan'));
        $this->assertSame($path, $user->fresh()->profile->resume_path);
        Storage::disk('local')->assertExists($path);
        $this->assertSame([$path], Storage::disk('local')->allFiles('quarantine/resumes'));
    }
}
