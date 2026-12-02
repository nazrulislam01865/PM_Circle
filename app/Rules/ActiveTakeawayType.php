<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\DataAwareRule;
use Illuminate\Contracts\Validation\ValidationRule;

final class ActiveTakeawayType implements DataAwareRule, ValidationRule
{
    private array $data = [];

    public function __construct(private array $active, private array $historic) {}

    public function setData(array $data): static
    {
        $this->data = $data;
        return $this;
    }

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (in_array($value, $this->active, true)) return;
        $index = explode('.', $attribute)[1] ?? '';
        $uid = $this->data['lessons'][$index]['uid'] ?? null;
        if (is_string($uid) && in_array($value, $this->historic[$uid] ?? [], true)) return;
        $fail('Select an active takeaway type from Master Data.');
    }
}
