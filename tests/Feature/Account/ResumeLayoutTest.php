<?php

namespace Tests\Feature\Account;

use App\Domain\Identity\Services\ResumeAssistantProfile;
use App\Domain\Identity\Services\ResumeLayout;
use App\Domain\Identity\Services\ResumeWordDocument;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

final class ResumeLayoutTest extends TestCase
{
    use RefreshDatabase;

    private const TIGHT = ['pages' => 1, 'spacing' => 'tight', 'headings' => 'small', 'margins' => 'narrow', 'order' => [], 'columns' => []];

    public function test_a_member_keeps_their_own_layout_without_changing_the_profile(): void
    {
        $user = User::factory()->create(['onboarding_step' => 3]);
        $other = User::factory()->create(['onboarding_step' => 3]);
        $before = app(ResumeAssistantProfile::class)->snapshot($user->fresh())['version'];

        $this->actingAs($user)->putJson(route('member.resume-assistant.layout'), ['layout' => self::TIGHT])->assertOk()->assertExactJson(['layout' => self::TIGHT]);

        $this->assertSame(self::TIGHT, ResumeLayout::forUser($user->fresh()));
        $this->assertSame(ResumeLayout::DEFAULTS, ResumeLayout::forUser($other->fresh()));
        $this->assertSame($before, app(ResumeAssistantProfile::class)->snapshot($user->fresh())['version']);
        $this->get(route('member.resume-assistant'))->assertInertia(fn (AssertableInertia $page) => $page->where('layout', self::TIGHT));
    }

    public function test_unknown_values_are_refused(): void
    {
        $user = User::factory()->create(['onboarding_step' => 3]);
        foreach ([['pages' => 9], ['spacing' => 'none'], ['headings' => '40'], ['css' => 'x']] as $layout) {
            $this->actingAs($user)->putJson(route('member.resume-assistant.layout'), ['layout' => $layout])->assertUnprocessable();
        }
        $this->putJson(route('member.resume-assistant.layout'), [])->assertUnprocessable();
        $this->assertSame(ResumeLayout::DEFAULTS, ResumeLayout::normalize(['pages' => '7', 'spacing' => ['x']]));
    }

    public function test_the_pdf_page_uses_the_layout(): void
    {
        $user = User::factory()->create(['onboarding_step' => 3]);
        $document = app(ResumeAssistantProfile::class)->snapshot($user->fresh())['document'];
        $send = fn (array $extra) => $this->actingAs($user)->postJson(route('member.resume-assistant.export'), ['name' => 'Test', 'document' => $document, 'format' => 'pdf', ...$extra])->assertOk()->getContent();

        $default = $send([]);
        $this->assertStringContainsString('margin: 7mm 12mm 15mm;', $default);
        $this->assertStringContainsString('h1 { font-size: 18pt;', $default);
        $tight = $send(['layout' => self::TIGHT]);
        $this->assertStringContainsString('margin: 6mm 8mm 11mm;', $tight);
        $this->assertStringContainsString('h1 { font-size: 16pt;', $tight);
        $this->assertStringContainsString('font: 400 10pt/1.08', $tight);
    }

    public function test_word_uses_the_layout_and_keeps_body_text_at_ten_points(): void
    {
        $document = ['experience' => [['title' => 'Office', 'period' => '2024', 'description' => 'Planned the move.']]];
        $parts = fn (?array $layout) => ResumeWordDocument::parts(['name' => 'Test'], $document, 'JAN, 2027', null, 'classic', [], ResumeLayout::metrics($layout));
        $size = fn (array $parts, string $style) => preg_match('/w:styleId="'.$style.'".*?<w:sz w:val="(\d+)"/', $parts['word/styles.xml'], $match) ? (int) $match[1] : null;
        foreach ([[null, 36, 26], [self::TIGHT, 32, 24]] as [$layout, $name, $section]) {
            $word = $parts($layout);
            $this->assertSame([$name, $section, 20], [$size($word, 'Candidate'), $size($word, 'Section'), $size($word, 'Body')]);
            $this->assertNotFalse(simplexml_load_string($word['word/document.xml']));
        }
        $this->assertStringContainsString('w:left="454"', $parts(self::TIGHT)['word/document.xml']);
    }

    public function test_references_and_certifications_sit_two_across(): void
    {
        $rows = [['title' => 'Dr. One', 'description' => 'Advisor'], ['title' => 'Dr. Two'], ['title' => 'Dr. Three']];
        $parts = ResumeWordDocument::parts(['name' => 'Test'], ['references' => $rows], 'JAN, 2027');
        $this->assertSame(2, substr_count($parts['word/document.xml'], '<w:tbl>'));

        $user = User::factory()->create(['onboarding_step' => 3]);
        $document = app(ResumeAssistantProfile::class)->snapshot($user->fresh())['document'];
        $page = $this->actingAs($user)->postJson(route('member.resume-assistant.export'), ['name' => 'Test', 'format' => 'pdf', 'document' => [...$document, 'references' => $rows]])->assertOk()->getContent();
        $this->assertSame(2, substr_count($page, '<div class="cv-pair">'));

        $wrapped = $this->postJson(route('member.resume-assistant.export'), ['name' => 'Test', 'format' => 'pdf', 'document' => $document, 'summary' => "Seeking a Lecturer\nposition.\nSecond point"])->assertOk()->getContent();
        $this->assertStringContainsString("Seeking a Lecturer position.\nSecond point", $wrapped);
    }

    public function test_every_built_in_template_keeps_every_section_and_field(): void
    {
        $sections = \App\Domain\Identity\Services\ResumeDocument::SECTIONS;
        $document = [];
        foreach ($sections as $section => $fields) foreach ($fields as $field) $document[$section][0][$field] = "Keep-$section-$field";
        foreach (\App\Domain\Identity\Services\ResumeBuilderTemplates::ids() as $id) {
            $html = app(\App\Domain\Identity\Services\ResumeExport::class)->render(['name' => 'Test'], $document, 'pdf', $id)->getContent();
            foreach (array_keys($sections) as $section) $this->assertStringContainsString("Keep-$section-title", $html, "$id dropped $section");
            foreach (['technical', 'soft'] as $field) $this->assertStringContainsString("Keep-experience-$field", $html, "$id dropped $field");
        }
    }

    public function test_the_sidebar_only_takes_what_the_main_column_can_balance(): void
    {
        $all = array_keys(\App\Domain\Identity\Services\ResumeDocument::SECTIONS);
        $long = array_fill(0, 12, ['title' => 'University', 'description' => str_repeat('Coursework and results. ', 12)]);
        $document = ['skills' => [['title' => 'Skills', 'description' => 'PHP']], 'education' => $long, 'experience' => [['title' => 'Company']]];
        $this->assertSame(['skills'], ResumeLayout::sidebarSections([], $document, $all));
        $this->assertSame(['skills', 'education'], ResumeLayout::sidebarSections([], [...$document, 'education' => [['title' => 'University']]], $all));
    }

    public function test_word_keeps_a_long_title_above_its_subtitle(): void
    {
        $title = str_repeat('Long publication title ', 5);
        $document = ['publications' => [['title' => $title, 'subtitle' => 'Two Authors', 'period' => '2026']]];
        $body = implode('', array_filter(ResumeWordDocument::parts(['name' => 'Test'], $document, 'Jan 2027', ['publications' => 'Publications'], 'amber-sidebar'), 'is_string'));
        $this->assertNotFalse(strpos($body, trim($title)));
        $this->assertLessThan(strpos($body, 'Two Authors'), strpos($body, trim($title)));
    }

    public function test_a_members_own_arrangement_reaches_the_pdf_and_word_files_of_every_template(): void
    {
        $fields = ['name' => 'Test', 'summary' => 'Summary-mark'];
        $document = ['education' => [['title' => 'Education-mark']], 'experience' => [['title' => 'Experience-mark']], 'projects' => [['title' => 'Project-mark']]];
        $layout = ['order' => ['projects', 'experience', 'summary', 'education'], 'columns' => ['experience' => 'side', 'education' => 'main']];
        foreach (\App\Domain\Identity\Services\ResumeBuilderTemplates::ids() as $id) {
            $export = app(\App\Domain\Identity\Services\ResumeExport::class);
            $html = $export->render($fields, $document, 'pdf', $id, $layout)->getContent();
            $file = tempnam(sys_get_temp_dir(), 'cv');
            file_put_contents($file, $export->render($fields, $document, 'word', $id, $layout)->getContent());
            $zip = new \ZipArchive();
            $zip->open($file);
            $word = $zip->getFromName('word/document.xml');
            $zip->close();
            unlink($file);
            foreach ([$html, $word] as $output) {
                $at = fn (string $mark) => strpos($output, $mark);
                $this->assertLessThan($at('Summary-mark'), $at('Project-mark'), $id);
                $this->assertLessThan($at('Education-mark'), $at('Summary-mark'), $id);
                if ($id === 'agile-technical') $this->assertLessThan($at('Project-mark'), $at('Experience-mark'), 'the side column comes first');
                else $this->assertLessThan($at('Summary-mark'), $at('Experience-mark'), $id);
            }
        }
    }

    public function test_unknown_parts_are_refused_and_dropped(): void
    {
        $layout = ResumeLayout::normalize(['order' => ['skills', 'nope', 'skills'], 'columns' => ['skills' => 'main', 'nope' => 'side', 'education' => 'top']]);
        $this->assertSame(['skills'], $layout['order']);
        $this->assertSame(['skills' => 'main'], $layout['columns']);
        $this->assertTrue(\Illuminate\Support\Facades\Validator::make(['layout' => ['order' => ['nope']]], ResumeLayout::rules())->fails());
        $this->assertFalse(\Illuminate\Support\Facades\Validator::make(['layout' => ['order' => [], 'columns' => []]], ResumeLayout::rules())->fails());
    }
}
