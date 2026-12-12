# Resume import settings and credential diagnostics

The supplied archive's Laravel log identifies extraction request 196 as HTTP 401 / PROVIDER_AUTH_FAILED at the configured output limit of 10000. This confirms the observed failure is authentication, not a document size or token limit error. The precise reason a credential was rejected (revocation, wrong key/project, or another authentication problem) requires testing the saved connection.

## Admin recovery

Open Administration > AI Management > AI Resume Assistant. The Resume extraction card displays saved connection, model and token limit. Test saved connection uses the actual primary route, including the dedicated environment credential if applicable. Replace API key reuses the existing verified credential rotation workflow. Save changed selections before testing. Use Manage API keys to create/verify a different credential. No keys, models, prices, output limits or fallback routes are automatically changed.

The new test uses synthetic data, the same strict schema and saved output limit as member extraction, and is recorded against the central provider spending budget, not member credits. Other credential tests remain unchanged. A successful diagnostic is not a guarantee that every real document will extract correctly.

## Member import

Technical failures are mapped to concise member messages; the internal request reference is returned separately. The user may explicitly opt into AI processing or import locally without sending data to an AI provider or charging AI credits. Existing credit reservation and settlement behavior remains in place, including release on confirmed rejected requests and reconciliation of uncertain requests. Import only modifies the editable draft when the member chooses to apply the result.

## Deploy

Apply the patch, clear Laravel caches and rebuild the frontend. No migrations or dependencies. Test the configured extraction connection before retrying a member import. The full source archive omits runtime logs, sessions, devtool traces, generated caches and compiled frontend assets.
