<?php

namespace App\Domain\Interview;

/** Keyword extraction for question catalog matching only; never scores answers. */
final class PracticeRubric
{
    public static function keywords(string $text): array
    {
        $words = preg_split('/[^a-z]+/i', strtolower($text), -1, PREG_SPLIT_NO_EMPTY);
        return array_values(array_unique(array_filter($words, fn ($word) => strlen($word) >= 4 && !in_array($word, ['what','would','could','should','your','with','from','have','that','this','about','tell','describe','explain','into','when','which','were','been','their','they','project','role','answer','example','how','will','need','work','experience','management','manager'], true))));
    }
}
