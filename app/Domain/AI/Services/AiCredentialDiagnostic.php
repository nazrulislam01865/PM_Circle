<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\ProviderHttpFailure;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use App\Domain\AI\Support\AiHttp;
use Throwable;

/** Tests the supplied secret, never an active or fallback key substituted by the runtime. */
final class AiCredentialDiagnostic
{
    private const OUTPUT_LIMIT = 512;

    public function __construct(private readonly AiDirectUsage $usage) {}

    /** A credential-level capability test is not a complete feature or moderation-policy test. */
    public function run(string $slot, #[\SensitiveParameter] string $secret, array $account, ?array $target = null): string
    {
        $lock = Cache::lock('pm:ai-credential-diagnostic:'.hash('sha256', $account['ref']), 120);
        if (! $lock->get()) return 'TEST_PENDING';
        try {
            [$feature, $model] = $target ?? $this->target($slot, $account['ref']);
            $size = $target[2] ?? ($slot === EditorialImageConnection::SLOT ? app(EditorialImageConnection::class)->size() : null);
            $provider = AiRuntimeSettings::SLOTS[$slot]['provider'];
            $image = $slot === EditorialImageConnection::SLOT;
            if ($image ? ! is_string($model) || ! in_array($model, EditorialImageConnection::models(), true) : (! is_string($model) || ! in_array($model, app(AiRuntimeSettings::class)->allowedModels(), true) || ! $this->compatible($provider, $model))) return 'MODEL_NOT_CONFIGURED';
            if ($image && EditorialImageConnection::sizeError((string) $size, $model)) return 'IMAGE_DIMENSIONS_INVALID';
            $endpoint = $image ? (EditorialImageConnection::directIdentifier($model) ? '/images/generations' : '/responses') : '/responses';
            $url = AiHttp::endpoint($provider, $model, $endpoint);
            $block = AiHttp::status($url, $secret, $model);
            if (($block['retry_at'] ?? null) !== null) return $block['code'];
            $price = $image ? EditorialImageConnection::price($model) : AiFeatureRouting::price($model);
            if (! $price || ($image && ((float) $price['input'] < 0 || (float) $price['output'] <= 0))) return 'MODEL_PRICE_MISSING';
            // No retry of a test whose financial outcome is unresolved.
            if (DB::table('ai_requests')->where('subject_type', 'workspace_credential_test')
                ->where('credential_ref', $account['ref'])->whereIn('status', ['running', 'provider_status_unknown'])->exists()) {
                return 'PROVIDER_STATUS_UNKNOWN';
            }
            $resumeBody = $feature === 'resume_extract' && $provider === 'openai' && ($target[3] ?? false) ? $this->resumeDiagnosticBody($model) : null;
            $estimate = max(0.000001, ceil((1000 * (float) $price['input'] + self::OUTPUT_LIMIT * (float) $price['output']) * 1.2 * 1000) / 1000000000);
            if ($resumeBody) {
                $estimate = max(.000001, ((strlen(json_encode($resumeBody, JSON_THROW_ON_ERROR)) / 2.5 + 1000) * (float) $price['input'] + $resumeBody['max_output_tokens'] * (float) $price['output']) / 1000000 * 1.2);
            }
            if ($image) {
                $estimate = (float) config('pm-ai.daily_cover_budget_hold_usd');
                if ($estimate <= 0) return 'BUDGET_NOT_CONFIGURED';
            }
            try {
                $id = $this->usage->begin($feature, $model, $price, $estimate, $account, provider: $provider, subjectType: 'workspace_credential_test');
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
                    $response = $this->generate($provider, $model, $secret, $feature, $id);
                }
                if (! $response->successful()) {
                    if ($response->status() >= 500 || $response->status() === 408 || $response->status() < 400) {
                        $this->usage->unknown($id);
                        return 'PROVIDER_STATUS_UNKNOWN';
                    }
                    $code = $image ? EditorialImageConnection::rejection($response, $model, $endpoint) : ($resumeBody ? \App\Domain\AI\Support\ResumeProviderRejection::classify($response->status(), $response->json('error.code'), $response->json('error.param'))['code'] : $this->httpCode($response));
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
                $this->usage->settle($id, $input, $output, $cached, $valid ? null : 'INVALID_RESPONSE', $toolUsage);
                return $valid ? 'OPERATION_VERIFIED' : 'INVALID_RESPONSE';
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
            'daily_challenge_api_key' => ['scenario_generate', DB::table('ai_features')->where('code', 'scenario_generate')->value('model')],
            'resume_extract_api_key' => ['resume_extract', app(ResumeExtractionSettings::class)->model()],
            'gemini_api_key' => ['trend_draft', app(TrendAiConnection::class)->model('gemini', null)],
            'anthropic_api_key' => ['pmp_explain', DB::table('ai_workspace_models')->where('enabled', true)->where('capability', 'Text generation')->where('code', 'like', 'claude-%')->orderBy('code')->value('code')],
            'api_key' => $this->openAiTarget($ref),
        };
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
        return is_string($model) && match ($provider) {
            'openai' => (bool) preg_match('/^(?:gpt-|o[1-9])[A-Za-z0-9.-]+$/D', $model),
            'gemini' => (bool) preg_match('/^gemini-[A-Za-z0-9.-]+$/D', $model),
            'anthropic' => (bool) preg_match('/^claude-[A-Za-z0-9.-]+$/D', $model),
            default => false,
        };
    }

    private function client(string $feature, int $id): \Illuminate\Http\Client\PendingRequest
    {
        return AiHttp::client(verification: true, feature: $feature, requestId: $id)->acceptJson()->withoutRedirecting()->connectTimeout(4)->timeout(25);
    }

    private function httpCode(\Illuminate\Http\Client\Response $response): string
    {
        return ProviderHttpFailure::code($response->status(), ProviderHttpFailure::errorCode((array) $response->json()));
    }

    /** Synthetic extraction uses the saved model, endpoint, schema and token limit. */
    private function resumeDiagnosticBody(string $model): array
    {
        return CvExtractionService::templateRequestBody($model,
            "Name: Example Candidate\nRole: Project coordinator\nExperience\nExample Organisation | Project coordinator\nCoordinated delivery schedules and tracked risks.",
            app(ResumeExtractionSettings::class));
    }

    private function generate(string $provider, string $model, #[\SensitiveParameter] string $secret, string $feature, int $id): \Illuminate\Http\Client\Response
    {
        // Fixed synthetic input; no documents, prompts, tools with side effects or member credits.
        $text = 'Return the word OK.';
        $client = $this->client($feature, $id);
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
            'PROVIDER_QUOTA_EXHAUSTED' => 'Provider billing quota is exhausted.',
            'PROVIDER_RATE_LIMITED' => 'Provider rate limit reached. Retry later.',
            'PROVIDER_STATUS_UNKNOWN' => 'The provider outcome is uncertain. Reconcile the recorded request before retrying.',
            'TEST_PENDING' => 'A credential diagnostic is already running.',
            'INVALID_RESPONSE' => 'The provider returned an incomplete or invalid diagnostic result.',
            'CONNECTION_UNAVAILABLE', 'PROVIDER_UNAVAILABLE' => 'The provider could not be reached.',
            default => \App\Domain\AI\Support\AiFailureMessage::describe($code),
        };
    }
}
