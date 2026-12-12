<?php

namespace App\Domain\AI\Services;

final class ScenarioAssessmentFeedback
{
    /** Attach trusted rubric descriptions and maximums, in the approved order. */
    public static function withRubric(array $feedback, array $rubric): array
    {
        $scores = array_column($feedback['criteria'] ?? [], null, 'key');
        if (! $scores || ! $rubric) {
            return $feedback;
        }

        $criteria = [];
        foreach ($rubric as $definition) {
            $key = $definition['key'];
            if (! isset($scores[$key])) {
                continue;
            }
            $criteria[] = array_replace($scores[$key], [
                'description' => $definition['description'],
                'max_points' => (int) $definition['max_points'],
            ]);
            unset($scores[$key]);
        }
        $feedback['criteria'] = array_merge($criteria, array_values($scores));

        return $feedback;
    }
}
