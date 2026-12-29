<?php

namespace App\Domain\DailyChallenge\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

final class WorkspaceRules
{
    public static function defaults(): array
    {
        return [
            'topics' => '', 'keywords' => '', 'weekly_day' => '1', 'publish_days' => [], 'publish_dates' => [], 'start_date' => '', 'image_rules' => null,
            'cover_enabled' => (bool) config('pm-ai.daily_cover_enabled'), 'cover_prompt' => '', 'cooldown' => 7, 'similarity' => 80,
            'beginner' => 30, 'intermediate' => 50, 'advanced' => 20,
            'tone' => 'Use simple, natural English for professionals in Bangladesh. Use short sentences, familiar words and realistic local situations.',
            'guidance' => 'Use fictional workplaces and teams. Avoid personal data, stereotypes, brand claims and unexplained jargon.',
            'tags' => 'Planning, Decision-making, Teamwork, Communication, Risk',
            'title' => 'Write a clear title about the decision. Use at most 90 characters.',
            'situation' => 'Write 80–120 words about a fictional workplace situation.',
            'question' => 'Ask one open-ended question about what the reader would do.',
            'takeaway' => 'Summarize the lesson in one or two sentences.',
            'facts' => 'Provide two to four useful facts, one per line.',
            'tag_instruction' => 'Choose two to four approved tags that fit the scenario.',
            'criteria' => 'Provide 3 to 5 scenario-specific criteria totaling exactly 10 points. Define full, partial and no credit; accept defensible approaches and concise reasoning, adapt to difficulty, and give constructive feedback.',
            'fixed_rubric' => [],
            'timeout' => (int) config('pm-ai.timeout_seconds'), 'retries' => 2, 'fallback' => 'hold', 'notify' => 'Editorial team',
        ];
    }

    public static function get(object $settings): array
    {
        $saved = json_decode((string) ($settings->workspace_rules ?? '{}'), true);
        return array_replace(self::defaults(), is_array($saved) ? $saved : []);
    }

    /** Keep a canonical, case-insensitive list without empty entries. */
    public static function list(string $value, string $separator): array
    {
        $items = [];
        foreach (preg_split($separator, $value) ?: [] as $item) {
            $item = trim($item);
            if ($item !== '') $items[mb_strtolower($item)] ??= $item;
        }
        return array_values($items);
    }

    /** Use the same topic pool for the screen, generation and fallback. */
    public static function topics(object $settings, array $rules): array
    {
        $custom = self::list((string) $rules['topics'], '/\R/');
        if ($custom) return $custom;
        $legacy = json_decode((string) ($settings->generation_topics ?? '[]'), true) ?: [];
        return DB::table('master_data_options')->where('category', 'daily_challenge_topic')
            ->where('is_active', true)->when($legacy, fn ($query) => $query->whereIn('value', $legacy))
            ->orderBy('sort_order')->orderBy('id')->pluck('label')->all();
    }

    /** Match complete words/phrases, case-insensitively, including hyphenated and underscored tags. */
    public static function matchingKeywords(array $keywords, array $content): array
    {
        if (! $keywords) return [];
        $normalize = static fn (string $value): string => trim((string) preg_replace('/[^\p{L}\p{N}\p{M}]+/u', ' ', $value));
        $strings = [];
        array_walk_recursive($content, static function ($value) use (&$strings, $normalize): void {
            if (is_string($value)) $strings[] = $normalize($value);
        });
        return array_values(array_filter($keywords, static function (string $keyword) use ($strings, $normalize): bool {
            $phrase = $normalize($keyword);
            if ($phrase === '') return false;
            $pattern = '/(?<![\p{L}\p{N}\p{M}])'.preg_quote($phrase, '/').'(?![\p{L}\p{N}\p{M}])/iu';
            foreach ($strings as $text) {
                if (preg_match($pattern, $text) === 1) return true;
            }
            return false;
        }));
    }

    /** Bounded by the indexed daily date and its configured cooldown. */
    public static function recentScenarios(string $date, int $cooldown, bool $includeContent = false): \Illuminate\Support\Collection
    {
        return DB::table('scenarios')->whereNotNull('daily_slot')
            ->where('daily_slot', '>=', Carbon::parse($date)->subDays($cooldown)->toDateString())
            ->where('daily_slot', '<', $date)->orderByDesc('daily_slot')
            ->get($includeContent ? ['focus', 'title', 'summary', 'situation', 'topics', 'known_facts'] : ['focus']);
    }

    /** Canonicalize generated tags against the saved allowlist, keeping the pinned topic. */
    public static function generatedTags(array $generated, string $approved, ?string $topic): array
    {
        $allowed = [];
        foreach (self::list($approved, '/,/') as $tag) $allowed[mb_strtolower($tag)] = $tag;
        $result = [];
        if ($topic !== null && trim($topic) !== '') $result[mb_strtolower(trim($topic))] = trim($topic);
        $matched = false;
        foreach ($generated as $tag) {
            $key = mb_strtolower(trim($tag));
            if (! isset($allowed[$key])) continue;
            $matched = true;
            $result[$key] ??= $allowed[$key];
        }
        if (! $matched) throw new \App\Domain\AI\Support\AiFailure('INVALID_AI_RESPONSE', 503);
        return array_slice(array_values($result), 0, 5);
    }

    /** Reuse the existing bounded title/Jaccard similarity calculation for generation and release. */
    public static function exceedsSimilarity(array $content, iterable $recent, float $threshold): bool
    {
        $words = static fn (string $value): array => array_values(array_unique(preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower(mb_substr($value, 0, 2000)), -1, PREG_SPLIT_NO_EMPTY)));
        $candidate = $words($content['situation']);
        foreach ($recent as $previous) {
            $previous = (array) $previous;
            similar_text(mb_strtolower($previous['title']), mb_strtolower($content['title']), $titleSimilarity);
            $prior = $words($previous['situation']);
            $union = count(array_unique([...$prior, ...$candidate]));
            $scenarioSimilarity = $union ? 100 * count(array_intersect($prior, $candidate)) / $union : 0;
            if (max($titleSimilarity, $scenarioSimilarity) >= $threshold) return true;
        }
        return false;
    }

    public static function recentSimilarityViolation(array $content, float $threshold): bool
    {
        $recent = DB::table('scenarios')->whereNotNull('daily_slot')->orderByDesc('daily_slot')
            ->limit(30)->get(['title', 'situation']);
        return self::exceedsSimilarity($content, $recent, $threshold);
    }

    public static function active(object $settings): bool
    {
        return ! empty($settings->generate_time) || ! empty($settings->workspace_rules);
    }

    public static function eligibleDay(object $settings, string $date): bool
    {
        $day = Carbon::parse($date, 'Asia/Dhaka');
        $start = (string) self::get($settings)['start_date'];
        if ($start !== '' && $day->toDateString() < $start) return false;
        return match ($settings->frequency ?? 'daily') {
            'daily' => true,
            'weekdays' => ! $day->isWeekend(),
            'weekly' => (string) $day->isoWeekday() === (string) self::get($settings)['weekly_day'],
            'custom' => in_array($day->isoWeekday(), array_map('intval', self::get($settings)['publish_days']), true),
            'dates' => in_array($day->toDateString(), self::get($settings)['publish_dates'], true),
            default => false,
        };
    }
}
