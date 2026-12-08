<?php

namespace App\Domain\AI\Services;

use Illuminate\Support\Facades\DB;

/** One central image connection shared by both editorial features. */
final class EditorialImageConnection
{
    public const SLOT = 'editorial_image_api_key';

    public function __construct(private readonly AiRuntimeSettings $runtime) {}

    public function model(): string
    {
        return (string) (DB::table('ai_workspace_slots')->where('slot', self::SLOT)->value('model') ?? config('pm-ai.daily_cover_model'));
    }

    /** Image endpoint protocol compatibility; the model catalogue itself is database-managed. */
    public static function supportsIdentifier(string $model): bool
    {
        return preg_match('/^(?:gpt-image-[A-Za-z0-9.-]+|chatgpt-image-latest)$/D', $model) === 1;
    }

    public static function models(): array
    {
        $fallback = config('pm-ai.daily_cover_model');
        $rows = DB::table('ai_workspace_models')->where(fn ($q) => $q->where('capability', 'Image generation')->orWhere('code', $fallback))
            ->orderBy('code')->get(['code', 'enabled', 'availability', 'capability']);
        $registered = $rows->filter(fn ($row) => $row->enabled && $row->availability === 'Active' && $row->capability === 'Image generation')->pluck('code')->all();
        // Preserve legacy environment-only connections, but never override a disabled registry entry.
        if (is_string($fallback) && ! $rows->contains('code', $fallback)) $registered[] = $fallback;
        return array_values(array_unique(array_filter($registered, fn ($model) => is_string($model) && self::supportsIdentifier($model))));
    }

    public static function priced(string $model): bool
    {
        if (! in_array($model, self::models(), true)) return false;
        $price = AiFeatureRouting::price($model);
        return $price && (float) $price['input'] > 0 && (float) $price['output'] > 0;
    }

    public static function options(): array
    {
        $models = self::models();
        $prices = DB::table('ai_model_prices')->whereIn('model', $models)->where('effective_from', '<=', now())->orderByDesc('effective_from')->get()->unique('model')->keyBy('model');
        return array_map(function ($model) use ($prices) {
            $price = $prices->get($model);
            $ready = $price && (float) $price->input_usd_per_m > 0 && (float) $price->output_usd_per_m > 0;
            return ['value'=>$model,'label'=>$model.($ready?'':' · Price required'),'disabled'=>!$ready];
        }, $models);
    }

    public static function parameters(): array
    {
        return ['size'=>'1536x1024','quality'=>'medium','n'=>1,'output_format'=>'webp','output_compression'=>80];
    }

    public static function validImage(string|false $bytes): bool
    {
        $dimensions = $bytes ? @getimagesizefromstring($bytes) : false;
        return $dimensions && $dimensions[0] === 1536 && $dimensions[1] === 1024 && ($dimensions['mime'] ?? '') === 'image/webp' && strlen($bytes) <= 8000000;
    }

    public function status(): string
    {
        if (! $this->runtime->credential(self::SLOT)) return 'Not configured';
        if (! self::priced($this->model()) || (float) config('pm-ai.daily_cover_budget_hold_usd') <= 0) return 'Pricing required';
        if (! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) return 'AI disabled';
        return 'Configured';
    }

    public function ready(): bool
    {
        return $this->status() === 'Configured';
    }
}
