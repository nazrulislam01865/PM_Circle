<?php

namespace App\Http\Controllers\PublicSite;

use App\Http\Controllers\Controller;
use App\Http\Requests\PublicSite\LaunchSubscriptionRequest;
use App\Models\LaunchSubscriber;
use App\Support\Admin\LaunchSettings;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Log;

final class ComingSoonController extends Controller
{
    public function index(Request $request): Response|RedirectResponse
    {
        if (config('launch.enabled') && config('launch.redirect_home')) {
            // Relative, temporary and uncached: stay on the current origin and allow rollback.
            $home = route('home', [], false);
            $query = $request->getQueryString();

            return new RedirectResponse($home.($query !== null ? '?'.$query : ''), 302, [
                'Cache-Control' => 'private, no-store',
            ]);
        }

        return response()->view('launch.index', LaunchSettings::publicPage())->withHeaders([
            // The public countdown must reflect updates to Admin’s launch setting.
            'Cache-Control' => 'no-store, private',
            'X-Robots-Tag' => 'noindex, nofollow',
        ]);
    }

    public function subscribe(LaunchSubscriptionRequest $request): JsonResponse|RedirectResponse
    {
        $data = $request->validated();
        $now = now();

        try {
            // One atomic statement, protected by a unique email index. A duplicate
            // submission cannot overwrite the details of an existing subscriber.
            LaunchSubscriber::query()->insertOrIgnore([
                'full_name' => $data['name'],
                'profession' => $data['profession'],
                'email' => $data['email'],
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        } catch (QueryException $exception) {
            // Do not log SQL bindings containing names, professions or email addresses.
            Log::warning('Launch subscriber storage unavailable.', ['sqlstate' => (string) $exception->getCode()]);
            $message = 'We could not save your request right now. Please try again shortly.';

            return $request->expectsJson()
                ? response()->json(['message' => $message], 503)->header('Cache-Control', 'no-store')
                : redirect()->to(route('launch.index').'#notify', 303)->withInput($request->only('name', 'profession', 'email'))->withErrors(['subscription' => $message]);
        }

        $message = 'Thank you! You are on the launch list. We will let you know when PMwaypoint is ready.';

        return $request->expectsJson()
            ? response()->json(['message' => $message])->header('Cache-Control', 'no-store')
            : redirect()->to(route('launch.index').'#notify', 303)->with('launch_status', $message);
    }
}
