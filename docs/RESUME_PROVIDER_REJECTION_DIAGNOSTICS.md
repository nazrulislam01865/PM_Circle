# Resume extraction provider rejection

The prior extraction update added reasoning effort based on the model name. This follow-up removes that assumption and restores the provider's default reasoning behavior. The exact cause of the observed production HTTP rejection is not yet known. The selected model, credentials, output limit and shared credit tariff remain unchanged.

HTTP rejections are classified using the existing ProviderHttpFailure mapping plus fixed categories for output token, reasoning and structured-output parameter rejections. Known rejected requests release reservations; ambiguous outcomes retain their existing reconciliation workflow. The user gets a safe explanation and internal request reference. The server log includes only bounded diagnostic metadata, never the CV, API key, raw provider error message or response body.

After deploying, test once within the configured request limit and inspect the latest resume_extract row and the `Resume extraction provider rejected request` log entry if needed. No migration is required. Rebuild the frontend to refresh the shared admin error-message catalogue. PHP syntax and standalone regression checks were run; live provider and Laravel integration checks were not run.
