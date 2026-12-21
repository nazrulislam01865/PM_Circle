<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Services\Learning\CatalogSettings;
use App\Support\Presentation\SectionArtwork;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

final class LearningCatalogSettingsController extends Controller
{
    public function edit(Request $request, CatalogSettings $settings): Response
    {
        abort_unless($request->user()?->is_admin, 403);
        return Inertia::render('admin/LearningCatalogSettings', ['settings' => array_diff_key($settings->get(), ['detail_button' => true]), 'sections' => CatalogSettings::SECTION_GROUPS, 'flash' => ['status' => $request->session()->get('status')]]);
    }

    public function update(Request $request, CatalogSettings $settings): RedirectResponse
    {
        abort_unless($request->user()?->is_admin, 403);
        $rules = [];
        $sectionFields = array_flip(array_merge(...array_values(CatalogSettings::SECTION_GROUPS)));
        foreach (CatalogSettings::DEFAULTS as $key => $value) {
            if (in_array($key, ['fallback_cover','fallback_icon'], true)) {
                $rules[$key.'_file'] = SectionArtwork::RULES;
                $rules[$key.'_remove'] = ['sometimes','boolean'];
                continue;
            }
            if ($key === 'detail_button') {
                continue; // Retired homepage control; preserve its stored value, not a public editor.
            }
            $rules[$key] = is_bool($value) ? ['required', 'boolean'] : ['required', 'string', str_contains($key, 'description') ? 'max:500' : 'max:120'];
            if (isset($sectionFields[$key])) {
                array_unshift($rules[$key], 'sometimes'); // Allow already-open older forms without resetting new copy.
            }
        }
        $data = $request->validate($rules);
        foreach (['fallback_cover', 'fallback_icon'] as $key) {
            $file = $request->file($key.'_file');
            if ($file) {
                $data[$key] = SectionArtwork::store($file, 'courses');
            } elseif ($request->boolean($key.'_remove')) {
                $data[$key] = '';
            }
            unset($data[$key.'_file'], $data[$key.'_remove']);
        }
        $settings->save([...$settings->get(), ...$data]);
        return back()->with('status', 'Browse Courses settings saved.');
    }
}
