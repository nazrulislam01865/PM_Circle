<?php

namespace Tests\Unit\Learning;

use App\Services\Learning\QuestionAnswers;
use PHPUnit\Framework\TestCase;

final class QuestionAnswersTest extends TestCase
{
    public function test_choice_answers_are_deterministic(): void
    {
        $options = ['A' => 'One', 'B' => 'Two', 'C' => 'Three', 'D' => 'Four'];
        $single = QuestionAnswers::prepare(['options' => $options, 'correct_option' => 'B']);
        self::assertTrue(QuestionAnswers::grade($single, 'B'));
        self::assertFalse(QuestionAnswers::grade($single, 'A'));
        $multi = QuestionAnswers::prepare(['question_type' => 'multiple_choice', 'options' => $options, 'correct_option' => 'C,A']);
        self::assertSame('A,C', $multi['correct_option']);
        self::assertTrue(QuestionAnswers::grade($multi, 'C,A'));
        self::assertFalse(QuestionAnswers::grade($multi, 'A'));
        self::assertFalse(QuestionAnswers::grade($multi, 'A,A,C'));
        self::assertFalse(QuestionAnswers::grade($multi, 'A,B,C'));
        $boolean = QuestionAnswers::prepare(['question_type' => 'true_false', 'correct_option' => 'B']);
        self::assertSame(['A' => 'True', 'B' => 'False'], $boolean['options']);
        self::assertTrue(QuestionAnswers::grade($boolean, 'B'));
    }

    public function test_text_numeric_and_self_review_answers(): void
    {
        $fill = ['question_type' => 'fill_blank', 'correct_option' => "Sprint Goal\nGoal"];
        self::assertTrue(QuestionAnswers::grade($fill, ' sprint  goal '));
        self::assertFalse(QuestionAnswers::grade($fill, 'Sprint Backlog'));
        $number = ['question_type' => 'numeric', 'correct_option' => '00012345678901234567890.0100'];
        self::assertTrue(QuestionAnswers::grade($number, '12345678901234567890.01'));
        self::assertFalse(QuestionAnswers::grade($number, '12345678901234567890.02'));
        self::assertFalse(QuestionAnswers::validAnswer($number, '10%'));
        self::assertNull(QuestionAnswers::grade(['question_type' => 'open_ended', 'correct_option' => 'Example'], 'My answer'));
        self::assertNull(QuestionAnswers::grade(['question_type' => 'open_ended'], null));
        self::assertFalse(QuestionAnswers::grade($fill, null));
    }
    public function test_each_incorrect_choice_requires_its_own_explanation_in_the_new_format(): void
    {
        $options = ['A' => 'One', 'B' => 'Two', 'C' => 'Three', 'D' => 'Four'];
        $question = ['options' => $options, 'correct_option' => 'B', 'explanation' => 'Legacy correct reason', 'option_explanations' => ['A' => 'Reason A', 'B' => '', 'C' => 'Reason C', 'D' => 'Reason D']];
        self::assertSame([], QuestionAnswers::errors($question));
        self::assertSame(['A'=>'Reason A', 'C'=>'Reason C', 'D'=>'Reason D'], QuestionAnswers::prepare($question)['option_explanations']);
        $question['option_explanations']['C'] = '';
        self::assertArrayHasKey('option_explanations.C', QuestionAnswers::errors($question));
        $question['option_explanations']['C'] = str_repeat('x', 10001);
        self::assertArrayHasKey('option_explanations.C', QuestionAnswers::errors($question));
        self::assertSame([], QuestionAnswers::errors(['question_type'=>'multiple_choice','options'=>$options,'correct_option'=>'A,C','explanation'=>'Legacy correct reason','option_explanations'=>['B'=>'Reason B','D'=>'Reason D']]));
        self::assertArrayHasKey('option_explanations.D', QuestionAnswers::errors(['question_type'=>'multiple_choice','options'=>$options,'correct_option'=>'A,C','option_explanations'=>['B'=>'Reason B']]));
        self::assertSame([], QuestionAnswers::errors(['question_type'=>'true_false','correct_option'=>'B','explanation'=>'Legacy correct reason','option_explanations'=>['A'=>'Why True is wrong']]));
        self::assertArrayHasKey('option_explanations.A', QuestionAnswers::errors(['question_type'=>'true_false','correct_option'=>'B','option_explanations'=>[]]));
        self::assertSame([], QuestionAnswers::errors(['options'=>$options,'correct_option'=>'B']));
        self::assertNull(QuestionAnswers::prepare(['question_type'=>'numeric','correct_option'=>'12','option_explanations'=>['A'=>'Old choice']])['option_explanations']);
    }
    public function test_new_choice_explanations_need_no_duplicate_general_feedback(): void
    {
        $data = ['question_type' => 'true_false', 'correct_option' => 'A', 'option_explanations' => ['A'=>'True reason','B'=>'False reason']];
        self::assertSame([], QuestionAnswers::errors($data));
        $data['option_explanations']['A'] = '';
        self::assertArrayHasKey('option_explanations.A', QuestionAnswers::errors($data));
        $data['option_explanations']['A'] = 'True reason';
        self::assertArrayHasKey('kind', QuestionAnswers::errors([...$data, 'kind'=>'question', 'scenario_text'=>'Scenario text']));
        $standard = QuestionAnswers::prepare([...$data, 'kind'=>'question', 'scenario_text'=>null, 'scenario_video_url'=>null]);
        self::assertNull($standard['scenario_text']);
        self::assertNull($standard['scenario_video_url']);
        $scenario = QuestionAnswers::prepare([...$data, 'kind'=>'scenario', 'scenario_text'=>'A real scenario']);
        self::assertSame('A real scenario', $scenario['scenario_text']);
    }
}
