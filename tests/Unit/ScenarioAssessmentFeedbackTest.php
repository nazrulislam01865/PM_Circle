<?php

namespace Tests\Unit;

use App\Domain\AI\Services\ScenarioAssessmentFeedback;
use PHPUnit\Framework\TestCase;

final class ScenarioAssessmentFeedbackTest extends TestCase
{
    public function test_feedback_uses_approved_descriptions_maximums_and_order_without_changing_scores(): void
    {
        $rubric = [
            ['key' => 'criterion_1797064141329_0', 'description' => 'Understanding & Relevance', 'max_points' => 2],
            ['key' => 'criterion_1797064142379_1', 'description' => 'Critical Thinking & Reasoning', 'max_points' => 3],
        ];
        $feedback = [
            'criteria' => [
                ['key' => $rubric[1]['key'], 'points' => 2, 'evidence' => 'Explains the risk.'],
                ['key' => $rubric[0]['key'], 'points' => 1, 'evidence' => 'Identifies the problem.', 'description' => 'Untrusted label', 'max_points' => 99],
            ],
            'total_score' => 3,
            'strengths' => ['Identifies uncertainty.'],
        ];
        $result = ScenarioAssessmentFeedback::withRubric($feedback, $rubric);

        self::assertSame('Understanding & Relevance', $result['criteria'][0]['description']);
        self::assertSame(2, $result['criteria'][0]['max_points']);
        self::assertSame(1, $result['criteria'][0]['points']);
        self::assertSame('Critical Thinking & Reasoning', $result['criteria'][1]['description']);
        self::assertSame(3, $result['criteria'][1]['max_points']);
        self::assertSame(2, $result['criteria'][1]['points']);
        self::assertSame($feedback['total_score'], $result['total_score']);
        self::assertSame($feedback['strengths'], $result['strengths']);
    }

    public function test_missing_historical_rubric_does_not_invent_names_or_maximums(): void
    {
        $feedback = ['criteria' => [['key' => 'old_key', 'points' => 1, 'evidence' => 'Evidence']], 'total_score' => 1];
        self::assertSame($feedback, ScenarioAssessmentFeedback::withRubric($feedback, []));
    }
}
