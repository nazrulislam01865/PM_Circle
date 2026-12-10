<?php

namespace App\Domain\AI\Services;

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use JsonException;

/** Small, bounded reference history: repeated keywords are allowed, repeated content is not desired. */
final class EditorialHistory
{
    public function scenarios(bool $includeTests = false): array
    {
        $published = DB::table('scenarios')->whereNotNull('daily_slot')->whereNotNull('published_at')
            ->where('published_at', '>=', now()->subDays(30))
            ->orderByDesc('published_at')->orderByDesc('id')->limit(25)
            ->get(['title', 'summary', 'focus', 'situation']);

        return $this->context('scenario_generate', $published->all(), 6, $includeTests);
    }

    public function trends(int $days = 30): array
    {
        $published = DB::table('trend_articles')->where('status', 'published')
            ->where('published_at', '>=', now()->subDays(max(1, min(90, $days))))
            ->orderByDesc('published_at')->orderByDesc('id')->limit(30)
            ->get(['title', 'summary', 'body_markdown']);

        return $this->context('trend_draft', $published->all(), 12, false, $days);
    }

    /** Compare full stored values, excluding the draft itself. Pending work is advisory;
     * approval/release compare only committed reports to avoid two pending drafts blocking each other. */
    public function trendDuplicates(array $content, int $days, int $draftId, bool $committedOnly = false): array
    {
        $since = now()->subDays(max(1, min(90, $days)));
        $published = DB::table('trend_articles')->where('status', 'published')
            ->where('published_at', '>=', $since)->orderByDesc('id')->select(['title', 'summary'])->cursor();
        $pending = DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')
            ->where('id', '!=', $draftId)->whereIn('status', $committedOnly ? ['approved', 'scheduled'] : ['pending_review', 'approved', 'scheduled'])
            ->where('created_at', '>=', $since)->whereNotNull('payload_encrypted')->orderByDesc('id')->select('payload_encrypted');
        // Stream the date-bounded history without sending it to the provider or accumulating plaintext.
        $matches = [];
        foreach ($published as $row) {
            $matches = array_unique([...$matches, ...self::trendMatch($content, (array) $row)]);
            if (count($matches) === 2) return array_values($matches);
        }
        foreach ($pending->cursor() as $row) {
            try {
                $prior = json_decode(Crypt::decryptString($row->payload_encrypted), true, 512, JSON_THROW_ON_ERROR);
            } catch (DecryptException | JsonException) {
                continue;
            }
            if (! is_array($prior)) continue;
            $matches = array_unique([...$matches, ...self::trendMatch($content, $prior)]);
            if (count($matches) === 2) break;
        }
        return array_values($matches);
    }

    public static function trendMatch(array $content, array $prior): array
    {
        $matches = [];
        foreach (['title', 'summary'] as $field) {
            if (is_string($content[$field] ?? null) && is_string($prior[$field] ?? null)
                && self::repeatsSummary($content[$field], [['summary' => $prior[$field]]])) {
                $matches[] = $field;
            }
        }
        return $matches;
    }

    private function context(string $feature, array $published, int $limit, bool $includeTests = false, int $days = 30): array
    {
        $pending = DB::table('ai_editorial_drafts')->where('feature', $feature)
            ->when($feature === 'scenario_generate' && ! $includeTests, fn ($query) => $query->where('slot_key', 'not like', 'daily-test:%'))
            ->whereIn('status', ['pending_review', 'scheduled', 'approved'])
            ->whereNotNull('payload_encrypted')->where('created_at', '>=', now()->subDays(max(1, min(90, $days))))
            ->orderByDesc('id')->limit(4)->get(['payload_encrypted']);
        $drafts = [];
        foreach ($pending as $draft) {
            try {
                $content = json_decode(Crypt::decryptString($draft->payload_encrypted), true, 512, JSON_THROW_ON_ERROR);
            } catch (DecryptException | JsonException) {
                continue;
            }
            if (is_array($content) && is_string($content['title'] ?? null)) {
                $drafts[] = (object) $content;
            }
        }
        $describe = static function (object $row) use ($feature): array {
            $item = [
                'title' => mb_substr((string) $row->title, 0, 180),
                'summary' => mb_substr((string) ($row->summary ?? ''), 0, 350),
            ];
            if ($feature === 'scenario_generate') {
                $item['focus'] = mb_substr((string) ($row->focus ?? ''), 0, 80);
                $item['situation'] = mb_substr((string) ($row->situation ?? ''), 0, 450);
                if (isset($row->learner_prompt)) {
                    $item['decision'] = mb_substr((string) $row->learner_prompt, 0, 180);
                }
            } else {
                $item['body_excerpt'] = mb_substr((string) ($row->body_markdown ?? ''), 0, 450);
            }
            return $item;
        };

        return [
            'recent_titles_to_avoid' => array_values(array_unique(array_map(static fn ($row) => mb_substr((string) $row->title, 0, 180), [...$published, ...$drafts]))),
            'recent_content_to_avoid' => array_map($describe, [...array_slice($published, 0, $limit), ...$drafts]),
        ];
    }

    /** Exact substantive matches are a review signal, not a reason to remove configured keywords. */
    public static function repeatsSummary(string $summary, array $history): bool
    {
        $normalize = static fn (string $value): string => trim((string) preg_replace('/[^\p{L}\p{N}\p{M}]+/u', ' ', mb_strtolower($value)));
        $candidate = $normalize($summary);
        if ($candidate === '') return false;
        foreach ($history as $item) {
            if (is_string($item['summary'] ?? null) && $candidate === $normalize($item['summary'])) return true;
        }
        return false;
    }
}
