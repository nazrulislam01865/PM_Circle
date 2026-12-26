<?php

namespace Tests\Feature\AI;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class AiManagementHubTest extends TestCase
{
    use RefreshDatabase;

    public function test_management_hubs_are_read_only_and_do_not_load_ai_registry_data(): void
    {
        $this->withoutVite();
        Http::fake();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($admin);

        foreach (['connections', 'assistants', 'limits', 'advanced'] as $section) {
            $this->get('/pmwayadmin/ai/workspace/'.$section)->assertOk()->assertInertia(fn ($page) => $page
                ->component('admin/AiManagementHub')->where('section', $section)
                ->missing('credentials')->missing('features')->missing('models')->missing('usage')->missing('budgets'));
        }

        Http::assertNothingSent();
    }

    public function test_management_hubs_remain_administrator_only(): void
    {
        $this->withoutVite();
        $this->actingAs(User::factory()->create(['is_admin' => false, 'status' => 'active', 'email_verified_at' => now()]));

        foreach (['connections', 'assistants', 'limits', 'advanced'] as $section) {
            $this->get('/pmwayadmin/ai/workspace/'.$section)->assertForbidden();
        }
    }
}
