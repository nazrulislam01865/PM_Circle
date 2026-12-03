<?php

namespace App\Domain\AI\Services;

/** One dedicated OpenAI image connection shared by both editorial features. */
final class EditorialImageConnection
{
    public const SLOT = 'editorial_image_api_key';

    public function __construct(private readonly AiRuntimeSettings $runtime) {}

    public function status(): string
    {
        if (! $this->runtime->credential(self::SLOT)) return 'Not configured';
        $price = AiFeatureRouting::price((string) config('pm-ai.daily_cover_model'));
        if (! $price || (float) $price['input'] <= 0 || (float) $price['output'] <= 0 || (float) config('pm-ai.daily_cover_budget_hold_usd') <= 0) return 'Pricing required';
        if (! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) return 'AI disabled';
        return 'Configured';
    }

    public function ready(): bool
    {
        return $this->status() === 'Configured';
    }
}
