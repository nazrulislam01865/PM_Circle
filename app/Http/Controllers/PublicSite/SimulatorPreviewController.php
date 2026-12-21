<?php

namespace App\Http\Controllers\PublicSite;

use App\Http\Controllers\Controller;
use App\Support\Admin\PublicPageContent;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

final class SimulatorPreviewController extends Controller
{
    public function __invoke(Request $request): Response
    {
        // Route registration fixes this identifier; never resolve an arbitrary content key.
        $key = match ($request->route()->getName()) {
            'simulators.project.public' => 'project',
            'simulators.business-analysis.public' => 'business-analysis',
            'simulators.capm.public' => 'capm',
            'simulators.pmi-acp.public' => 'pmi-acp',
            default => abort(404),
        };

        return self::render($key);
    }

    public static function render(string $key): Response
    {
        return Inertia::render('public/ComingSoon', PublicPageContent::load('simulator-previews')[$key]);
    }
}
