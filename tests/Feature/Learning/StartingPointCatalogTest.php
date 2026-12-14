<?php

namespace Tests\Feature\Learning;

use App\Models\MasterDataOption;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class StartingPointCatalogTest extends TestCase
{
    use RefreshDatabase;

    public function test_new_active_category_is_available_without_a_published_course(): void
    {
        $this->withoutVite();
        $category = MasterDataOption::query()->create([
            'category' => 'course_category', 'value' => 'New catalog category',
            'label' => 'New catalog category label', 'sort_order' => 100, 'is_active' => true,
        ]);
        MasterDataOption::query()->create([
            'category' => 'course_category', 'value' => 'Inactive catalog category',
            'label' => 'Inactive catalog category', 'sort_order' => 101, 'is_active' => false,
        ]);
        $check = fn (Assert $page) => $page->component('learning/Catalog')
            ->where('courseCategories', fn ($options) => collect($options)->contains(
                fn ($option) => $option['value'] === $category->value && $option['label'] === $category->label
            ) && ! collect($options)->contains('value', 'Inactive catalog category'))
            ->where('courses', fn ($courses) => ! collect($courses)->contains('category', $category->value));

        $this->get('/learning')->assertOk()->assertInertia($check);
        $member = User::factory()->create([
            'is_admin' => false, 'status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now(),
        ]);
        $this->actingAs($member)->get('/dashboard/learning')->assertOk()->assertInertia($check);
    }
}
