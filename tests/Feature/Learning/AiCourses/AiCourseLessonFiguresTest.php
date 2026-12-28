<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Domain\Learning\AiCourses\CourseRichFigures;
use App\Domain\Learning\AiCourses\CourseRichText;
use App\Domain\Learning\AiCourses\Jobs\GenerateLessonPicture;
use App\Domain\Learning\AiCourses\LessonPictures;
use App\Domain\Learning\AiCourses\LessonVisuals;
use App\Models\AiCourseDraft;
use App\Models\AiCourseLessonPicture;
use App\Models\AiCourseSettings;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class AiCourseLessonFiguresTest extends TestCase
{
    use RefreshDatabase;

    public function test_figures_are_saved_in_the_form_the_lesson_page_draws(): void
    {
        $text = CourseRichText::format("Compare them:\n\n| Risk | Impact |\n|---|---|\n| Delay | **High** |\n\nCHART: Example: hours | Design: 12 h | Build: 30 h\n\nFLOW: Risk cycle | Identify | Assess | Respond\n\nPICTURE: A site office with a wall plan", 5000);
        $this->assertStringContainsString("| Risk | Impact |\n| --- | --- |\n| Delay | **High** |", $text);
        $this->assertStringContainsString('[chart] Example: hours | Design: 12 h | Build: 30 h', $text);
        $this->assertStringContainsString('[flow] Risk cycle | Identify | Assess | Respond', $text);
        $this->assertStringContainsString('[picture] A site office with a wall plan', $text);
    }

    public function test_a_highlighted_formula_keeps_its_equals_sign(): void
    {
        $text = CourseRichText::format('==Score = probability × impact==. Keep it == clear.', 500);
        $this->assertMatchesRegularExpression('~^\[decor=[^\]]+\]Score = probability × impact\[/decor\]\. Keep it == clear\.$~u', $text);
    }

    public function test_made_up_numbers_and_unknown_links_are_not_presented_as_sources(): void
    {
        $sources = ['https://www.example.org/guide/'];
        $text = CourseRichText::format("STAT: 73% | of projects fail | Study\nSTAT: 1,200 | sites in the programme | Brief\n\nSee [the guide](https://example.org/guide) and [this](https://evil.test/x).\n[link=https://evil.test]x[/link] [image=/a,1,b]\n\nCHART: Hours | A: 1 h | B: 2 h", 5000, $sources, 'The programme covers 1200 sites.');
        $this->assertStringNotContainsString('73%', $text);
        $this->assertStringContainsString('[stat] 1,200 | sites in the programme | Brief', $text);
        $this->assertStringContainsString('[link=https://www.example.org/guide/]the guide[/link] and this.', $text);
        $this->assertStringNotContainsString('evil.test', $text);
        $this->assertStringNotContainsString('[image=', $text);
        $this->assertStringContainsString('[chart] Example: Hours', $text);
    }

    public function test_a_figure_that_cannot_be_drawn_becomes_a_list_and_a_cut_table_is_removed(): void
    {
        $this->assertSame("Mixed:\n- A: 3 h\n- B: 40%", CourseRichText::format('CHART: Mixed | A: 3 h | B: 40%', 500));
        $this->assertSame('Intro line.', CourseRichText::format("Intro line.\n\n| A | B |\n| --- | --- |\n| ".str_repeat('long ', 30).'| b |', 60));
        $blocks = CourseRichFigures::limitPictures([['title' => 'a', 'text' => "x\n\n[picture] one"], ['title' => 'b', 'text' => "[picture] two\n\n[picture] three\n\ny"]]);
        $this->assertSame(["x\n\n[picture] one", "[picture] two\n\ny"], array_column($blocks, 'text'));
        $this->assertSame('x', CourseRichFigures::withoutSuggestions($blocks[0]['text']));
    }

    public function test_the_active_lesson_prompt_offers_figures(): void
    {
        $prompt = DB::table('ai_features as f')->join('ai_prompt_versions as p', fn ($join) => $join->on('p.feature_code', '=', 'f.code')->on('p.version', '=', 'f.prompt_version'))
            ->where('f.code', 'course_lesson_draft')->value('p.template');
        $this->assertStringContainsString('CHART: title', $prompt);
        $this->assertStringNotContainsString('Never use HTML, tables, links or images.', $prompt);
        $this->assertStringContainsString('You decide which figures this lesson needs', $prompt);
        $this->assertStringContainsString('At most two in the lesson.', $prompt);
        $this->assertStringContainsString('Picture: include one whenever', $prompt);
    }

    private function lesson(User $admin): array
    {
        $draft = AiCourseDraft::query()->create(['uuid' => (string) \Illuminate\Support\Str::uuid(), 'created_by' => $admin->id, 'title' => 'Risk', 'topic' => 'Risk', 'tier' => 'Free', 'level' => 'Beginner',
            'audience' => 'New managers', 'blurb' => 'About risk', 'brief' => ['language' => 'English'], 'stage' => 'lessons', 'step' => 3]);
        $lesson = $draft->lessons()->create(['position' => 1, 'uid' => (string) \Illuminate\Support\Str::uuid(), 'title' => 'One', 'module' => 'M', 'outcome' => 'Explain risk', 'minutes' => 5, 'seed' => 'ai',
            'content' => ['blocks' => [['title' => 'Intro', 'text' => "Look:\n\n[picture] A wall plan"]], 'takeaways' => ['x']], 'reviewed_at' => now()]);

        return [$draft, $lesson];
    }

    public function test_a_suggestion_can_be_requested_placed_and_published(): void
    {
        Queue::fake();
        Storage::fake('local');
        $admin = User::factory()->create(['is_admin' => true]);
        [$draft, $lesson] = $this->lesson($admin);
        $url = route('admin.ai-courses.lessons.picture', [$draft->id, $lesson->id]);
        $this->actingAs($admin)->post($url, ['target' => 'A wall plan'])->assertSessionHasErrors('picture');
        AiCourseSettings::current()->forceFill(['cover_enabled' => true])->save();
        $this->post($url, ['target' => 'Something else'])->assertSessionHasErrors('picture');
        $this->post($url, ['target' => 'A wall plan', 'description' => 'A tidy wall plan'])->assertSessionHasNoErrors();
        $this->post($url, ['target' => 'A wall plan'])->assertSessionHasNoErrors();
        $this->assertSame(1, AiCourseLessonPicture::query()->count());
        Queue::assertPushed(GenerateLessonPicture::class, 1);

        $row = AiCourseLessonPicture::query()->first();
        $file = str_repeat('a', 40).'.webp';
        Storage::disk('local')->put(LessonPictures::directory($draft->id).'/'.$file, 'x');
        $this->assertTrue(LessonPictures::place($row, $file));
        $row->update(['status' => 'ready', 'filename' => $file]);
        $lesson->refresh();
        $this->assertNull($lesson->reviewed_at);
        $text = $lesson->content['blocks'][0]['text'];
        $this->assertSame("Look:\n\n[image=/admin/learning/ai-courses/{$draft->id}/media/{$file},100,A%20tidy%20wall%20plan]", $text);
        $this->assertSame(['ready', $file], [LessonPictures::forLesson($lesson)[0]['status'], LessonPictures::forLesson($lesson)[0]['target']]);
        $this->get(route('admin.ai-courses.media.show', [$draft->id, $file]))->assertOk();

        $published = LessonPictures::publish([['body' => "H\n".$text, 'reading_sections' => [['heading' => 'H', 'body' => $text]]]], $draft, 77, $admin->id);
        $this->assertStringContainsString("[image=/learning/editor-media/77/lesson/{$file},", $published[0]['body']);
        Storage::disk('local')->assertExists("learning/editor-media/77/lesson/{$file}");
    }

    public function test_a_person_decides_on_every_visual_before_the_lesson_counts_as_reviewed(): void
    {
        Queue::fake();
        $admin = User::factory()->create(['is_admin' => true]);
        [$draft, $lesson] = $this->lesson($admin);
        $table = "| Risk | Impact |\n| --- | --- |\n| Delay | High |";
        $chart = '[chart] Example: hours | Design: 12 h | Build: 30 h';
        $lesson->forceFill(['reviewed_at' => null, 'content' => ['blocks' => [['title' => 'Intro', 'text' => "Look:\n\n{$table}\n\nThen:\n\n{$chart}\n\n[picture] A wall plan"], ['title' => 'Only', 'text' => $chart.' '],
            ['title' => 'Photo', 'text' => 'See [image=/admin/learning/ai-courses/1/media/'.str_repeat('a', 40).'.webp,60,Plan] here.']], 'takeaways' => ['x']]])->save();
        $visuals = collect(LessonVisuals::forLesson($lesson))->keyBy('kind');
        $this->assertSame(['table', 'chart', 'picture', 'image'], $visuals->keys()->all());
        $this->assertNotNull(LessonVisuals::blocker($lesson));
        $url = route('admin.ai-courses.lessons.visuals', [$draft->id, $lesson->id]);
        $this->actingAs($admin)->post($url, ['action' => 'approve', 'visuals' => [$visuals['picture']['id']]])->assertSessionHasErrors('visual');
        $this->post($url, ['action' => 'approve', 'visuals' => ['missing']])->assertSessionHasErrors('visual');
        $this->post($url, ['action' => 'remove', 'visuals' => [$visuals['chart']['id']]])->assertSessionHasErrors('visual');
        $this->post($url, ['action' => 'approve', 'visuals' => [$visuals['table']['id'], $visuals['chart']['id']]])->assertSessionHasNoErrors();
        $this->assertNotNull(LessonVisuals::blocker($lesson->refresh()));
        $this->post($url, ['action' => 'remove', 'visuals' => [$visuals['image']['id'], $visuals['picture']['id']]])->assertSessionHasNoErrors();
        $lesson->refresh();
        $this->assertSame(["Look:\n\n{$table}\n\nThen:\n\n{$chart}", 'See  here.'], [$lesson->content['blocks'][0]['text'], $lesson->content['blocks'][2]['text']]);
        $this->assertNull(LessonVisuals::blocker($lesson));
        $this->assertSame($admin->id, $lesson->approved_visuals[$visuals['table']['id']]['by']);
        // A changed visual needs a new decision.
        $content = $lesson->content;
        $content['blocks'][0]['text'] = str_replace('High', 'Low', $content['blocks'][0]['text']);
        $lesson->forceFill(['content' => $content])->save();
        $this->assertNotNull(LessonVisuals::blocker($lesson));
        $draft->forceFill(['stage' => 'approved'])->save();
        $this->post($url, ['action' => 'approve', 'visuals' => [LessonVisuals::forLesson($lesson)[0]['id']]])->assertSessionHasErrors('visual');
        $this->actingAs(User::factory()->create())->post($url, ['action' => 'approve', 'visuals' => ['x']])->assertForbidden();
    }

    public function test_members_cannot_open_or_upload_draft_pictures(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        [$draft] = $this->lesson($admin);
        $this->actingAs(User::factory()->create())->get(route('admin.ai-courses.media.show', [$draft->id, str_repeat('a', 40).'.webp']))->assertStatus(403);
    }
}
