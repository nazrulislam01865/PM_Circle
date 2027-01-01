<?php

namespace App\Domain\Newsletter\Services;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\ImageRules;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

/** The single, versioned newsletter configuration and the automation switch. */
final class NewsletterSettings
{
    public const MODES = ['auto', 'manual'];

    public const FRESHNESS = [24, 72, 168];

    public const FALLBACKS = ['evergreen', 'skip', 'notify'];

    /** 'varied' rotates the concrete styles per issue so successive covers do not all look alike. */
    public const HERO_STYLES = ['varied', 'monochrome', 'minimal', 'abstract'];

    /** The concrete visual styles a cover can actually be rendered in. */
    public const CONCRETE_HERO_STYLES = ['monochrome', 'minimal', 'abstract'];

    /**
     * Resolve a configured hero style to a concrete one. 'varied' rotates by a stable per-issue
     * seed so the same issue keeps its style across retries while different issues differ.
     */
    public static function heroStyleFor(string $style, ?int $seed = null): string
    {
        if (in_array($style, self::CONCRETE_HERO_STYLES, true)) {
            return $style;
        }

        return self::CONCRETE_HERO_STYLES[($seed ?? 0) % count(self::CONCRETE_HERO_STYLES)];
    }

    public const WORD_RANGES = ['350-500', '600-850', '900-1200'];

    /** The default “always” option requires a useful article-specific body visual. */
    public const VISUALS = ['always', 'when_data', 'off'];

    /** Most entries each toggle list can hold. Matches LIST_LIMIT in controls.tsx. */
    public const LIST_LIMIT = 100;

    public static function defaults(): array
    {
        $list = static fn (array $items): array => array_map(static fn ($name, $active) => ['name' => $name, 'active' => $active], array_keys($items), $items);

        return [
            'mode' => 'auto', 'schedule_type' => 'weekly', 'weekdays' => [2, 4, 7], 'dates' => [],
            'times' => ['08:30', '17:00'], 'timezone' => 'Asia/Dhaka', 'max_posts_per_day' => 2, 'share_memory' => true,
            'topics' => $list(['Project Management' => true, 'AI in Enterprise' => true, 'ERP & Digital Transformation' => true, 'Agile & Scrum' => true, 'PMO Leadership' => true, 'Bangladesh Tech & Careers' => true]),
            'audiences' => $list(['Project Managers' => true, 'IT & ERP Leaders' => true, 'Agile Coaches' => true, 'Tech Founders' => false]),
            'regions' => $list(['Global' => true, 'Bangladesh & South Asia' => true, 'North America' => false, 'Europe' => false]),
            'rotation' => true, 'freshness_hours' => 168, 'domain_cap' => 2,
            'cooldown_days' => 30, 'similarity' => 73, 'breaking' => false,
            'exclusions' => $list(['Pornography / Adult' => true, 'Religious / Sectarian' => true, 'Gambling & Betting' => true, 'Hate Speech' => true, 'Unverified Rumors' => false]),
            'fallback' => 'evergreen', 'confidence' => 75,
            'word_range' => '600-850', 'headline_max' => 85, 'auto_seo' => true, 'verified_urls' => true, 'ai_layout' => true,
            'tags' => true, 'references' => true, 'visuals' => 'always',
            // Most pictures AI may add inside one article, each drawn to match the cover.
            'pictures' => 1,
            'hero' => true, 'hero_style' => 'varied', 'cover_fallback' => true,
            'image_rules' => null, 'image_instructions' => '',
            'max_retries' => 2, 'monthly_cap' => 15,
            // Set by the final Save in Backend Setup; only decides whether its steps are ticked.
            'setup_complete' => false,
        ];
    }

    public static function rules(): array
    {
        $names = static fn (string $key): array => [
            $key => ['present', 'array', 'max:'.self::LIST_LIMIT],
            $key.'.*' => ['array:name,active'],
            $key.'.*.name' => ['required', 'string', 'max:60', 'distinct:ignore_case'],
            $key.'.*.active' => ['required', 'boolean'],
        ];

        return [
            'mode' => ['required', Rule::in(self::MODES)],
            'schedule_type' => ['required', Rule::in(['weekly', 'dates'])],
            'weekdays' => ['present', 'array', 'max:7'], 'weekdays.*' => ['integer', 'between:1,7', 'distinct'],
            'dates' => ['present', 'array', 'max:60'], 'dates.*' => ['date_format:Y-m-d', 'distinct'],
            'times' => ['required', 'array', 'min:1', 'max:6'], 'times.*' => ['date_format:H:i', 'distinct'],
            'timezone' => ['required', 'timezone:all'],
            'max_posts_per_day' => ['required', 'integer', 'between:1,6'], 'share_memory' => ['required', 'boolean'],
            ...$names('topics'), ...$names('audiences'), ...$names('regions'), ...$names('exclusions'),
            'rotation' => ['required', 'boolean'], 'freshness_hours' => ['required', 'integer', Rule::in(self::FRESHNESS)],
            'domain_cap' => ['required', 'integer', 'between:1,5'],
            'cooldown_days' => ['required', 'integer', 'between:7,60'], 'similarity' => ['required', 'integer', 'between:60,90'],
            'breaking' => ['required', 'boolean'], 'fallback' => ['required', Rule::in(self::FALLBACKS)],
            'confidence' => ['required', 'integer', 'between:50,100'],
            'word_range' => ['required', Rule::in(self::WORD_RANGES)], 'headline_max' => ['required', 'integer', 'between:40,120'],
            'auto_seo' => ['required', 'boolean'], 'verified_urls' => ['required', 'boolean'], 'ai_layout' => ['required', 'boolean'],
            'tags' => ['required', 'boolean'], 'references' => ['required', 'boolean'], 'visuals' => ['required', Rule::in(self::VISUALS)], 'pictures' => ['sometimes', 'integer', 'between:0,'.NewsletterPictures::MAX],
            'hero' => ['required', 'boolean'], 'hero_style' => ['required', Rule::in(self::HERO_STYLES)], 'cover_fallback' => ['required', 'boolean'],
            ...ImageRules::validation('image_rules', 'nullable'), 'image_instructions' => ['nullable', 'string', 'max:4000'],
            'max_retries' => ['required', 'integer', 'between:0,3'], 'monthly_cap' => ['required', 'numeric', 'between:1,500'],
            'setup_complete' => ['required', 'boolean'],
        ];
    }

    /** Cross-field rules that apply to every save and again before automation can start. */
    public static function problems(array $settings): array
    {
        $errors = [];
        foreach (['topics' => 'topic', 'audiences' => 'audience', 'regions' => 'region'] as $key => $label) {
            if (! self::active($settings, $key)) {
                $errors[$key] = "Keep at least one $label selected.";
            }
        }

        return $errors;
    }

    public static function installed(): bool
    {
        return Schema::hasTable('newsletter_settings');
    }

    public function record(): object
    {
        DB::table('newsletter_settings')->insertOrIgnore(['id' => 1, 'settings' => json_encode(self::defaults(), JSON_THROW_ON_ERROR), 'version' => 1, 'automation_active' => false, 'created_at' => now(), 'updated_at' => now()]);

        return DB::table('newsletter_settings')->where('id', 1)->first();
    }

    public function get(?object $record = null): array
    {
        $saved = json_decode(($record ?? $this->record())->settings, true, 512, JSON_THROW_ON_ERROR);

        return array_replace(self::defaults(), array_intersect_key($saved, self::defaults()));
    }

    /** Names of the switched-on entries of one toggle list. */
    public static function active(array $settings, string $key): array
    {
        return array_values(array_column(array_filter($settings[$key], static fn (array $item): bool => $item['active']), 'name'));
    }

    /** Returns null when another administrator saved a newer version first. */
    public function save(array $settings, int $expected, int $actor): ?int
    {
        return DB::transaction(function () use ($settings, $expected, $actor): ?int {
            $this->record();
            $row = DB::table('newsletter_settings')->where('id', 1)->lockForUpdate()->first();
            if ((int) $row->version !== $expected) {
                return null;
            }
            $before = $this->get($row);
            $settings = array_replace(self::defaults(), $settings);
            if ($before == $settings) {
                return $expected;
            }
            // Changing the mode to Manual is also an explicit decision to stop scheduled publishing.
            $stops = $row->automation_active && $settings['mode'] !== 'auto';
            DB::table('newsletter_settings')->where('id', 1)->update([
                'settings' => json_encode($settings, JSON_THROW_ON_ERROR), 'version' => $expected + 1, 'updated_by' => $actor, 'updated_at' => now(),
                ...($stops ? ['automation_active' => false, 'paused_reason' => 'MANUAL_MODE', 'automation_changed_at' => now()] : []),
            ]);
            app(AiAdminAccess::class)->audit($actor, 'newsletter.settings.update', 'newsletter_settings', 1, $before, $settings, 'Newsletter settings updated');

            return $expected + 1;
        }, 3);
    }

    public function setAutomation(bool $active, ?int $actor, ?string $reason = null): void
    {
        DB::transaction(function () use ($active, $actor, $reason): void {
            $this->record();
            $row = DB::table('newsletter_settings')->where('id', 1)->lockForUpdate()->first();
            if ((bool) $row->automation_active === $active) {
                return;
            }
            DB::table('newsletter_settings')->where('id', 1)->update(['automation_active' => $active, 'automation_changed_at' => now(), 'paused_reason' => $active ? null : $reason, 'updated_at' => now()]);
            app(AiAdminAccess::class)->audit($actor, $active ? 'newsletter.automation.start' : 'newsletter.automation.pause', 'newsletter_settings', 1,
                ['active' => ! $active], ['active' => $active], $active ? 'Scheduled newsletter publishing started' : 'Scheduled newsletter publishing paused: '.($reason ?? 'ADMIN'));
        }, 3);
    }
}
