<?php

namespace Tests\Feature\Members;

use App\Models\LearningCourse;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class GrowthProfileTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    private function member(array $profile=[]): User
    {
        $user = User::factory()->create(['onboarding_step'=>3]);
        $user->profile()->create(['visibility'=>'public',...$profile]);
        return $user;
    }

    public function test_my_profile_entry_uses_signed_in_owner_and_does_not_publish_private_profiles(): void
    {
        $owner = $this->member(['visibility' => 'private', 'about' => 'Only me']);
        $other = $this->member();
        $entry = route('profile.edit', ['view' => 'owner']);
        $this->get($entry)->assertRedirect(route('login'));
        $this->actingAs($owner)->get($entry.'&member='.$other->id.'&preview=guest')->assertOk()->assertHeader('X-Robots-Tag', 'noindex')
            ->assertInertia(fn ($page) => $page->component('members/Show')
                ->where('member.id', $owner->id)->where('ownerRoute', true)
                ->where('isOwnProfile', true)->where('preview', 'owner')
                ->where('publicProfileAvailable', false)->where('publicProfileUrl', null)->where('overview.profile.about', 'Only me')->where('activeTab', 'overview'));
        foreach ([route('profile.edit'), route('profile.edit', ['tab' => 'overview'])] as $overviewUrl) {
            $this->get($overviewUrl)->assertOk()->assertInertia(fn ($page) => $page
                ->component('members/Show')->where('ownerRoute', true)->where('member.id', $owner->id));
        }
        $this->get(route('profile.edit', ['tab' => 'edit']))->assertOk()
            ->assertInertia(fn ($page) => $page->component('settings/profile'));
        $this->get(route('profile.edit', ['tab' => 'privacy']))->assertOk()
            ->assertInertia(fn ($page) => $page->component('settings/profile'));
        $this->actingAs($other)->get($entry.'&member='.$owner->id.'&preview=owner')->assertOk()
            ->assertInertia(fn ($page) => $page->component('members/Show')
                ->where('member.id', $other->id)->where('ownerRoute', true));
        $this->get(route('members.show', $owner->id))->assertNotFound();
        $this->actingAs($owner)->get(route('members.show', $other->id))->assertOk()
            ->assertInertia(fn ($page) => $page->where('ownerRoute', false)->where('isOwnProfile', false));
    }

    public function test_my_profile_entry_renders_empty_private_owner_workspace_without_creating_profile(): void
    {
        $user = User::factory()->create(['onboarding_step' => 3]);
        $this->actingAs($user)->get(route('profile.edit', ['view' => 'owner']))->assertOk()
            ->assertInertia(fn ($page) => $page->component('members/Show')->where('ownerRoute', true)
                ->where('member.id', $user->id)->where('isOwnProfile', true)->where('publicProfileAvailable', false)->where('publicProfileUrl', null));
        $this->assertNull($user->fresh()->profile);
    }

    public function test_private_owner_workspace_and_tabs_remain_available_when_public_directory_is_disabled(): void
    {
        $owner = $this->member();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'onboarding_step' => 3]);
        $this->actingAs($admin)->put('/pmwayadmin/page-visibility', ['version' => 0, 'settings' => [
            'members' => ['enabled' => false, 'reason' => 'Directory offline'],
        ]])->assertSessionHasNoErrors();
        $this->actingAs($owner);
        foreach (['overview', 'posts', 'learning', 'background'] as $tab) {
            $this->get(route('profile.edit', ['view' => 'owner', 'profile_tab' => $tab]))->assertOk()
                ->assertInertia(fn ($page) => $page->component('members/Show')
                    ->where('member.id', $owner->id)->where('ownerRoute', true)
                    ->where('activeTab', $tab)->where('network', null)->has('suggestions', 0));
        }
        $this->get(route('members.show', $owner->id))->assertStatus(503);
    }

    public function test_public_guest_and_other_member_share_the_redesigned_view_without_owner_fields(): void
    {
        $owner = $this->member(['visibility' => 'public', 'about' => 'Public summary', 'role' => 'Private role',
            'field_visibility' => ['professional_summary' => 'public', 'current_job_title' => 'private']]);
        $url = route('members.show', $owner->id);
        $this->get($url.'?preview=owner')->assertOk()->assertInertia(fn ($page) => $page
            ->component('members/Show')->where('ownerRoute', false)->where('isOwnProfile', false)
            ->where('publicProfileAvailable', true)->where('publicProfileUrl', route('members.show', $owner->id, false))->where('preview', null)->where('canInteract', false)
            ->where('overview.profile.about', 'Public summary')->where('overview.profile.role', '')
            ->missing('overview.profile.email')->missing('overview.profile.phone'));
        $this->actingAs($this->member())->get($url.'?preview=owner')->assertOk()->assertInertia(fn ($page) => $page
            ->component('members/Show')->where('ownerRoute', false)->where('isOwnProfile', false)
            ->where('preview', null)->where('overview.profile.role', '')
            ->missing('overview.profile.email')->missing('overview.profile.phone'));
    }

    public function test_copy_link_is_offered_only_when_the_profile_is_guest_accessible(): void
    {
        $owner = $this->member(['visibility' => 'members_only', 'open_to_opportunities' => true]);
        $ownerPage = route('profile.edit', ['view' => 'owner']);
        $this->actingAs($owner)->get($ownerPage)->assertOk()
            ->assertInertia(fn ($p) => $p->where('publicProfileAvailable', false)->where('publicProfileUrl', null));
        $this->assertTrue((bool) $owner->profile()->value('open_to_opportunities'));
        $owner->profile()->update(['visibility' => 'public']);
        $this->get($ownerPage)->assertOk()->assertInertia(fn ($p) => $p->where('publicProfileAvailable', true)->where('publicProfileUrl', route('members.show', $owner->id, false)));
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'onboarding_step' => 3]);
        $this->actingAs($admin)->put('/pmwayadmin/module-control', ['version' => 0, 'modules' => [
            'members' => ['public' => false, 'members' => true],
        ]])->assertSessionHasNoErrors();
        $this->actingAs($owner)->get($ownerPage)->assertOk()
            ->assertInertia(fn ($p) => $p->where('isOwnProfile', true)->where('publicProfileAvailable', false)->where('publicProfileUrl', null));
        $this->actingAs($this->member())->get(route('members.show', $owner->id))->assertOk()
            ->assertInertia(fn ($p) => $p->where('isOwnProfile', false)->where('publicProfileAvailable', false)->where('publicProfileUrl', null));
    }

    public function test_learning_tab_lists_joined_courses_without_sharing_lesson_progress(): void
    {
        $owner = $this->member(['field_visibility' => ['learning_journey' => 'community']]);
        $lesson = fn (string $title) => ['title' => $title, 'body' => $title.' text'];
        foreach (['joined' => true, 'not-joined' => true, 'withdrawn' => false] as $slug => $published) {
            LearningCourse::query()->create(['slug' => $slug, 'title' => $slug.' course', 'summary' => 'Summary', 'overview' => 'Overview',
                'category' => 'Agile', 'level' => 'Beginner', 'minutes' => 10, 'access_tier' => 'free', 'objectives' => [], 'outline' => [],
                'lessons' => [$lesson('One'), $lesson('Two')], 'sort_order' => 1, 'is_published' => $published]);
        }
        foreach (['joined', 'withdrawn'] as $slug) {
            DB::table('learning_demo_course_enrollments')->insert(['user_id' => $owner->id, 'course_slug' => $slug, 'created_at' => now(), 'updated_at' => now()]);
        }
        $entry = route('profile.edit', ['view' => 'owner', 'profile_tab' => 'learning']);
        $this->actingAs($owner)->get($entry)->assertOk()->assertInertia(fn ($p) => $p->has('learningCourses', 1)
            ->where('learningCourses.0.slug', 'joined')->where('learningCourses.0.finished', false)->where('learningCourses.0.progress.total', 2));
        $this->get(route('profile.edit', ['view' => 'owner']))->assertInertia(fn ($p) => $p->has('learningCourses', 1));
        $this->get(route('profile.edit', ['view' => 'owner', 'profile_tab' => 'background']))->assertInertia(fn ($p) => $p->has('learningCourses', 0));

        $public = route('members.show', ['member' => $owner->id, 'tab' => 'learning']);
        $this->actingAs($this->member())->get($public)->assertOk()->assertInertia(fn ($p) => $p->has('learningCourses', 1)->missing('learningCourses.0.progress'));
        auth()->logout();
        $this->get($public)->assertOk()->assertInertia(fn ($p) => $p->has('learningCourses', 0));
        $owner->profile()->update(['field_visibility' => ['learning_journey' => 'private']]);
        $this->actingAs($this->member())->get($public)->assertOk()->assertInertia(fn ($p) => $p->has('learningCourses', 0));
    }

    public function test_owner_guest_preview_and_other_member_cannot_expand_visibility(): void
    {
        $owner=$this->member(['about'=>'Members only bio','field_visibility'=>['professional_summary'=>'community','current_job_title'=>'private'],'role'=>'Secret role']);
        $viewer=$this->member();
        $page='/members/'.$owner->id;
        $this->actingAs($owner)->get($page.'?preview=guest')->assertOk()->assertInertia(fn($p)=>$p->where('overview.profile.about','')->where('overview.profile.role','')->where('preview','guest')->where('canInteract',false)->missing('overview.profile.email'));
        $this->get($page.'?preview=member')->assertOk()->assertInertia(fn($p)=>$p->where('overview.profile.about','Members only bio')->where('overview.profile.role',''));
        $this->actingAs($viewer)->get($page.'?preview=owner')->assertOk()->assertInertia(fn($p)=>$p->where('overview.profile.role','')->where('isOwnProfile',false)->where('preview',null)->where('network',null));
        $owner->profile()->update(['visibility'=>'private']);
        $this->get($page.'?preview=owner')->assertNotFound();
        $this->actingAs($owner)->get($page.'?preview=guest')->assertOk()->assertInertia(fn($p)=>$p->component('members/Unavailable')->missing('overview'));
    }

    public function test_connections_require_reciprocal_opt_in_and_private_records_never_become_public(): void
    {
        $owner=$this->member(['field_visibility'=>['connections'=>'public','full_name'=>'private']]);
        $follower=$this->member(['field_visibility'=>['connections'=>'public']]);
        $private=$this->member(['field_visibility'=>['connections'=>'private']]);
        foreach([$follower,$private] as $u) \Illuminate\Support\Facades\DB::table('member_follows')->insert(['follower_id'=>$u->id,'followed_id'=>$owner->id,'created_at'=>now(),'updated_at'=>now()]);
        $base='/members/'.$owner->id;
        $this->get($base.'?network=followers')->assertOk()->assertInertia(fn($p)=>$p->where('network.followers',1)->where('network.people.0.id',$follower->id)->missing('network.people.0.email'));
        $create=fn($visibility,$anon=false)=>\App\Models\Post::create(['author_id'=>$owner->id,'body'=>'Contribution','topic'=>'Questions','visibility'=>$visibility,'status'=>'published','published_at'=>now(),'is_anonymous'=>$anon]);
        $public=$create('public');$members=$create('members');$create('members',true);
        $this->actingAs($owner)->get($base.'?preview=member&tab=posts')->assertOk()->assertInertia(fn($p)=>$p->has('posts.data',2)->where('posts.data.0.id',$members->id)->where('posts.data.0.author.name','PMwaypoint member')->where('posts.data.0.viewer_is_author',false));
        $this->get($base.'?preview=guest&tab=posts')->assertOk()->assertInertia(fn($p)=>$p->has('posts.data',1)->where('posts.data.0.id',$public->id));
    }

    public function test_section_updates_only_owned_fields_and_retains_private_records(): void
    {
        $owner=$this->member(['about'=>'Original','editor_details'=>['records'=>['research'=>[['title'=>'Keep']]]]]);
        $other=$this->member();
        $this->actingAs($owner)->patch('/settings/profile/growth/about',['about'=>'Updated','user_id'=>$other->id])->assertSessionHasNoErrors()->assertRedirect();
        $this->assertSame('Updated',$owner->fresh()->profile->about);
        $this->assertSame('Keep',$owner->fresh()->profile->editor_details['records']['research'][0]['title']);
        $this->assertNull($other->fresh()->profile->about);
        $row=$other->experiences()->create(['job_title'=>'Keep','organization'=>'Org','start_date'=>'2022']);
        $this->patch('/settings/profile/growth/experience',['action'=>'remove','id'=>$row->id])->assertNotFound();
        $this->assertDatabaseHas('experiences',['id'=>$row->id,'job_title'=>'Keep']);
        $this->patch('/settings/profile/growth/experience',['action'=>'save','title'=>'Lead','organization'=>'Org','period'=>'2022 – Present'])->assertSessionHasNoErrors()->assertRedirect();
        $this->assertDatabaseHas('experiences',['user_id'=>$owner->id,'job_title'=>'Lead','start_date'=>'2022','is_current'=>true]);
        $this->patch('/settings/profile/growth/achievements',['badge'=>'not-earned','audience'=>'public'])->assertNotFound();
        $this->patch('/settings/profile/growth/links',['links'=>['invalid-url']])->assertSessionHasErrors('links.0');
    }

    public function test_growth_profile_basics_cannot_change_sign_in_email(): void
    {
        $owner = $this->member();
        $existingEmail = $owner->email;
        $this->actingAs($owner)->patch('/settings/profile/growth/basic', [
            'name' => 'New display name', 'headline' => 'New headline', 'email' => 'other@example.test',
        ])->assertSessionHasErrors('email');
        $this->assertSame($existingEmail, $owner->fresh()->email);
        $this->patch('/settings/profile/growth/basic', [
            'name' => 'New display name', 'headline' => 'New headline', 'phone' => '+880 1712345678',
        ])->assertSessionHasNoErrors()->assertRedirect();
        $this->assertSame('New display name', $owner->fresh()->name);
        $this->assertSame('New headline', $owner->fresh()->profile->headline);
        $this->assertSame($existingEmail, $owner->fresh()->email);
    }

    public function test_account_email_requires_password_and_a_changed_identity_requires_verification(): void
    {
        config()->set('pmwaypoint.email_verification_required',true);
        $owner=$this->member();
        $other=$this->member();
        $old=$owner->email;
        $this->actingAs($owner)->patch('/settings/account/email',['email'=>'new@example.test','password'=>'wrong'])->assertSessionHasErrors('password');
        $this->assertSame($old,$owner->fresh()->email);
        $this->patch('/settings/account/email',['email'=>$other->email,'password'=>'password'])->assertSessionHasErrors('email');
        $this->patch('/settings/account/email',['email'=>'new@example.test','password'=>'password'])->assertSessionHasNoErrors()->assertRedirect(route('verification.notice'));
        $this->assertSame('new@example.test',$owner->fresh()->email);
        $this->assertNull($owner->fresh()->email_verified_at);
    }

    public function test_optional_steps_persist_without_replacing_original_interests(): void
    {
        $owner=$this->member(['editor_details'=>['records'=>['interests'=>[['title'=>'Previous','description'=>'Keep']]]]]);
        $this->actingAs($owner)->get('/settings/profile/setup?step=3')->assertOk()->assertInertia(fn($p)=>$p->component('settings/GrowthProfileSetup')->where('step',3));
        $this->patch('/settings/profile/setup',['step'=>2,'value'=>'Delivery manager'])->assertSessionHasNoErrors()->assertRedirect(route('profile.growth.setup',['step'=>3]));
        $this->assertSame('Delivery manager',$owner->fresh()->profile->headline);
        $topic=\App\Domain\Community\Queries\GrowthConversations::topics()[0];
        $this->patch('/settings/profile/setup',['step'=>3,'value'=>$topic])->assertSessionHasNoErrors()->assertRedirect(route('profile.growth.setup',['step'=>4]));
        $this->assertSame([$topic,'Previous'],array_column($owner->fresh()->profile->editor_details['records']['interests'],'title'));
        $this->patch('/settings/profile/setup',['step'=>3,'value'=>'Not a configured topic'])->assertSessionHasErrors('value');
        $this->assertSame(3,$owner->fresh()->onboarding_step);
    }

    public function test_basic_information_requires_a_valid_contact_number(): void
    {
        $owner = $this->member(['headline' => 'Before']);
        $save = fn (array $data) => $this->actingAs($owner)->patch('/settings/profile/growth/basic', ['name' => 'Changed', 'headline' => 'After', ...$data]);
        foreach ([[], ['phone' => ''], ['phone' => '+880 abcdefg'], ['phone' => '+880 1712'], ['phone' => '1712345678'], ['phone' => '+1 555']] as $data) {
            $save($data)->assertSessionHasErrors('phone');
        }
        $this->assertSame('Before', $owner->fresh()->profile->headline);
        $this->assertNull($owner->fresh()->profile->phone);
        $save(['phone' => '+880 1712345678', 'timezone' => 'Mars/Base'])->assertSessionHasErrors('timezone');
    }

    public function test_contact_number_and_time_zone_are_saved_together_and_shown_again(): void
    {
        $owner = $this->member();
        $owner->forceFill(['account_preferences' => ['clock' => '24-hour']])->save();
        $this->actingAs($owner)->patch('/settings/profile/growth/basic', ['name' => 'Name', 'phone' => '+44 7911 123456', 'timezone' => 'Europe/London'])
            ->assertSessionHasNoErrors();
        $this->assertSame(['clock' => '24-hour', 'timezone' => 'Europe/London'], $owner->fresh()->account_preferences);
        $this->actingAs($owner->fresh())->get('/settings/profile?tab=edit')->assertInertia(fn ($p) => $p->where('contactForm.phone', '+44 7911 123456')->where('contactForm.timezone', 'Europe/London')->has('contactForm.countries.0.zones'));
        $this->get('/settings/account')->assertInertia(fn ($p) => $p->where('savedValues.timezone', 'Europe/London')->where('savedValues.phone', '+44 7911 123456'));
        $this->patch('/settings/account', ['timezone' => 'America/New_York'])->assertSessionHasNoErrors();
    }

    public function test_number_given_during_setup_appears_in_edit_profile(): void
    {
        $owner = $this->member();
        $this->actingAs($owner)->patch('/settings/profile/setup', ['step' => 1, 'value' => 'Name'])->assertSessionHasErrors('phone');
        $this->patch('/settings/profile/setup', ['step' => 1, 'value' => 'Name', 'phone' => '+880 1712345678', 'timezone' => 'Asia/Dhaka'])
            ->assertSessionHasNoErrors()->assertRedirect(route('profile.growth.setup', ['step' => 2]));
        $this->actingAs($owner->fresh())->get('/settings/profile?tab=edit')->assertInertia(fn ($p) => $p->where('contactForm.phone', '+880 1712345678'));
    }

    public function test_member_can_remove_only_their_own_photos(): void
    {
        \Illuminate\Support\Facades\Storage::fake('public');
        $disk = \Illuminate\Support\Facades\Storage::disk('public');
        foreach (['profile-avatars/a.jpg', 'profile-covers/c.jpg', 'profile-covers/other.jpg'] as $path) $disk->put($path, 'x');
        $owner = $this->member(['avatar_path' => '/storage/profile-avatars/a.jpg', 'cover_photo_path' => '/storage/profile-covers/c.jpg']);
        $other = $this->member(['cover_photo_path' => '/storage/profile-covers/other.jpg']);
        $this->actingAs($owner)->delete('/settings/profile/avatar')->assertRedirect();
        $this->delete('/settings/profile/cover')->assertRedirect();
        $this->assertNull($owner->fresh()->profile->getRawOriginal('avatar_path'));
        $this->assertNull($owner->fresh()->profile->getRawOriginal('cover_photo_path'));
        $disk->assertMissing('profile-avatars/a.jpg');
        $disk->assertMissing('profile-covers/c.jpg');
        $disk->assertExists('profile-covers/other.jpg');
        $this->assertNotNull($other->fresh()->profile->getRawOriginal('cover_photo_path'));
    }
}
