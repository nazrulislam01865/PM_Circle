<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateLaunchSettingsRequest;
use App\Models\LaunchSubscriber;
use App\Support\Admin\LaunchSettings;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

final class ComingSoonController extends Controller
{
    public function index(): Response
    {
        $subscribers = LaunchSubscriber::query()->orderByDesc('id')->paginate(25, [
            'id', 'full_name', 'profession', 'email', 'created_at',
        ]);

        $response = Inertia::render('admin/ComingSoon', [
            'launchAt' => LaunchSettings::launchAt()->format('Y-m-d\TH:i'),
            'timezone' => LaunchSettings::TIMEZONE,
            'updateUrl' => route('admin.coming-soon.update'),
            'previewUrl' => route('launch.index'),
            'subscribers' => $subscribers,
        ])->toResponse(request());
        $response->headers->set('Cache-Control', 'private, no-store');

        return $response;
    }

    public function update(UpdateLaunchSettingsRequest $request): RedirectResponse
    {
        $launchAt = CarbonImmutable::createFromFormat('!Y-m-d\TH:i', $request->validated('launch_at'), LaunchSettings::TIMEZONE);
        $now = now();

        // Keep the launch setting separate from every other website content key.
        DB::transaction(function () use ($launchAt, $request, $now): void {
            DB::table('home_page_contents')->insertOrIgnore([
                'key' => LaunchSettings::KEY, 'content' => '{}', 'revision' => 0,
                'created_at' => $now, 'updated_at' => $now,
            ]);
            DB::table('home_page_contents')->where('key', LaunchSettings::KEY)->update([
                'content' => json_encode(['launch_at' => $launchAt->toIso8601String()], JSON_THROW_ON_ERROR),
                'revision' => DB::raw('revision + 1'),
                'updated_by' => $request->user()->getKey(),
                'updated_at' => $now,
            ]);
        }, 3);

        return to_route('admin.coming-soon.index')->with('status', 'Launch date and time saved.');
    }
}
