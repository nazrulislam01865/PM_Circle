<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateSiteBrandingRequest;
use App\Models\HomePageContent;
use App\Support\Admin\SiteBranding;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

final class SiteBrandingController extends Controller
{
    public function edit(): Response
    {
        return Inertia::render('admin/SiteBranding', ['identity' => SiteBranding::load()]);
    }

    public function update(UpdateSiteBrandingRequest $request): RedirectResponse
    {
        $data = $request->validated();
        $uploaded = [];

        try {
            foreach (['logo', 'favicon', 'footer_logo'] as $field) {
                if ($request->hasFile($field)) {
                    $path = $request->file($field)->storePublicly('branding', 'public');
                    if (! $path) {
                        throw ValidationException::withMessages([$field => 'Upload failed. Please try again.']);
                    }
                    $uploaded[$field] = $path;
                }
            }

            DB::transaction(function () use ($request, $data, $uploaded): void {
                // Insert the singleton if absent, then lock it for concurrent edits.
                DB::table('home_page_contents')->insertOrIgnore([
                    'key' => SiteBranding::KEY, 'content' => '{}', 'revision' => 0,
                    'created_at' => now(), 'updated_at' => now(),
                ]);
                $record = HomePageContent::query()->where('key', SiteBranding::KEY)->lockForUpdate()->firstOrFail();
                if ((int) $record->revision !== (int) $data['revision']) {
                    throw ValidationException::withMessages(['revision' => 'Branding changed in another session. Reload before saving.']);
                }
                $content = $record->content ?? [];
                foreach (['logo', 'favicon', 'footer_logo'] as $field) {
                    if ($request->boolean('reset_'.$field)) {
                        unset($content[$field.'_path']);
                    } elseif (isset($uploaded[$field])) {
                        $content[$field.'_path'] = $uploaded[$field];
                    }
                }
                $content['logo_mode'] = empty($content['logo_path']) ? 'symbol' : 'wordmark';
                $record->forceFill(['content' => $content, 'revision' => $record->revision + 1,
                    'updated_by' => $request->user()->getKey()])->save();
            }, 3);
        } catch (Throwable $exception) {
            // Only delete uploads from this unsuccessful request, never a previously published asset.
            foreach ($uploaded as $path) {
                Storage::disk('public')->delete($path);
            }
            throw $exception;
        }

        SiteBranding::clearCache();
        // Branding is already committed; an unavailable filesystem must not undo the update.
        try {
            \App\Support\ErrorPages::syncBranding();
        } catch (Throwable $exception) {
            report($exception);
        }

        return to_route('admin.branding.edit')->with('status', 'Site branding updated.');
    }
}
