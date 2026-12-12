# AI model recovery and connection UI alignment

Baseline: Archive 2(4).zip. The previous UI patch did not modify the credential diagnostic, provider HTTP classifier or HTTP admission guard. The supplied log has provider HTTP 404 responses for gpt-5-nano, whose official announced retirement date is December 11, 2026: https://developers.openai.com/api/docs/deprecations. The documented replacement is gpt-6-luna. Live project access has not been verified.

Changes:
- Course recommendations and lesson assistant accept the existing Nano family and the replacement Luna family only, subject to existing approved-model/pricing checks. All three lesson stages use the selected model. No default model, API key, price, tariff, permission or member data is changed.
- Generic OpenAI credential diagnostics prioritize actually assigned primary operations, including Daily Challenge; explicit selected model verification is available in Feature Configuration before saving. Unassigned general credentials retain the existing generic capability test. Model-access verification is not a full feature test.
- Unclassified HTTP 404 is distinguished from an explicit model_not_found response. Both retain scoped provider protection; unknown-resource 404 is not eligible for automatic fallback. Existing historical diagnostic rows and cache blocks are not rewritten.
- Common connection action rails use existing admin button tokens, with save last and errors separated from buttons. Status labels distinguish model unavailable, resource not found and rate limited.

Apply patch from project root. No migration. Run:

    node --experimental-strip-types --test tests/Regression/aiModelRecovery.test.mjs
    vendor/bin/phpunit -c phpunit.phase12.xml --filter='AiHttpCooldownTest|NanoCourseSafetyTest|GuidedAiConnectionTest|AiWorkspaceTest|LessonAiAssistantTest'
    npm run types:check && npm run build:ssr

Use an isolated test database. Full Laravel integration and frontend build have not been run here. The four failures in the compared 18-test static suite also exist in the baseline. The new targeted regression tests, standalone policy scripts and syntax validation passed.

Recovery: in AI Management, verify that gpt-6-luna has approved current pricing and is available in each actual provider project. In Advanced > Feature Configuration > Configure route select the new model, retain the existing credential, verify selected key and model, save, then test the saved operation. The shared provider picker also offers selected credential verification before save. For PMP, change both explanation and follow-up; for Course, change both lesson assistant and course recommendations; for Resume, change analysis, rewrite and extraction separately; for Interview and Trend, change their assigned operation. Do not replace keys unnecessarily, bypass rate limits, clear global Redis cache or edit existing historical request models. A separate verification of existing gpt-6-luna Daily Challenge routes is needed; its generic credential diagnostic had tested a different model. The image connection rate limit is separate.
