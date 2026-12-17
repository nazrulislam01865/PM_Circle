<?php

namespace App\Http\Controllers\Admin;

use App\Domain\Identity\Services\ResumeBuilderTemplates;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UploadResumeTemplateRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

final class ResumeTemplateController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('admin/ResumeTemplates', ['templates' => ResumeBuilderTemplates::catalog()]);
    }

    public function analyze(UploadResumeTemplateRequest $request, \App\Services\Resume\NativeWordTemplate $engine, \App\Services\Resume\NativeWordRender $render): JsonResponse
    {
        try {
            $file = $request->file('template');
            $analysis = $engine->analyze($file->getRealPath(), pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME));
            $sample = $render->sample($analysis);
            return response()->json(['definition' => $analysis['definition'], 'mode' => $analysis['mode'], 'report' => $analysis['report'], 'manifest' => $analysis['manifest'], 'pdf' => base64_encode($sample['pdf'])])->header('Cache-Control', 'private, no-store');
        } catch (\InvalidArgumentException|\RuntimeException $exception) {
            throw ValidationException::withMessages(['template' => $exception->getMessage()]);
        }
    }

    public function asset(\Illuminate\Http\Request $request, string $template, string $asset, \App\Services\Resume\NativeWordRender $render): \Illuminate\Http\Response
    {
        if ($request->routeIs('admin.*')) abort_unless(\App\Support\Admin\StaffAccess::allows($request->user(), 'resume_templates.view'), 403);
        $definition = collect(ResumeBuilderTemplates::catalog())->firstWhere('id', $template);
        abort_unless(($definition['style'] ?? null) === 'native-word', 404);
        $file = $asset === 'thumbnail' ? 'thumbnail.png' : 'sample.pdf';
        $disk = \Illuminate\Support\Facades\Storage::disk('local');
        $path = $render->key($template).'/'.$file;
        abort_unless($disk->exists($path), 404);
        return response($disk->get($path), 200, ['Content-Type' => $asset === 'thumbnail' ? 'image/png' : 'application/pdf', 'Cache-Control'=>'private, max-age=300', 'X-Content-Type-Options'=>'nosniff']);
    }

    public function destroy(\Illuminate\Http\Request $request, string $template): RedirectResponse
    {
        abort_unless(\App\Support\Admin\StaffAccess::allows($request->user(), 'resume_templates.view') && \App\Support\Admin\StaffAccess::allows($request->user(), 'resume_templates.delete'), 403);
        if ($template === ResumeBuilderTemplates::DEFAULT) {
            throw ValidationException::withMessages(['template' => 'The default template cannot be deleted.']);
        }
        $definition = collect(ResumeBuilderTemplates::catalog())->firstWhere('id', $template);
        abort_unless($definition, 404);
        // Archive rather than discard configuration or member data. Built-in presets get a tombstone.
        DB::table('resume_builder_templates')->upsert([[
            'template_key' => $template,
            'definition' => json_encode($definition, JSON_THROW_ON_ERROR),
            'created_by' => $request->user()->getKey(),
            'created_at' => now(),
            'updated_at' => now(),
            'archived_at' => now(),
        ]], ['template_key'], ['archived_at', 'updated_at']);

        return to_route('admin.resume-templates.index')->with('status', 'Resume template deleted from the catalog.');
    }

    public function store(UploadResumeTemplateRequest $request, \App\Services\Resume\NativeWordTemplate $engine, \App\Services\Resume\NativeWordRender $render): RedirectResponse
    {
        try {
            $file = $request->file('template');
            $analysis = $engine->analyze($file->getRealPath(), $request->validated('name'));
            $definition = $analysis['definition'];
            $definition['category'] = $request->validated('category');
            $definition['description'] = $request->validated('description');
            $definition['source_sha256'] = $analysis['source_sha256'];
            $sample = $render->sample($analysis);
        } catch (\InvalidArgumentException|\RuntimeException $exception) {
            throw ValidationException::withMessages(['template' => $exception->getMessage()]);
        }
        $disk = \Illuminate\Support\Facades\Storage::disk('local');
        $key = $render->key($definition['id']);
        try {
            $sourceBytes = file_get_contents($file->getRealPath());
            if (!is_string($sourceBytes) || !hash_equals($analysis['source_sha256'], hash('sha256', $sourceBytes)) || !$disk->put($key.'/source.docx', $sourceBytes, 'private')) throw new \RuntimeException('Unable to store the original template.');
            $manifestPath = $key.'/manifest.json';
            $analysis['manifest']['source']['path'] = $key.'/source.docx';
            if (!$disk->put($manifestPath, json_encode($analysis['manifest'], JSON_THROW_ON_ERROR), 'private')) throw new \RuntimeException('Unable to store the template manifest.');
            foreach (['template.docx'=>'template', 'sample.pdf'=>'pdf', 'thumbnail.png'=>'thumbnail'] as $file => $value) {
                if (!$disk->put($key.'/'.$file, $sample[$value], 'private')) throw new \RuntimeException('Unable to store the template.');
            }
            DB::table('resume_builder_templates')->insert([
                'template_key'=>$definition['id'], 'definition'=>json_encode($definition, JSON_THROW_ON_ERROR), 'source_path'=>$key.'/source.docx', 'source_sha256'=>$analysis['source_sha256'], 'analysis_report'=>json_encode($analysis['report'], JSON_THROW_ON_ERROR), 'manifest_path'=>$manifestPath,
                'created_by'=>$request->user()->getKey(), 'created_at'=>now(), 'updated_at'=>now(),
            ]);
        } catch (\Throwable $exception) {
            $disk->deleteDirectory($key);
            report($exception);
            throw ValidationException::withMessages(['template'=>'Unable to publish the Word template. Please try again.']);
        }
        return to_route('admin.resume-templates.index')->with('status', 'Resume template published.');
    }
}
