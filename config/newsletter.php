<?php

return [
    // Deployment switch. Setup and simulation work while off; generation, scheduling and the public page do not.
    'enabled' => (bool) env('NEWSLETTER_ENABLED', false),
    // Scheduled research starts this long before the publication slot.
    'lead_minutes' => min(180, max(5, (int) env('NEWSLETTER_LEAD_MINUTES', 20))),
    // A slot missed by more than this (for example during downtime) is never published late.
    'grace_minutes' => 30,
    // Consecutive failed scheduled runs that pause automation.
    'failure_limit' => 3,
];
