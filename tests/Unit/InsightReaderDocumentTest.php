<?php

namespace Tests\Unit;

use App\Domain\Trends\InsightReaderDocument;
use PHPUnit\Framework\TestCase;

final class InsightReaderDocumentTest extends TestCase
{
    public function test_pie_requires_a_complete_nonnegative_composition(): void
    {
        self::assertTrue(InsightReaderDocument::validPie([['A', 42], ['B', 58]], '%'));
        self::assertFalse(InsightReaderDocument::validPie([['A', 42], ['B', 17]], '%'));
        self::assertFalse(InsightReaderDocument::validPie([['A', -1], ['B', 101]], '%'));
        self::assertFalse(InsightReaderDocument::validPie([['A', 42], ['A', 58]], '%'));
        self::assertFalse(InsightReaderDocument::validPie([['A', 42], ['B', 58]], 'count'));
    }

    public function test_ai_sections_keep_order_and_verified_source_ids(): void
    {
        $sources = [['id' => 'S12', 'url' => 'https://example.org/report', 'publisher' => 'Example', 'title' => 'Report', 'published_date' => '2026-12-01']];
        $document = InsightReaderDocument::fromApprovedAiSections([
            ['kind' => 'article_body', 'heading' => null, 'paragraphs' => ['Opening'], 'source_ids' => ['S12']],
            ['kind' => 'article_body', 'heading' => 'Finding', 'paragraphs' => ['Evidence'], 'source_ids' => ['S12']],
            ['kind' => 'key_takeaway', 'heading' => null, 'paragraphs' => ['Action'], 'source_ids' => ['S12']],
        ], $sources);
        self::assertSame(['paragraph', 'heading', 'paragraph', 'callout'], array_column($document['blocks'], 'type'));
        self::assertSame(['S12'], $document['blocks'][2]['sourceIds']);
        self::assertSame($document, InsightReaderDocument::approvedDocument($document, [['sourceId' => 'S12', 'url' => 'https://example.org/report']]));
        $document['blocks'][0]['html'] = '<script>alert(1)</script>';
        self::assertArrayNotHasKey('html', InsightReaderDocument::approvedDocument($document, [['sourceId' => 'S12', 'url' => 'https://example.org/report']])['blocks'][0]);
    }

    public function test_unverified_source_rejects_document(): void
    {
        $document = InsightReaderDocument::fromApprovedAiSections([
            ['kind' => 'article_body', 'heading' => null, 'paragraphs' => ['Claim'], 'source_ids' => ['S12']],
        ], [['id' => 'S12', 'url' => 'https://example.org/report']]);
        self::assertNull(InsightReaderDocument::approvedDocument($document, [['sourceId' => 'S12', 'url' => 'https://other.example/report']]));
    }

    public function test_ai_sections_support_rich_block_types(): void
    {
        $sources = [['id' => 'S1', 'url' => 'https://example.org', 'publisher' => 'Ex', 'title' => 'Report', 'published_date' => '2026-01-01']];
        $document = InsightReaderDocument::fromApprovedAiSections([
            ['kind' => 'stats', 'heading' => 'Key stats', 'items' => [['42%', 'Adoption']], 'caption' => 'Survey respondents, 2026.', 'source_ids' => ['S1']],
            ['kind' => 'chart', 'title' => 'Growth', 'chart_type' => 'line', 'items' => [['Q1', 25], ['Q2', 40]], 'unit' => '%', 'note' => 'YoY', 'caption' => 'Same survey population.', 'source_ids' => ['S1']],
            ['kind' => 'table', 'title' => 'Comparison', 'headers' => ['A', 'B'], 'rows' => [['1', '2']], 'caption' => 'Periods differ.', 'source_ids' => ['S1']],
            ['kind' => 'list', 'heading' => null, 'items' => ['First', 'Second'], 'source_ids' => ['S1']],
            ['kind' => 'quote', 'heading' => null, 'paragraphs' => ['A wise quote'], 'attribution' => 'Author', 'source_ids' => ['S1']],
            ['kind' => 'callout', 'heading' => 'Watch out', 'paragraphs' => ['Context caveat'], 'source_ids' => ['S1']],
        ], $sources);
        self::assertSame(['heading', 'stats', 'chart', 'table', 'list', 'quote', 'callout'], array_column($document['blocks'], 'type'));
        self::assertSame('Growth', $document['blocks'][2]['title']);
        self::assertSame('line', $document['blocks'][2]['chartType']);
        self::assertSame('Survey respondents, 2026.', $document['blocks'][1]['caption']);
        self::assertSame('Same survey population.', $document['blocks'][2]['caption']);
        self::assertSame(['A', 'B'], $document['blocks'][3]['headers']);
        self::assertSame('Periods differ.', $document['blocks'][3]['caption']);
        self::assertSame('Watch out', $document['blocks'][6]['title']);
        self::assertSame('Context caveat', $document['blocks'][6]['text']);
    }

    public function test_approved_document_validates_rich_blocks(): void
    {
        $sources = [['id' => 'S1', 'url' => 'https://example.org']];
        $verified = [['sourceId' => 'S1', 'url' => 'https://example.org']];
        $document = ['schemaVersion' => 1, 'blocks' => [
            ['type' => 'heading', 'text' => 'Title', 'level' => 2],
            ['type' => 'stats', 'items' => [['42%', 'Rate']], 'sourceIds' => ['S1']],
            ['type' => 'chart', 'title' => 'Data', 'chartType' => 'table', 'items' => [['A', 30]], 'sourceIds' => ['S1']],
            ['type' => 'table', 'headers' => ['X'], 'rows' => [['1']], 'sourceIds' => ['S1']],
        ], 'sources' => $sources];
        $result = InsightReaderDocument::approvedDocument($document, $verified);
        self::assertNotNull($result);
        self::assertSame(['heading', 'stats', 'chart', 'table'], array_column($result['blocks'], 'type'));
        self::assertSame('table', $result['blocks'][2]['chartType']);
    }

    public function test_legacy_sanitized_html_becomes_ordered_blocks(): void
    {
        $document = InsightReaderDocument::fromSanitizedHtml('<h2>Heading</h2><p>Text</p><ul><li>One</li></ul><table><tr><th>A</th></tr></table>', []);
        self::assertSame(['heading', 'paragraph', 'list', 'table'], array_column($document['blocks'], 'type'));
    }
}
