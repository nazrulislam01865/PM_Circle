<?php

return [
    // Keep ordinary tests and local development reversible; default to the launch on deployed sites.
    'enabled' => filter_var(env('COMING_SOON_ENABLED', env('APP_ENV') !== 'testing'), FILTER_VALIDATE_BOOL),
    'launch_at' => env('COMING_SOON_LAUNCH_AT', '2027-01-01T00:00:00+06:00'),
];
