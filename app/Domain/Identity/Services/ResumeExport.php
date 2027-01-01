<?php

namespace App\Domain\Identity\Services;

use Illuminate\Http\Response;
use ZipArchive;

/** One private export pipeline for saved profiles and the current assistant editor. */
final class ResumeExport
{
    public const SECTIONS = [
        'education' => 'Education', 'experience' => 'Work Experience', 'research' => 'Research Work',
        'projects' => 'Projects', 'skills' => 'Skills', 'achievements' => 'Achievements',
        'interests' => 'Interests', 'languages' => 'Languages', 'certifications' => 'Certifications', 'publications' => 'Publications and Research',
        'competitions' => 'Research Competitions & Shared Tasks', 'leadership' => 'Leadership & Activities',
        'references' => 'References', 'additional' => 'Additional Information',
    ];

    public static function rows(array $document, string $section): array
    {
        return array_values(array_filter($document[$section] ?? [], fn ($row) => count(array_filter($row, fn ($value) => trim((string) $value) !== '')) > 0));
    }

    public static function details(array $row): array
    {
        $details = [];
        foreach (['description' => '', 'courses' => 'Courses', 'technical' => 'Technical Skills', 'soft' => 'Soft Skills', 'team' => 'Team Members'] as $key => $label) {
            foreach (preg_split('/\R/u', (string) ($row[$key] ?? '')) ?: [] as $line) {
                $line = preg_replace('/^(?:[•◦▪●○‣·*]|[-–—]\s)\s*/u', '', trim($line));
                if ($line !== '') $details[] = [$label, $line];
            }
        }
        return $details;
    }


    public static function titleLines(array $fields, array $document): array
    {
        $location = trim((string) ($fields['location'] ?? ''));
        $headline = trim((string) ($document['headline'] ?? ''));
        $role = trim((string) ($fields['role'] ?? ''));

        return [
            'Headline' => $headline !== $location ? $headline : '',
            'Role' => $role !== $headline && $role !== $location ? $role : '',
            'Location' => $location,
        ];
    }

    public static function contactValues(array $fields, array $document): array
    {
        return array_values(array_filter([
            self::cleanContactValue((string) ($document['phone'] ?? ''), 'phone'),
            trim((string) ($fields['email'] ?? '')),
            self::cleanContactValue((string) ($document['portfolio'] ?? ''), 'portfolio'),
            self::cleanContactValue((string) ($document['github'] ?? ''), 'github'),
            self::cleanContactValue((string) ($document['linkedin'] ?? ''), 'linkedin'),
        ], static fn (string $value): bool => $value !== ''));
    }

    public static function cleanContactValue(string $value, string $type): string
    {
        $value = trim(preg_replace('/\s+/u', ' ', $value));
        if ($value === '') return '';
        if (in_array($type, ['phone', 'email'], true)) return $value;

        if (preg_match('~((?:https?://|www\.)[^\s|<>]+)~i', $value, $match)) {
            return rtrim($match[1], ',;)');
        }

        return $value;
    }

    public static function normalizeImportedContacts(array $fields, array $document): array
    {
        foreach (['portfolio', 'github', 'linkedin'] as $type) {
            if (isset($document[$type])) $document[$type] = self::cleanContactValue($document[$type], $type);
        }
        if (isset($document['headline']) && isset($fields['name']) && strcasecmp(trim($document['headline']), trim($fields['name'])) === 0) {
            unset($document['headline']);
        }
        return $document;
    }

    public function render(array $fields, array $document, string $format, ?string $templateId = null, ?array $layout = null): Response
    {
        $metrics = ResumeLayout::metrics($layout);
        $template = ResumeBuilderTemplates::get($templateId);
        // Joins lines that were only wrapped by the source document: the next one carries on in lower case.
        if (isset($fields['summary'])) $fields['summary'] = preg_replace('/([^.!?:\r\n])[ \t]*\R[ \t]*(?=\p{Ll})/u', '$1 ', (string) $fields['summary']);
        $document = ResumeBuilderTemplates::project($document, $template);
        $sections = array_replace(array_fill_keys($template['sections'], ''), array_intersect_key(self::SECTIONS, array_flip($template['sections'])));
        $headers = ['Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff', 'X-Frame-Options' => 'DENY'];
        if (($template['style'] ?? null) === 'native-word') {
            try {
                $bytes = app(\App\Services\Resume\NativeWordRender::class)->export($template, $fields, $document, $format);
            } catch (\InvalidArgumentException|\RuntimeException $exception) {
                throw \Illuminate\Validation\ValidationException::withMessages(['template'=>$exception->getMessage()]);
            }
            return response($bytes, 200, [...$headers,
                'Content-Type'=>$format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'Content-Disposition'=>$format === 'pdf' ? 'inline; filename="pmwaypoint-resume.pdf"' : 'attachment; filename="pmwaypoint-resume.docx"',
            ]);
        }
        $arrangement = ResumeLayout::arrange($fields, $document, array_keys($sections), $layout, ($template['style'] ?? null) === 'amber-sidebar');
        if ($format === 'pdf') {
            return response()->view('profile.resume-export', compact('fields', 'document', 'format', 'template', 'sections', 'metrics', 'arrangement'), 200, $headers);
        }

        abort_unless(class_exists(ZipArchive::class), 503, 'Word export is temporarily unavailable.');
        $file = tempnam(sys_get_temp_dir(), 'pm-cv-');
        abort_if($file === false, 503, 'Word export is temporarily unavailable.');
        $zip = new ZipArchive();
        $opened = false;
        try {
            abort_unless($zip->open($file, ZipArchive::CREATE | ZipArchive::OVERWRITE) === true, 503, 'Word export is temporarily unavailable.');
            $opened = true;
            foreach (ResumeWordDocument::parts($fields, $document, strtoupper(now()->format('M, Y')), $sections, $template['style'], $template['design'] ?? [], $metrics, $arrangement) as $name => $content) {
                abort_unless($zip->addFromString($name, $content), 503, 'Word export is temporarily unavailable.');
            }
            $closed = $zip->close();
            $opened = false;
            abort_unless($closed, 503, 'Word export is temporarily unavailable.');
            $bytes = file_get_contents($file);
            abort_if($bytes === false || $bytes === '', 503, 'Word export is temporarily unavailable.');
            return response($bytes, 200, [...$headers,
                'Content-Type' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'Content-Disposition' => 'attachment; filename="pmwaypoint-resume.docx"',
            ]);
        } finally {
            if ($opened) $zip->close();
            @unlink($file);
        }
    }
}
