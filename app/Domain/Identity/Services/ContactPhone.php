<?php

namespace App\Domain\Identity\Services;

use App\Domain\Notifications\ActivityPreferences;
use App\Models\User;
use Closure;
use Illuminate\Validation\Rule;

/** The member's private contact number and the time zone chosen with its country. */
final class ContactPhone
{
    public static function rules(): array
    {
        return ['required', 'string', 'max:32', static function (string $attribute, mixed $value, Closure $fail): void {
            if (! is_string($value)) return;
            if (! preg_match('/^\+[()\d\s.-]+$/D', $value)) {
                $fail('Enter the phone number using digits only, with its country code.');
                return;
            }
            $digits = preg_replace('/\D/', '', $value);
            if (str_starts_with($digits, '880') && ! preg_match('/^8801[3-9]\d{8}$/D', $digits)) {
                $fail('Enter a valid Bangladesh mobile number, for example 1712 345678.');
            } elseif (strlen($digits) < 8 || strlen($digits) > 15) {
                $fail('Enter a complete phone number for the selected country.');
            }
        }];
    }

    public static function messages(): array
    {
        return ['phone.required' => 'Add your contact number to save your profile.', 'timezone.in' => 'Choose a time zone from the list.'];
    }

    /** @return list<string> */
    public static function timezones(): array
    {
        return [...array_values(array_unique(array_merge(...array_column(config('phone_countries'), 3)))), 'UTC'];
    }

    public static function timezoneRules(): array
    {
        return ['sometimes', 'required', 'string', Rule::in(self::timezones())];
    }

    /** Data the phone field needs. A null time zone means the member never chose one. */
    public static function form(User $user): array
    {
        $stored = $user->account_preferences ?? [];

        return [
            'phone' => $user->profile?->phone ?? '',
            'timezone' => isset($stored['timezone']) ? ActivityPreferences::timezone($stored) : null,
            'countries' => array_map(static fn (array $row): array => [
                'iso' => $row[0], 'name' => $row[1], 'dial' => $row[2], 'zones' => $row[3],
            ], config('phone_countries')),
        ];
    }

    /** The caller saves the user inside its own transaction. */
    public static function setTimezone(User $user, ?string $timezone): void
    {
        if ($timezone === null) return;
        $user->account_preferences = array_replace($user->account_preferences ?? [], ['timezone' => $timezone]);
    }
}
