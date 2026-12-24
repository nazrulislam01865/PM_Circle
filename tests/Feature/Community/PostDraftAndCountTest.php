<?php

namespace Tests\Feature\Community;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PostDraftAndCountTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_draft_is_private_and_can_be_published(): void
    {
        Storage::fake('local');
        Storage::fake('public');
        [$author, $other] = User::factory()->count(2)->create(['onboarding_step' => 3, 'status' => 'active']);

        $this->actingAs($author)->post('/posts', ['topic' => 'General Post', 'body' => 'Not ready yet', 'save_as_draft' => '1',
            'image' => UploadedFile::fake()->image('a.jpg'), 'return_to' => 'community'])->assertSessionHasNoErrors();
        $post = Post::query()->sole();
        $this->assertSame('draft', $post->status);
        $this->assertNull($post->published_at);
        $this->assertSame([], Storage::disk('public')->allFiles());
        $this->actingAs($author)->get($post->image_path)->assertOk();
        $this->actingAs($other)->get($post->image_path)->assertNotFound();
        $this->actingAs($other)->get('/posts/'.$post->id)->assertNotFound();
        $this->actingAs($other)->post('/posts', ['topic' => 'General Post', 'body' => 'Take over', 'draft_id' => $post->id])->assertSessionHasErrors('draft_id');

        $this->actingAs($author)->post('/posts', ['topic' => 'General Post', 'body' => 'Ready now', 'draft_id' => $post->id])->assertSessionHasNoErrors();
        $post->refresh();
        $this->assertSame('published', $post->status);
        $this->assertSame('Ready now', $post->body);
        $this->assertStringStartsWith('/post-media/', $post->image_path);
        Storage::disk('public')->assertExists('post-images/'.basename($post->image_path));
        $this->assertSame([], Storage::disk('local')->files('post-check-images'));
        $this->assertSame(1, Post::query()->count());
    }
}
