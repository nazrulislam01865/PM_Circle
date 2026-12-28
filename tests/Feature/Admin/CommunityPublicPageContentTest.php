<?php

namespace Tests\Feature\Admin;

use App\Models\Post;
use App\Models\User;
use App\Support\Admin\PublicPageContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class CommunityPublicPageContentTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        PublicPageContent::clear('community-public');
    }

    public function test_admin_can_edit_community_sections_and_publish_a_hero_image_override(): void
    {
        Storage::fake('public');
        $author = User::factory()->create();
        $post = Post::query()->create([
            'author_id' => $author->id,
            'title' => 'Real published discussion',
            'body' => 'Real public body.',
            'status' => 'published',
            'visibility' => 'public',
            'topic' => 'Question',
            'published_at' => now(),
        ]);
        Post::query()->create([
            'author_id' => $author->id,
            'title' => 'Private discussion',
            'body' => 'Private body.',
            'status' => 'published',
            'visibility' => 'private',
            'topic' => 'Question',
            'published_at' => now(),
        ]);
        $this->get('/community')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('content.banner.title', 'Grow together')->where('content.banner.image', null)->has('posts.data', 1));

        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($admin);
        $image = $this->postJson('/pmwayadmin/homepage/images', ['image' => UploadedFile::fake()->image('hero.png', 1440, 960)])
            ->assertOk()->json('url');
        $version = 0;
        $expected = [];
        foreach (PublicPageContent::defaults('community-public') as $section => $fields) {
            $fields[array_key_first($fields)] = "Updated $section";
            if ($section === 'banner') $fields['image'] = $image;
            $expected[$section] = $fields;
            $this->get("/pmwayadmin/public-pages/community-public?section=$section")->assertOk()
                ->assertInertia(fn (Assert $page) => $page->component('admin/PublicPageEditor')->where('section', $section)->where('imageSections', ['banner']));
            $this->put("/pmwayadmin/public-pages/community-public/$section", ['version' => $version++, 'content' => $fields])
                ->assertRedirect()->assertSessionHasNoErrors();
        }

        Auth::logout();
        $this->get('/community')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('content', $expected)->has('posts.data', 1)->where('posts.data.0.title', $post->title));
        $this->get('/posts/'.$post->id)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('content.reader.defaultTitle', 'Updated reader')->where('content.guidelines.title', 'Updated guidelines')
            ->where('post.title', $post->title)->where('post.body', $post->body)->where('post.author.id', $author->id));
    }

    public function test_members_cannot_edit_and_external_or_missing_banner_images_fail_validation(): void
    {
        Storage::fake('public');
        $member = User::factory()->create(['is_admin' => false, 'status' => 'active']);
        $banner = PublicPageContent::defaults('community-public')['banner'];
        $url = '/pmwayadmin/public-pages/community-public/banner';
        $this->actingAs($member)->put($url, ['version' => 0, 'content' => $banner])->assertForbidden();

        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        foreach (['https://images.example/banner.png', Storage::disk('public')->url('homepage/missing.png')] as $image) {
            $this->actingAs($admin)->put($url, ['version' => 0, 'content' => array_replace($banner, ['image' => $image])])
                ->assertSessionHasErrors('content.image');
        }
        $this->assertDatabaseMissing('home_page_contents', ['key' => PublicPageContent::key('community-public')]);
    }
}
