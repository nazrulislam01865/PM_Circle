<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\AiHttp;
use Throwable;

/** One metered sample image for unsaved settings. Returned to the screen and never stored. */
final class ImageRulesPreview
{
    public function __construct(private readonly AiDirectUsage $meter, private readonly AiRuntimeSettings $runtime, private readonly EditorialImageConnection $connection) {}

    /** @return array{image: string, usage: array<string, mixed>} The image as a data URL. */
    public function generate(string $prompt, string $feature): array
    {
        if (! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) {
            throw new AiFailure('FEATURE_DISABLED', 503);
        }
        @set_time_limit(120);
        $slot = EditorialImageConnection::SLOT;
        $this->runtime->clearCredentialSelection($slot);
        $request = null;
        $sent = $settled = false;
        try {
            if (! $this->connection->ready()) {
                throw new AiFailure('IMAGE_PROVIDER_NOT_CONFIGURED', 503);
            }
            ['model' => $model, 'size' => $size] = $this->connection->configuration();
            $key = $this->runtime->credential($slot);
            $account = $this->runtime->credentialAccounting($slot);
            $price = EditorialImageConnection::price($model);
            $hold = (float) config('pm-ai.daily_cover_budget_hold_usd');
            if (! $key || ! $account || ! $price || $hold <= 0) {
                throw new AiFailure('IMAGE_PROVIDER_NOT_CONFIGURED', 503);
            }
            [$endpoint, $payload] = EditorialImageConnection::request($model, $prompt."\nRequired canvas: ".$size.' pixels.', $size);
            $request = $this->meter->begin($feature, $model, $price, $hold, $account, subjectType: 'image_rules_preview');
            $sent = true;
            $response = AiHttp::client(feature: $feature, operation: 'image', requestId: $request)->withToken($key)->acceptJson()->withoutRedirecting()->connectTimeout(5)->timeout(90)
                ->post(config('pm-ai.endpoint').$endpoint, $payload);
            if (! $response->successful()) {
                if (! in_array($response->status(), [400, 401, 402, 403, 404, 422, 429], true)) {
                    throw new AiFailure('IMAGE_PROVIDER_STATUS_UNKNOWN', 503);
                }
                $code = EditorialImageConnection::rejection($response, $model, $endpoint);
                $this->meter->reject($request, $code);
                $settled = true;
                throw new AiFailure($code, 503);
            }
            [$bytes, $input, $output, $cached, $tool] = EditorialImageConnection::result($model, $response->json());
            $valid = EditorialImageConnection::validImage($bytes, $size);
            $this->meter->settle($request, $input, $output, $cached, $valid ? null : 'INVALID_COVER_IMAGE', $tool);
            $settled = true;
            if (! $valid) {
                throw new AiFailure('INVALID_COVER_IMAGE', 503);
            }

            return ['image' => 'data:image/webp;base64,'.base64_encode($bytes), 'usage' => GenerationUsage::forRequests([$request])[$request]];
        } catch (Throwable $failure) {
            if ($request && ! $settled) {
                $sent ? $this->meter->unknown($request) : $this->meter->reject($request, 'IMAGE_PROCESSING_FAILED');
            }
            if ($failure instanceof AiFailure) {
                throw $failure;
            }
            report($failure);
            throw new AiFailure('IMAGE_PROCESSING_FAILED', 503);
        } finally {
            $this->runtime->clearCredentialSelection($slot);
        }
    }
}
