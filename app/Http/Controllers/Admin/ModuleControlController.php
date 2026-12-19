<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Admin\ModuleControl;
use App\Support\Admin\PageVisibility;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

final class ModuleControlController extends Controller
{
    public function edit(): Response
    {
        ['modules' => $modules, 'version' => $version, 'record' => $saved] = ModuleControl::editor();

        return Inertia::render('admin/ModuleControl', [
            'modules' => $modules,
            'version' => $version,
            'defaultMessage' => ModuleControl::DEFAULT_MESSAGE,
            'signInMessage' => ModuleControl::SIGN_IN_MESSAGE,
            'updatedAt' => $saved?->updated_at?->toIso8601String(),
            'updatedBy' => $saved?->updated_by ? User::query()->whereKey($saved->updated_by)->value('name') : null,
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'version' => ['required', 'integer', 'min:0'],
            ...ModuleControl::validation(),
        ]);
        ModuleControl::save($validated['modules'], (int) $validated['version'], $request->user());
        PageVisibility::clearCache();

        return to_route('admin.module-control.edit')->with('status', 'Module settings saved.');
    }
}
