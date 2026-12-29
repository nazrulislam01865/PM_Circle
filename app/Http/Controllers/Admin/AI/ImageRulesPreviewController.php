<?php

namespace App\Http\Controllers\Admin\AI;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\ImageRules;
use App\Domain\AI\Services\ImageRulesPreview;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Newsletter\Services\NewsletterAi;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Shows the prompt that unsaved image settings produce (free), or renders one paid test image. */
final class ImageRulesPreviewController extends Controller
{
    private const SAMPLES = [
        'priorities' => 'Managing conflicting priorities between two teams that need the same specialist this week.',
        'delay' => 'A supplier delay threatens a launch date and the project manager must replan the work.',
        'stakeholder' => 'A key stakeholder asks for a late change shortly before a release.',
        'ai-adoption' => 'A project office introduces AI assistance into weekly status reporting.',
    ];

    public function __invoke(Request $request, AiAdminAccess $access, ImageRulesPreview $preview): JsonResponse
    {
        $module = str_contains((string) $request->route()->getName(), 'newsletter') ? 'newsletter' : 'daily';
        if ($module === 'daily') {
            $access->authorize($request->user(), 'ai.manage_editorial');
        }
        $data = $request->validate(ImageRules::validation('image_rules') + [
            'instructions' => ['nullable', 'string', 'max:4000'],
            'sample' => ['required', Rule::in(array_keys(self::SAMPLES))],
            'seed' => ['required', 'integer', 'between:0,1000'],
            'generate' => ['required', 'boolean'],
        ]);
        $prompt = 'Create one original cover illustration for a professional project-management '.($module === 'newsletter' ? 'article' : 'learning scenario').'. '
            .'Subject: '.self::SAMPLES[$data['sample']].' '
            .'No text, letters, numbers, logos, watermarks or identifiable real people.'
            .ImageRules::prompt($data['image_rules'], (int) $data['seed'], (string) ($data['instructions'] ?? ''));
        if (! $data['generate']) {
            return response()->json(['prompt' => $prompt]);
        }
        try {
            $result = $preview->generate($prompt, $module === 'newsletter' ? NewsletterAi::WRITE : 'scenario_generate');
        } catch (AiFailure $failure) {
            return response()->json(['message' => 'The test image could not be generated ('.$failure->safeCode.'). Check the image connection.'], 422);
        }

        return response()->json(['prompt' => $prompt] + $result);
    }
}
