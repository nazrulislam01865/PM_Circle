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
}
