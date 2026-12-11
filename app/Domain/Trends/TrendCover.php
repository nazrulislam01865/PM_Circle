<?php

namespace App\Domain\Trends;

use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

final class TrendCover
{
    public const LEGACY_PLACEHOLDER = '/images/trends/ai-adoption.webp';

    public static function storedPath(?string $url): ?string
    {
        $path = parse_url($url ?? '', PHP_URL_PATH);
        if (! is_string($path) || ! preg_match('~^/storage/(homepage|career-trends)/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.webp)$~iD', $path, $match)) return null;
        return $match[1].'/'.$match[2];
    }

    public static function url(string $slug, ?string $source): ?string
    {
        if (! $source || $source === self::LEGACY_PLACEHOLDER) return null;
        $path = self::storedPath($source);
        return $path ? '/pm-trends/'.rawurlencode($slug).'/cover/'.basename($path) : $source;
    }

    /** Only the exact article created by the editorial publish transaction is eligible. */
    public static function publishedArticleId(int $draftId): ?int
    {
        $draft = DB::table('ai_editorial_drafts')->where('id', $draftId)->where('feature', 'trend_draft')->where('status', 'published')->first();
        if (! $draft?->payload_encrypted) return null;
        $data = json_decode(Crypt::decryptString($draft->payload_encrypted), true, 512, JSON_THROW_ON_ERROR);
        $slug = mb_substr(Str::slug($data['title']), 0, 150).'-'.$draftId;
        $id = TrendReports::published()->where('ai_generated', true)->where('slug', $slug)->value('id');
        if (! $id) return null;
        $audit = DB::table('ai_audit_events')->where('subject_type', 'trend_articles')->where('subject_id', $id)
            ->whereIn('action', ['career_trends.release', 'editorial.publish'])
            ->where('after_hash', hash('sha256', json_encode(['draft_id' => $draftId], JSON_THROW_ON_ERROR)))->exists();
        return $audit ? (int) $id : null;
    }

    public static function needsCover(object $article): bool
    {
        $meta = TrendReports::presentation($article);
        if (($meta['coverEnabled'] ?? true) === false) return false;
        foreach (['thumbnail', 'hero'] as $field) {
            $url = $meta[$field] ?? null;
            if (! $url || $url === self::LEGACY_PLACEHOLDER) continue;
            $path = self::storedPath($url);
            // Never replace an intentional custom image, or a generated image that exists.
            if (! $path || Storage::disk('public')->exists($path) || Storage::disk('local')->exists($path)) return false;
        }
        return true;
    }

    public static function attach(object $article, string $path, string $bytes): void
    {
        if (! Storage::disk('public')->put($path, $bytes)) throw new \App\Domain\AI\Support\AiFailure('IMAGE_STORAGE_FAILED', 503);
        $url = Storage::disk('public')->url($path);
        $meta = array_replace(TrendReports::presentation($article), ['thumbnail' => $url, 'hero' => $url, 'attribution' => 'AI-generated editorial illustration']);
        DB::table('trend_articles')->where('id', $article->id)->update(['presentation' => json_encode($meta, JSON_THROW_ON_ERROR), 'revision' => (int) $article->revision + 1, 'updated_at' => now()]);
    }
}
