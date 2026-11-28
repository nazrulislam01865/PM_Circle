<?php

namespace App\Http\Middleware;

use App\Domain\Billing\Services\ProfileCompletionRewardService;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

final class SyncProfileCompletionReward
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user || $user->is_admin || $user->onboarding_step < 3
            || ($request->routeIs('member.resume-assistant.save') && $request->input('action') === 'draft')) {
            return $next($request);
        }

        return DB::transaction(function () use ($request, $next, $user): Response {
            User::query()->lockForUpdate()->findOrFail($user->getKey());
            $response = $next($request);
            if ($response->getStatusCode() < 400) {
                app(ProfileCompletionRewardService::class)->forMember($user->fresh());
            }

            return $response;
        });
    }
}
