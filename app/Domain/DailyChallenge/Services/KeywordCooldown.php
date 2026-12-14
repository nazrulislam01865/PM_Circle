<?php

namespace App\Domain\DailyChallenge\Services;

use App\Domain\AI\Support\AiFailure;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

/** All admission and publication callers serialize using the Daily Challenge settings row. */
final class KeywordCooldown
{
    public static function reserved(string $date, array $rules, ?int $except = null): array
    {
        $days = (int) $rules['cooldown'];
        if ($days <= 0) return [];
        $keywords = WorkspaceRules::list((string) $rules['keywords'], '/[,\r\n]+/');
        $from = Carbon::parse($date, 'Asia/Dhaka')->subDays($days);
        $to = Carbon::parse($date, 'Asia/Dhaka')->addDays($days);
        $used = [];
        $collect = static function (array $data) use (&$used, $keywords): void {
            $focus = trim((string) ($data['focus'] ?? ''));
            if ($focus !== '') $used[] = $focus;
            array_push($used, ...WorkspaceRules::matchingKeywords($keywords, $data));
        };
        // Read actual content, including assessment criteria, of published challenges.
        $scenarios = DB::table('scenarios as s')
            ->leftJoin('scenario_rubric_versions as v', fn ($j) => $j->on('v.scenario_id', '=', 's.id')->on('v.version', '=', 's.rubric_version'))
            ->whereBetween('s.daily_slot', [$from->toDateString(), $to->toDateString()])
            ->get(['s.focus','s.title','s.summary','s.situation','s.topics','s.known_facts','v.criteria_json']);
        foreach ($scenarios as $scenario) {
            $data = (array) $scenario;
            foreach (['topics','known_facts','criteria_json'] as $field) {
                if (is_string($data[$field] ?? null)) $data[$field] = json_decode($data[$field], true) ?? $data[$field];
            }
            $collect($data);
        }
        // Include private tests, queued work, failed reservations and future scheduled slots.
        $drafts = DB::table('ai_editorial_drafts as d')->leftJoin('ai_requests as r', fn ($j) => $j->on('r.subject_id', '=', 'd.id')->where('r.subject_type', 'editorial_draft')->where('r.feature_code', 'scenario_generate'))
            ->where('d.feature', 'scenario_generate')
            ->when($except !== null, fn ($q) => $q->where('d.id', '!=', $except))
            ->where(function ($q) use ($from, $to) {
                $q->whereBetween('d.slot_key', ['daily-scenario:'.$from->toDateString(), 'daily-scenario:'.$to->toDateString()])
                    ->orWhere(fn ($q) => $q->whereBetween('d.created_at', [$from->copy()->startOfDay()->utc(), $to->copy()->endOfDay()->utc()]))
                    ->orWhereBetween('r.created_at', [$from->copy()->startOfDay()->utc(), $to->copy()->endOfDay()->utc()]);
            })->get(['d.status','r.payload_encrypted as brief_payload','d.payload_encrypted as content_payload']);
        foreach ($drafts as $draft) {
            try {
                if ($draft->brief_payload) {
                    $brief = json_decode(Crypt::decryptString($draft->brief_payload), true, 512, JSON_THROW_ON_ERROR)['context']['context']['editorial_brief'] ?? [];
                    $collect(['focus' => $brief['primary_topic'] ?? '', 'keywords' => $brief['keywords'] ?? []]);
                }
                if ($draft->content_payload) $collect(json_decode(Crypt::decryptString($draft->content_payload), true, 512, JSON_THROW_ON_ERROR));
            } catch (\Throwable $e) {
                // Fail closed: unreadable history cannot prove that a keyword is available.
                if (! in_array($draft->status, ['published', 'deleted'], true)) throw new AiFailure('COOLDOWN_HISTORY_UNAVAILABLE', 503);
            }
        }
        return array_values(array_unique(array_map('mb_strtolower', $used)));
    }

    public static function conflicts(array $content, string $date, array $rules, ?int $except = null): bool
    {
        $reserved = self::reserved($date, $rules, $except);
        $keywords = WorkspaceRules::list((string) $rules['keywords'], '/[,\r\n]+/');
        $cooling = array_values(array_filter($keywords, fn ($k) => in_array(mb_strtolower($k), $reserved, true)));
        return in_array(mb_strtolower(trim((string) ($content['focus'] ?? ''))), $reserved, true)
            || WorkspaceRules::matchingKeywords($cooling, $content) !== [];
    }

    public static function assertAvailable(array $content, string $date, array $rules, ?int $except = null): void
    {
        if (self::conflicts($content, $date, $rules, $except)) throw new AiFailure('TOPIC_COOLDOWN', 422);
    }

    public static function date(object $draft, ?string $requestCreatedAt = null): string
    {
        return str_starts_with($draft->slot_key, 'daily-scenario:')
            ? substr($draft->slot_key, 15)
            : Carbon::parse($requestCreatedAt ?? $draft->updated_at ?? $draft->created_at, 'UTC')->setTimezone('Asia/Dhaka')->toDateString();
    }
}
