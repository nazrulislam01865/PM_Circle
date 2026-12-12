# Career Trends content rejection diagnostics

Based on Generation Reliability Full. CONTENT_REJECTED is not an authentication error. It can arise from the application classifier or a provider safety filter. Persist sanitized stage/reason for connection tests as well as reports; show the distinction in the existing connection-status message. No safety threshold, routing, retry policy, pricing, or publication gate is changed. The shared ProviderSafety change adds metadata only, with no verdict change. No migration is required if prior migrations were applied. Older requests may not contain diagnostics; no cause is invented.

Apply patch after Generation Reliability update, clear application caches and restart editorial workers. Run one connection test if necessary; do not repeatedly retry rejected content. Inspect Career Trends run history and the following read-only query (use the actual database):

```sql
SELECT id, subject_type, subject_id, provider, model, status, error_code, generation_diagnostics, created_at
FROM ai_requests WHERE feature_code = 'trend_draft' ORDER BY id DESC LIMIT 10;
```

No raw content or credentials are returned. Actual rejection cause requires runtime evidence; no live call was made in this environment.
