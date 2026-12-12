# Dynamic AI provider registry

## Changes and deployment

Based on Archive 4(4).zip. This is a source patch; do not replace the entire project. Run the existing test suite against an isolated test database. Back up the database before deployment. Apply the additive migration before restarting workers or serving new code. It adds `ai_workspace_models.provider_adapter` and registers configured compatible provider profiles on Standby with empty credential slots. Existing credentials, routes, prices, model selections and member balances are not changed.

```bash
php artisan optimize:clear
php artisan migrate --force
npm run types:check
npm run build
php artisan queue:restart
```

If running locally, use `php artisan migrate` without `--force`. Ensure queue workers listen on the configured interactive and editorial queues. This patch does not automatically switch existing provider selections.

## OpenRouter configuration

1. In Admin > AI Management > Providers, activate OpenRouter (the migration creates it on Standby).
2. In Models & prices, register a current model identifier returned by OpenRouter. Choose a model with structured JSON output support. `openrouter/free` is a possible development router, not a guaranteed structured-output model; the credential test must pass. Specific free models are preferable for repeatability. Do not configure a variable-price paid router using an arbitrary fixed price.
3. Publish the actual approved input, cached input and output prices. Use zero only for a verified eligible free model. Provider price and member credit allowance are different concepts.
4. In API keys > Connect AI service, choose OpenRouter, enter the key, select supported modules and approved model, and Test & connect. Existing routes remain in place until verification succeeds. Test the actual operation from its module settings after connection.
5. Run `php artisan test --filter=DynamicAiProviderTest` and the relevant existing AI integration tests on the test database. The credential test sends one synthetic JSON request per distinct slot/model; an operation test also verifies its safety and schema requirements.

The configured OpenRouter endpoint is `https://openrouter.ai/api/v1/chat/completions`; routing requests strict structured output, requires supported parameters, disallows OpenRouter's optional provider fallbacks and denies data collection. These restrictions can make some free endpoints unavailable; do not weaken them merely to get a test to pass. No real member data should be sent to an unreviewed provider. The native OpenAI, Gemini and Anthropic adapters are preserved. Specialized image generation, file extraction, automatic research and existing community moderation remain on their existing implementations.

## Register a future compatible provider without editing source files

A trusted deployment administrator can set a JSON object in `.env`. For example (endpoint must be a trusted external service):

```dotenv
PM_AI_COMPATIBLE_PROVIDERS='{"groq":{"label":"Groq","endpoint":"https://api.groq.com/openai/v1/chat/completions"}}'
```

Then `php artisan optimize:clear` and restart workers (`php artisan queue:restart`). Open Admin > AI Management > Providers > Add AI provider, choose the newly configured adapter, give it a name and activate it. Saving the profile creates its isolated credential slot. Register its model and publish pricing, then follow the same guided setup. No further migration, per-module code edit or frontend rebuild is required solely for adding the configuration entry. If config caching is used, rebuild it before restarting processes. The JSON entry is merged with the existing OpenRouter definition; native adapter identifiers are reserved. Existing provider keys never travel to the new endpoint. Do not change/remove a configured endpoint while requests or routes are assigned; first drain requests and reassign routes. Only trusted operators can configure endpoint URLs, preventing a browser-admin from redirecting secrets to an arbitrary endpoint. Use approved DNS/egress policies in production.

The generic adapter requires a Chat Completions service supporting Bearer authentication, strict JSON Schema responses, `max_tokens`, and standard token usage metadata. Other protocols, tools and billing dimensions need a new reviewed transport adapter. The current price ledger uses a globally unique model identifier (up to 80 characters); identical model identifiers cannot be registered against multiple distinct providers. The existing native model patterns are retained only for older registry entries and reserved specialized capabilities. Models added in the admin panel have an explicit provider association. Cached model ownership and allowed models share one request-scoped registry query. All new provider availability is configuration/database-driven, not a frontend provider list.

## Verification

Standalone policy tests and token parsing tests run without framework dependencies. The integration tests use fake HTTP responses and assert dynamic registration, the credential test, operation assignment and rejection of unsupported provider/model combinations. They require installed Composer dependencies and an isolated database. The patch does not claim successful live calls or production deployment. Existing source assertions may reflect old route structures; compare with original archive rather than suppressing failures.
