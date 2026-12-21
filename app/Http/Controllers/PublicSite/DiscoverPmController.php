<?php

namespace App\Http\Controllers\PublicSite;

use App\Support\Admin\PublicPageContent;
use Inertia\Inertia;
use Inertia\Response;

final class DiscoverPmController
{
    public function __invoke(): Response
    {
        return Inertia::render('public/DiscoverPm', ['pageCopy' => PublicPageContent::load('discover-pm-public')]);
    }
}
