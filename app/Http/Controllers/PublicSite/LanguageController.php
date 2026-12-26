<?php

namespace App\Http\Controllers\PublicSite;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\PageLanguage;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

final class LanguageController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $language = $request->validate(['language' => ['required', 'string', Rule::in(array_keys(config('translation.locales')))]])['language'];
        if ($request->user()) {
            DB::transaction(function () use ($request, $language): void {
                $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
                $user->account_preferences = [...($user->account_preferences ?? []), 'language' => config("translation.locales.$language.preference")];
                $user->save();
            });
        }

        return response()->noContent()->cookie(PageLanguage::COOKIE, $language, 60 * 24 * 365);
    }
}
