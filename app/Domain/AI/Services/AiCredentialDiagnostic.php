<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\ProviderHttpFailure;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use App\Domain\AI\Support\AiHttp;
use Throwable;

/** Tests the supplied secret, never an active or fallback key substituted by the runtime. */
final class AiCredentialDiagnostic
{
    public const COURSE_IMAGE_TEST = 'course_image_test';

    private const OUTPUT_LIMIT = 512;

    public function __construct(private readonly AiDirectUsage $usage) {}

    /** A credential-level capability test is not a complete feature or moderation-policy test. */
    public function run(string $slot, #[\SensitiveParameter] string $secret, array $account, ?array $target = null, ?string $courseImageFingerprint = null): string
    {
        $lock = Cache::lock('pm:ai-credential-diagnostic:'.hash('sha256', $account['ref']), 120);
        if (! $lock->get()) return 'TEST_PENDING';
        try {
            [$feature, $model] = $target ?? $this->target($slot, $account['ref']);
            $size = $target[2] ?? ($slot === EditorialImageConnection::SLOT ? app(EditorialImageConnection::class)->size() : null);
            $provider = AiRuntimeSettings::slots()[$slot]['provider'];
            $image = $slot === EditorialImageConnection::SLOT;
            $courseImage = $image && $feature === AiFeatureCatalog::COURSE_OUTLINE && $courseImageFingerprint !== null;
            if ($image ? ! is_string($model) || ! in_array($model, EditorialImageConnection::models(), true) : (! is_string($model) || ! in_array($model, app(AiRuntimeSettings::class)->allowedModels(), true) || ! $this->compatible($provider, $model))) return 'MODEL_NOT_CONFIGURED';
            if ($image && EditorialImageConnection::sizeError((string) $size, $model)) return 'IMAGE_DIMENSIONS_INVALID';
            $endpoint = $image ? (EditorialImageConnection::directIdentifier($model) ? '/images/generations' : '/responses') : '/responses';
            $url = AiHttp::endpoint($provider, $model, $endpoint);
            $block = AiHttp::status($url, $secret, $model);
            if (($block['retry_at'] ?? null) !== null) {
                return $block['code'] === 'PROVIDER_RATE_LIMITED' ? 'PROVIDER_COOLDOWN_ACTIVE' : $block['code'];
            }
            $price = $image ? EditorialImageConnection::price($model) : AiFeatureRouting::price($model);
            if (! $price || ($image && ((float) $price['input'] < 0 || (float) $price['output'] <= 0))) return 'MODEL_PRICE_MISSING';
            // No retry of a test whose financial outcome is unresolved.
            if (DB::table('ai_requests')->whereIn('subject_type', ['workspace_credential_test', self::COURSE_IMAGE_TEST])
                ->where('credential_ref', $account['ref'])->whereIn('status', ['running', 'provider_status_unknown'])->exists()) {
                return 'PROVIDER_STATUS_UNKNOWN';
            }
            $resumeBody = $feature === 'resume_extract' && $provider === 'openai' && ($target[3] ?? false) ? $this->resumeDiagnosticBody($model) : null;
            try {
                $outputLimit = AiProviderRegistry::isCompatibleChat($provider) ? AiProviderRegistry::chatProfile($provider, $model)['diagnostic_output_tokens'] : self::OUTPUT_LIMIT;
            } catch (AiFailure $failure) {
                return $failure->safeCode;
            }
            $estimate = max(0.000001, ceil((1000 * (float) $price['input'] + $outputLimit * (float) $price['output']) * 1.2 * 1000) / 1000000000);
            if ($resumeBody) {
                $estimate = max(.000001, ((strlen(json_encode($resumeBody, JSON_THROW_ON_ERROR)) / 2.5 + 1000) * (float) $price['input'] + $resumeBody['max_output_tokens'] * (float) $price['output']) / 1000000 * 1.2);
            }
            if ($image) {
                $estimate = (float) config('pm-ai.daily_cover_budget_hold_usd');
                if ($estimate <= 0) return 'BUDGET_NOT_CONFIGURED';
            }
            try {
                $id = $courseImage
                    ? $this->usage->begin($feature, $model, $price, $estimate, $account, provider: $provider, subjectType: self::COURSE_IMAGE_TEST, connectionFingerprint: $courseImageFingerprint)
                    : $this->usage->begin($feature, $model, $price, $estimate, $account, provider: $provider, subjectType: 'workspace_credential_test');
            } catch (AiFailure $failure) {
                return $failure->safeCode;
            }
            try {
                if ($image) {
                    [$endpoint, $payload] = EditorialImageConnection::request($model, 'A simple blue notebook on a white desk, no text.', $size);
                    $response = $this->client($feature, $id)->timeout(90)->withToken($secret)->post(config('pm-ai.endpoint').$endpoint, $payload);
                } elseif ($resumeBody) {
                    if (PHP_SAPI !== 'cli' && function_exists('set_time_limit')) @set_time_limit(55);
                    $response = $this->client($feature, $id)->timeout(min(45, (int) config('pm-ai.resume_extract_timeout_seconds')))->withToken($secret)->post(rtrim((string) config('pm-ai.endpoint'), '/').'/responses', $resumeBody);
                } else {
                    $response = $this->generate($provider, $model, $secret, $feature, $id, $outputLimit);
                }
                if (! $response->successful()) {
                    if ($response->status() >= 500 || $response->status() === 408 || $response->status() < 400) {
                        $this->usage->unknown($id);
                        return 'PROVIDER_STATUS_UNKNOWN';
                    }
                    $code = $this->httpCode($response);
                    // Use one 429 classifier for text, image and resume diagnostics.
                    // Other rejections retain their operation-specific classifications.
                    if ($response->status() !== 429 && $code !== 'PROVIDER_QUOTA_EXHAUSTED') {
                        $code = $image ? EditorialImageConnection::rejection($response, $model, $endpoint) : ($resumeBody ? \App\Domain\AI\Support\ResumeProviderRejection::classify($response->status(), $response->json('error.code'), $response->json('error.param'))['code'] : $code);
                    }
                    if ($response->status() === 429 || $code === 'PROVIDER_QUOTA_EXHAUSTED') {
                        // Never log the submitted secret, raw provider body or request headers.
                        try {
                            $reason = ProviderHttpFailure::errorCode((array) $response->json());
                            Log::warning('AI credential diagnostic rejected', [
                                'credential_ref' => $account['ref'], 'feature' => $feature, 'model' => $model,
                                'code' => $code, 'request_id' => $id,
                                'quota_reason' => ProviderHttpFailure::isQuotaCode($reason) ? strtolower($reason) : null,
                                ...ProviderHttpFailure::details($response),
                            ]);
                        } catch (Throwable) { /* Logging must not change financial settlement. */ }
                    }
                    $this->usage->reject($id, $code);
                    return $code;
                }
                $data = $response->json();
                $toolUsage = null;
                if ($image) {
                    [$bytes, $input, $output, $cached, $toolUsage] = EditorialImageConnection::result($model, $data);
                    $valid = EditorialImageConnection::validImage($bytes, $size);
                } else {
                    [$input, $output, $cached, $valid] = $this->result($provider, is_array($data) ? $data : []);
                }
                if ($resumeBody) {
                    try {
                        $parsed = CvExtractionService::validateTemplateResponse($data, '');
                        $valid = $valid && ($parsed['fields']->name ?? null) === 'Example Candidate';
                    } catch (Throwable) {
                        $valid = false;
                    }
                }
                // A successful text diagnostic must report positive input and output usage.
                $valid = $valid && is_numeric($input) && is_numeric($output) && $input > 0 && $output > 0;
                // Charge actual usage even if the result cannot be validated.
                $error = $valid ? null : (AiProviderRegistry::isCompatibleChat($provider) && data_get($data, 'choices.0.finish_reason') === 'length' ? 'OUTPUT_TRUNCATED' : 'INVALID_RESPONSE');
                $this->usage->settle($id, $input, $output, $cached, $error, $toolUsage);
                return $error ?? 'OPERATION_VERIFIED';
            } catch (Throwable) {
                $this->usage->unknown($id);
                return 'PROVIDER_STATUS_UNKNOWN';
            }
        } finally {
            $lock->release();
        }
    }

    private function target(string $slot, string $ref): array
    {
        return match ($slot) {
            'editorial_image_api_key' => ['scenario_generate', app(EditorialImageConnection::class)->model()],
            'daily_challenge_api_key' => $this->dailyTarget(),
            'resume_extract_api_key' => ['resume_extract', app(ResumeExtractionSettings::class)->model()],
            'api_key' => $this->openAiTarget($ref),
            default => $this->alternativeTarget($slot, $ref),
        };
    }

    private function dailyTarget(): array
    {
        $routing = app(AiFeatureRouting::class);
        $model = DB::table('ai_features')->where('code', 'scenario_generate')->value('model');
        if (is_string($model) && $routing->compatible('scenario_generate', 'openai', $model) && AiFeatureRouting::price($model)) return ['scenario_generate', $model];
        foreach (app(AiRuntimeSettings::class)->allowedModels() as $candidate) {
            if ($routing->compatible('scenario_generate', 'openai', $candidate) && AiFeatureRouting::price($candidate)) return ['scenario_generate', $candidate];
        }
        return ['scenario_generate', null];
    }

    private function alternativeTarget(string $slot, string $ref): array
    {
        $adapter = AiRuntimeSettings::slots()[$slot]['provider'];
        if (preg_match('/^credential:([0-9]+)$/D', $ref, $match)) {
            $routes = DB::table('ai_workspace_feature_routes as r')->leftJoin('ai_features as f', 'f.code', '=', 'r.feature_code')
                ->where('r.primary_credential_id', (int) $match[1])->orderByDesc('f.enabled')->orderBy('r.feature_code')->get(['r.feature_code', 'r.primary_model', 'f.model']);
            foreach ($routes as $route) {
                $model = $route->feature_code === 'trend_draft' ? $route->primary_model : $route->model;
                if (is_string($model) && app(AiFeatureRouting::class)->compatible($route->feature_code, $adapter, $model) && AiFeatureRouting::price($model)) return [$route->feature_code, $model];
            }
        }
        foreach (app(AiRuntimeSettings::class)->allowedModels() as $model) {
            if (app(AiFeatureRouting::class)->compatible('pmp_explain', $adapter, $model) && AiFeatureRouting::price($model)) return ['pmp_explain', $model];
        }
        return ['pmp_explain', null];
    }

    private function openAiTarget(string $ref): array
    {
        if (preg_match('/^credential:([0-9]+)$/D', $ref, $match)) {
            $assigned = DB::table('ai_workspace_feature_routes as r')
                ->leftJoin('ai_features as f', 'f.code', '=', 'r.feature_code')
                ->where('r.primary_credential_id', (int) $match[1])
                ->orderByDesc('f.enabled')->orderBy('r.feature_code')
                ->get(['r.feature_code', 'r.primary_model', 'f.model']);
            if ($assigned->isNotEmpty()) {
                foreach ($assigned as $route) {
                    $model = $route->feature_code === 'resume_extract'
                        ? ($route->primary_model ?? config('pm-ai.resume_extract_model'))
                        : $route->model;
                    if ($this->compatible('openai', $model)) return [$route->feature_code, $model];
                }
                return [$assigned->first()->feature_code, null];
            }
        }
        // Unassigned/new general credentials retain the existing lightweight capability test.
        $codes = array_values(array_diff(array_keys(AiFeatureCatalog::FEATURES), ['scenario_generate', 'daily_challenge_review']));
        $rows = DB::table('ai_features')->whereIn('code', $codes)->orderByDesc('enabled')->orderBy('code')->get(['code', 'model', 'enabled']);
        $eligible = $rows->filter(fn ($row) => $this->compatible('openai', $row->model));
        $row = $eligible->first(fn ($row) => $row->enabled && $row->code === 'pmp_explain') ?? $eligible->first();
        return [$row?->code ?? 'pmp_explain', $row?->model];
    }

    private function compatible(string $provider, ?string $model): bool
    {
        return is_string($model) && AiFeatureRouting::providerForModel($model) === $provider && AiProviderRegistry::validModel($provider, $model);
    }

    private function client(string $feature, int $id): \Illuminate\Http\Client\PendingRequest
    {
        return AiHttp::client(verification: true, feature: $feature, requestId: $id)->acceptJson()->withoutRedirecting()->connectTimeout(4)->timeout(25);
    }

    private function httpCode(\Illuminate\Http\Client\Response $response): string
    {
        return ProviderHttpFailure::diagnosticCode(
            $response->status(), ProviderHttpFailure::errorCode((array) $response->json()),
            $response->header('X-PM-AI-Cooldown') === '1' ? ($response->header('X-PM-AI-Admission-Reason') ?: 'cooldown') : null,
        );
    }

    /** Synthetic extraction uses the saved model, endpoint, schema and token limit. */
    private function resumeDiagnosticBody(string $model): array
    {
        return CvExtractionService::templateRequestBody($model,
            "Name: Example Candidate\nRole: Project coordinator\nExperience\nExample Organisation | Project coordinator\nCoordinated delivery schedules and tracked risks.",
            app(ResumeExtractionSettings::class));
    }

    private function generate(string $provider, string $model, #[\SensitiveParameter] string $secret, string $feature, int $id, int $outputLimit): \Illuminate\Http\Client\Response
    {
        // Fixed synthetic input; no documents, prompts, tools with side effects or member credits.
        $text = 'Return the word OK.';
        $client = $this->client($feature, $id);
        if (AiProviderRegistry::isCompatibleChat($provider)) {
            $schema = ['type'=>'object', 'properties'=>['ok'=>['type'=>'boolean']], 'required'=>['ok'], 'additionalProperties'=>false];
            return $client->timeout(AiProviderRegistry::chatProfile($provider, $model)['diagnostic_timeout_seconds'])->withToken($secret)->post(AiHttp::endpoint($provider, $model), \App\Domain\AI\Providers\CompatibleChatProvider::body($provider, $model, 'Return a JSON object with ok set to true.', 'Set ok to true.', $schema, $outputLimit));
        }
        if ($provider === 'gemini') {
            return $client->withHeaders(['x-goog-api-key' => $secret])->post('https://generativelanguage.googleapis.com/v1beta/models/'.rawurlencode($model).':generateContent', [
                'contents' => [['role' => 'user', 'parts' => [['text' => $text]]]],
                'generationConfig' => ['maxOutputTokens' => self::OUTPUT_LIMIT],
            ]);
        }
        if ($provider === 'anthropic') {
            return $client->withHeaders(['x-api-key' => $secret, 'anthropic-version' => '2023-06-01'])->post('https://api.anthropic.com/v1/messages', [
                'model' => $model, 'max_tokens' => self::OUTPUT_LIMIT, 'messages' => [['role' => 'user', 'content' => $text]],
            ]);
        }
        $body = ['model' => $model, 'input' => $text, 'max_output_tokens' => self::OUTPUT_LIMIT, 'store' => false];
        if (str_starts_with($model, 'gpt-5-nano')) $body['reasoning'] = ['effort' => 'minimal'];
        elseif (preg_match('/^gpt-[56](?:\.|-|$)/', $model)) $body['reasoning'] = ['effort' => 'low'];
        return $client->withToken($secret)->post(rtrim((string) config('pm-ai.endpoint'), '/').'/responses', $body);
    }

    private function result(string $provider, array $data): array
    {
        if (AiProviderRegistry::isCompatibleChat($provider)) {
            $usage = \App\Domain\AI\Providers\CompatibleChatProvider::usage($data);
            $text = data_get($data, 'choices.0.message.content');
            $result = is_string($text) ? json_decode($text, true) : null;
            return [$usage['input_tokens'] ?? null, $usage['output_tokens'] ?? null, $usage['cached_tokens'] ?? 0, data_get($data, 'choices.0.finish_reason') === 'stop' && $result === ['ok'=>true]];
        }
        if ($provider === 'gemini') {
            $usage = $data['usageMetadata'] ?? [];
            // Gemini output billing includes thinking tokens.
            $output = isset($usage['candidatesTokenCount']) || isset($usage['thoughtsTokenCount'])
                ? ($usage['candidatesTokenCount'] ?? 0) + ($usage['thoughtsTokenCount'] ?? 0) : null;
            return [$usage['promptTokenCount'] ?? null, $output, $usage['cachedContentTokenCount'] ?? 0,
                data_get($data, 'candidates.0.finishReason') === 'STOP' && collect(data_get($data, 'candidates.0.content.parts', []))->contains(fn ($part) => ! ($part['thought'] ?? false) && filled($part['text'] ?? null))];
        }
        if ($provider === 'anthropic') {
            $usage = $data['usage'] ?? [];
            // No prompt caching was requested; unexpected extra billing dimensions are unknown.
            if (($usage['cache_creation_input_tokens'] ?? 0) > 0 || ($usage['cache_read_input_tokens'] ?? 0) > 0) return [null, null, 0, false];
            return [$usage['input_tokens'] ?? null, $usage['output_tokens'] ?? null, 0,
                ($data['stop_reason'] ?? null) === 'end_turn' && collect($data['content'] ?? [])->contains(fn ($part) => ($part['type'] ?? '') === 'text' && filled($part['text'] ?? null))];
        }
        $valid = ($data['status'] ?? null) === 'completed' && collect($data['output'] ?? [])->flatMap(fn ($part) => $part['content'] ?? [])->contains(fn ($part) => ($part['type'] ?? '') === 'output_text' && filled($part['text'] ?? null));
        return [data_get($data, 'usage.input_tokens'), data_get($data, 'usage.output_tokens'), data_get($data, 'usage.input_tokens_details.cached_tokens', 0), $valid];
    }

    public static function message(string $code): string
    {
        return match ($code) {
            'OPERATION_VERIFIED' => 'Credential operation verified successfully.',
            'PROVIDER_AUTH_FAILED' => 'API authentication failed. Check whether this key is valid and has not been revoked.',
            'PROVIDER_PERMISSION_DENIED' => 'The provider denied access to the intended operation. Check project and endpoint permissions.',
            'PROVIDER_MODEL_NOT_FOUND' => 'The configured model is not available to this credential. Check model availability and provider project access.',
            'PROVIDER_RESOURCE_NOT_FOUND' => 'The provider returned HTTP 404 without confirming a missing model. Check the API endpoint and model assignment.',
            'MODEL_NOT_CONFIGURED' => 'Configure an approved generation model for this routing target first.',
            'MODEL_PRICE_MISSING' => 'Approve the model price in AI Models before running a paid diagnostic.',
            'BUDGET_NOT_CONFIGURED', 'DAILY_AI_BUDGET_REACHED', 'MONTHLY_AI_BUDGET_REACHED', 'FEATURE_AI_BUDGET_REACHED' => 'The required AI spending limit is unavailable or exhausted. No paid request was sent.',
            'PROVIDER_QUOTA_EXHAUSTED' => 'The provider rejected the test because its credits, spending limit or usage quota are exhausted. Check the API project and organization billing/limits (and the key limit, if configured) before retrying. Creating another key may not resolve a shared limit.',
            'PROVIDER_RATE_LIMITED' => 'The provider rejected the test because of a request or token rate limit. Follow the provider cooldown before retrying. A new key in the same project or organization may share this limit.',
            'PROVIDER_COOLDOWN_ACTIVE' => 'A previous provider rate limit is still in cooldown for this API key. No new provider request was sent. Retry after the cooldown.',
            'LOCAL_AI_CAPACITY_BUSY' => 'PMwaypoint is already using the available provider request slots for this key. No new provider request was sent. Retry when the active requests finish.',
            'LOCAL_AI_ADMISSION_UNAVAILABLE' => 'PMwaypoint could not verify the local AI admission controls. No provider request was sent. Check the cache/Redis service before retrying.',
            'PROVIDER_STATUS_UNKNOWN' => 'The provider outcome is uncertain. Reconcile the recorded request before retrying.',
            'TEST_PENDING' => 'A credential diagnostic is already running.',
            'INVALID_RESPONSE' => 'The provider returned an incomplete or invalid diagnostic result.',
            'CONNECTION_UNAVAILABLE', 'PROVIDER_UNAVAILABLE' => 'The provider could not be reached.',
            default => \App\Domain\AI\Support\AiFailureMessage::describe($code),
        };
    }
}
