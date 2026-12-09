<?php

namespace Tests\Feature\Community;

use App\Models\Scenario;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

final class ScenarioCoverDeliveryTest extends TestCase
{
    use RefreshDatabase;

    private function scenario(string $path, string $status = 'published'): Scenario
    {
        $scenario = Scenario::create([
            'slug' => 'cover-test-'.Str::uuid(), 'title' => 'Cover test', 'summary' => 'Summary',
            'situation' => 'Situation', 'known_facts' => [], 'topics' => [], 'focus' => 'Planning',
            'status' => $status, 'published_at' => now()->subMinute(),
        ]);
        $scenario->forceFill(['cover_image_path' => $path])->save();

        return $scenario;
    }

    private function url(Scenario $scenario, string $path): string
    {
        return '/scenarios/'.$scenario->id.'/cover/'.basename($path);
    }

    public function test_public_cover_is_served_without_a_storage_symlink(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $path = 'daily-challenges/'.Str::uuid().'.webp';
        $bytes = file_get_contents(public_path('images/home/explore-ai/challenge.webp'));
        Storage::disk('public')->put($path, $bytes);
        $scenario = $this->scenario($path);
        $response = $this->get($this->url($scenario, $path))->assertOk()->assertHeader('Content-Type', 'image/webp')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->assertSame($bytes, $response->streamedContent());
    }

    public function test_missing_public_copy_uses_only_the_matching_published_private_image(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $path = 'daily-challenges/'.Str::uuid().'.webp';
        $bytes = file_get_contents(public_path('images/home/explore-ai/challenge.webp'));
        Storage::disk('local')->put($path, $bytes);
        $scenario = $this->scenario($path, 'closed');
        $response = $this->get($this->url($scenario, $path))->assertOk();
        $this->assertSame($bytes, $response->streamedContent());
        Storage::disk('public')->assertMissing($path);
    }

    public function test_draft_future_unrelated_and_missing_files_are_not_disclosed(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $path = 'daily-challenges/'.Str::uuid().'.webp';
        Storage::disk('local')->put($path, 'private image');
        $draft = $this->scenario($path, 'draft');
        $this->get($this->url($draft, $path))->assertNotFound();
        $future = $this->scenario($path);
        $future->update(['published_at' => now()->addDay()]);
        $this->get($this->url($future, $path))->assertNotFound();
        $other = $this->scenario('daily-challenges/'.Str::uuid().'.webp');
        $this->get($this->url($other, $path))->assertNotFound();
        $this->get($this->url($other, $other->cover_image_path))->assertNotFound();
        $this->get('/scenarios/'.$other->id.'/cover/not-an-image.webp')->assertNotFound();
    }
}
