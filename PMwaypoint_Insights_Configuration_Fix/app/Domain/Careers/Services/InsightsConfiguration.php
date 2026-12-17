<?php

namespace App\Domain\Careers\Services;

use Illuminate\Validation\ValidationException;

/** Bridges the nine-step Insights editor to the canonical generation settings. */
final class InsightsConfiguration
{
    private const MAX_SECTION_BYTES = 120000;
    private const MAX_STRING_BYTES = 12000;
    private const DAY = ['Sun' => '0', 'Mon' => '1', 'Tue' => '2', 'Wed' => '3', 'Thu' => '4', 'Fri' => '5', 'Sat' => '6'];

    public static function saved(array $settings): array
    {
        $saved = $settings['insights_configuration'] ?? [];
        return is_array($saved) ? $saved : [];
    }

    public static function savedSections(array $settings): array
    {
        $sections = $settings['insights_configuration_saved_sections'] ?? [];
        if (! is_array($sections)) return [];
        return array_values(array_unique(array_filter(array_map('intval', $sections), static fn (int $section): bool => $section >= 0 && $section <= 8)));
    }

    public static function decode(string $json): array
    {
        if (strlen($json) > self::MAX_SECTION_BYTES) throw ValidationException::withMessages(['configuration' => 'This configuration section is too large to save.']);
        try { $value = json_decode($json, true, 32, JSON_THROW_ON_ERROR); }
        catch (\JsonException) { throw ValidationException::withMessages(['configuration' => 'The configuration data is invalid. Refresh the page and try again.']); }
        if (! is_array($value) || array_is_list($value)) throw ValidationException::withMessages(['configuration' => 'The configuration data must be an object.']);
        self::assertSafe($value);
        return $value;
    }

    public static function apply(array $settings, int $section, array $input): array
    {
        self::validate($section, $input);
        $configuration = self::saved($settings);
        $configuration[(string) $section] = $input;
        $settings['insights_configuration'] = $configuration;
        $settings['insights_configuration_saved_sections'] = array_values(array_unique([...self::savedSections($settings), $section]));

        return match ($section) {
            0 => self::profile($settings, $input),
            1 => self::topics($settings, $input),
            2 => self::research($settings, $input),
            4 => self::writing($settings, $input),
            5 => self::quality($settings, $input),
            6 => self::media($settings, $input),
            7 => self::publishing($settings, $input),
            default => $settings,
        };
    }

    public static function guidance(array $settings): string
    {
        $parts = [];
        foreach (self::saved($settings) as $section => $state) {
            if (! is_array($state)) continue;
            foreach (self::guidanceFields((int) $section) as $key => $label) {
                if (! array_key_exists($key, $state)) continue;
                $value = $state[$key];
                if (is_bool($value)) $value = $value ? 'enabled' : 'disabled';
                elseif (is_array($value)) $value = implode(', ', array_filter(array_map(static fn ($item) => is_scalar($item) ? trim((string) $item) : '', $value)));
                if (is_scalar($value) && trim((string) $value) !== '') $parts[] = $label.': '.trim((string) $value);
            }
        }
        return mb_substr(implode("\n", $parts), 0, 8000);
    }

    private static function profile(array $settings, array $input): array
    {
        $settings['excluded_topics'] = implode(', ', self::stringList($input['profile.extraExclusions'] ?? []));
        $mission = trim((string) ($input['profile.mission'] ?? ''));
        if ($mission !== '') $settings['report_guidance'] = $mission;
        $settings['language'] = 'English';
        return $settings;
    }

    private static function topics(array $settings, array $input): array
    {
        $topics = []; $keywords = [];
        foreach (($input['_topics'] ?? []) as $topic) {
            if (! is_array($topic) || empty($topic['enabled'])) continue;
            $name = trim((string) ($topic['name'] ?? ''));
            if ($name !== '') $topics[] = $name;
            $keywords = [...$keywords, ...self::split((string) ($topic['aliases'] ?? ''))];
        }
        $settings['topics'] = array_values(array_unique($topics));
        $settings['keywords'] = implode(', ', array_values(array_unique($keywords)));
        $settings['preferred_tags'] = implode(', ', self::stringList($input['topics.tags'] ?? []));
        $settings['topic_cooldown'] = (int) ($input['topics.cooldownDays'] ?? $settings['topic_cooldown']);
        return $settings;
    }

    private static function research(array $settings, array $input): array
    {
        $settings['research_max_tool_calls'] = (string) (int) ($input['research.maxCalls'] ?? $settings['research_max_tool_calls']);
        $settings['history_days'] = (string) (int) ($input['research.originalityLookback'] ?? $settings['history_days']);
        $settings['similarity_threshold'] = (int) ($input['research.similarityThreshold'] ?? $settings['similarity_threshold']);
        $settings['lookback_days'] = (string) (int) ($input['evidence.newsDays'] ?? $settings['lookback_days']);
        $settings['evergreen_override'] = (bool) ($input['evidence.evergreen'] ?? $settings['evergreen_override']);
        $settings['preferred_domains'] = trim((string) ($input['source.preferredDomains'] ?? $settings['preferred_domains']));
        $settings['rss_urls'] = implode("\n", self::split((string) ($input['source.rssUrls'] ?? '')));
        $settings['rss_enabled'] = $settings['rss_urls'] !== '';
        $extra = array_filter([trim((string) ($input['research.discoveryPrompt'] ?? '')), trim((string) ($input['research.evidencePrompt'] ?? ''))]);
        if ($extra) $settings['report_guidance'] = trim($settings['report_guidance']."\n\n".implode("\n\n", $extra));
        return $settings;
    }

    private static function writing(array $settings, array $input): array
    {
        $headline = self::range($input['writing.headlineTarget'] ?? [8, 16], 2, 40);
        $summary = self::range($input['writing.summaryTarget'] ?? [25, 45], 10, 100);
        $settings['template_title'] = sprintf('Write a specific, evidence-based headline of %d–%d words. Avoid clickbait and generic report names.', $headline[0], $headline[1]);
        $settings['template_summary'] = sprintf('Explain what changed and why it matters in %d–%d words.', $summary[0], $summary[1]);
        $settings['template_tone'] = trim(implode('. ', array_filter([trim((string) ($input['writing.readability'] ?? '')), trim((string) ($input['writing.style'] ?? ''))])), '.').'.';
        $instructions = trim((string) ($input['writing.editorialInstructions'] ?? ''));
        if ($instructions !== '') $settings['quality_instructions'] = $instructions;
        $body = [CareerTrendSettings::BODY_GUIDANCE];
        foreach (['writing.structure','writing.headings','writing.emphasis','writing.tablePreference','writing.quotePreference','writing.chartPreference','writing.calloutPreference','writing.takeaway','writing.inlineCitations','writing.sourceList'] as $key) {
            $value = trim((string) ($input[$key] ?? ''));
            if ($value !== '') $body[] = $value;
        }
        $settings['template_body'] = mb_substr(implode("\n", $body), 0, 10000);
        return $settings;
    }

    private static function quality(array $settings, array $input): array
    {
        $settings['quality_enabled'] = true;
        $settings['quality_minimum'] = (string) (int) ($input['quality.reviewReadyScore'] ?? $settings['quality_minimum']);
        $notes = array_filter([trim((string) ($input['quality.factPrompt'] ?? '')), trim((string) ($input['quality.reviewPrompt'] ?? ''))]);
        if ($notes) $settings['quality_instructions'] = mb_substr(implode("\n\n", $notes), 0, 10000);
        return $settings;
    }

    private static function media(array $settings, array $input): array
    {
        $mode = (string) ($input['media.coverMode'] ?? 'AI-generated');
        $settings['cover_enabled'] = in_array($mode, ['AI-generated', 'AI-generated with manual replacement'], true);
        $guidance = array_filter([
            trim((string) ($input['media.prompt'] ?? '')),
            'Style: '.trim((string) ($input['media.style'] ?? '')),
            'Composition: '.trim((string) ($input['media.composition'] ?? '')),
            'Palette: '.trim((string) ($input['media.palette'] ?? '')),
            'Background: '.trim((string) ($input['media.background'] ?? '')),
            'Text overlay: '.trim((string) ($input['media.text'] ?? '')),
            'Data visuals: '.trim((string) ($input['media.dataVisual'] ?? '')),
        ], static fn (string $value): bool => ! str_ends_with($value, ': '));
        $settings['cover_prompt'] = mb_substr(implode("\n", $guidance), 0, 10000);
        return $settings;
    }

    private static function publishing(array $settings, array $input): array
    {
        $frequency = (string) ($input['publishing.frequency'] ?? 'Weekly');
        $settings['automation_enabled'] = (bool) ($input['publishing.enabled'] ?? false) && $frequency !== 'Manual only';
        $settings['frequency'] = in_array($frequency, ['Daily', 'Weekdays'], true) ? 'daily' : 'weekly';
        $days = array_values(array_unique(array_filter(array_map(static fn ($day) => self::DAY[(string) $day] ?? null, $input['publishing.days'] ?? []), static fn ($day) => $day !== null)));
        $times = array_values(array_unique(self::stringList($input['publishing.times'] ?? [])));
        sort($days, SORT_NUMERIC); sort($times, SORT_STRING);
        $settings['publish_days'] = $days ?: ['0'];
        $settings['publish_times'] = $times ?: ['09:00'];
        $settings['generation_mode'] = count($settings['publish_times']) > 1 ? 'multiple' : 'single';
        $settings['articles_per_day'] = (string) count($settings['publish_times']);
        $settings['publish_day'] = $settings['publish_days'][0];
        $settings['publish_time'] = $settings['publish_times'][0];
        $settings['timezone'] = (string) ($input['publishing.timezone'] ?? $settings['timezone']);
        $settings['lead_hours'] = (string) (int) ($input['publishing.leadHours'] ?? $settings['lead_hours']);
        $settings['publishing_mode'] = 'approval';
        $settings['custom_schedule'] = true;
        return $settings;
    }

    private static function validate(int $section, array $input): void
    {
        $errors = [];
        $requiredString = static function (string $key, int $min, int $max) use ($input, &$errors): void {
            $length = mb_strlen(trim((string) ($input[$key] ?? '')));
            if ($length < $min || $length > $max) $errors['configuration.'.$key] = "This field must contain between {$min} and {$max} characters.";
        };
        if ($section === 0) {
            $requiredString('profile.name', 2, 80); $requiredString('profile.mission', 1, 2000);
            if (($input['profile.policyAcknowledged'] ?? false) !== true) $errors['configuration.profile.policyAcknowledged'] = 'Acknowledge the fixed editorial policies before saving.';
        }
        if ($section === 1) {
            $topics = array_filter($input['_topics'] ?? [], static fn ($topic) => is_array($topic) && ! empty($topic['enabled']) && trim((string) ($topic['name'] ?? '')) !== '');
            if (! $topics) $errors['configuration._topics'] = 'Enable at least one topic.';
            $names = array_map(static fn ($topic) => mb_strtolower(trim((string) $topic['name'])), $topics);
            if (count($names) !== count(array_unique($names))) $errors['configuration._topics'] = 'Topic names must be unique.';
            $types = array_filter($input['_types'] ?? [], static fn ($type) => is_array($type) && ! empty($type['enabled']));
            if (! $types) $errors['configuration._types'] = 'Enable at least one article type.';
            foreach ($types as $type) if ((int) ($type['min'] ?? 0) < 100 || (int) ($type['max'] ?? 0) > 1500 || (int) $type['min'] > (int) $type['max']) { $errors['configuration._types'] = 'Each enabled article type needs a valid 100–1,500 word range with minimum not greater than maximum.'; break; }
        }
        if ($section === 2) {
            self::integerError($errors, $input, 'research.maxCalls', 1, 10);
            self::integerError($errors, $input, 'research.originalityLookback', 7, 365);
            self::integerError($errors, $input, 'research.similarityThreshold', 50, 100);
            self::integerError($errors, $input, 'evidence.newsDays', 1, 365);
            $weights = array_map('intval', is_array($input['research.candidateWeights'] ?? null) ? $input['research.candidateWeights'] : []);
            if (array_sum($weights) !== 100) $errors['configuration.research.candidateWeights'] = 'Candidate ranking weights must total 100.';
            $urls = self::split((string) ($input['source.rssUrls'] ?? ''));
            if (count($urls) > 8) $errors['configuration.source.rssUrls'] = 'Enter no more than eight RSS or Atom feed URLs.';
            foreach ($urls as $url) if (! filter_var($url, FILTER_VALIDATE_URL) || ! str_starts_with(mb_strtolower($url), 'https://')) {
                $errors['configuration.source.rssUrls'] = 'Each feed must be a valid public HTTPS URL.'; break;
            }
            $domainInput = trim((string) ($input['source.preferredDomains'] ?? ''));
            $rawDomains = preg_split('/[,\s]+/', $domainInput, -1, PREG_SPLIT_NO_EMPTY) ?: [];
            if (count(array_unique(array_map('strtolower', $rawDomains))) !== count(CareerTrendResearch::domains($domainInput))) {
                $errors['configuration.source.preferredDomains'] = 'Enter publisher domains only, without paths or URLs (for example, pmi.org).';
            }
        }
        if ($section === 4) foreach ([['writing.headlineTarget', 2, 40], ['writing.summaryTarget', 10, 100]] as [$key, $min, $max]) {
            try { self::range($input[$key] ?? [], $min, $max); }
            catch (\InvalidArgumentException) { $errors['configuration.'.$key] = 'Enter a valid minimum and maximum range.'; }
        }
        if ($section === 5) self::integerError($errors, $input, 'quality.reviewReadyScore', 50, 100);
        if ($section === 7) {
            $days = self::stringList($input['publishing.days'] ?? []); $times = self::stringList($input['publishing.times'] ?? []);
            if (($input['publishing.frequency'] ?? '') !== 'Manual only' && ! $days) $errors['configuration.publishing.days'] = 'Select at least one publication day.';
            if (($input['publishing.frequency'] ?? '') !== 'Manual only' && (! $times || count($times) > 3)) $errors['configuration.publishing.times'] = 'Enter one to three distinct publication times.';
            foreach ($times as $time) if (! preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D', $time)) $errors['configuration.publishing.times'] = 'Use a valid 24-hour time.';
            $volume = filter_var($input['publishing.volume'] ?? null, FILTER_VALIDATE_INT);
            if ($volume === false || $volume < 1 || $volume > 3) $errors['configuration.publishing.volume'] = 'Choose one to three draft slots per day.';
            elseif (($input['publishing.frequency'] ?? '') !== 'Manual only' && count($times) !== $volume) $errors['configuration.publishing.times'] = 'The number of publication times must match the selected draft slots per day.';
            self::integerError($errors, $input, 'publishing.leadHours', 0, 72);
        }
        if ($errors) throw ValidationException::withMessages($errors);
    }

    private static function assertSafe(mixed $value, int $depth = 0): void
    {
        if ($depth > 8) throw ValidationException::withMessages(['configuration' => 'The configuration nesting is too deep.']);
        if (is_string($value) && strlen($value) > self::MAX_STRING_BYTES) throw ValidationException::withMessages(['configuration' => 'One of the configuration fields is too long.']);
        if (! is_array($value)) return;
        if (count($value) > 250) throw ValidationException::withMessages(['configuration' => 'This configuration contains too many items.']);
        foreach ($value as $key => $item) {
            if (is_string($key) && ! preg_match('/^[_a-z][a-z0-9_.-]{0,100}$/iD', $key)) throw ValidationException::withMessages(['configuration' => 'The configuration contains an unsupported field.']);
            self::assertSafe($item, $depth + 1);
        }
    }

    private static function integerError(array &$errors, array $input, string $key, int $min, int $max): void
    {
        $value = filter_var($input[$key] ?? null, FILTER_VALIDATE_INT);
        if ($value === false || $value < $min || $value > $max) $errors['configuration.'.$key] = "Enter a whole number from {$min} to {$max}.";
    }

    private static function range(mixed $value, int $min, int $max): array
    {
        if (! is_array($value) || count($value) !== 2) throw new \InvalidArgumentException();
        $from = filter_var($value[0], FILTER_VALIDATE_INT); $to = filter_var($value[1], FILTER_VALIDATE_INT);
        if ($from === false || $to === false || $from < $min || $to > $max || $from > $to) throw new \InvalidArgumentException();
        return [(int) $from, (int) $to];
    }

    private static function stringList(mixed $value): array
    {
        if (! is_array($value)) return [];
        return array_values(array_unique(array_filter(array_map(static fn ($item) => is_scalar($item) ? trim((string) $item) : '', $value))));
    }

    private static function split(string $value): array
    {
        return array_values(array_filter(array_map('trim', preg_split('/[,\r\n]+/', $value) ?: [])));
    }

    private static function guidanceFields(int $section): array
    {
        return match ($section) {
            0 => ['profile.mission' => 'Editorial mission', 'profile.audiences' => 'Audience', 'profile.geo' => 'Geographic coverage', 'profile.tone' => 'Editorial tone', 'profile.sensitive' => 'Sensitive content', 'profile.jobCoverage' => 'Employment coverage'],
            1 => ['topics.audienceFocus' => 'Topic audience focus', 'topics.tags' => 'Preferred tags', 'topics.rotation' => 'Topic rotation', 'types.lengthDeviation' => 'Length exception', 'types.selection' => 'Article type selection'],
            2 => ['research.discoveryMode' => 'Discovery mode', 'research.sourceClasses' => 'Eligible sources', 'research.depth' => 'Research depth', 'research.verification' => 'Verification approach', 'research.failureAction' => 'Insufficient research action', 'evidence.opinion' => 'Opinion rule', 'evidence.background' => 'Background evidence', 'evidence.broadClaims' => 'Broad claims', 'evidence.conflicts' => 'Conflicting evidence'],
            4 => ['writing.readability' => 'Readability', 'writing.headings' => 'Headings', 'writing.blocks' => 'Rich content', 'writing.structure' => 'Structure', 'writing.style' => 'Writing style', 'writing.chartTypes' => 'Chart types'],
            5 => ['quality.workflow' => 'Approval workflow', 'quality.sensitiveHold' => 'Sensitive review', 'quality.reviewChecklist' => 'Review checklist', 'quality.disclosurePolicy' => 'Disclosure policy'],
            6 => ['media.coverMode' => 'Cover mode', 'media.style' => 'Image style', 'media.coverFailure' => 'Cover failure action', 'media.coverTiming' => 'Cover timing', 'media.captionAlt' => 'Caption and alt text', 'media.disclosure' => 'Media disclosure'],
            7 => ['access.default' => 'Default access', 'feed.ranking' => 'Feed ranking', 'feed.filters' => 'Feed filters', 'feed.readingTime' => 'Reading time', 'readers.comments' => 'Comments', 'notifications.channels' => 'Notification channels'],
            default => [],
        };
    }
}
