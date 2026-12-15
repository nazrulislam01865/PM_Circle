<?php

namespace App\Http\Controllers\Admin;

use App\Domain\Identity\Services\ResumeBuilderTemplates;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UploadResumeTemplateRequest;
use App\Services\Resume\ResumeCatalogTemplateImport;
use App\Services\Resume\ResumeTextExtractor;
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

    public function analyze(UploadResumeTemplateRequest $request, ResumeCatalogTemplateImport $import, ResumeTextExtractor $extractor): JsonResponse
    {
        $file = $request->file('template');
        try {
            if (strtolower($file->getClientOriginalExtension()) === 'json') {
                $result = ['definition' => $import->fromJson($file->get()), 'mode' => 'json', 'warnings' => []];
            } else {
                $text = $extractor->extractTemplate($file->getRealPath(), 'docx');
                $result = $import->fromText($text, pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME));
            }
        } catch (\JsonException|\InvalidArgumentException|\RuntimeException $exception) {
            throw ValidationException::withMessages(['template' => $exception->getMessage()]);
        }

        return response()->json($result)->header('Cache-Control', 'no-store');
    }

    public function store(UploadResumeTemplateRequest $request, ResumeCatalogTemplateImport $import): RedirectResponse
    {
        try {
            $definition = $import->fromJson($request->input('definition') ?? $request->file('template')->get());
        } catch (\JsonException|\InvalidArgumentException $exception) {
            throw ValidationException::withMessages(['template' => 'Invalid template: '.$exception->getMessage()]);
        }

        $inserted = DB::table('resume_builder_templates')->insertOrIgnore([
            'template_key' => $definition['id'],
            'definition' => json_encode($definition, JSON_THROW_ON_ERROR),
            'created_by' => $request->user()->getKey(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        if (! $inserted) {
            throw ValidationException::withMessages(['template' => 'This template ID already exists. Use a new ID to publish a new version.']);
        }

        return to_route('admin.resume-templates.index')->with('status', 'Resume template published.');
    }
}
