<?php

namespace Tests\Feature\AI;

use App\Models\MasterDataOption;
use App\Models\User;
use App\Support\Admin\HomepageMasterData;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class EditorialImageRatioMasterDataTest extends TestCase
{
    use RefreshDatabase;

    private const CATEGORY = HomepageMasterData::EDITORIAL_IMAGE_RATIO;

    private const IMAGE_CONNECTION = '/pmwayadmin/ai/workspace/image-connection';

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->actingAs(User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]));
        Http::preventStrayRequests();
        Http::fake();
    }

    public function test_presets_are_seeded_and_admin_can_add_relabel_reorder_and_deactivate_them(): void
    {
        $this->get('/pmwayadmin/master-data?category='.self::CATEGORY)->assertOk()
            ->assertInertia(fn ($page) => $page->component('admin/MasterData')->where('selectedCategory', self::CATEGORY));
        $this->getJson(self::IMAGE_CONNECTION)->assertOk()
            ->assertJsonPath('ratio_presets', [
                ['value' => '3:2', 'label' => 'Landscape · 3:2'],
                ['value' => '1:1', 'label' => 'Square · 1:1'],
                ['value' => '2:3', 'label' => 'Portrait · 2:3'],
            ])->assertJsonPath('standard_sizes', ['1536x1024', '1024x1024', '1024x1536']);

        $this->post('/pmwayadmin/master-data', ['category' => self::CATEGORY, 'value' => '16:9', 'label' => 'Widescreen'])->assertRedirect();
        $preset = MasterDataOption::query()->where('category', self::CATEGORY)->where('value', '16:9')->firstOrFail();
        $this->patch('/pmwayadmin/master-data/'.$preset->id, ['label' => 'Landscape · 16:9', 'sort_order' => 1, 'is_active' => true])->assertRedirect();
        $this->getJson(self::IMAGE_CONNECTION)->assertOk()->assertJsonPath('ratio_presets.0', ['value' => '16:9', 'label' => 'Landscape · 16:9']);

        DB::table('ai_workspace_slots')->where('slot', 'editorial_image_api_key')->update(['image_size' => '1536x864']);
        $this->patch('/pmwayadmin/master-data/'.$preset->id, ['label' => 'Landscape · 16:9', 'sort_order' => 1, 'is_active' => false])->assertRedirect();
        $response = $this->getJson(self::IMAGE_CONNECTION)->assertOk()->assertJsonPath('size', '1536x864');
        $this->assertNotContains('16:9', array_column($response->json('ratio_presets'), 'value'));
        $this->assertDatabaseHas('ai_workspace_slots', ['slot' => 'editorial_image_api_key', 'image_size' => '1536x864']);
        MasterDataOption::query()->where('category', self::CATEGORY)->update(['is_active' => false]);
        $this->getJson(self::IMAGE_CONNECTION)->assertOk()->assertJsonPath('ratio_presets', [])->assertJsonPath('size', '1536x864');
        Http::assertNothingSent();
    }

    public function test_invalid_and_duplicate_presets_are_rejected_without_provider_requests(): void
    {
        foreach (['custom', '1536x864', '1080x1920', '0:9', '16:0', '3:2', '6:4', '-1:2'] as $value) {
            $this->postJson('/pmwayadmin/master-data', ['category' => self::CATEGORY, 'value' => $value, 'label' => 'Invalid'])->assertUnprocessable()->assertJsonValidationErrors('value');
        }
        $this->assertSame(3, MasterDataOption::query()->where('category', self::CATEGORY)->count());
        Http::assertNothingSent();
    }

    public function test_ratio_creation_is_independent_of_resolution_and_normalizes_duplicates(): void
    {
        $this->post('/pmwayadmin/master-data', ['category' => self::CATEGORY, 'value' => '32:18', 'label' => 'Widescreen'])->assertRedirect();
        $this->assertDatabaseHas('master_data_options', ['category' => self::CATEGORY, 'value' => '16:9']);
        $this->postJson('/pmwayadmin/master-data', ['category' => self::CATEGORY, 'value' => '16:9', 'label' => 'Duplicate'])->assertUnprocessable()->assertJsonValidationErrors('value');
        $this->post('/pmwayadmin/master-data', ['category' => self::CATEGORY, 'value' => '4:1', 'label' => 'Panorama'])->assertRedirect();
        $this->assertDatabaseHas('master_data_options', ['category' => self::CATEGORY, 'value' => '4:1']);
        Http::assertNothingSent();
    }

    public function test_legacy_resolution_presets_are_converted_without_changing_saved_image_size(): void
    {
        $legacy = MasterDataOption::query()->create(['category' => self::CATEGORY, 'value' => '1536x864', 'label' => 'Wide', 'sort_order' => 1, 'is_active' => true]);
        $duplicate = MasterDataOption::query()->create(['category' => self::CATEGORY, 'value' => '1920x1080', 'label' => 'Wide duplicate', 'sort_order' => 2, 'is_active' => true]);
        DB::table('ai_workspace_slots')->where('slot', 'editorial_image_api_key')->update(['image_size' => '1536x864']);
        $migration = require database_path('migrations/2026_12_09_000008_convert_editorial_image_presets_to_ratios.php');
        $migration->up();
        $this->assertDatabaseHas('master_data_options', ['id' => $legacy->id, 'category' => self::CATEGORY, 'value' => '16:9', 'label' => 'Wide']);
        $this->assertDatabaseHas('master_data_options', ['id' => $duplicate->id, 'category' => 'editorial_image_ratio_legacy', 'value' => '1920x1080']);
        $this->assertDatabaseHas('ai_workspace_slots', ['slot' => 'editorial_image_api_key', 'image_size' => '1536x864']);
        $this->getJson(self::IMAGE_CONNECTION)->assertOk()->assertJsonPath('ratio_presets.0', ['value' => '16:9', 'label' => 'Wide']);
        Http::assertNothingSent();
    }

    public function test_connection_save_rejects_inconsistent_ratio_before_any_paid_request(): void
    {
        $slot = DB::table('ai_workspace_slots')->where('slot', 'editorial_image_api_key')->first();
        $this->putJson(self::IMAGE_CONNECTION, [
            'credential_id' => 1, 'model' => 'gpt-image-2.5-flare',
            'expected_model' => $slot->model ?? 'gpt-image-2.5-flare',
            'expected_credential_id' => $slot->credential_id,
            'expected_size' => $slot->image_size,
            'size' => '1536x864', 'ratio' => '1:1',
        ])->assertUnprocessable()->assertJsonValidationErrors('ratio');
        $this->assertDatabaseHas('ai_workspace_slots', ['slot' => 'editorial_image_api_key', 'image_size' => $slot->image_size]);
        Http::assertNothingSent();
    }

    public function test_member_cannot_manage_or_read_editorial_image_presets(): void
    {
        $this->actingAs(User::factory()->create(['is_admin' => false, 'status' => 'active', 'email_verified_at' => now()]));
        $this->get('/pmwayadmin/master-data?category='.self::CATEGORY)->assertForbidden();
        $this->postJson('/pmwayadmin/master-data', ['category' => self::CATEGORY, 'value' => '16:9', 'label' => 'Widescreen'])->assertForbidden();
        $this->getJson(self::IMAGE_CONNECTION)->assertForbidden();
        Http::assertNothingSent();
    }
}
