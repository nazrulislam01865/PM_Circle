<?php

namespace Tests\Unit;

use App\Services\Resume\ResumeTemplateParser;
use App\Domain\Identity\Services\ResumeExport;
use App\Domain\Identity\Services\ResumeWordDocument;
use PHPUnit\Framework\TestCase;

final class ResumeTemplateParserTest extends TestCase
{
    public function test_mixed_layout_preserves_entries_and_section_boundaries(): void
    {
        $text = <<<'TEXT'
Example Member
Junior Software Engineer
Dhaka, Bangladesh
GitHub: https://github.com/example | LinkedIn: https://linkedin.com/in/example | Portfolio: https://example.com
Personal Profile
Coordinates delivery and reporting.
Education
• Example University  Dhaka, Bangladesh
BSc  2020 - 2024
• GPA: 3.80 / 4.00
• Example Government Girls’ High School
Secondary School Certificate (SSC), Science  Chittagong, Bangladesh
2012 – 2017
• GPA: 5.00 / 5.00
Work Experience
• Example Consulting
Dec 2026 – Present
• Junior Software Engineer  Dhaka, Bangladesh
◦ Currently working on the company website.
• Example Research Lab LLC
2026 – Present
• Remote Research Intern  Queens, New York
◦ Conducting research.
Projects
• [ AI-Powered KYC System ] Customer verification platform
workflow and background jobs
• [ Photo Exhibition ] Photo gallery platform
• [ Social Platform ] Posts and media uploads
Publications and Research                         C=Conference
[C.1] Example paper
Conference description
RESEARCH COMPETITIONS & SHARED TASKS
◦ 5th / 36,
SemEval-2026 Task 9
◦ 7th / 20, UNLP
2025 – Subtask 1
Leadership & Activities
Vice President, Example Society
Certifications & Courses
Coursera: Advanced Learning Algorithms; Kaggle: Intro to Machine Learning
References
1. Dr. Example Person
Professor, Department of CSE
Email: referee@example.com
Skills
Programming  SQL, PHP, JavaScript
TEXT;
        $result = (new ResumeTemplateParser())->parse($text);
        $cv = $result['document'];
        self::assertSame('Junior Software Engineer', $cv['headline']);
        self::assertSame('Dhaka, Bangladesh', $result['fields']['location']);
        self::assertSame('https://github.com/example', $cv['github']);
        self::assertSame('https://linkedin.com/in/example', $cv['linkedin']);
        self::assertSame('https://example.com', $cv['portfolio']);
        self::assertCount(2, $cv['education']);
        self::assertSame('Example Government Girls’ High School', $cv['education'][1]['title']);
        self::assertSame('Secondary School Certificate (SSC), Science', $cv['education'][1]['subtitle']);
        self::assertSame('Chittagong, Bangladesh', $cv['education'][1]['location']);
        self::assertSame('GPA: 5.00 / 5.00', $cv['education'][1]['description']);
        self::assertCount(2, $cv['experience']);
        self::assertSame('Example Consulting', $cv['experience'][0]['title']);
        self::assertSame('Junior Software Engineer', $cv['experience'][0]['subtitle']);
        self::assertSame('Dec 2026 – Present', $cv['experience'][0]['period']);
        self::assertSame('Dhaka, Bangladesh', $cv['experience'][0]['location']);
        self::assertCount(3, $cv['projects']);
        self::assertSame('Photo Exhibition', $cv['projects'][1]['title']);
        self::assertCount(2, $cv['certifications']);
        self::assertCount(2, $cv['competitions']);
        self::assertCount(1, $cv['publications']);
        self::assertCount(1, $cv['leadership']);
        self::assertCount(1, $cv['references']);
        self::assertStringContainsString('referee@example.com', $cv['references'][0]['description']);
        self::assertArrayNotHasKey('email', $result['fields']);
        self::assertArrayNotHasKey('phone', $cv);
        self::assertSame([['', 'A detail']], ResumeExport::details(['description' => '◦ A detail']));
        $xml = ResumeWordDocument::parts($result['fields'], $cv, 'DEC, 2026')['word/document.xml'];
        self::assertStringContainsString('Publications and Research', $xml);
        self::assertStringContainsString('References', $xml);
    }

    /** Mirrors `pdftotext -layout` output for a two-column academic CV. */
    public function test_unlisted_headings_and_columns_do_not_leak_into_other_sections(): void
    {
        $text = <<<'TEXT'
Example Member
Education
• Example College                                              Chittagong, Bangladesh
  Higher Secondary Certificate (HSC)                                       2018 – 2020
    ◦ GPA: 5.00 / 5.00
Research Experience
• Example Research Lab LLC                                              2026 – Present
  Remote Research Intern                                            Queens, New York
    ◦ Conducting causal analysis of hallucinations in medical models, investigating links between internal failure modes
      and clinical severity.
    ◦ Working on inference-time defenses.
• Deep Learning-based Image Detection                           Jun 2025 – July 2026
  Undergraduate Thesis
  Supervisor: Dr. Second Person
    ◦ Developed a graph-based framework.
Volunteer Experience
Example Shelter
Helped at weekends
Publications
[C.1] (Accepted) Example Member, Second Author(2026). Detecting Adver-
[C.2] sarial Images using Graph Networks over Patch Embeddings. In 29th International Conference on
[C.3] Computer and Information Technology (ICCIT 2026).
[C.4]
Third Author, Example Member (2025). Another Paper Title. In Example Workshop.
Certifications
Coursera: Advanced Learning Algorithms
References                                      2. Dr. Second Person
1. Dr. First Person                             Professor, Department of CSE
Professor, Department of CSE                    Example University (EU)
Example University (EU)                         Email: second@example.com
Email: first@example.com
TEXT;
        $result = (new ResumeTemplateParser())->parse($text);
        $cv = $result['document'];
        self::assertCount(1, $cv['education']);
        self::assertSame('GPA: 5.00 / 5.00', $cv['education'][0]['description']);
        self::assertCount(2, $cv['research']);
        self::assertSame('Remote Research Intern', $cv['research'][0]['subtitle']);
        self::assertSame('2026 – Present', $cv['research'][0]['period']);
        self::assertSame('Undergraduate Thesis', $cv['research'][1]['subtitle']);
        self::assertStringContainsString('Supervisor: Dr. Second Person', $cv['research'][1]['description']);
        self::assertSame('Example Research Lab LLC', $cv['research'][0]['title']);
        self::assertStringContainsString("failure modes and clinical severity.\n", $cv['research'][0]['description']);
        self::assertSame([['title' => 'Advanced Learning Algorithms', 'subtitle' => 'Coursera']], $cv['certifications']);
        self::assertCount(2, $cv['publications']);
        self::assertSame('Detecting Adversarial Images using Graph Networks over Patch Embeddings', $cv['publications'][0]['title']);
        self::assertSame('2026', $cv['publications'][0]['period']);
        self::assertSame('Another Paper Title', $cv['publications'][1]['title']);
        self::assertSame(['Dr. First Person', 'Dr. Second Person'], array_column($cv['references'], 'title'));
        self::assertStringContainsString('first@example.com', $cv['references'][0]['description']);
        self::assertStringNotContainsString('second@example.com', $cv['references'][0]['description']);
        self::assertStringNotContainsString('Example Shelter', json_encode($cv));
        self::assertArrayNotHasKey('additional', $cv);
        self::assertStringContainsString('Volunteer Experience', implode(' ', $result['warnings']));
    }

    public function test_employers_in_capitals_and_job_subheadings_stay_in_their_section(): void
    {
        $text = "Example Member\nWork Experience\nGREEN DELTA HOLDINGS\nProject Manager  2020 - 2022\nKey Achievements:\n• Delivered the programme\nEducation\nExample University\nBSc  2016 - 2020";
        $cv = (new ResumeTemplateParser())->parse($text)['document'];
        self::assertSame('GREEN DELTA HOLDINGS', $cv['experience'][0]['title']);
        self::assertSame('Project Manager', $cv['experience'][0]['subtitle']);
        self::assertStringContainsString('Delivered the programme', $cv['experience'][0]['description']);
        self::assertCount(1, $cv['education']);
    }

    public function test_shared_heading_rows_and_table_style_projects(): void
    {
        $text = <<<'TEXT'
Example Member
+880-1000000000 | person@example.com | Dhaka, Bangladesh
Objective
Objective: Graduate seeking a role.
Research Interests: Testing and reliability
Skills
• Programming: PHP, SQL
Experience                                                        Dec 2025 – Present
• Example Company                                                 Dec 2025 – Present
 Software Engineer                                                Dhaka, Bangladesh
 ◦ Built the website.
 ◦ Working on the reporting tool.
• Second Company                                                  Nov 2024
Projects
      Booking System    Customer platform with approvals, queues and
                                   background jobs.
    Photo Exhibition    Gallery platform with submissions and an admin
              Website    dashboard.
Leadership & Activities
• Vice President, Example Society                                 (Aug 2025 - Jun 2026)
TEXT;
        $result = (new ResumeTemplateParser())->parse($text);
        $cv = $result['document'];
        self::assertSame('Software Engineer', $result['fields']['role']);
        self::assertSame('Dhaka, Bangladesh', $result['fields']['location']);
        self::assertSame('Graduate seeking a role.', $result['fields']['summary']);
        self::assertSame('Testing and reliability', $cv['interests'][0]['description']);
        self::assertSame('Example Company', $cv['experience'][0]['title']);
        self::assertStringContainsString('reporting tool', $cv['experience'][0]['description']);
        self::assertSame(['Booking System', 'Photo Exhibition Website'], array_column($cv['projects'], 'title'));
        self::assertSame('Aug 2025 - Jun 2026', $cv['leadership'][0]['period']);
    }

    public function test_other_common_layouts_are_understood(): void
    {
        $parse = fn (string $text) => (new ResumeTemplateParser())->parse($text);
        $cv = $parse("John Smith\nCAREER HISTORY\nProject Manager, Acme Ltd, London\nJanuary 2020 - Present\n- Led delivery.\nBusiness Analyst, Beta plc\n03/2016 - 12/2019\nACADEMIC BACKGROUND\nMBA, University of Leeds, 2015\nKEY COMPETENCIES\nScrum, Jira")['document'];
        self::assertSame(['Acme Ltd', 'Beta plc'], array_column($cv['experience'], 'title'));
        self::assertSame(['Project Manager', 'Business Analyst'], array_column($cv['experience'], 'subtitle'));
        self::assertSame('University of Leeds', $cv['education'][0]['title']);
        self::assertSame('MBA', $cv['education'][0]['subtitle']);

        $cv = $parse("Sara Khan\nWork History\n2021 - Present    Marketing Specialist at Nova Agency\n2018 - 2021       Content Writer at Blue Media\nEducation\n2014 - 2018       BA English, University of Dhaka")['document'];
        self::assertSame(['Nova Agency', 'Blue Media'], array_column($cv['experience'], 'title'));
        self::assertSame('BA English', $cv['education'][0]['subtitle']);

        $cv = $parse("Rahim Uddin\nEXPERIENCE\nSite Engineer\nDelta Construction\nJun 2019 – Present\nSupervised site work.")['document'];
        self::assertSame('Delta Construction', $cv['experience'][0]['title']);
        self::assertSame('Site Engineer', $cv['experience'][0]['subtitle']);

        self::assertStringContainsString('could not be read reliably', implode(' ', $parse("Mina Roy\nLanguages\nBangla, English")['warnings']));
    }
}
