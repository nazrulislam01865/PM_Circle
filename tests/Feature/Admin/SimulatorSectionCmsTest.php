<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use App\Support\Admin\PublicPageContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class SimulatorSectionCmsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        Storage::fake('public');
    }

    private function user(bool $admin): User
    {
        return User::factory()->create(['is_admin' => $admin, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
    }

    public function test_replacing_a_catalog_card_illustration_with_an_uploaded_image_preserves_routes_and_other_sections(): void
    {
        $this->get('/pmwayadmin/public-pages/simulator-catalog')->assertRedirect();
        $this->actingAs($this->user(false))->get('/pmwayadmin/public-pages/simulator-catalog')->assertForbidden();
        $this->post('/pmwayadmin/homepage/images', ['image' => UploadedFile::fake()->image('badge.png')])->assertForbidden();
        $this->actingAs($this->user(true));
        $this->get('/pmwayadmin/public-pages/simulator-catalog?section=pmp')->assertOk()->assertInertia(fn (Assert $p) => $p->where('content.title', 'PMP Exam Simulator'));
        $this->postJson('/pmwayadmin/homepage/images', ['image' => UploadedFile::fake()->createWithContent('notes.txt', 'benign text file')])->assertUnprocessable()->assertJsonValidationErrors('image');
        $uploaded = $this->post('/pmwayadmin/homepage/images', ['image' => UploadedFile::fake()->image('book.png', 32, 32)])->assertOk()->json('url');
        Storage::disk('public')->assertExists('homepage/'.basename($uploaded));
        $defaults = PublicPageContent::defaults('simulator-catalog');
        $card = array_replace($defaults['pmp'], ['title' => 'Example edited simulator', 'image' => $uploaded, 'imageAlt' => 'Study illustration']);
        $this->put('/pmwayadmin/public-pages/simulator-catalog/pmp', ['content' => $card, 'version' => 0])->assertSessionHasNoErrors()->assertRedirect();
        $icon = array_replace($defaults['reward'], ['iconImage' => $uploaded]);
        $this->put('/pmwayadmin/public-pages/simulator-catalog/reward', ['content' => $icon, 'version' => 1])->assertSessionHasNoErrors()->assertRedirect();
        Auth::logout();
        foreach (['/simulators', '/exam-simulator/pmp'] as $route) {
            $this->get($route)->assertOk()->assertInertia(fn (Assert $p) => $p->component('exam/Browse')
                ->where('catalogContent.pmp.title', $card['title'])->where('catalogContent.pmp.image', $uploaded)
                ->where('catalogContent.reward.iconImage', $uploaded)->where('catalogContent.banner', $defaults['banner'])->where('catalogContent.csm', $defaults['csm']));
        }
    }

    public function test_each_unreleased_simulator_has_its_own_admin_copy_with_existing_member_redirects(): void
    {
        $defaults = PublicPageContent::defaults('simulator-previews');
        $this->actingAs($this->user(true));
        $capm = array_replace($defaults['capm'], ['title' => 'CAPM preview changed', 'description' => 'Admin-updated description.']);
        $this->put('/pmwayadmin/public-pages/simulator-previews/capm', ['content' => $capm, 'version' => 0])->assertSessionHasNoErrors()->assertRedirect();
        Auth::logout();
        foreach ($defaults as $slug => $original) {
            $expected = $slug === 'capm' ? $capm : $original;
            $this->get('/simulators/'.$slug)->assertOk()->assertInertia(fn (Assert $p) => $p->component('public/ComingSoon')
                ->where('title', $expected['title'])->where('description', $expected['description'])->where('linkLabel', $expected['linkLabel']));
        }
        $this->actingAs($this->user(false))->get('/simulators/scrum')->assertRedirect(route('exams.scrum.index'));
    }
}
