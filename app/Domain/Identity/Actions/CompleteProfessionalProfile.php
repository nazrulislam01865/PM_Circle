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
        $user->update([
            'name' => ! empty($data['name']) ? trim($data['name']) : $user->name,
            'onboarding_step' => 2,
        ]);
    }
}
