<?php

namespace App\Domain\Newsletter\Services;

use App\Domain\AI\Services\AiFeatureRouting;
use Illuminate\Support\Facades\DB;

/** Figures for the summary card: measured from real runs, or derived from the saved setup until a run exists. */
final class NewsletterEstimate
{
    /** Average size of one screened headline, one remembered title and one scan answer. */
    private const HEADLINE = 80;

    private const TITLE = 14;

    private const SCAN_ANSWER = 260;

    public function __construct(private readonly NewsletterSettings $store, private readonly NewsletterDedupe $dedupe) {}

    public function get(): array
    {
        $settings = $this->store->get();
        $runs = DB::table('newsletter_runs')->whereIn('kind', ['auto', 'manual'])->whereIn('status', ['completed', 'failed'])->orderByDesc('id')->limit(100)->get(['status', 'scan_tokens', 'write_tokens']);
        $failed = $runs->where('status', 'failed')->count();
        $planned = $this->planned($settings);
        $figures = [];
        $measured = true;
        foreach ([NewsletterAi::SCAN => ['scan', 'scan_tokens'], NewsletterAi::WRITE => ['write', 'write_tokens']] as $code => [$stage, $column]) {
            $feature = $planned[$stage]['feature'];
            // A failed run stops part way, so only finished runs show what an article really takes.
            $used = $runs->where('status', 'completed')->where($column, '>', 0);
            $real = $used->isEmpty() ? null : DB::table('ai_requests')->where('feature_code', $code)->where('subject_type', 'newsletter_run')->where('status', 'completed')
                ->selectRaw('SUM(input_tokens) as input, SUM(output_tokens) as output')->first();
            $total = $real ? (float) $real->input + (float) $real->output : 0;
            // Input and output have different prices, so the split matters as much as the total.
            $share = $total > 0 ? $real->input / $total : $planned[$stage]['input'] / ($planned[$stage]['input'] + $planned[$stage]['output']);
            $figures[$stage] = $used->isEmpty() ? $planned[$stage]['input'] + $planned[$stage]['output'] : (int) round($used->avg($column));
            $figures[$stage.'Rate'] = $this->rate($feature?->model, $share);
            $figures[$stage.'Measured'] = $used->isNotEmpty();
            $measured = $measured && $used->isNotEmpty();
        }

        return [
            ...$figures,
            'measured' => $measured,
            'imageCost' => (($average = DB::table('ai_requests')->where('subject_type', 'newsletter_image')->where('status', 'completed')->avg('cost_usd')) === null) ? null : (float) $average,
            'spent' => (float) (DB::table('ai_budget_usage')->where('scope', 'newsletter-month')->where('utc_day', now('UTC')->startOfMonth()->toDateString())->value('spent_usd') ?? 0),
            'monthTokens' => (int) DB::table('ai_requests')->whereIn('subject_type', ['newsletter_run', 'newsletter_image', 'newsletter_picture', 'newsletter_test'])
                ->where('created_at', '>=', now('UTC')->startOfMonth())->sum(DB::raw('COALESCE(input_tokens, 0) + COALESCE(output_tokens, 0)')),
            'lastTokens' => ($last = $runs->where('status', 'completed')->firstWhere('write_tokens', '>', 0)) ? $last->scan_tokens + $last->write_tokens : null,
            // Manual drafting has no schedule, so its monthly volume is what people really started.
            'manualRuns' => DB::table('newsletter_runs')->where('kind', 'manual')->where('created_at', '>=', now()->subDays(30))->count(),
            'runs' => $runs->count(), 'failed' => $failed,
            'uptime' => $runs->isEmpty() ? null : (int) floor(100 * ($runs->count() - $failed) / $runs->count()),
        ];
    }

    /** Expected tokens from the published prompts, the topic memory and the chosen word range. */
    private function planned(array $settings): array
    {
        $features = DB::table('ai_features as f')->leftJoin('ai_prompt_versions as p', fn ($join) => $join->on('p.feature_code', '=', 'f.code')->on('p.version', '=', 'f.prompt_version'))
            ->whereIn('f.code', [NewsletterAi::SCAN, NewsletterAi::WRITE])->get(['f.code', 'f.model', 'p.template'])->keyBy('code');
        $prompt = static fn (string $code): int => (int) ceil(mb_strlen((string) $features->get($code)?->template) / 4);
        $titles = min(25, $this->dedupe->memory($settings, $settings['mode'])->count()) * self::TITLE;
        $lists = 0;
        foreach (['topics', 'audiences', 'regions', 'exclusions'] as $key) {
            $lists += (int) ceil(mb_strlen(implode(', ', NewsletterSettings::active($settings, $key))) / 4);
        }
        // English text runs at about 1.35 tokens a word. The rest is takeaways, SEO fields and the page layout.
        $article = (int) round(array_sum(array_map('intval', explode('-', $settings['word_range']))) / 2 * 1.35) + 350;
        $brief = $lists + $titles + 250;

        return [
            'scan' => ['feature' => $features->get(NewsletterAi::SCAN), 'input' => $prompt(NewsletterAi::SCAN) + $lists + $titles + 12 * self::HEADLINE, 'output' => self::SCAN_ANSWER],
            // The safety checks before and after writing read the brief and the finished article once more.
            'write' => ['feature' => $features->get(NewsletterAi::WRITE), 'input' => $prompt(NewsletterAi::WRITE) + 2 * $brief + $article, 'output' => $article],
        ];
    }

    /** Blended USD per token, or null until an administrator publishes the model price. */
    private function rate(?string $model, float $input): ?float
    {
        $price = $model ? AiFeatureRouting::price($model) : null;

        return $price ? ($input * (float) $price['input'] + (1 - $input) * (float) $price['output']) / 1000000 : null;
    }
}
