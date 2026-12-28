<?php

namespace Tests\Feature\Community;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class OnlyMePostTest extends TestCase
{
    use RefreshDatabase;

    private function member(array $attributes = []): User
    {
        return User::factory()->create($attributes + ['onboarding_step' => 3, 'email_verified_at' => now()]);
    }

    public function test_only_the_author_can_find_or_open_an_only_me_post(): void
    {
        Storage::fake('local');
        Storage::fake('public');
        $author = $this->member();
        $other = $this->member();
        DB::table('member_follows')->insert(['follower_id' => $other->id, 'followed_id' => $author->id, 'created_at' => now(), 'updated_at' => now()]);

        $this->actingAs($author)->post('/posts', [
            'body' => 'A note to myself', 'topic' => 'General Post', 'visibility' => 'only_me', 'is_anonymous' => '1',
            'image' => UploadedFile::fake()->image('note.png'),
        ])->assertSessionHasNoErrors();

        $post = Post::query()->firstOrFail();
        $this->assertSame('only_me', $post->visibility);
        $this->assertSame('published', $post->status);
        $this->assertFalse($post->is_anonymous);
        $this->assertStringStartsWith('/posts/'.$post->id.'/media/', $post->image_path);
        $this->assertSame([], Storage::disk('public')->allFiles());

        $this->get('/posts/'.$post->id)->assertOk();
        $this->get($post->image_path)->assertOk();
        $this->postJson('/posts/'.$post->id.'/save')->assertOk();
        $this->get('/dashboard')->assertOk()->assertInertia(fn ($page) => $page->where('dashboard.posts.0.body', 'A note to myself'));
        $this->get('/saved-posts')->assertOk()->assertInertia(fn ($page) => $page->has('posts.data', 1));

        $this->actingAs($other)->get('/posts/'.$post->id)->assertNotFound();
        $this->get($post->image_path)->assertNotFound();
        $this->postJson('/posts/'.$post->id.'/save')->assertNotFound();
        $this->get('/community')->assertOk()->assertDontSee('A note to myself');
        $this->get('/dashboard')->assertOk()->assertDontSee('A note to myself');
        $this->assertSame(0, Post::query()->count());

        $this->actingAs($this->member(['is_admin' => true]));
        $this->assertSame(0, Post::query()->count());

        auth()->logout();
        $this->get('/posts/'.$post->id)->assertNotFound();
        $this->get('/community')->assertOk()->assertDontSee('A note to myself');
    }
}
