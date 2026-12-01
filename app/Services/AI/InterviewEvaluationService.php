<?php

namespace App\Services\AI;

use RuntimeException;

/** Retained for old serialized jobs. New requests use the shared AI gateway. */
final class InterviewEvaluationService
{
    public function evaluate(string $question, string $answer, string $role, string $industry, string $experience): array
    {
        throw new RuntimeException('Legacy interview evaluation is retired. Use the configured AI review operation.');
    }
}
