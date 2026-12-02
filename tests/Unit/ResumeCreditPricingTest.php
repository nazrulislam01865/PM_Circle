<?php

namespace Tests\Unit;

use App\Domain\AI\Services\ResumeCreditPricing;
use App\Domain\AI\Providers\ProviderSafety;
use PHPUnit\Framework\TestCase;

final class ResumeCreditPricingTest extends TestCase
{
    public function test_actual_tokens_round_once_and_never_exceed_hold(): void
    {
        self::assertSame(0, ResumeCreditPricing::charge(1000, 0));
        self::assertSame(1, ResumeCreditPricing::charge(450, 1));
        self::assertSame(1, ResumeCreditPricing::charge(1000, 1));
        self::assertSame(2, ResumeCreditPricing::charge(1001, 1));
        self::assertSame(3, ResumeCreditPricing::charge(1200, 2));
        self::assertSame(2, ResumeCreditPricing::settle(['generation_tokens' => 1500], 1, 10));
        self::assertSame(2, ResumeCreditPricing::settle(['generation_tokens' => 9999], 1, 2));
        self::assertSame(1, ResumeCreditPricing::settle(['input_tokens' => 500, 'output_tokens' => 100], 1, 8));
    }

    public function test_safety_usage_is_accounted_for_but_not_charged_to_the_member(): void
    {
        $result = (new ProviderSafety())->run(['_ai_feature_code' => 'resume_rewrite', 'context' => []],
            fn () => ['result' => ['suggested_text' => 'Improved', 'reason' => 'Advice'], 'input_tokens' => 1000, 'cached_tokens' => 0, 'output_tokens' => 250],
            fn () => ['result' => ['allowed' => true], 'input_tokens' => 2000, 'cached_tokens' => 0, 'output_tokens' => 100]);
        self::assertSame(5000, $result['input_tokens']);
        self::assertSame(450, $result['output_tokens']);
        self::assertSame(1250, $result['generation_tokens']);
        self::assertSame(2, ResumeCreditPricing::settle($result, 1, 10));
    }

    public function test_reservation_increases_with_context_and_is_zero_for_free_rate(): void
    {
        $small = ['subject_type' => 'resume_editor_draft', 'context' => ['resume_excerpt' => 'Sample']];
        $large = ['subject_type' => 'resume_editor_draft', 'context' => ['resume_excerpt' => str_repeat('a', 5000)]];
        self::assertGreaterThan(ResumeCreditPricing::hold($small, 'prompt', 1000, 1), ResumeCreditPricing::hold($large, 'prompt', 1000, 1));
        self::assertSame(0, ResumeCreditPricing::hold($large, 'prompt', 1000, 0));
    }
}
