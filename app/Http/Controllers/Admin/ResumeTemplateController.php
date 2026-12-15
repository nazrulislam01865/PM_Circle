<?php

namespace App\Http\Controllers\Admin;

use App\Domain\Identity\Services\ResumeBuilderTemplates;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UploadResumeTemplateRequest;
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

    public function store(UploadResumeTemplateRequest $request): RedirectResponse
    {
        try {
            $input = json_decode($request->file('template')->get(), true, 16, JSON_THROW_ON_ERROR);
            if (! is_array($input)) {
                throw new \InvalidArgumentException('Upload a JSON object.');
            }
            $definition = ResumeBuilderTemplates::validateDefinition($input);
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
