<?php

namespace App\Domain\Growth;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Recording is optional: a private activity tracking outage must not break public reading. */
final class GrowthArticleReads
{
    public static function record(Request $request, int $issueId): void
    {
        $user = $request->user();
        if (! $user || $user->is_admin || $user->status !== 'active' || $user->onboarding_step < 3 ||
            ! $request->isMethod('GET') || $request->headers->has('X-Inertia-Partial-Data') ||
            str_contains(strtolower($request->header('Purpose', '').' '.$request->header('Sec-Purpose', '')), 'prefetch')) {
            return;
        }
        try {
            DB::table('member_growth_article_reads')->insertOrIgnore([
                'user_id' => $user->id, 'issue_id' => $issueId, 'first_read_at' => now(),
            ]);
        } catch (\Throwable $e) {
            report($e);
        }
    }
}
