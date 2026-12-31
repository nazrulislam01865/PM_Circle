<?php

namespace App\Domain\Identity\Actions;

use App\Models\User;

class CompleteProfessionalProfile
{
    /** @param array<string, mixed> $data */
    public function execute(User $user, array $data): void
    {
        $personal = array_intersect_key($data, array_flip(['first_name', 'last_name', 'gender', 'date_of_birth']));
        if ($personal !== []) {
            $preferences = $user->account_preferences ?? [];
            $user->account_preferences = array_replace($preferences, [
                'signup_personal' => array_replace($preferences['signup_personal'] ?? [], $personal),
            ]);
        }
        // The same places the profile editor uses, so members see these on their profile.
        if (! empty($data['company']) && ! empty($data['profession'])) {
            $profile = $user->profile()->firstOrNew();
            $profile->role = trim($data['profession']);
            $profile->editor_details = [...($profile->editor_details ?? []), 'current_organization' => trim($data['company'])];
            $profile->save();
        }
        $user->update([
            'name' => ! empty($data['name']) ? trim($data['name']) : $user->name,
            'onboarding_step' => 2,
        ]);
    }
}
