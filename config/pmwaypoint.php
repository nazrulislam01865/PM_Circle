<?php

return [

    // Only an explicitly approved commercial release lifts the Free-launch ceiling.
    // All other values, including absent/invalid configuration, keep checkout closed.
    'release_stage' => env('PMWAYPOINT_RELEASE_STAGE', 'free'),

    // Free-launch rule: only tested, approved, non-AI courses are published. AI-authored courses
    // can be reviewed and approved, but publishing stays blocked until this is explicitly turned on.
    'ai_courses_publish' => (bool) env('PMWAYPOINT_AI_COURSES_PUBLISH', false),

    // Full path to Poppler's pdftotext when it is not on the web server's PATH.
    'pdftotext_path' => env('PDFTOTEXT_PATH', 'pdftotext'),

    'signup_mobile_verification' => (bool) env('PMC_SIGNUP_MOBILE_VERIFICATION', false),
    'twilio_verify' => [
        'account_sid' => env('TWILIO_ACCOUNT_SID'),
        'auth_token' => env('TWILIO_AUTH_TOKEN'),
        'service_sid' => env('TWILIO_VERIFY_SERVICE_SID'),
    ],
    'terms_version' => env('PMC_TERMS_VERSION', '2026-10-29'),
    'privacy_version' => env('PMC_PRIVACY_VERSION', '2026-10-29'),
    // Legacy environment flag; versioned legal page publication now gates registration.
    'legal_documents_published' => (bool) env('PMC_LEGAL_DOCUMENTS_PUBLISHED', false),
    // Temporarily hide the legacy profile resume/import workspace.
    'profile_resume_imports_visible' => false, // Temporarily hidden; re-enable explicitly in source when approved.
    'payments_enabled' => (bool) env('PMC_PAYMENTS_ENABLED', false),
    // Temporary switch. Enable before production launch.
    'email_verification_required' => (bool) env('PMC_EMAIL_VERIFICATION_REQUIRED', false),
    // email = SMTP code, fixed = local 123456, off = local-only no code.
    // Outside local/testing, SignupVerificationMode always enforces email.
    // Legacy PMC_SIGNUP_EMAIL_CODE_REQUIRED is accepted if the mode is not set.
    'signup_verification_mode' => env(
        'PMC_SIGNUP_VERIFICATION_MODE',
        (bool) env('PMC_SIGNUP_EMAIL_CODE_REQUIRED', true) ? 'email' : 'off',
    ),
    // Set false to disable DOM virtualization while retaining safe cursor loading.
    'virtual_feed_enabled' => filter_var(env('PMC_VIRTUAL_FEED_ENABLED', true), FILTER_VALIDATE_BOOLEAN),
    'demo_content_enabled' => (bool) env('PMC_DEMO_CONTENT_ENABLED', true),
    // Optional existing local member to receive illustrative profile entries.
    'demo_profile_email' => env('PMC_DEMO_PROFILE_EMAIL'),
    // Local/testing grants. Never creates paid subscription or payment records.
    'temporary_paid_access_enabled' => (bool) env('PMC_TEMPORARY_PAID_ACCESS_ENABLED', true),
    // Explicit owner-controlled opt-in for complimentary membership access,
    // including production. Disabled by default; do not confuse with checkout.
    'self_service_complimentary_access_enabled' => (bool) env('PMC_SELF_SERVICE_COMPLIMENTARY_ACCESS_ENABLED', false),
    // Optional demo-only switching after signup. Leave off for administrator-controlled terms.
    'self_service_complimentary_switching_enabled' => (bool) env('PMC_SELF_SERVICE_COMPLIMENTARY_SWITCHING_ENABLED', false),
    // Existing dated grants remain valid when signup/switching are closed.
    'admin_complimentary_grants_enabled' => (bool) env('PMC_ADMIN_COMPLIMENTARY_GRANTS_ENABLED', true),
    'membership_notifications_enabled' => (bool) env('PMC_MEMBERSHIP_NOTIFICATIONS_ENABLED', true),
    'complimentary_access_suspended' => (bool) env('PMC_COMPLIMENTARY_ACCESS_SUSPENDED', false),
];
