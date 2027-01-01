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

    /** Read model and dimensions together so a settings save cannot mix two configurations. */
    public function configuration(): array
    {
        $row = DB::table('ai_workspace_slots')->where('slot', self::SLOT)->first(['model', 'image_size']);

        return [
            'model' => (string) ($row?->model ?? config('pm-ai.daily_cover_model')),
            'size' => (string) ($row?->image_size ?? self::SIZES[0]),
        ];
    }

    public const SIZES = ['1536x1024', '1024x1024', '1024x1536'];

    public function size(): string
    {
        return (string) (DB::table('ai_workspace_slots')->where('slot', self::SLOT)->value('image_size') ?? self::SIZES[0]);
    }

    public static function directIdentifier(string $model): bool
    {
        return preg_match('/^(?:gpt-image-[A-Za-z0-9.-]+|chatgpt-image-latest)$/D', $model) === 1;
    }

    /** Documented mainline models that can invoke the OpenAI image_generation tool. */
    public static function supportsIdentifier(string $model): bool
    {
        return self::directIdentifier($model) || in_array($model, [
            'gpt-5.2', 'gpt-5.2-pro', 'gpt-5.4', 'gpt-5.4-mini', 'gpt-5.4-pro', 'gpt-5.5', 'gpt-5.5-pro',
            'gpt-5.6-cyber', 'gpt-5.6-luna', 'gpt-5.6-sol', 'gpt-5.6-terra', 'gpt-6-astra', 'gpt-6-cyber',
            'gpt-6-luna', 'gpt-6-sol', 'gpt-6.1-sol', 'gpt-6.1-terra', 'gpt-6.2-astra', 'gpt-6.2-sol',
        ], true);
    }

    /** Older image models only accept the three standard sizes. Other routes must pass the live probe. */
    public static function allowsCustomSize(string $model): bool
    {
        return self::supportsIdentifier($model)
            && ! preg_match('/^gpt-image-1(?:\.5|-mini)?(?:-|$)/D', $model);
    }

    /** Validate explicit dimensions before any paid provider call. */
    public static function sizeError(string $size, ?string $model = null): ?string
    {
        if (in_array($size, self::SIZES, true)) return null;
        if (! preg_match('/^([1-9][0-9]{0,3})x([1-9][0-9]{0,3})$/D', $size, $matches)) {
            return 'Enter positive whole-number width and height in pixels.';
        }
        $width = (int) $matches[1];
        $height = (int) $matches[2];
        if ($width > 3840 || $height > 3840 || $width % 16 || $height % 16
            || max($width, $height) > 3 * min($width, $height)
            || $width * $height < 655360 || $width * $height > 8294400) {
            return 'Use multiples of 16, edges up to 3840 px, aspect ratio 1:3 to 3:1, and 655360 to 8294400 total pixels.';
        }
        if ($model !== null && ! self::allowsCustomSize($model)) {
            return 'This model supports only 1536x1024, 1024x1024 or 1024x1536.';
        }
        return null;
    }

    /** The exact pixel dimensions are the source of truth; a preset is a ratio, not a resolution. */
    public static function ratio(string $size): ?string
    {
        return \App\Support\Admin\EditorialImageRatio::normalize(str_replace('x', ':', $size));
    }

    public static function ratioMatches(string $size, string $ratio): bool
    {
        if ($ratio === 'custom') return self::ratio($size) !== null;
        $expected = \App\Support\Admin\EditorialImageRatio::normalize($ratio);

        return $expected !== null && self::ratio($size) === $expected;
    }

    /**
     * The 16:9 size to ask for: the shared size when it is already 16:9, otherwise 1536x864 on a model
     * that takes custom sizes. The shared setting is never changed. Null when the model cannot do 16:9.
     */
    public static function widescreen(string $model, string $shared): ?string
    {
        if (self::ratioMatches($shared, '16:9')) return $shared;

        return self::sizeError('1536x864', $model) === null ? '1536x864' : null;
    }

    /** @param list<string> $images image files to edit, or to take the look from; the first one is edited when $edit is set */
    public static function request(string $model, string $prompt, string $size = self::SIZES[0], array $images = [], bool $edit = false): array
    {
        if ($error = self::sizeError($size, $model)) throw new \InvalidArgumentException($error);
        $attached = array_map(function (string $bytes): string {
            $type = @getimagesizefromstring($bytes)['mime'] ?? null;
            if (! in_array($type, ['image/webp', 'image/png', 'image/jpeg'], true)) throw new \InvalidArgumentException('Unsupported reference image.');

            return "data:{$type};base64,".base64_encode($bytes);
        }, $images);
        if (self::directIdentifier($model)) {
            if ($attached !== []) {
                return ['/images/edits', ['model'=>$model, 'prompt'=>$prompt, 'images'=>array_map(fn (string $url): array => ['image_url'=>$url], $attached), ...self::parameters($size)]];
            }
            return ['/images/generations', ['model'=>$model, 'prompt'=>$prompt, ...self::parameters($size)]];
        }
        if (! self::supportsIdentifier($model)) throw new \InvalidArgumentException('Unsupported image generation model.');
        $parameters = self::parameters($size);
        unset($parameters['n']);
        if ($attached !== []) {
            return ['/responses', ['model'=>$model, 'store'=>false, 'parallel_tool_calls'=>false, 'max_tool_calls'=>1, 'max_output_tokens'=>4096,
                'input'=>[['role'=>'user', 'content'=>[['type'=>'input_text', 'text'=>$prompt],
                    ...array_map(fn (string $url): array => ['type'=>'input_image', 'image_url'=>$url, 'detail'=>'high'], $attached)]]],
                'tools'=>[['type'=>'image_generation', 'action'=>$edit ? 'edit' : 'auto', ...$parameters]],
                'tool_choice'=>['type'=>'image_generation']]];
        }
        return ['/responses', ['model'=>$model, 'input'=>$prompt, 'store'=>false, 'parallel_tool_calls'=>false,
            'max_tool_calls'=>1, 'max_output_tokens'=>4096,
            'tools'=>[['type'=>'image_generation', 'action'=>'generate', ...$parameters]],
            'tool_choice'=>['type'=>'image_generation']]];
    }

    public static function rejection(\Illuminate\Http\Client\Response $response, string $model, string $endpoint): string
    {
        $error = $response->json('error.code') ?? $response->json('error.type');
        $code = \App\Domain\AI\Support\ProviderHttpFailure::code($response->status(), is_string($error) ? $error : null);
        $id = $response->header('x-request-id');
        \Illuminate\Support\Facades\Log::warning('Editorial image provider rejected request', [
            'model'=>$model, 'endpoint'=>$endpoint, 'http_status'=>$response->status(), 'code'=>$code,
            'provider_request_id'=>is_string($id) && preg_match('/^[A-Za-z0-9_-]{1,128}$/D', $id) ? $id : null,
        ]);
        return $code;
    }

    /** One shared decoder for the credential test and the actual queued generation. */
    public static function result(string $model, array $data): array
    {
        $toolUsage = null;
        $encoded = data_get($data, 'data.0.b64_json');
        $cached = 0;
        if (! self::directIdentifier($model)) {
            $calls = array_values(array_filter($data['output'] ?? [], fn ($item) => ($item['type'] ?? null) === 'image_generation_call'));
            $encoded = count($calls) === 1 && ($data['status'] ?? null) === 'completed' && ($calls[0]['status'] ?? null) === 'completed' ? ($calls[0]['result'] ?? null) : null;
            $cached = data_get($data, 'usage.input_tokens_details.cached_tokens', 0);
            $toolUsage = data_get($data, 'tool_usage.image_gen', []);
        }
        $bytes = is_string($encoded) && strlen($encoded) <= 12000000 ? base64_decode($encoded, true) : false;
        return [$bytes, data_get($data, 'usage.input_tokens'), data_get($data, 'usage.output_tokens'), $cached, $toolUsage];
    }

    /** Only the selected model requires an administrator-approved price. */
    public static function price(string $model): ?array
    {
        $price = AiFeatureRouting::price($model);
        if (! $price || (float) $price['input'] < 0 || (float) $price['output'] <= 0) return null;
        return self::directIdentifier($model) ? $price : [...$price, 'provider_managed_image_tool'=>true];
    }

    public static function models(): array
    {
        $fallback = config('pm-ai.daily_cover_model');
        $rows = DB::table('ai_workspace_models')->where('capability', 'Image generation')
            ->orderBy('code')->get(['code', 'enabled', 'availability', 'capability']);
        $registered = $rows->filter(fn ($row) => $row->enabled && $row->availability === 'Active' && $row->capability === 'Image generation')->pluck('code')->all();
        // Preserve legacy environment-only connections, but never override a disabled registry entry.
        if (is_string($fallback) && self::directIdentifier($fallback) && ! $rows->contains('code', $fallback)) $registered[] = $fallback;
        return array_values(array_unique(array_filter($registered, fn ($model) => is_string($model) && self::supportsIdentifier($model))));
    }

    public static function priced(string $model): bool
    {
        if (! in_array($model, self::models(), true)) return false;
        return self::price($model) !== null;
    }

    /** OpenAI shut these down (gpt-image-1: 23 Oct 2026; the rest: 1 Dec 2026), so they can no longer be picked. */
    public static function retired(string $model): bool
    {
        return preg_match('/^(?:gpt-image-1(?:\.5|-mini)?(?:-\d{4}-\d{2}-\d{2})?|chatgpt-image-latest)$/D', $model) === 1;
    }

    public static function options(): array
    {
        $models = self::models();
        $prices = DB::table('ai_model_prices')->whereIn('model', $models)->where('effective_from', '<=', now())->orderByDesc('effective_from')->get()->unique('model')->keyBy('model');
        return array_map(function ($model) use ($prices) {
            $price = $prices->get($model);
            $ready = $price && (float) $price->input_usd_per_m >= 0 && (float) $price->output_usd_per_m > 0;
            if (self::retired($model)) return ['value'=>$model,'label'=>$model.' · Shut down by OpenAI','disabled'=>true,'missing_prices'=>[], 'custom_size'=>false];
            return ['value'=>$model,'label'=>$model.($ready ? '' : ' · Model price required'),'disabled'=>!$ready,'missing_prices'=>$ready ? [] : [$model], 'custom_size'=>self::allowsCustomSize($model)];
        }, $models);
    }

    public static function parameters(string $size = self::SIZES[0]): array
    {
        if ($error = self::sizeError($size)) throw new \InvalidArgumentException($error);
        return ['size'=>$size,'quality'=>'medium','n'=>1,'output_format'=>'webp','output_compression'=>80];
    }

    public static function validImage(string|false $bytes, string $size = self::SIZES[0]): bool
    {
        return self::actualSize($bytes) === $size && self::sizeError($size) === null;
    }

    /** Read the encoded file's dimensions, never resize or crop a provider result to pass validation. */
    public static function actualSize(string|false $bytes): ?string
    {
        if (! $bytes || strlen($bytes) > 8000000) return null;
        $dimensions = @getimagesizefromstring($bytes);

        return $dimensions && ($dimensions['mime'] ?? '') === 'image/webp'
            ? $dimensions[0].'x'.$dimensions[1] : null;
    }

    public function status(): string
    {
        if (! $this->runtime->credential(self::SLOT)) return 'Not configured';
        $configuration = $this->configuration();
        if (! self::priced($configuration['model']) || (float) config('pm-ai.daily_cover_budget_hold_usd') <= 0) return 'Pricing required';
        if (self::sizeError($configuration['size'], $configuration['model']) !== null) return 'Invalid image dimensions';
        if (! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) return 'AI disabled';
        return 'Configured';
    }

    public function ready(): bool
    {
        return $this->status() === 'Configured';
    }
}
