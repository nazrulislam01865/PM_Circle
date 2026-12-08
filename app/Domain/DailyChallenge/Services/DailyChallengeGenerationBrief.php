<?php

namespace App\Domain\DailyChallenge\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Crypt;

/** Resolves one focused, date-stable brief from currently active admin-selected choices. */
final class DailyChallengeGenerationBrief
{
    public function forDate(string $date, ?string $exactTitle = null, bool $test = false): array
    {
        return $this->build($date, $exactTitle, $test, 1)[0];
    }

    /** Resolve the pool/history once for the whole batch, without consuming publication slots. */
    public function forTests(string $date, int $count): array
    {
        if ($count < 1 || $count > 5) throw new \InvalidArgumentException('Test count must be between 1 and 5.');
        return $this->build($date, null, true, $count);
    }

    private function build(string $date, ?string $exactTitle, bool $test, int $count): array
    {
        $settings = app(DailyChallengeSettings::class)->get();
        $rules = WorkspaceRules::get($settings);
        $keywords = WorkspaceRules::list((string) $rules['keywords'], '/[,\r\n]+/');
        $workspaceActive = WorkspaceRules::active($settings) || $test;
        $domainValues = ($workspaceActive || $keywords) ? [] : $this->storedValues($settings->generation_domains);
        $topicValues = ($workspaceActive || $keywords) ? [] : $this->storedValues($settings->generation_topics);
        $choices = [
            'daily_challenge_domain' => $domainValues,
            'daily_challenge_topic' => $topicValues,
            'daily_challenge_difficulty' => $workspaceActive ? [] : array_filter([$settings->generation_difficulty]),
            'daily_challenge_approach' => $workspaceActive ? [] : array_filter([$settings->generation_approach]),
        ];
        $choices = array_filter($choices);
        $labels = [];
        if ($choices) {
            // One small indexed query resolves all active values and their current labels.
            $labels = DB::table('master_data_options')
                ->whereIn('category', array_keys($choices))
                ->whereIn('value', array_values(array_unique(array_merge(...array_values($choices)))))
                ->where('is_active', true)
                ->get(['category', 'value', 'label'])
                ->mapWithKeys(fn ($row) => [$row->category.':'.$row->value => $row->label])->all();
        }
        $domainValues = array_values(array_filter($domainValues,
            fn (string $value) => isset($labels['daily_challenge_domain:'.$value])));
        $topicValues = array_values(array_filter($topicValues,
            fn (string $value) => isset($labels['daily_challenge_topic:'.$value])));
        $dayIndex = abs((int) Carbon::createFromFormat('!Y-m-d', $date, 'Asia/Dhaka')
            ->startOfDay()->diffInDays(Carbon::create(2020, 1, 1, 0, 0, 0, 'Asia/Dhaka'), false));
        $domain = $domainValues ? $domainValues[$dayIndex % count($domainValues)] : null;
        // Walk the topic pool after one full rotation of selected domains.
        $topic = $topicValues ? $topicValues[intdiv($dayIndex, max(1, count($domainValues))) % count($topicValues)] : null;
        $label = static fn (string $group, ?string $value): ?string => $value === null || $value === ''
            ? null : ($labels[$group.':'.$value] ?? null);

        $selectedTopic = $label('daily_challenge_topic', $topic);
        $orderedTopics = [$selectedTopic];
        $difficulty = $label('daily_challenge_difficulty', $settings->generation_difficulty);
        // Keep legacy guidance for installations that have not activated the new workspace.
        // Test drafts use the same effective controls as the new workspace, even before the first save.
        if ($workspaceActive) {
            // Keywords are candidates in the same rotation, never a persistent prompt.
            $pool = WorkspaceRules::list(implode("\n", [...$keywords, ...WorkspaceRules::topics($settings, $rules)]), '/\R/');
            if (! $pool) throw new \App\Domain\AI\Support\AiFailure('TOPIC_POOL_EMPTY', 422);
            $recent = [];
            if ((int) $rules['cooldown'] > 0) {
                $history = WorkspaceRules::recentScenarios($date, (int) $rules['cooldown'], (bool) $keywords);
                foreach ($history as $scenario) {
                    $recent[] = mb_strtolower(trim((string) $scenario->focus));
                    // Older keyword-led scenarios may have a different stored focus.
                    foreach (WorkspaceRules::matchingKeywords($keywords, (array) $scenario) as $used) $recent[] = mb_strtolower($used);
                }
            }
            // Include already assigned earlier slots, even when they have not published yet.
            $lastPinned = null;
            $lookback = max(1, (int) $rules['cooldown']);
            $pinned = DB::table('ai_editorial_drafts as d')->join('ai_requests as r', 'r.id', '=', 'd.request_id')
                ->where('d.feature', 'scenario_generate')->where('d.slot_key', '<', 'daily-scenario:'.$date)
                ->where('d.slot_key', '>=', 'daily-scenario:'.Carbon::parse($date)->subDays($lookback)->toDateString())
                ->whereIn('d.status', ['queued', 'pending_review', 'scheduled', 'approved'])
                ->orderByDesc('d.slot_key')->limit($lookback)->get(['d.slot_key', 'r.payload_encrypted', 'd.payload_encrypted as draft_content']);
            foreach ($pinned as $slot) {
                try {
                    $payload = json_decode(Crypt::decryptString($slot->payload_encrypted), true, 512, JSON_THROW_ON_ERROR);
                    $brief = $payload['context']['context']['editorial_brief'] ?? [];
                    $focus = $brief['primary_topic'] ?? null;
                    $slotDate = substr($slot->slot_key, strlen('daily-scenario:'));
                    if (is_string($focus) && $focus !== '') {
                        $lastPinned ??= (object) ['focus' => $focus, 'daily_slot' => $slotDate];
                        if ((int) $rules['cooldown'] > 0) $recent[] = mb_strtolower(trim($focus));
                    }
                    if ((int) $rules['cooldown'] > 0 && $keywords) {
                        $assigned = ['focus' => $focus, 'keywords' => $brief['keywords'] ?? []];
                        if ($slot->draft_content) {
                            $assigned['content'] = json_decode(Crypt::decryptString($slot->draft_content), true, 512, JSON_THROW_ON_ERROR);
                        }
                        foreach (WorkspaceRules::matchingKeywords($keywords, $assigned) as $used) $recent[] = mb_strtolower($used);
                    }
                } catch (\Throwable) { continue; }
            }
            $coolingKeywords = array_values(array_filter($keywords, fn ($keyword) => in_array(mb_strtolower($keyword), $recent, true)));
            $eligible = array_values(array_filter($pool, fn ($v) => ! in_array(mb_strtolower($v), $recent, true)
                && ! WorkspaceRules::matchingKeywords($coolingKeywords, [$v])));
            // An unassigned test may preview the template even when every publication topic is cooling down.
            if (! $eligible && ! $test) throw new \App\Domain\AI\Support\AiFailure('TOPIC_COOLDOWN', 422);
            $eligible = $eligible ?: $pool;
            // Rotate the original ordered pool, rather than indexing a changing filtered list.
            $last = DB::table('scenarios')->whereNotNull('daily_slot')->where('daily_slot', '<', $date)->orderByDesc('daily_slot')->first(['focus', 'daily_slot']);
            if ($lastPinned && (! $last || $lastPinned->daily_slot > $last->daily_slot)) $last = $lastPinned;
            $previousIndex = array_search(mb_strtolower(trim((string) ($last->focus ?? ''))), array_map('mb_strtolower', $pool), true);
            $daysAhead = $last ? max(1, (int) Carbon::parse($last->daily_slot, 'Asia/Dhaka')->diffInDays(Carbon::parse($date, 'Asia/Dhaka'))) : 1;
            $offset = $previousIndex === false ? $dayIndex % count($pool) : ($previousIndex + $daysAhead) % count($pool);
            $orderedTopics = [];
            for ($step = 0; $step < count($pool); $step++) {
                $candidate = $pool[($offset + $step) % count($pool)];
                if (in_array($candidate, $eligible, true)) $orderedTopics[] = $candidate;
            }
        }
        $briefs = [];
        for ($sample = 0; $sample < $count; $sample++) {
            $selectedTopic = $orderedTopics[$sample % count($orderedTopics)];
            $selectedKeywords = WorkspaceRules::matchingKeywords($keywords, [$selectedTopic]);
            $excludedKeywords = array_values(array_diff($keywords, $selectedKeywords));
            $approach = $label('daily_challenge_approach', $settings->generation_approach);
            // A legacy fixed approach must not reintroduce an excluded keyword.
            if (WorkspaceRules::matchingKeywords($excludedKeywords, [$approach])) $approach = null;
            if ($workspaceActive) {
                $bucket = (($dayIndex + $sample) * 37) % 100;
                $difficulty = $bucket < $rules['beginner'] ? 'Beginner' : ($bucket < $rules['beginner'] + $rules['intermediate'] ? 'Intermediate' : 'Advanced');
            }
            $briefs[] = [
                'admin_exact_title' => $exactTitle ? trim($exactTitle) : null,
                'admin_title_direction' => $workspaceActive ? null : (trim((string) ($settings->generation_title_hint ?? '')) ?: null),
                'primary_domain' => $keywords ? null : $label('daily_challenge_domain', $domain),
                'primary_topic' => $selectedTopic,
                'keywords' => $selectedKeywords,
                'excluded_keywords' => $excludedKeywords,
                'difficulty' => $difficulty,
                'approach' => $workspaceActive ? null : $approach,
                'editorial_notes' => $workspaceActive ? null : (trim((string) ($settings->generation_notes ?? '')) ?: null),
                'enforce_approved_tags' => $workspaceActive,
                'timeout_seconds' => (int) $rules['timeout'],
                'corrective_retry_limit' => min(2, max(0, (int) $rules['retries'])),
                'workspace_template' => array_intersect_key($rules,array_flip(['tone','guidance','tags','title','situation','question','takeaway','facts','tag_instruction','criteria'])),
            ];
        }
        return $briefs;
    }

    private function storedValues(mixed $json): array
    {
        $values = is_array($json) ? $json : json_decode((string) ($json ?? '[]'), true);
        return is_array($values) ? array_values(array_filter($values, 'is_string')) : [];
    }
}
