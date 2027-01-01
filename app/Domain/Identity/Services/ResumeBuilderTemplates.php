<?php

namespace App\Domain\Identity\Services;

/** Trusted layout presets; never accept a client-supplied visibility or style definition. */
final class ResumeBuilderTemplates
{
    public const DEFAULT = 'oxford-classic';

    private static function builtIns(): array
    {
        $all = array_keys(ResumeDocument::SECTIONS);
        $templates = [
            ['id' => self::DEFAULT, 'name' => 'Oxford Classic', 'category' => 'Professional', 'description' => 'Traditional, complete professional CV', 'style' => 'classic', 'sections' => $all, 'hiddenFields' => (object) []],
            ['id' => 'modern-professional', 'name' => 'Modern Professional', 'category' => 'Professional', 'description' => 'Experience-first project management CV', 'style' => 'modern', 'design' => ['font' => 'sans', 'accent' => '#174675'], 'sections' => ['experience', 'projects', 'skills', 'education', 'certifications', 'achievements', 'leadership', 'languages', 'additional'], 'hiddenFields' => (object) []],
            ['id' => 'agile-technical', 'name' => 'Agile Technical', 'category' => 'Tech & Agile', 'description' => 'Technical résumé with a teal sidebar', 'style' => 'amber-sidebar', 'design' => ['font' => 'sans', 'accent' => '#145C57', 'sidebar' => '#CDEAE5'], 'sections' => ['experience', 'skills', 'projects', 'certifications', 'education', 'achievements', 'research', 'languages', 'additional'], 'hiddenFields' => (object) []],
            ['id' => 'executive-minimal', 'name' => 'Executive Minimal', 'category' => 'Executive', 'description' => 'Serif layout for leadership and business outcomes', 'style' => 'minimal', 'design' => ['font' => 'serif', 'accent' => '#563348'], 'sections' => ['experience', 'leadership', 'achievements', 'education', 'certifications', 'skills', 'projects', 'additional'], 'hiddenFields' => (object) []],
            ['id' => 'essential-minimal', 'name' => 'Essential Minimal', 'category' => 'Minimal', 'description' => 'Focused monochrome single-column résumé', 'style' => 'minimal', 'design' => ['font' => 'sans'], 'sections' => ['experience', 'education', 'skills', 'certifications', 'projects'], 'hiddenFields' => (object) []],
            ['id' => 'academic-research', 'name' => 'Academic Research', 'category' => 'Academic', 'description' => 'Traditional serif layout for research and education', 'style' => 'classic', 'design' => ['font' => 'serif', 'accent' => '#314E3E'], 'sections' => ['education', 'research', 'publications', 'competitions', 'projects', 'experience', 'skills', 'achievements', 'certifications', 'leadership', 'languages', 'references', 'additional', 'interests'], 'hiddenFields' => (object) []],
        ];

        // A template sets the look and the order. Sections it does not place follow at the end, so changing template never loses content.
        return array_map(fn (array $template): array => [...$template, 'sections' => array_values(array_unique([...$template['sections'], ...$all]))], $templates);
    }

    public static function catalog(): array
    {
        $builtIns = self::builtIns();
        // Standalone regression tests exercise the trusted presets without Laravel.
        if (! function_exists('app')) {
            return $builtIns;
        }

        // Memoize only on the current HTTP request (also safe for long-lived workers).
        $request = app()->bound('request') ? request() : null;
        $key = 'pm.resume_builder_templates.catalog';
        $uploaded = $request?->attributes->get($key);
        if ($uploaded === null) {
            $uploaded = \Illuminate\Support\Facades\DB::table('resume_builder_templates')
                ->orderBy('id')->get(['template_key', 'definition', 'archived_at', 'source_path', 'source_sha256', 'analysis_report', 'manifest_path'])->map(static function ($row): array {
                    $definition = json_decode($row->definition, true, 16, JSON_THROW_ON_ERROR);
                    $definition['hiddenFields'] = (object) $definition['hiddenFields'];
                    if ($row->source_path) $definition['source_path'] = $row->source_path;
                    if ($row->source_sha256) $definition['source_sha256'] = $row->source_sha256;
                    if ($row->analysis_report) $definition['analysis_report'] = json_decode($row->analysis_report, true, 16, JSON_THROW_ON_ERROR);
                    if ($row->manifest_path) $definition['manifest_path'] = $row->manifest_path;
                    return ['definition' => $definition, 'key' => $row->template_key, 'archived' => $row->archived_at !== null];
                })->all();
            $request?->attributes->set($key, $uploaded);
        }

        return self::publishedCatalog($builtIns, $uploaded);
    }

    public static function publishedCatalog(array $builtIns, array $uploaded): array
    {
        $archived = array_column(array_filter($uploaded, fn ($row) => $row['archived']), 'key');
        $builtIns = array_values(array_filter($builtIns, fn ($template) => $template['id'] === self::DEFAULT || ! in_array($template['id'], $archived, true)));
        $custom = array_values(array_map(fn ($row) => $row['definition'], array_filter($uploaded, fn ($row) => ! $row['archived'] && str_starts_with($row['key'], 'custom-'))));
        return [...$builtIns, ...$custom];
    }

    /** Only data for the existing shared renderers is allowed; no HTML/CSS or executable uploads. */
    public static function validateDefinition(array $input): array
    {
        $keys = ['id', 'name', 'category', 'description', 'style', 'sections', 'hiddenFields'];
        if (array_diff(array_keys($input), $keys) || array_diff($keys, array_keys($input))) {
            throw new \InvalidArgumentException('The template must contain exactly the supported configuration keys.');
        }
        foreach (['name' => 80, 'category' => 60, 'description' => 180] as $key => $limit) {
            if (! is_string($input[$key]) || trim($input[$key]) === '' || strlen($input[$key]) > $limit || preg_match('/[<>\x00-\x1f]/', $input[$key])) {
                throw new \InvalidArgumentException('Invalid template '.$key.'.');
            }
            $input[$key] = trim($input[$key]);
        }
        if (! is_string($input['id']) || ! preg_match('/^custom-[a-z0-9]+(?:-[a-z0-9]+)*$/D', $input['id']) || strlen($input['id']) > 80) {
            throw new \InvalidArgumentException('Use a unique lowercase template id beginning with custom-.');
        }
        if (! in_array($input['style'], ['classic', 'modern', 'minimal', 'amber-sidebar'], true)) {
            throw new \InvalidArgumentException('Choose a supported style: classic, modern, minimal or amber-sidebar.');
        }
        $sections = $input['sections'];
        if (! is_array($sections) || ! array_is_list($sections) || ! $sections || count($sections) > count(ResumeDocument::SECTIONS)) {
            throw new \InvalidArgumentException('Provide an ordered list of supported sections.');
        }
        foreach ($sections as $section) {
            if (! is_string($section) || ! array_key_exists($section, ResumeDocument::SECTIONS)) {
                throw new \InvalidArgumentException('Unknown résumé section.');
            }
        }
        if (count(array_unique($sections)) !== count($sections)) {
            throw new \InvalidArgumentException('Duplicate sections are not allowed.');
        }
        if (! is_array($input['hiddenFields'])) {
            throw new \InvalidArgumentException('Hidden fields must be an object keyed by section.');
        }
        foreach ($input['hiddenFields'] as $section => $fields) {
            if (! in_array($section, $sections, true) || ! is_array($fields) || ! array_is_list($fields)) {
                throw new \InvalidArgumentException('Invalid hidden field configuration.');
            }
            foreach ($fields as $field) {
                if (! is_string($field) || ! in_array($field, ResumeDocument::SECTIONS[$section], true) || $field === 'title' || ($field === 'subtitle' && in_array($section, ['education', 'experience'], true))) {
                    throw new \InvalidArgumentException('Unknown or required hidden field.');
                }
            }
            if (count(array_unique($fields)) !== count($fields)) {
                throw new \InvalidArgumentException('Duplicate hidden fields are not allowed.');
            }
        }
        $input['hiddenFields'] = (object) $input['hiddenFields'];

        return $input;
    }

    public static function ids(): array
    {
        return array_column(self::catalog(), 'id');
    }

    public static function get(?string $id = null): array
    {
        if ($id === null || $id === self::DEFAULT) return self::builtIns()[0];
        foreach (self::catalog() as $template) {
            if ($template['id'] === ($id ?? self::DEFAULT)) return $template;
        }
        return self::builtIns()[0];
    }

    /** Presentation-only projection; never use this to save a draft or update a profile. */
    public static function project(array $document, array $template): array
    {
        $visible = array_intersect_key($document, array_flip(ResumeDocument::CONTACT));
        $hidden = (array) $template['hiddenFields'];
        foreach ($template['sections'] as $section) {
            $allowed = array_diff(ResumeDocument::SECTIONS[$section], $hidden[$section] ?? []);
            $visible[$section] = array_map(fn ($row) => array_intersect_key($row, array_flip($allowed)), $document[$section] ?? []);
        }
        return $visible;
    }
}
