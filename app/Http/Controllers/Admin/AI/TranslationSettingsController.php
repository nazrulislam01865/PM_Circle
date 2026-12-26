<?php

namespace App\Http\Controllers\Admin\AI;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Translation\StaticDictionary;
use App\Domain\Translation\TranslationAi;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

final class TranslationSettingsController extends Controller
{
    public function index(Request $request, AiAdminAccess $access, TranslationAi $ai, StaticDictionary $dictionary): Response
    {
        $access->authorize($request->user(), 'ai.view_workspace');

        return Inertia::render('admin/TranslationSettings', [
            'connection' => fn () => $ai->status(),
            'coverage' => fn () => $dictionary->coverage('bn'),
        ]);
    }

    public function test(Request $request, AiAdminAccess $access, TranslationAi $ai): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_features');
        try {
            $tokens = $ai->test();
        } catch (AiFailure $failure) {
            throw ValidationException::withMessages(['connection' => TranslationAi::describe($failure->safeCode)]);
        }

        return response()->json(['message' => "The connection works. The test used $tokens tokens."]);
    }

    public function activate(Request $request, AiAdminAccess $access, TranslationAi $ai): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_features');
        $enabled = (bool) $request->validate(['enabled' => ['required', 'boolean']])['enabled'];
        $ai->activate($enabled, $request->user()->id);

        return response()->json(['message' => 'Website translation is '.($enabled ? 'on' : 'off').'.']);
    }
}
