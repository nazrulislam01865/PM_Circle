<?php

namespace App\Http\Controllers\PublicSite;

use App\Support\Admin\PublicPageContent;
use Inertia\Inertia;
use Inertia\Response;

final class PurchaseGuideController
{
    public function __invoke(): Response
    {
        return Inertia::render('public/HowToPurchase', ['content' => PublicPageContent::load('how-to-purchase'), 'policyFrame' => \App\Support\Legal\PublicPolicyFrame::for()]);
    }
}
