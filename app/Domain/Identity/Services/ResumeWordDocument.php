<?php

namespace App\Domain\Identity\Services;

/** Native WordprocessingML, with no user-supplied markup or external relationships. */
final class ResumeWordDocument
{
    private const NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    private const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    private const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
    private const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

    private static function escape(string $value): string
    {
        return htmlspecialchars($value, ENT_XML1 | ENT_QUOTES | ENT_SUBSTITUTE | ENT_DISALLOWED, 'UTF-8');
    }

    private static function run(string $text, string $properties = ''): string
    {
        $lines = preg_split('/\R/u', $text) ?: [$text];
        return '<w:r><w:rPr>'.$properties.'</w:rPr>'.implode('<w:br/>', array_map(fn ($line) => '<w:t xml:space="preserve">'.self::escape($line).'</w:t>', $lines)).'</w:r>';
    }

    private static function paragraph(string $runs, string $style = 'Body', string $properties = ''): string
    {
        return '<w:p><w:pPr><w:pStyle w:val="'.$style.'"/>'.$properties.'</w:pPr>'.$runs.'</w:p>';
    }

    private static function text(string $text, string $style = 'Body', string $properties = ''): string
    {
        return self::paragraph(self::run($text.($style === 'Section' ? ' ' : '')).($style === 'Section' ? '<w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:tab/></w:r>' : ''), $style, $properties);
    }

    private static function tableRow(array $cells, array $widths, array $bold = []): string
    {
        $row = '<w:tr><w:trPr><w:cantSplit/></w:trPr>';
        foreach ($cells as $i => $cell) {
            $row .= '<w:tc><w:tcPr><w:tcW w:w="'.$widths[$i].'" w:type="dxa"/></w:tcPr>'.self::paragraph(self::run((string) $cell, in_array($i, $bold, true) ? '<w:b/>' : '')).'</w:tc>';
        }
        return $row.'</w:tr>';
    }

    private static function table(array $rows, array $widths): string
    {
        return '<w:tbl><w:tblPr><w:tblW w:w="'.array_sum($widths).'" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'.implode('', array_map(fn ($width) => '<w:gridCol w:w="'.$width.'"/>', $widths)).'</w:tblGrid>'.implode('', $rows).'</w:tbl>';
    }

    /** Two entries across, each in its own cell. */
    private static function pairs(array $rows, int $width): string
    {
        $tables = '';
        foreach (array_chunk($rows, 2) as $pair) {
            $cells = '<w:tr><w:trPr><w:cantSplit/></w:trPr>';
            foreach ([0, 1] as $column) {
                $content = '';
                if ($row = $pair[$column] ?? null) {
                    foreach (['title' => 'Entry', 'subtitle' => 'Subtitle', 'period' => 'Period'] as $key => $style) {
                        if (trim((string) ($row[$key] ?? '')) !== '') $content .= self::text((string) $row[$key], $style);
                    }
                    foreach (ResumeExport::details($row) as [$label, $line]) {
                        $content .= self::paragraph(($label ? self::run($label.': ', '<w:b/>') : '').self::run($line), 'Bullet', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>');
                    }
                }
                $cells .= '<w:tc><w:tcPr><w:tcW w:w="'.$width.'" w:type="dxa"/></w:tcPr>'.($content ?: '<w:p/>').'</w:tc>';
            }
            $tables .= self::table([$cells.'</w:tr>'], [$width, $width]);
        }

        return $tables;
    }

    public static function parts(array $fields, array $document, string $date, ?array $sections = null, string $templateStyle = 'classic', array $design = [], ?array $metrics = null, ?array $arrangement = null): array
    {
        $metrics ??= ResumeLayout::metrics(null);
        $gap = fn (float $twips): int => (int) round($twips * $metrics['gap']);
        $body = self::text((string) (($fields['name'] ?? '') ?: 'Your name'), 'Candidate');
        foreach (ResumeExport::titleLines($fields, $document) as $style => $value) {
            if ($value !== '') $body .= self::text($value, $style);
        }
        $amber = $templateStyle === 'amber-sidebar';
        $minimal = $templateStyle === 'minimal';
        $accent = isset($design['accent']) ? substr($design['accent'], 1) : null;
        $sidebarFill = substr($design['sidebar'] ?? '#FCB11C', 1);
        $font = match ($design['font'] ?? null) {
            'sans' => 'Arial',
            'serif' => 'Georgia',
            default => 'Source Sans Pro',
        };
        $fonts = '<w:rFonts w:ascii="'.$font.'" w:hAnsi="'.$font.'" w:cs="Arial"/>';
        $contacts = ResumeExport::contactValues($fields, $document);
        if ($contacts) $body .= self::text(implode($amber ? "\n" : ' | ', $contacts), 'Contacts');
        $sidebar = $amber ? $body : '';
        if ($amber) $body = '';
        $titles = $sections ?? ResumeExport::SECTIONS;
        $arrangement ??= ResumeLayout::arrange($fields, $document, array_keys($titles), null, $amber);
        $narrow = $arrangement['side'];
        // Where dates line up on the right of the sidebar layout's main column.
        $dateStop = (int) round(7062 * (11906 - 2 * $metrics['side'] * 5 / 12 * 56.7) / 10540) - 480;
        foreach ($arrangement['order'] as $section) {
            if ($section === 'summary') {
                if (trim((string) ($fields['summary'] ?? '')) === '') continue;
                $content = self::text($amber ? 'Resume Objective' : 'Personal Profile', 'Section').self::text((string) $fields['summary']);
                if ($amber && in_array($section, $narrow, true)) $sidebar .= $content;
                else $body .= $content;
                continue;
            }
            $title = $titles[$section];
            $rows = ResumeExport::rows($document, $section);
            if (!$rows) continue;
            if ($amber) {
                $content = self::text($title, 'Section');
                // Word needs a paragraph after a table inside a cell; this one is a hair tall.
                if (! in_array($section, $narrow, true) && ResumeLayout::pairsEntries($section, $rows)) {
                    $body .= $content.self::pairs($rows, 3290).'<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>';
                    continue;
                }
                // Title beside its place, subtitle beside its date: one line each, but only when that
                // works for every entry, so dates sit in the same spot throughout a section.
                $placed = array_filter(array_column($rows, 'location'), fn ($value) => trim((string) $value) !== '');
                $subtitled = array_filter(array_column($rows, 'subtitle'), fn ($value) => trim((string) $value) !== '');
                $lines = [['title', $placed || $subtitled ? 'location' : 'period', 'Entry'], ['subtitle', 'period', 'Subtitle']];
                $shared = [];
                foreach ($lines as [$field, $beside]) {
                    $shared[$field] = ! in_array($section, $narrow, true);
                    foreach ($rows as $row) {
                        $text = trim((string) ($row[$field] ?? ''));
                        $note = trim((string) ($row[$beside] ?? ''));
                        if ($text !== '' && $note !== '' && mb_strlen($text.$note) > 62) $shared[$field] = false;
                    }
                }
                foreach ($rows as $row) {
                    foreach ($lines as [$field, $beside, $style]) {
                        $text = trim((string) ($row[$field] ?? ''));
                        $note = trim((string) ($row[$beside] ?? ''));
                        if ($text === '') continue;
                        if ($shared[$field] && $note !== '') {
                            $content .= self::paragraph(self::run($text).'<w:r><w:tab/></w:r>'.self::run($note, '<w:i/><w:sz w:val="16"/>'), $style, '<w:keepNext/><w:tabs><w:tab w:val="right" w:pos="'.$dateStop.'"/></w:tabs>');
                            $row[$beside] = '';
                        } else {
                            $content .= self::text($text, $style);
                        }
                    }
                    foreach (['employment_type'=>'Subtitle', 'location'=>'LocationEntry', 'period'=>'Period'] as $field=>$style) {
                        if (trim((string) ($row[$field] ?? '')) !== '') $content .= self::text((string) $row[$field], $style);
                    }
                    foreach (ResumeExport::details($row) as [$label, $line]) {
                        $content .= self::paragraph(($label ? self::run($label.': ', '<w:b/>') : '').self::run($line), 'Bullet', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>');
                    }
                }
                if (in_array($section, $narrow, true)) $sidebar .= $content;
                else $body .= $content;
                continue;
            }
            $body .= self::text($title, 'Section');
            if (in_array($section, ['skills', 'interests', 'languages'], true)) {
                $body .= self::table(array_map(fn ($row) => self::tableRow([$row['title'] ?? '', $row['description'] ?? ''], [2635, 7905], [0]), $rows), [2635, 7905]);
                continue;
            }
            if ($section === 'achievements') {
                $body .= self::table(array_map(fn ($row) => self::tableRow([$row['period'] ?? '', $row['title'] ?? '', $row['subtitle'] ?? ''], [1265, 7167, 2108]), $rows), [1265, 7167, 2108]);
                continue;
            }
            // Short entries share a line, two across.
            if (ResumeLayout::pairsEntries($section, $rows)) {
                $body .= self::pairs($rows, 5270);
                continue;
            }
            foreach ($rows as $row) {
                $details = ResumeExport::details($row);
                $left = $right = '';
                if (!empty($row['employment_type'])) $row['subtitle'] = implode(' · ', array_filter([$row['subtitle'] ?? '', $row['employment_type']]));
                foreach (['title' => 'Entry', 'subtitle' => 'Subtitle'] as $key => $style) {
                    if (trim((string) ($row[$key] ?? '')) !== '') $left .= self::text((string) $row[$key], $style, $details ? '<w:keepNext/>' : '');
                }
                foreach (['location' => 'LocationEntry', 'period' => 'Period'] as $key => $style) {
                    if (trim((string) ($row[$key] ?? '')) !== '') $right .= self::text((string) $row[$key], $style, '<w:jc w:val="right"/>'.($details ? '<w:keepNext/>' : ''));
                }
                if ($right !== '') {
                    $cells = '<w:tr><w:trPr><w:cantSplit/></w:trPr>';
                    foreach ([[$left, 6746], [$right, 3794]] as [$paragraphs, $width]) {
                        $cells .= '<w:tc><w:tcPr><w:tcW w:w="'.$width.'" w:type="dxa"/></w:tcPr>'.($paragraphs ?: '<w:p/>').'</w:tc>';
                    }
                    $body .= self::table([$cells.'</w:tr>'], [6746, 3794]);
                } else {
                    $body .= $left;
                }
                foreach ($details as [$label, $line]) {
                    $body .= self::paragraph(($label ? self::run($label.': ', '<w:b/>') : '').self::run($line), 'Bullet', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>');
                }
            }
        }
        if ($amber) {
            $cells = '<w:tr>';
            foreach ([[$sidebar, 3478, true], [$body, 7062, false]] as [$content, $width, $colored]) {
                $cells .= '<w:tc><w:tcPr><w:tcW w:w="'.$width.'" w:type="dxa"/>'.($colored ? '<w:shd w:val="clear" w:color="auto" w:fill="'.$sidebarFill.'"/>' : '').'<w:tcMar><w:top w:w="220" w:type="dxa"/><w:left w:w="240" w:type="dxa"/><w:bottom w:w="220" w:type="dxa"/><w:right w:w="240" w:type="dxa"/></w:tcMar></w:tcPr>'.($content ?: '<w:p/>').'</w:tc>';
            }
            $body = self::table([$cells.'</w:tr>'], [3478, 7062]);
        }
        if ($amber || $minimal) {
            $body = str_replace('<w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:tab/></w:r>', '', $body);
        }
        [$name, $sectionSize, $entry] = array_map(fn ($key) => (int) round($metrics[$key] * 2), ['name', 'section', 'entry']);
        $styles = [
            'Body' => [20, '333333', '', '', 0, $gap(45)],
            'Candidate' => [$name, '333333', '', 'center', 0, $gap(20)],
            'Headline' => [$entry, '777777', '<w:b/><w:i/>', 'center', 0, $gap(20)],
            'Role' => [20, '5D5D5D', '<w:b/>', 'center', 0, $gap(20)],
            'Location' => [20, '777777', '<w:i/>', 'center', 0, $gap(20)],
            'Contacts' => [16, '333333', '', 'center', $gap(170), $gap(120)],
            'Section' => [$sectionSize, '333333', '<w:b/>', '', max(110, $gap(210)), $gap(80)],
            'Entry' => [$entry, '333333', '<w:b/>', '', max(50, $gap(90)), 10],
            'LocationEntry' => [16, '777777', '<w:i/>', '', 0, 10],
            'Subtitle' => [20, '5D5D5D', '', '', 0, 10],
            'Period' => [16, '333333', '<w:i/>', '', 0, $gap(35)],
            'Bullet' => [20, '333333', '', '', 0, $gap(35)],
            'Footer' => [16, '777777', '', '', 0, 0],
        ];
        $styleXml = '';
        if ($templateStyle === 'modern') {
            $styles['Candidate'] = [$name, '183B63', '<w:b/>', 'left', 0, $gap(20)];
            foreach (['Headline', 'Role', 'Location', 'Contacts'] as $key) $styles[$key][3] = 'left';
            $styles['Section'][1] = '183B63';
        } elseif ($amber) {
            $styles['Candidate'] = [$name, '161616', '<w:b/>', 'left', 0, $gap(20)];
            $styles['Section'][0] = (int) round($sectionSize * .85);
            foreach (['Headline', 'Role', 'Location', 'Contacts'] as $key) $styles[$key][3] = 'left';
        } elseif ($minimal) {
            $styles['Candidate'][2] = '<w:b/>';
            $styles['Section'][0] = (int) round($sectionSize * .85);
            $styles['Section'][2] .= '<w:caps/>';
        }
        if ($accent !== null) {
            $styles['Candidate'][1] = $accent;
            $styles['Section'][1] = $accent;
        }
        // Word multiplies a font's own line height, so divide it out to match the PDF.
        $line = (int) round(240 * $metrics['line'] / ($font === 'Source Sans Pro' ? 1.25 : 1.15));
        // The sidebar layout has its own padding inside each column.
        [$side, $top, $bottom] = array_map(fn ($value) => (int) round($value * 56.7), [$metrics['side'] * ($amber ? 5 / 12 : 1), $metrics['top'], $metrics['bottom']]);
        $content = 11906 - 2 * $side;
        // Column widths above are written for a 10540 wide page.
        $body = preg_replace_callback('/(<w:(?:tblW|gridCol|tcW) w:w=")(\d+)"/', fn ($match) => $match[1].(int) round($match[2] * $content / 10540).'"', $body);
        foreach ($styles as $id => [$size, $color, $emphasis, $align, $before, $after]) {
            $p = ($id === 'Section' ? '<w:keepNext/>' : '')
                .($id === 'Candidate' && $templateStyle === 'modern' ? '<w:pBdr><w:top w:val="single" w:sz="12" w:space="3" w:color="'.$color.'"/></w:pBdr>' : '')
                .($id === 'Section' && !$amber && !$minimal ? '<w:tabs><w:tab w:val="right" w:leader="underscore" w:pos="'.$content.'"/></w:tabs>' : '')
                .'<w:spacing w:before="'.$before.'" w:after="'.$after.'" w:line="'.$line.'" w:lineRule="auto"/>'
                .($align ? '<w:jc w:val="'.$align.'"/>' : '');
            $styleXml .= '<w:style w:type="paragraph" w:styleId="'.$id.'"><w:name w:val="'.$id.'"/><w:pPr>'.$p.'</w:pPr><w:rPr>'.$fonts.$emphasis.'<w:color w:val="'.$color.'"/><w:sz w:val="'.$size.'"/><w:szCs w:val="'.$size.'"/>'.'</w:rPr></w:style>';
        }
        $rels = fn (array $items) => self::XML.'<Relationships xmlns="'.self::PKG.'">'.implode('', array_map(fn ($id, $type, $target) => '<Relationship Id="'.$id.'" Type="'.self::REL.'/'.$type.'" Target="'.$target.'"/>', array_keys($items), array_column($items, 0), array_column($items, 1))).'</Relationships>';
        $footer = self::paragraph(self::run($date).'<w:r><w:tab/></w:r><w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple>', 'Footer', '<w:tabs><w:tab w:val="right" w:pos="'.$content.'"/></w:tabs>');
        return [
            '[Content_Types].xml' => self::XML.'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'.implode('', array_map(fn ($part, $type) => '<Override PartName="/word/'.$part.'.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.'.$type.'+xml"/>', ['document','styles','numbering','footer1','fontTable'], ['document.main','styles','numbering','footer','fontTable'])).'</Types>',
            '_rels/.rels' => $rels(['rId1' => ['officeDocument', 'word/document.xml']]),
            'word/_rels/document.xml.rels' => $rels(['rId1' => ['styles', 'styles.xml'], 'rId2' => ['numbering', 'numbering.xml'], 'rId3' => ['footer', 'footer1.xml'], 'rId4' => ['fontTable', 'fontTable.xml']]),
            'word/document.xml' => self::XML.'<w:document xmlns:w="'.self::NS.'" xmlns:r="'.self::REL.'"><w:body>'.$body.'<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="'.$top.'" w:right="'.$side.'" w:bottom="'.$bottom.'" w:left="'.$side.'" w:header="0" w:footer="425" w:gutter="0"/></w:sectPr></w:body></w:document>',
            'word/styles.xml' => self::XML.'<w:styles xmlns:w="'.self::NS.'"><w:docDefaults><w:rPrDefault><w:rPr>'.$fonts.'<w:sz w:val="20"/></w:rPr></w:rPrDefault></w:docDefaults>'.$styleXml.'</w:styles>',
            'word/fontTable.xml' => self::XML.'<w:fonts xmlns:w="'.self::NS.'"><w:font w:name="'.$font.'"></w:font></w:fonts>',
            'word/numbering.xml' => self::XML.'<w:numbering xmlns:w="'.self::NS.'"><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="&#8226;"/><w:lvlJc w:val="left"/><w:pPr><w:tabs><w:tab w:val="num" w:pos="240"/></w:tabs><w:ind w:left="240" w:hanging="150"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num></w:numbering>',
            'word/footer1.xml' => self::XML.'<w:ftr xmlns:w="'.self::NS.'">'.$footer.'</w:ftr>',
        ];
    }
}
