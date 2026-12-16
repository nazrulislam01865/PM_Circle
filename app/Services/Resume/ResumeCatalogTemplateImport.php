<?php

namespace App\Services\Resume;

use App\Domain\Identity\Services\ResumeBuilderTemplates;
use App\Domain\Identity\Services\ResumeDocument;
use InvalidArgumentException;

/** Converts Word field markers or recognized headings into a safe catalog definition. */
final class ResumeCatalogTemplateImport
{
    public const BASIC = ['name', 'email', 'role', 'location', 'summary', ...ResumeDocument::CONTACT];

    public function fromText(string $text, string $name, string $style = 'classic'): array
    {
        if (strlen($text) > 120000 || ! preg_match('//u', $text)) {
            throw new InvalidArgumentException('The template text is too large or invalid.');
        }
        $sections = [];
        $explicit = [];
        $unknown = 0;
        $markers = 0;
        $warnings = [];
        foreach (preg_split('/\R/u', $text) as $line) {
            $heading = ResumeTemplateParser::sectionForHeading(trim($line));
            if ($style === 'amber-sidebar' && preg_match('/^CERTIFICATION\s*#?\s*\d+$/i', trim($line))) $heading = 'certifications';
            if (isset(ResumeDocument::SECTIONS[$heading ?? ''])) {
                $sections[$heading] = true;
            }
            preg_match_all('/\{\{\s*([^{}]{1,100})\s*\}\}/u', $line, $matches);
            foreach ($matches[1] as $marker) {
                $markers++;
                $key = trim($marker);
                if (in_array($key, self::BASIC, true)) {
                    continue;
                }
                [$section, $field] = array_pad(explode('.', $key, 2), 2, null);
                if (! isset(ResumeDocument::SECTIONS[$section]) || ! in_array($field, ResumeDocument::SECTIONS[$section], true)) {
                    $unknown++;
                    continue;
                }
                $sections[$section] = true;
                $explicit[$section][$field] = true;
            }
        }
        $hidden = [];
        foreach ($explicit as $section => $fields) {
            $required = ['title', ... (in_array($section, ['experience', 'education'], true) ? ['subtitle'] : [])];
            $missing = array_diff($required, array_keys($fields));
            if ($missing) {
                $warnings[] = 'Required entry labels were retained in '.$section.'.';
            }
            $omitted = array_values(array_diff(ResumeDocument::SECTIONS[$section], array_keys($fields), $required));
            if ($omitted) $hidden[$section] = $omitted;
        }
        if ($unknown) $warnings[] = $unknown.' unrecognized variable(s) were ignored. Check the field reference and mapping before publishing.';
        if (! $sections) $warnings[] = 'No supported section headings or variables were detected. Select sections manually before publishing.';
        if (! $markers) $warnings[] = 'No variables found. Sections were inferred from recognized headings; all their supported fields are enabled for review.';
        if ($style === 'amber-sidebar') {
            $sections = array_intersect_key(array_fill_keys(['skills', 'education', 'certifications', 'achievements', 'experience'], true), $sections) + $sections;
            $warnings[] = 'Amber sidebar layout detected. Review the inferred sections before publishing.';
        }
        $warnings[] = 'Word content is converted to a supported layout. The supported layout approximates the source design; arbitrary fonts, graphics and exact variable positions are not imported. Contact details and summary are retained by the shared renderer.';
        $name = trim(preg_replace('/[<>\x00-\x1f]/', '', $name));
        $name = substr($style === 'amber-sidebar' && preg_match('/^[a-f0-9.]+$/i', $name) ? 'Amber Sidebar' : ($name ?: 'Imported resume'), 0, 80);
        while (! preg_match('//u', $name)) $name = substr($name, 0, -1);
        return [
            'definition' => [
                'id' => 'custom-'.bin2hex(random_bytes(8)),
                'name' => $name, 'category' => 'Professional', 'description' => 'Imported Word resume layout',
                'style' => $style === 'amber-sidebar' ? $style : 'classic', 'sections' => array_keys($sections), 'hiddenFields' => (object) $hidden,
            ],
            'mode' => $markers ? 'variables' : 'headings',
            'warnings' => $warnings,
        ];
    }

    public function fromJson(string $json): array
    {
        if (strlen($json) > 32768) throw new InvalidArgumentException('JSON definitions must be at most 32 KB.');
        $input = json_decode($json, true, 16, JSON_THROW_ON_ERROR);
        if (! is_array($input)) throw new InvalidArgumentException('Upload a JSON object.');
        return ResumeBuilderTemplates::validateDefinition($input);
    }
}
