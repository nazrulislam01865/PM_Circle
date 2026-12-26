<?php

/*
| Website translation. There are deliberately no environment values here: the provider, model,
| API key, budget and on/off switch are managed in Admin > AI Management > Website translation.
*/
return [
    'source' => 'en',

    // "script" is the writing system a real translation must contain.
    'locales' => [
        'en' => ['name' => 'English', 'label' => 'English', 'preference' => 'English'],
        'bn' => ['name' => 'Bangla (Bangladesh)', 'label' => 'বাংলা', 'preference' => 'বাংলা', 'script' => 'Bengali'],
    ],

    'about' => 'the screens of PMwaypoint, a learning, exam practice and community website for project management professionals in Bangladesh',

    // Always kept exactly as written, in Latin letters. Longest first.
    'glossary' => [
        'ITQAN Consulting', 'PMwaypoint', 'WAYPOINT', 'Instagram', 'Plus', 'Pro', 'PMI-ACP', 'PMBOK', 'LinkedIn', 'WhatsApp', 'Facebook', 'YouTube', 'Google',
        'Scrum', 'CAPM', 'ITQAN', 'bKash', 'PMP', 'CSM', 'PMI', 'PDF', 'ERP', 'AI',
    ],

    // Text written in PHP that appears only with some plan settings.
    'extra' => [
        'Not Included', 'Subject to individual access and AI allowance', 'Subject to configured access and AI allowance',
        'Refills are not available during this release.', 'Search and filter courses.',
        // Short labels the server sends to a page. Their Bangla is written by hand in bn.json.
        'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Evergreen',
    ],

    // Product words that must read the same on every screen.
    'terms' => [
        'bn' => [
            'Exam Simulator' => 'পরীক্ষার সিমুলেটর', 'Daily Challenge' => 'দৈনিক চ্যালেঞ্জ', 'Newsroom' => 'নিউজরুম', 'Community' => 'কমিউনিটি',
            'Interview Prep / Interview Preparation' => 'ইন্টারভিউ প্রস্তুতি', 'Résumé, the CV document (the verb "Resume" means continue: আবার শুরু করুন)' => 'রিজিউমে', 'Resume Builder' => 'রিজিউমে বিল্ডার',
            'Resume Assistant' => 'রিজিউমে সহকারী', 'Course' => 'কোর্স', 'Lesson' => 'পাঠ', 'Plan (membership)' => 'প্ল্যান', 'Credits' => 'ক্রেডিট', 'Feedback' => 'মতামত',
            'Log in / Sign in' => 'লগ ইন', 'Sign up / Register' => 'নিবন্ধন', 'Join free' => 'ফ্রি যোগ দিন', 'Dashboard' => 'ড্যাশবোর্ড', 'Post (community)' => 'পোস্ট', 'Project management' => 'প্রজেক্ট ম্যানেজমেন্ট',
        ],
    ],

    // One call returns at most 40 items and 5,000 tokens through the gateway.
    'batch' => ['items' => 30, 'characters' => 1800],

    'files' => [
        'messages' => resource_path('js/i18n/messages.json'),
        'dictionary' => resource_path('js/i18n'),
    ],
];
