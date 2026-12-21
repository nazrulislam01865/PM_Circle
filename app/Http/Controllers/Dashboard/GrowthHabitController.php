<?php

namespace App\Http\Controllers\Dashboard;

use App\Domain\Growth\GrowthWorkspace;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class GrowthHabitController
{
    public function __invoke(Request $request, string $habit, GrowthWorkspace $workspace): RedirectResponse
    {
        $user = $request->user();
        abort_unless($workspace->allowed($user)[$habit] ?? false, 403);
        $validated = $request->validate(['checked' => ['required', 'boolean'], 'day' => ['required', 'date_format:Y-m-d']]);
        abort_if($validated['day'] !== now(config('app.timezone'))->toDateString(), 409, 'The day has changed. Refresh your checklist.');
        $key = ['user_id' => $user->id, 'day' => $validated['day'], 'habit' => $habit];
        if ($request->boolean('checked')) {
            DB::table('member_growth_habits')->insertOrIgnore($key);
        } else {
            DB::table('member_growth_habits')->where($key)->delete();
        }

        return to_route('dashboard', ['growth' => 'overview'], 303);
    }
}
