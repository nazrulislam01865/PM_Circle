<?php

namespace Tests\Feature\Billing;

use App\Domain\Billing\Queries\ModuleAccess;
use App\Models\AdminRole;
use App\Models\Plan;
use App\Models\User;
use App\Support\Admin\PublicPageContent;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class PlanCatalogPublicationTest extends TestCase
{
    use RefreshDatabase;

    private const BASE = '/pmwayadmin/membership-validity';

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed(PlanSeeder::class);
    }

    private function staff(?array $permissions = null): User
    {
        $role = $permissions === null ? null : AdminRole::create(['name' => 'Operator '.uniqid(), 'level' => 5, 'permissions' => $permissions]);

        return User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'admin_role_id' => $role?->id]);
    }

    private function draft(string $code, ?string $clone = null): Plan
    {
        $this->post(self::BASE.'/plans', ['code' => $code, 'name' => 'Professional team', 'source_plan' => $clone, 'reason' => 'Offer team training.'])
            ->assertRedirect()->assertSessionHasNoErrors();

        return Plan::where('code', $code)->sole();
    }

    private function state(Plan $plan, string $action, array $changes = [])
    {
        return $this->post(self::BASE."/plans/{$plan->code}/state", array_merge([
            'action' => $action, 'expected_revision' => $plan->fresh()->catalog_revision,
            'reviewed' => true, 'reason' => 'Reviewed card, price, features and allowances.',
        ], $changes));
    }

    public function test_create_clone_publish_retire_and_restore_preserve_terms_price_ids_and_identity(): void
    {
        $this->actingAs($this->staff());
        $source = Plan::where('code', 'plus')->sole();
        $plusBefore = $source->prices()->orderBy('id')->get()->toJson();
        $p = $this->draft('team_4', 'plus');
        $this->assertFalse($p->active);
        $this->assertFalse($p->signup_visible);
        $this->assertNull($p->first_published_at);
        $this->assertSame($source->benefits, $p->benefits);
        $this->assertGreaterThan(0, $p->prices()->count());
        $this->assertSame($plusBefore, $source->prices()->orderBy('id')->get()->toJson());
        $this->assertDatabaseHas('plan_catalog_revisions', ['plan_id' => $p->id, 'revision' => 1, 'action' => 'clone']);
        $this->state($p, 'publish')->assertRedirect()->assertSessionHasNoErrors();
        $first = $p->fresh()->first_published_at;
        $this->assertNotNull($first);
        $this->assertTrue($p->fresh()->active);
        $this->state($p, 'retire', ['expected_revision' => 1])->assertSessionHasErrors('expected_revision');
        $term = $p->prices()->where('active', true)->firstOrFail();
        $this->put(self::BASE.'/durations', ['plan' => $p->code, 'months' => $term->months, 'amount_minor' => 42000, 'active' => true])
            ->assertRedirect()->assertSessionHasNoErrors();
        $idBeforeRestore = $p->prices()->where('months', $term->months)->max('id');
        $this->state($p, 'restore', ['revision' => 1])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseHas('plan_prices', ['id' => $idBeforeRestore, 'amount_minor' => 42000]);
        $this->assertSame((int) $term->amount_minor, (int) $p->prices()->latestVersion()->where('months', $term->months)->value('amount_minor'));
        $this->state($p, 'retire')->assertRedirect()->assertSessionHasNoErrors();
        $this->assertFalse($p->fresh()->active);
        $this->assertSame($first, $p->fresh()->first_published_at);
        $this->getJson(self::BASE."/plans/{$p->code}/history")->assertOk()->assertJsonPath('revisions.0.action', 'retire');
        $this->assertDatabaseCount('subscriptions', 0);
        $this->assertDatabaseCount('temporary_memberships', 0);
    }

    public function test_separate_publish_permission_and_existing_card_endpoint_cannot_bypass_it(): void
    {
        $editor = $this->staff(['membership.view', 'membership.manage']);
        $this->actingAs($editor);
        $p = $this->draft('essentials');
        $this->get(self::BASE.'?view=plans')->assertInertia(fn ($page) => $page->where('flash.status',
            'Draft created. Review its card, pricing, module access and AI limits before publishing.'));
        $this->state($p, 'publish')->assertForbidden();
        $this->put(self::BASE.'/signup-plans/'.$p->code, ['name' => 'Essentials', 'benefits' => [], 'signup_visible' => true, 'active' => true]);
        $this->assertFalse($p->fresh()->active);
        $this->actingAs($this->staff(['membership.view', 'membership.publish']));
        $this->postJson(self::BASE.'/plans', ['code' => 'oops'])->assertForbidden();
        $this->state($p, 'publish')->assertSessionHasErrors('action'); // Missing a valid term
        $this->actingAs(User::factory()->create());
        $this->getJson(self::BASE.'/plans/'.$p->code.'/history')->assertForbidden();
    }

    public function test_admin_grant_only_term_and_scoped_editorial_cells_do_not_advertise_drafts_or_new_permissions(): void
    {
        $this->actingAs($this->staff());
        $p = $this->draft('trial4');
        $section = PublicPageContent::defaults('compare-plans')['community'];
        $section['rows'] = [['label' => 'Coaching schedule', 'icon' => 'FileText', 'free' => 'Not included', 'plus' => 'Monthly', 'pro' => 'Weekly',
            'plan_values' => ['trial4' => 'Kick-off workshop']]];
        $this->put('/pmwayadmin/public-pages/compare-plans/community', ['version' => 0, 'content' => $section])->assertSessionHasNoErrors();
        $guestView = fn () => PublicPageContent::membershipComparison()['community']['rows'][0];
        $this->assertArrayNotHasKey('plan_values', $guestView());
        $bad = $section;
        $bad['rows'][0]['plan_values']['ghost'] = 'Not configured';
        $this->put('/pmwayadmin/public-pages/compare-plans/community', ['version' => 1, 'content' => $bad])->assertSessionHasErrors('content.rows.0.plan_values');
        $this->put(self::BASE.'/durations', ['plan' => $p->code, 'months' => 2, 'amount_minor' => 0, 'active' => true])->assertSessionHasNoErrors();
        $this->put(self::BASE.'/signup-plans/'.$p->code, ['name' => 'Team trial', 'benefits' => [], 'signup_visible' => true])->assertSessionHasNoErrors();
        $this->state($p, 'publish')->assertSessionHasNoErrors();
        $this->assertSame(['trial4' => 'Kick-off workshop'], $guestView()['plan_values']);
        $this->assertFalse(ModuleAccess::enabled('trial4', 'lesson_ai', true));
        $this->assertDatabaseCount('payment_orders', 0);
        $this->state($p, 'retire')->assertSessionHasNoErrors();
        $this->assertArrayNotHasKey('plan_values', $guestView());
    }

    public function test_code_is_immutable_and_free_can_never_be_replaced_or_retired(): void
    {
        $this->actingAs($this->staff());
        foreach (['free', 'staff', 'premium', 'Upper', 'larger_than_12', 'has space'] as $invalid) {
            $this->postJson(self::BASE.'/plans', ['code' => $invalid, 'name' => 'Test', 'reason' => 'Test'])
                ->assertUnprocessable()->assertJsonValidationErrors('code');
        }
        $free = Plan::where('code', 'free')->sole();
        $this->state($free, 'retire')->assertSessionHasErrors('action');
        $p = $this->draft('trial4');
        $this->postJson(self::BASE.'/plans', ['code' => $p->code, 'name' => 'Second', 'reason' => 'Test'])
            ->assertUnprocessable()->assertJsonValidationErrors('code');
        $this->assertTrue($free->fresh()->active);
        $this->assertSame(1,DB::table('plans')->where('code','trial4')->count());
    }
}
