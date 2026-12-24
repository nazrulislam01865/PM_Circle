<?php

namespace App\Http\Controllers\Settings;

use App\Domain\Community\Queries\GrowthConversations;
use App\Domain\Identity\Services\ContactPhone;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** Optional after signup: never replaces verification, plan selection or onboarding enforcement. */
final class GrowthProfileSetupController
{
    public function show(Request $request): Response
    {
        $input = $request->validate(['step' => ['sometimes', 'integer', 'between:1,4']]);
        $step = (int) ($input['step'] ?? 1);
        $member = $request->user()->loadMissing('profile');
        return Inertia::render('settings/GrowthProfileSetup', [
            'step' => $step,
            'value' => match ($step) {
                1 => $member->name,
                2 => $member->profile?->headline ?? '',
                3 => $member->profile?->editor_details['records']['interests'][0]['title'] ?? '',
                default => '',
            },
            'contact' => $step === 1 ? ContactPhone::form($member) : null,
            'topics' => $step === 3 ? GrowthConversations::topics() : [],
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $step = (int) $request->validate(['step' => ['required','integer','between:1,3']])['step'];
        $data = $request->validate(['value' => match ($step) {
            1 => ['required','string','max:255'],
            2 => ['present','nullable','string','max:180'],
            3 => ['present','nullable','string', Rule::in(GrowthConversations::topics())],
        }, ...($step === 1 ? ['phone' => ContactPhone::rules(), 'timezone' => ContactPhone::timezoneRules()] : [])], ContactPhone::messages());
        DB::transaction(function () use ($request,$step,$data): void {
            $member = User::query()->whereKey($request->user()->getKey())->lockForUpdate()->firstOrFail();
            $profile = $member->profile()->firstOrNew();
            if ($step === 1) {
                $member->name = $data['value'];
                ContactPhone::setTimezone($member, $data['timezone'] ?? null);
                $member->save();
                if (! $profile->exists) $profile->visibility = 'members_only';
                $profile->phone = $data['phone'];
                $profile->save();
                return;
            }
            if ($step === 2) $profile->headline = $data['value'] ?? '';
            elseif (!empty($data['value'])) {
                $details = $profile->editor_details ?? [];
                $interests = collect($details['records']['interests'] ?? []);
                $row = $interests->firstWhere('title',$data['value']) ?? ['title'=>$data['value']];
                $details['records']['interests'] = $interests->reject(fn($v)=>($v['title']??null)===$data['value'])->prepend($row)->values()->all();
                $profile->editor_details = $details;
            }
            $profile->save();
        }, 3);
        return redirect()->route('profile.growth.setup',['step'=>$step+1]);
    }
}
