<?php

namespace App\Rules;

use App\Services\Learning\QuestionAnswers;
use Closure;
use Illuminate\Contracts\Validation\DataAwareRule;
use Illuminate\Contracts\Validation\ValidationRule;

/** A saved example may keep its retired type; new examples must use active types. */
final class ActivePublicQuestionType implements DataAwareRule, ValidationRule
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
        $index = explode('.', $attribute)[2] ?? '';
        $id = $this->data['presentation']['practice_examples'][$index]['id'] ?? null;
        if (is_string($id) && in_array($value, QuestionAnswers::TYPES, true)
            && ($this->historic[$id] ?? null) === $value
            && count(array_filter($this->data['presentation']['practice_examples'] ?? [], fn ($row) => is_array($row) && ($row['id'] ?? null) === $id)) === 1) return;
        $fail('Select an active question type from Master Data.');
    }
}
