<?php

return [
    // Disabled until the operator registers the exact application callback with Google.
    'enabled' => filter_var(env('GOOGLE_AUTH_ENABLED', false), FILTER_VALIDATE_BOOL),
    // Enable only after the optional People API scopes are configured and approved.
    'signup_personal_import' => filter_var(env('GOOGLE_SIGNUP_PERSONAL_IMPORT', false), FILTER_VALIDATE_BOOL),
    'client_id' => env('GOOGLE_CLIENT_ID'),
    'client_secret' => env('GOOGLE_CLIENT_SECRET'),
    // Optional exact URI registered with Google. Retain the final slash when configured.
    // The service permits only its own named callback on APP_URL's origin.
    'redirect_uri' => env('GOOGLE_REDIRECT_URI') ?: env('GOOGLE_CALLBACK_URL') ?: env('GOOGLE_REDIRECT_URL'),
];
