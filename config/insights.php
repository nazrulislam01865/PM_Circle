<?php

return [
    // Newsroom replaces Insights. While off, every Insights URL leads to Newsroom (or the Newsletter admin
    // area), and its schedules, jobs and paid AI requests stop. Stored articles and settings are kept.
    'enabled' => (bool) env('INSIGHTS_ENABLED', false),
];
