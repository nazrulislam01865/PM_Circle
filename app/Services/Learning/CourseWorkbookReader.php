<?php

namespace App\Services\Learning;

use DOMDocument;
use DOMXPath;
use Illuminate\Validation\ValidationException;
use ZipArchive;

/** Read only the named course sheets. No formulas, external relationships or media are executed. */
final class CourseWorkbookReader
{
    public function read(string $path): array
    {
        if (! class_exists(ZipArchive::class) || ! class_exists(DOMDocument::class)) {
            $this->fail('PHP zip and DOM extensions are required for Excel import.');
        }
        $zip = new ZipArchive();
        if ($zip->open($path) !== true) {
            $this->fail('Invalid Excel workbook.');
        }
        try {
            $size = 0;
            if ($zip->numFiles > 500) $this->fail('Workbook contains too many archive entries.');
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $meta = $zip->statIndex($i);
                $size += $meta['size'];
                if ($size > 32 * 1024 * 1024) $this->fail('Workbook exceeds the expanded size limit.');
            }
            $read = function (string $name) use ($zip): DOMXPath {
                $meta = $zip->statName($name);
                if (! $meta || $meta['size'] > 8 * 1024 * 1024) $this->fail('Missing or oversized workbook component.');
                $xml = $zip->getFromName($name);
                $doc = new DOMDocument();
                if (! $xml || stripos($xml, '<!DOCTYPE') !== false || ! @$doc->loadXML($xml, LIBXML_NONET)) $this->fail('Invalid workbook XML.');
                return new DOMXPath($doc);
            };
            $shared = [];
            if ($zip->locateName('xl/sharedStrings.xml') !== false) {
                $xml = $read('xl/sharedStrings.xml');
                foreach ($xml->query('//*[local-name()="si"]') as $item) {
                    $text = '';
                    foreach ($xml->query('.//*[local-name()="t"]', $item) as $node) $text .= $node->textContent;
                    $shared[] = $text;
                }
            }
            $relationships = [];
            foreach ($read('xl/_rels/workbook.xml.rels')->query('//*[local-name()="Relationship"]') as $rel) {
                if ($rel->getAttribute('TargetMode') === 'External') continue;
                $target = $rel->getAttribute('Target');
                if (preg_match('~^(?:/xl/|)?worksheets/[A-Za-z0-9_-]+\.xml$~D', $target)) {
                    $relationships[$rel->getAttribute('Id')] = str_starts_with($target, '/') ? substr($target, 1) : 'xl/'.$target;
                }
            }
            $result = [];
            foreach ($read('xl/workbook.xml')->query('//*[local-name()="sheet"]') as $sheet) {
                $name = $sheet->getAttribute('name');
                if (! in_array($name, [...array_keys(CourseWorkbookMapper::HEADERS), ...array_keys(CourseWorkbookMapper::OPTIONAL), 'Start_Here'], true)) continue;
                $id = $sheet->getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
                if (! isset($relationships[$id]) || isset($result[$name])) $this->fail("Invalid sheet: {$name}.");
                $xml = $read($relationships[$id]);
                $rows = [];
                foreach ($xml->query('//*[local-name()="sheetData"]/*[local-name()="row"]') as $row) {
                    $cells = [];
                    foreach ($xml->query('./*[local-name()="c"]', $row) as $cell) {
                        if ($xml->query('./*[local-name()="f"]', $cell)->length) $this->fail("{$name}: formulas are not allowed.");
                        if (! preg_match('/^([A-Z]+)[0-9]+$/D', $cell->getAttribute('r'), $match)) $this->fail("{$name}: invalid cell address.");
                        $column = 0;
                        foreach (str_split($match[1]) as $letter) $column = $column * 26 + ord($letter) - 64;
                        $type = $cell->getAttribute('t');
                        $value = $xml->query('./*[local-name()="v"]', $cell)->item(0)?->textContent ?? '';
                        if ($type === 'inlineStr') {
                            $value = '';
                            foreach ($xml->query('.//*[local-name()="t"]', $cell) as $node) $value .= $node->textContent;
                        } elseif ($type === 's') {
                            if (! ctype_digit($value) || ! isset($shared[(int) $value])) $this->fail("{$name}: invalid shared string.");
                            $value = $shared[(int) $value];
                        } elseif (! in_array($type, ['', 'n', 'str', 'b'], true)) {
                            $this->fail("{$name}: unsupported cell value.");
                        }
                        if (trim($value) === '') continue;
                        if ($column > 40) $this->fail("{$name}: unexpected columns.");
                        $cells[$column - 1] = trim($value);
                    }
                    if ($cells === []) continue;
                    $number = (int) $row->getAttribute('r');
                    if ($number < 1 || isset($rows[$number]) || count($rows) >= 10001) $this->fail("{$name}: invalid row or row limit exceeded.");
                    $rows[$number] = array_replace(array_fill(0, max(array_keys($cells)) + 1, ''), $cells);
                }
                ksort($rows);
                $result[$name] = $rows;
            }
            return $result;
        } finally {
            $zip->close();
        }
    }

    private function fail(string $message): never
    {
        throw ValidationException::withMessages(['file' => $message]);
    }
}
