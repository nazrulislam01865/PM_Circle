# Multi-provider AI settings and text routing

## Root cause
Guided setup only offered the already configured provider for each feature. Module settings also returned a single currently selected provider. The alternative adapters were restricted to editorial text or backup routing. The fix returns configured profiles, active state, compatible operation codes, models with approved prices, and compatible credential pools. Switching provider validates the model and key together, preserving the existing assignment if verification or validation fails.

## Setup
1. In AI Management > Providers confirm the desired provider profile is Active. Standby/Disabled profiles cannot be selected for a live route.
2. Register the actual model under Models & prices with its real identifier, text capability, and approved price. For a known free test tier, approve the appropriate zero provider cost; member tariff settings are independent.
3. In API keys > Connect AI service choose the provider, select compatible modules, choose a compatible model and run Test & connect. Use only non-sensitive synthetic data for initial testing.
4. Run the saved operation diagnostic in each module. This is separate from the small guided key/model probe. Do not enable actual member use until the operation passes.
5. Existing OpenAI credentials and settings are retained until explicitly reassigned.

## Scope and safeguards
- Existing native Gemini and Claude structured text adapters share safety and usage aggregation, preserve local schema validation, and use existing gateway routing, spend protection, queue dispatch and credit settlement.
- Native adapter compatibility is not a guarantee of remote model capability; verify each configured model and operation. No model IDs, prices or credentials are automatically selected or changed by installation.
- Image generation, résumé document extraction, OpenAI web research and standalone provider-specific moderation are separate integrations and remain restricted to their implemented transport. Alternative résumé support is analysis and writing only; use synthetic data and review privacy policy before real member processing.
- Provider/credential/model availability and pricing remain administrator-configured. Adapter identifiers and transport capability rules are implementation contracts, not user-configurable URLs.
- No new migrations or dependencies. Do not reset the database or reseed production. Rebuild frontend and restart queue workers after installing.

## Verification
Run `php tests/Regression/AiProviderRoutingPolicyCheck.php`, `php tests/Regression/ProviderSafetySmoke.php`, `node --test tests/Regression/guidedAiConnection.test.mjs tests/Regression/workspaceConnectionSelection.test.mjs tests/Regression/aiModelCapabilities.test.mjs`, `npm run types:check`, `npm run build`, and the applicable Laravel feature tests in a separate test environment. The supplied archive has no Composer/vendor or Node dependencies; full Laravel, frontend build, browser and live native-provider tests have not been executed in this environment.
