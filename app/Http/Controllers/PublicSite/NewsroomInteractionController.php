<?php

namespace App\Http\Controllers\PublicSite;

use Illuminate\Support\Facades\DB;

/** Insights reactions, saves and comments for published Newsroom articles, kept in the newsletter_* tables. */
final class NewsroomInteractionController extends InsightInteractionController
{
    protected const STORE = 'newsletter';

    /** The Insights page switches do not apply to the Newsroom, so `$setting` is not used. */
    protected function article(string $slug, ?string $setting = null): object
    {
        abort_unless(config('newsletter.enabled'), 404);

        return DB::table('newsletter_issues')->where('slug', $slug)->where('status', 'published')->first(['id']) ?? abort(404);
    }
}
