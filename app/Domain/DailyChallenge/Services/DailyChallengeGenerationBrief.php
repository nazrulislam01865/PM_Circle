<?php

namespace App\Domain\DailyChallenge\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/** Resolves one focused, date-stable brief from currently active admin-selected choices. */
final class DailyChallengeGenerationBrief
{
    public function forDate(string $date, ?string $exactTitle = null, bool $test = false): array
    {
        $settings = app(DailyChallengeSettings::class)->get();
        $rules = WorkspaceRules::get($settings);
        $workspaceActive = WorkspaceRules::active($settings) || $test;
        $domainValues = $this->storedValues($settings->generation_domains);
        $topicValues = $workspaceActive ? [] : $this->storedValues($settings->generation_topics);
        $choices = [
            'daily_challenge_domain' => $domainValues,
            'daily_challenge_topic' => $topicValues,
            'daily_challenge_difficulty' => $workspaceActive ? [] : array_filter([$settings->generation_difficulty]),
            'daily_challenge_approach' => array_filter([$settings->generation_approach]),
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
        $difficulty = $label('daily_challenge_difficulty', $settings->generation_difficulty);
        // Keep legacy guidance for installations that have not activated the new workspace.
        // Test drafts use the same effective controls as the new workspace, even before the first save.
        if ($workspaceActive) {
            $pool = WorkspaceRules::topics($settings, $rules);
            if (! $pool) throw new \App\Domain\AI\Support\AiFailure('TOPIC_POOL_EMPTY', 422);
            $recent = (int) $rules['cooldown'] > 0
                ? DB::table('scenarios')->whereNotNull('daily_slot')
                    ->where('daily_slot', '>=', Carbon::parse($date)->subDays((int) $rules['cooldown'])->toDateString())
                    ->where('daily_slot', '<', $date)->pluck('focus')->map(fn ($v) => mb_strtolower(trim($v)))->all()
                : [];
            $eligible = array_values(array_filter($pool, fn ($v) => ! in_array(mb_strtolower($v), $recent, true)));
            // An unassigned test may preview the template even when every publication topic is cooling down.
            if (! $eligible && ! $test) throw new \App\Domain\AI\Support\AiFailure('TOPIC_COOLDOWN', 422);
            $eligible = $eligible ?: $pool;
            $selectedTopic = $eligible[$dayIndex % count($eligible)];
            $bucket = ($dayIndex * 37) % 100;
            $difficulty = $bucket < $rules['beginner'] ? 'Beginner' : ($bucket < $rules['beginner'] + $rules['intermediate'] ? 'Intermediate' : 'Advanced');
        }
        return [
            'admin_exact_title' => $exactTitle ? trim($exactTitle) : null,
            'admin_title_direction' => trim((string) ($settings->generation_title_hint ?? '')) ?: null,
            'primary_domain' => $label('daily_challenge_domain', $domain),
            'primary_topic' => $selectedTopic,
            'difficulty' => $difficulty,
            'approach' => $label('daily_challenge_approach', $settings->generation_approach),
            'editorial_notes' => trim((string) ($settings->generation_notes ?? '')) ?: null,
            'enforce_approved_tags' => $workspaceActive,
            'timeout_seconds' => (int) $rules['timeout'],
            'workspace_template' => array_intersect_key($rules,array_flip(['tone','guidance','tags','title','situation','question','takeaway','facts','tag_instruction','criteria'])),
        ];
    }

    private function storedValues(mixed $json): array
    {
        $values = is_array($json) ? $json : json_decode((string) ($json ?? '[]'), true);
        return is_array($values) ? array_values(array_filter($values, 'is_string')) : [];
    }
}
