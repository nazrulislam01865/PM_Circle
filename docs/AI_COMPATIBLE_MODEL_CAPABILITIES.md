# PMwaypoint - compatible AI model capabilities

Base: user-supplied `Archive 5(2).zip`. This is an overlay patch; do not replace the project directory or its `.env` file. The earlier dynamic-provider registry migration must already be applied. This patch adds no migration or dependency.

## What was wrong

`CompatibleChatProvider` always sent strict `json_schema`, even for models whose endpoints could only accept JSON Object mode. It also grouped a `finish_reason: length` response together with malformed JSON. Credential probes used 512 output tokens, and the feature probe often used 1024 tokens; reasoning can consume much of that allowance. The upstream routing funnel can reject optional parameters even when the credential is valid.

The shared compatible transport now uses a trusted provider/model capability profile. OpenRouter's default is JSON Object mode with the exact schema in the system prompt and strict local validation. A provider can still use native strict JSON Schema when supported. Neither mode bypasses the existing feature validation, rubric checks, safety screening, credit settlement or editorial approval. No extra provider request is made to discover capabilities and no automatic format downgrade occurs.

## Apply on the local project

1. Allow active AI jobs to finish; stop manually started workers with Ctrl+C. Do not delete pending jobs or ledger records. Take the normal source/database backup.
2. From the Laravel project root:

```sh
unzip -o ~/Downloads/PMwaypoint_Dynamic_AI_Model_Capabilities_Fix.zip -d "$PWD"
php artisan config:clear
npm run types:check
npm run build
php artisan queue:restart
```

3. Start the normal queue workers for the actual configured queue connection. For the local database connection, ensure `config('queue.connections.database.retry_after')` exceeds the worker timeout. For example:

```sh
php artisan queue:work database --queue=ai-interactive,ai-editorial,default --sleep=1 --tries=1 --timeout=180
```

4. Refresh AI settings and test the saved Daily Challenge operation. The already assigned OpenRouter key and model do not need to be re-entered. Test the credential and feature separately only when required. After success, generate a test draft and verify both publication review and cover connection separately.

Do not clear all cache keys on a busy production installation merely to change a provider profile. A long-running worker must be restarted after changing trusted provider configuration. Drain jobs before deployment, especially jobs admitted by older code. Previously queued requests without a new capability snapshot retain their legacy safety allowance. Newly accepted requests pin their compatible capability fingerprint and safety allowance in the existing routing snapshot; a changed configuration requires a new request rather than sending it using unexpected settings.

## Configure a future compatible provider without editing PHP or React

Set or merge `PM_AI_COMPATIBLE_PROVIDERS` in the deployment `.env`. Keep all existing entries when editing the JSON. The example uses a placeholder HTTPS endpoint and example model identifiers; replace them with the provider's documented values. The endpoint must be a trusted HTTPS `/chat/completions` URL. Never put the API key in this JSON; use the existing encrypted admin credential registry.

```dotenv
PM_AI_COMPATIBLE_PROVIDERS='{"example_ai":{"label":"Example AI","endpoint":"https://api.example.com/v1/chat/completions","profile":{"output_format":"json_object","token_parameter":"max_tokens","diagnostic_output_tokens":2048,"safety_output_tokens":1536},"models":{"vendor/strict-model":{"output_format":"json_schema","reasoning":{"effort":"low"}}}}}'
```

After `php artisan config:clear` and worker restart, register the provider from AI Management > Providers, activate it, register the model and approve its actual pricing, connect the API key, assign operations, and test them. Existing provider options are still populated from the registry. The server configuration is intentionally not editable through arbitrary browser URLs: this protects API keys from unauthorized credential destinations. For a new provider, review its privacy policy and supported parameters before allowing member documents or private information.

To override only a model on an existing provider, configure `models` using the exact registered model identifier. For instance, if a model is independently confirmed to support strict structured output:

```dotenv
PM_AI_COMPATIBLE_PROVIDERS='{"openrouter":{"models":{"vendor/confirmed-model":{"output_format":"json_schema","reasoning":null,"diagnostic_output_tokens":2048,"safety_output_tokens":2048}}}}'
```

This merges with the built-in OpenRouter profile and preserves `require_parameters=true` and `data_collection=deny`. OpenRouter may use another eligible upstream endpoint under its own routing policy; no PMwaypoint automatic format fallback is added. Explicit `allow_fallbacks:false` may still be configured by a deployment operator. Do not relax data privacy just to make a model available.

### Profile fields

| Field | Values/defaults |
|---|---|
| output_format | `json_schema` (generic default), `json_object` (OpenRouter default). JSON Object is still checked against the server schema. |
| token_parameter | `max_tokens` (default) or `max_completion_tokens`. |
| reasoning | `null` (omit), or a documented `enabled` boolean and/or `effort` string. Send only if supported. |
| diagnostic_output_tokens | Integer 512–4096; generic 512, OpenRouter 2048. Feature tests may use a larger operation-specific allowance. |
| safety_output_tokens | Integer 512–4096; generic 512, OpenRouter 2048. Existing trend-specific allowances are preserved if larger. New reservations include two safety calls with the pinned allowance. |
| safety_timeout_seconds | Integer 5–12; default 10, OpenRouter 12. |
| generation_timeout_seconds | `null` (existing global setting capped at 35 seconds), or integer 8–35. |
| diagnostic_timeout_seconds | Integer 8–35; default 25. |

Model entries override provider-level defaults; ordinary generation output limits remain in the existing AI feature settings. Invalid profiles are rejected. Timeout bounds retain the existing queue job envelope. Long/slow models may still be unsuitable. No model is selected or hardcoded in an individual feature.

This configuration supports providers implementing the existing non-streaming, Bearer-authenticated Chat Completions contract and one of the two structured response modes. Tool-only output, incompatible authentication/API protocols, image generation, independent web research, and document extraction are not automatically compatible. Those require an appropriate verified adapter. Existing native OpenAI, Gemini and Anthropic routes remain unchanged.

## Diagnostics and usage

- `OUTPUT_TRUNCATED` / `MODERATION_OUTPUT_TRUNCATED`: output allowance exhausted, including reasoning.
- `PROVIDER_PARAMETERS_UNAVAILABLE`: upstream routing metadata identifies unsupported parameters; this does not mark the credential as invalid or create a permanent model cooldown.
- `PROVIDER_PRIVACY_UNAVAILABLE`: no eligible endpoint under required privacy settings.
- `MODEL_CAPABILITY_INVALID`: invalid deployment capability settings.
- `INVALID_AI_RESPONSE` / `MODERATION_INVALID_RESPONSE`: incomplete or schema-invalid content; it is not accepted.
- Unknown usage retains existing reconciliation rules. Known completion tokens already include reasoning tokens; do not add reasoning again.
- The selected upstream model is logged when it differs from the requested model, without logging prompts, API keys or reasoning blobs. Billing continues using approved model prices. Verify costs for any paid dynamic model router before using it; do not assume zero pricing except for verified free offerings.

## Verification

Run the dependency-independent checks from the project root:

```sh
php tests/Regression/AiCompatibleModelCapabilitiesCheck.php
php tests/Regression/AiProviderRoutingPolicyCheck.php
php tests/Regression/ProviderSafetySmoke.php
php tests/Regression/AiHttpPolicyCheck.php
php tests/Regression/AiPhase56MetricsCheck.php
php tests/Regression/AiFailureMessageCheck.php
node --experimental-strip-types --test tests/Regression/compatibleProviderDiagnostics.test.mjs tests/Regression/diagnosticWaitingState.test.mjs
```

The overlay also extends `DynamicAiProviderTest` to cover an existing key switched from JSON Schema to JSON Object by configuration, a queued Daily Challenge feature probe, safety snapshot, metered usage, and settlement. Run `php artisan test --filter=DynamicAiProviderTest` only with a dedicated test database. Laravel dependencies and frontend dependencies were not present in the supplied archive, so the full integration test and production build have not been executed here. Live provider execution requires your configured API key and available endpoints; the successful Postman response was used as a test fixture, not as evidence of a successful live PMwaypoint generation.
