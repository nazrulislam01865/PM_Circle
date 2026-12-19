<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\HomePageContent;
use App\Support\Admin\ModuleControl;
use App\Support\Admin\PageVisibility;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

final class PageVisibilityController extends Controller
{
    public function edit(): Response
    {
        $saved = PageVisibility::load();
        $pages = [];
        foreach (PageVisibility::PAGES as $key => [$group, $title, $paths]) {
            $pages[] = ['key' => $key, 'group' => $group, 'title' => $title, 'paths' => $paths,
                'parent' => PageVisibility::PARENTS[$key] ?? null, 'locked' => false, 'module' => ModuleControl::forPage($key),
                'enabled' => $saved['settings'][$key]['enabled'] ?? true,
                'reason' => $saved['settings'][$key]['reason'] ?? PageVisibility::DEFAULT_REASON];
        }
        foreach ([PageVisibility::PROTECTED, PageVisibility::UNAVAILABLE] as $index => $catalog) {
            foreach ($catalog as $key => [$group, $title, $paths, $note]) {
                $pages[] = ['key' => $key, 'group' => $group, 'title' => $title, 'paths' => $paths,
                    'enabled' => $index === 0, 'reason' => '', 'parent' => null, 'locked' => true, 'module' => null, 'note' => $note];
            }
        }
        $control = ModuleControl::editor();

        return Inertia::render('admin/PageVisibility', ['pages' => $pages, 'version' => $saved['version'],
            'modules' => $control['modules'], 'moduleVersion' => $control['version'], 'defaultModuleMessage' => ModuleControl::DEFAULT_MESSAGE]);
    }

    public function update(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'version' => ['required', 'integer', 'min:0'],
            'settings' => ['required', 'array:'.implode(',', array_keys(PageVisibility::PAGES))],
            'settings.*' => ['required', 'array:enabled,reason'],
            'settings.*.enabled' => ['required', 'boolean'],
            'settings.*.reason' => ['nullable', 'string', 'max:300'],
            // Only modules that were switched here are sent; they are the same switches as Module control.
            ...ModuleControl::validation('sometimes'),
            'module_version' => ['required_with:modules', 'integer', 'min:0'],
        ]);
        DB::transaction(function () use ($request, $validated): void {
            // Ensure a stable row exists before locking, including simultaneous first saves.
            HomePageContent::query()->insertOrIgnore(['key' => PageVisibility::KEY, 'content' => '{}', 'revision' => 0, 'created_at' => now(), 'updated_at' => now()]);
            $record = HomePageContent::query()->where('key', PageVisibility::KEY)->lockForUpdate()->firstOrFail();
            if ((int) $record->revision !== (int) $validated['version']) {
                throw ValidationException::withMessages(['version' => 'Another administrator updated these settings. Reload before saving.']);
            }
            $settings = $record->content ?? [];
            foreach ($validated['settings'] as $key => $value) {
                $settings[$key] = ['enabled' => (bool) $value['enabled'], 'reason' => trim($value['reason'] ?? '') ?: PageVisibility::DEFAULT_REASON];
            }
            $record->forceFill(['content' => $settings, 'revision' => (int) $record->revision + 1, 'updated_by' => $request->user()->getKey()])->save();
            if ($validated['modules'] ?? []) {
                ModuleControl::save($validated['modules'], (int) $validated['module_version'], $request->user());
            }
        }, 3);
        PageVisibility::clearCache();
        return to_route('admin.page-visibility.edit')->with('status', 'Page visibility saved.');
    }
}
