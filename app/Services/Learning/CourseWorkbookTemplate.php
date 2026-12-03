<?php

namespace App\Services\Learning;

use App\Support\Admin\CourseMasterData;
use RuntimeException;
use ZipArchive;

/** Refresh the hidden lookup in a private temporary copy of the shipped workbook. */
final class CourseWorkbookTemplate
{
    public function create(): string
    {
        $options = CourseMasterData::options()['course_takeaway_type'];
        $path = tempnam(sys_get_temp_dir(), 'pm-course-');
        if ($path === false) throw new RuntimeException('Could not prepare the course template.');
        try {
            if (! copy(resource_path('templates/learning-courses.xlsx'), $path)) throw new RuntimeException('Could not copy the course template.');
            $zip = new ZipArchive();
            if ($zip->open($path) !== true) throw new RuntimeException('Could not open the course template.');
            try {
                $escape = static fn (string $value): string => htmlspecialchars($value, ENT_XML1 | ENT_QUOTES | ENT_SUBSTITUTE | ENT_DISALLOWED, 'UTF-8');
                $rows = '<row r="1"><c r="A1" t="inlineStr"><is><t>Code</t></is></c><c r="B1" t="inlineStr"><is><t>Label</t></is></c></row>';
                foreach ($options as $index => $option) {
                    $r = $index + 2;
                    $rows .= '<row r="'.$r.'"><c r="A'.$r.'" t="inlineStr"><is><t>'.$escape($option['value']).'</t></is></c><c r="B'.$r.'" t="inlineStr"><is><t>'.$escape($option['label']).'</t></is></c></row>';
                }
                $last = max(2, count($options) + 1);
                $sheet = '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:B'.$last.'"/><sheetData>'.$rows.'</sheetData></worksheet>';
                // The hidden lookup is sheet 14; the optional Glossary sheet is appended after it.
                $workbook = $zip->getFromName('xl/workbook.xml');
                $updated = preg_replace_callback('~(<definedName name="TakeawayTypes">)[^<]*(</definedName>)~', static fn ($m) => $m[1]."'_TakeawayTypes'!".'$A$2:$A$'.$last.$m[2], (string) $workbook, 1, $count);
                if ($count !== 1 || $zip->locateName('xl/worksheets/sheet14.xml') === false || ! $zip->addFromString('xl/worksheets/sheet14.xml', $sheet) || ! $zip->addFromString('xl/workbook.xml', $updated)) {
                    throw new RuntimeException('Could not update the course template lookup.');
                }
            } finally {
                if (! $zip->close()) throw new RuntimeException('Could not save the course template.');
            }
            return $path;
        } catch (\Throwable $exception) {
            @unlink($path);
            throw $exception;
        }
    }
}
