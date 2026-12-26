<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdatePublicPageRequest;
use App\Http\Requests\Admin\UploadHomepageImageRequest;
use App\Models\HomePageContent;
use App\Support\Admin\PublicPageContent;
use App\Support\Admin\AiPublicImage;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

final class PublicPageController extends Controller
{
    public function edit(Request $request, string $page): Response|RedirectResponse
    {
        if ($page === 'trends') return to_route('admin.public-pages.edit', ['page'=>'insights'] + $request->query(), 301);
        $page = $page === 'insights' ? 'trends' : $page;
        $record = HomePageContent::query()->where('key', PublicPageContent::key($page))->first();
        $content = PublicPageContent::resolve($page, $record?->content ?? []);
        $section = $request->query('section', array_key_first($content));
        if ($page === 'explore-ai') unset($content['stats']);
        abort_unless(is_string($section) && array_key_exists($section, $content), 404);
        $sectionMeta = PublicPageContent::SECTION_PAGES[$page] ?? null;
        $sectionKeys = array_keys($content);
        $imageSections = array_values(array_filter($sectionKeys, fn ($key) => PublicPageContent::hasManagedImage($page, $key)));
        return Inertia::render('admin/PublicPageEditor', [
            'page' => $page, 'section' => $section, 'content' => $content[$section], 'version' => (int) ($record?->revision ?? 0),
            'comparisonPlans' => $page === 'compare-plans' && array_key_exists('rows', $content[$section])
                ? \App\Models\Plan::query()->whereNotIn('code', \App\Domain\Billing\Queries\MembershipCatalog::BUILT_INS)->orderBy('id')->get(['code','name']) : [],
            'registeredPage' => $sectionMeta, 'sectionKeys' => $sectionKeys, 'imageSections' => $imageSections,
            'flash' => ['status' => $request->session()->get('status')],
            'mediaFields' => array_values(array_filter(array_keys($content[$section]), fn ($key) =>
                PublicPageContent::isMediaField($key, PublicPageContent::defaults($page)[$section][$key])
                && !(in_array($page, ['explore-ai', 'ai-resume-assistant'], true) && $key === 'image'
                    && in_array($section, ['banner', 'experience'], true)))),

        ]);
    }

    public function uploadMedia(UploadHomepageImageRequest $request): JsonResponse
    {
        $path = $request->file('image')->storePublicly('homepage', 'public');

        return response()->json(['url' => Storage::disk('public')->url($path)]);
    }

    public function update(UpdatePublicPageRequest $request, string $page, string $section): RedirectResponse
    {
        $page = $page === 'insights' ? 'trends' : $page;
        abort_if($page === 'explore-ai' && $section === 'stats', 404);
        $data = $request->validated();
        DB::transaction(function () use ($request, $page, $section, $data): void {
            $key = PublicPageContent::key($page);
            // Create a revision-zero row atomically, even when two admins first save concurrently.
            DB::table('home_page_contents')->insertOrIgnore(['key' => $key, 'content' => '{}', 'revision' => 0, 'created_at' => now(), 'updated_at' => now()]);
            $record = HomePageContent::query()->where('key', $key)->lockForUpdate()->firstOrFail();
            if ((int) $record->revision !== (int) $data['version']) throw ValidationException::withMessages(['version' => 'This page changed. Reload before saving.']);
            $content = $record->content ?? [];
            foreach (PublicPageContent::defaults($page)[$section] as $field => $default) {
                if (is_bool($default)) $data['content'][$field] = (bool) $data['content'][$field];
            }
            if (in_array($page, ['explore-ai', 'ai-resume-assistant'], true)) {
                AiPublicImage::validateSection($page, $section, $data['content'], PublicPageContent::resolve($page, $content)[$section]);
            }
            $content[$section] = array_replace(PublicPageContent::resolve($page, $content)[$section], $data['content']);
            if ($page === 'explore-ai') $content['_currentSections'][$section] = true;
            $record->forceFill(['content' => $content, 'revision' => $record->revision + 1, 'updated_by' => $request->user()->id])->save();
        }, 3);
        PublicPageContent::clear($page);
        return to_route('admin.public-pages.edit', ['page' => $page === 'trends' ? 'insights' : $page, 'section' => $section])->with('status', 'Page section saved.');
    }
}
