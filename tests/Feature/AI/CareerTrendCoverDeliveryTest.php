<?php

namespace Tests\Feature\AI;

use App\Domain\Trends\TrendReports;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

final class CareerTrendCoverDeliveryTest extends TestCase
{
    use RefreshDatabase;

    private function article(?string $path, string $status = 'published'): object
    {
        $id = DB::table('trend_articles')->insertGetId([
            'slug' => 'trend-cover-'.Str::uuid(), 'title' => 'Trend cover test', 'summary' => 'Summary', 'body_markdown' => 'Report',
            'ai_generated' => true, 'status' => $status, 'approved_by' => User::factory()->create()->id,
            'published_at' => now()->subMinute(), 'created_at' => now(), 'updated_at' => now(),
            'presentation' => $path ? json_encode(['thumbnail' => 'http://old-host.test/storage/'.$path, 'hero' => 'http://old-host.test/storage/'.$path]) : null,
        ]);
        return DB::table('trend_articles')->find($id);
    }

    public function test_distinct_covers_are_delivered_without_storage_symlink_or_old_host(): void
    {
        Storage::fake('public'); Storage::fake('local');
        $first = 'homepage/'.Str::uuid().'.webp'; $second = 'homepage/'.Str::uuid().'.webp';
        $firstBytes = file_get_contents(public_path('images/trends/ai-adoption.webp'));
        $secondBytes = file_get_contents(public_path('images/trends/sample-ai-at-work.webp'));
        Storage::disk('public')->put($first, $firstBytes);
        Storage::disk('local')->put($second, $secondBytes);
        $a = $this->article($first); $b = $this->article($second);
        $firstUrl = TrendReports::serialize($a, collect())['thumbnail'];
        $secondUrl = TrendReports::serialize($b, collect(), true)['hero'];
        $this->assertNotSame($firstUrl, $secondUrl);
        $this->assertSame($firstBytes, $this->get($firstUrl)->assertOk()->assertHeader('Content-Type', 'image/webp')->streamedContent());
        $this->assertSame($secondBytes, $this->get($secondUrl)->assertOk()->streamedContent());
        // Legacy /pm-trends links now 301 to /insights, so cover isolation is checked on the live path.
        $this->get('/pm-trends/'.$a->slug.'/cover/'.basename($second))->assertStatus(301)->assertRedirectContains('/insights/'.$a->slug.'/cover/'.basename($second));
        $this->get('/insights/'.$a->slug.'/cover/'.basename($second))->assertNotFound();
        $draft = $this->article($second, 'draft');
        $this->get('/insights/'.$draft->slug.'/cover/'.basename($second))->assertNotFound();
        $this->assertNull(TrendReports::serialize($this->article(null), collect())['thumbnail']);
    }
}
