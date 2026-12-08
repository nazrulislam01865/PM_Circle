<?php

// Shared copy and action definitions for Laravel, Inertia and web-server fallbacks.
return [
    403 => ['title' => 'Access Denied', 'description' => "You don't have permission to access this page.", 'actions' => ['home', 'back']],
    404 => ['title' => 'Page Not Found', 'description' => 'The page you are looking for may have been moved or no longer exists.', 'actions' => ['home', 'courses']],
    405 => ['title' => 'Method Not Allowed', 'description' => 'The request method is not allowed for this page.', 'actions' => ['back', 'home']],
    419 => ['title' => 'Session Expired', 'description' => 'Your session has expired for your security. Please refresh the page to continue.', 'actions' => ['refresh', 'signin']],
    429 => ['title' => 'Too Many Requests', 'description' => "You've made too many requests in a short period. Please try again later.", 'actions' => ['later', 'home']],
    500 => ['title' => 'Internal Server Error', 'description' => "Something went wrong on our end. We're working to fix it. Please try again in a few moments.", 'actions' => ['retry', 'home']],
    502 => ['title' => 'Bad Gateway', 'description' => "We couldn't get a valid response from our server. Please try again.", 'actions' => ['retry', 'home']],
    503 => ['title' => 'Service Unavailable', 'description' => "PMwaypoint is temporarily unavailable due to maintenance. We'll be back shortly.", 'actions' => ['check', 'home']],
    504 => ['title' => 'Gateway Timeout', 'description' => 'The server took too long to respond. Please try again.', 'actions' => ['retry', 'home']],
];
