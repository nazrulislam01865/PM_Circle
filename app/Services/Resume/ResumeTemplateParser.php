<?php

namespace App\Services\Resume;

use App\Domain\Identity\Services\ResumeDocument;
use App\Domain\Identity\Services\ResumeExport;

/** Local, conservative parser for the approved CV layout. Never invent missing values. */
final class ResumeTemplateParser
{
    private const HEADINGS = [
        'personal profile' => 'summary', 'professional summary' => 'summary', 'summary' => 'summary', 'about me' => 'summary',
        'education' => 'education', 'work experience' => 'experience', 'professional experience' => 'experience', 'experience' => 'experience',
        'research work' => 'research', 'research' => 'research', 'university projects' => 'projects', 'projects' => 'projects',
        'skills' => 'skills', 'skills & abilities' => 'skills', 'skills and abilities' => 'skills', 'technical skills' => 'skills', 'achievements' => 'achievements', 'awards' => 'achievements',
        'interests' => 'interests', 'languages' => 'languages', 'certifications' => 'certifications',
        'certifications & courses' => 'certifications', 'certifications and courses' => 'certifications', 'certificates' => 'certifications', 'courses & certifications' => 'certifications',
        'publications and research' => 'publications', 'publications & research' => 'publications', 'publications' => 'publications', 'research publications' => 'publications',
        'research competitions & shared tasks' => 'competitions', 'research competitions and shared tasks' => 'competitions', 'competitions' => 'competitions',
        'leadership & activities' => 'leadership', 'leadership and activities' => 'leadership', 'extracurricular activities' => 'leadership', 'activities' => 'leadership',
        'references' => 'references', 'referees' => 'references', 'professional references' => 'references', 'academic projects' => 'projects', 'personal projects' => 'projects',
        'employment history' => 'experience', 'education & qualifications' => 'education', 'professional certifications' => 'certifications', 'certification' => 'certifications', 'training & certifications' => 'certifications', 'selected publications' => 'publications', 'honors & awards' => 'achievements', 'honours & awards' => 'achievements', 'additional information' => 'additional',
    ];

    /** Shared heading aliases for resume content and catalog template imports. */
    public static function sectionForHeading(string $heading): ?string
    {
        $heading = strtolower(trim($heading, " \t:"));
        $heading = preg_replace('/\s+/u', ' ', $heading);

        return self::HEADINGS[$heading] ?? null;
    }

    public function parse(string $text): array
    {
        $groups = ['header' => []];
        $section = 'header';
        $extra = [];
        $extraIndex = null;
        foreach (preg_split('/\R/u', $text) as $line) {
            $line = trim(preg_replace('/[\p{Co}\x{FFFD}\x{FEFF}]/u', '', str_replace("\xC2\xA0", ' ', $line)));
            if ($line === '' || preg_match('/^(?:[A-Z]{3,9},?\s+\d{4}\s+)?\d{1,3}$/u', $line)) {
                continue;
            }
            $heading = strtolower(trim(self::clean($line), ' :'));
            $heading = preg_replace('/\s+/u', ' ', $heading);
            // Layout extraction may place a legend beside the heading.
            $heading = preg_replace('/\s+c\s*=\s*conference.*$/i', '', $heading);
            if (isset(self::HEADINGS[$heading])) {
                $section = self::HEADINGS[$heading];
                $extraIndex = null;

                continue;
            }
            if ($section !== 'header' && (preg_match('/^[A-Z][A-Za-z &\/]{2,55}:$/D', self::clean($line)) || preg_match('/^[A-Z]{3,}(?:[ &\/]+[A-Z]{2,}){1,5}$/D', self::clean($line))) && ! preg_match('/^(?:Courses|Technical Skills|Soft Skills|Team Members?|Email|Phone|Relationship|GPA|CGPA|Role|Location|Website|LinkedIn|GitHub):$/i', self::clean($line))) {
                $section = 'additional';
                $extra[] = ['title' => rtrim(self::clean($line), ':'), 'description' => ''];
                $extraIndex = array_key_last($extra);

                continue;
            }
            if ($section === 'additional' && $extraIndex !== null) {
                $extra[$extraIndex]['description'] = trim($extra[$extraIndex]['description']."\n".self::clean($line));
            } else {
                $groups[$section][] = $line;
            }
        }
        $fields = [];
        $document = [];
        $warnings = [];
        $header = $groups['header'];
        $header = array_map(self::clean(...), $header);
        if (isset($header[0]) && preg_match('/^[\p{L}][\p{L} .\x{2019}\x{27}-]{2,79}$/u', $header[0])) {
            $fields['name'] = $header[0];
        }
        foreach (array_slice($header, 1) as $line) {
            if ($this->isLocation($line) && ! isset($fields['location'])) {
                $fields['location'] = mb_substr($line, 0, 241);
            } elseif (! isset($document['headline']) && preg_match('/\b(engineer|developer|manager|coordinator|student|researcher|analyst|consultant|designer|intern|specialist|architect|lead|graduate)\b/i', $line) && ! preg_match('/@|https?:|\d{5}|github|linkedin|portfolio/i', $line)) {
                $document['headline'] = mb_substr($line, 0, 180);
                $fields['role'] = mb_substr(trim(explode('|', $line)[0]), 0, 80);
            }
        }
        $contact = implode("\n", $header);
        if (preg_match('/(?<!\d)\+?\d[\d ()-]{7,18}\d(?!\d)/', $contact, $match)) {
            $document['phone'] = trim($match[0]);
        }
        if (preg_match('/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i', $contact)) {
            $warnings[] = 'Email found in the document. Your account email is not changed by import.';
        }
        foreach (['github', 'linkedin'] as $site) {
            if (preg_match('~(?:https?://)?(?:www\.)?'.$site.'\.com/[^\s|<>]+~i', $contact, $match)) {
                $document[$site] = mb_substr(rtrim($match[0], ',;)'), 0, 255);
            } elseif (preg_match('~\b'.$site.'\s*:\s*([a-z0-9_-]+)~i', $contact, $match)) {
                $document[$site] = $match[1];
            }
        }
        if (preg_match('~(?:portfolio|website)\s*[:|]?\s*((?:https?://|www\.)[^\s|<>]+)~i', $contact, $match)) {
            $document['portfolio'] = mb_substr(rtrim($match[1], ',;)'), 0, 255);
        } elseif (preg_match_all('~https?://[^\s|<>]+~i', $contact, $links)) {
            foreach ($links[0] as $link) {
                if (! preg_match('~github\.com|linkedin\.com~i', $link)) {
                    $document['portfolio'] = mb_substr(rtrim($link, ',;)'), 0, 255);
                    break;
                }
            }
        }
        if ($extra) {
            $document['additional'] = array_map(fn ($row) => ['title' => mb_substr($row['title'], 0, 255), 'description' => mb_substr($row['description'], 0, 4000)], array_slice($extra, 0, 20));
        }
        if (isset($groups['summary'])) {
            $fields['summary'] = mb_substr(implode("\n", $groups['summary']), 0, 2000);
        }
        foreach (ResumeDocument::SECTIONS as $key => $allowed) {
            if (! isset($groups[$key])) {
                continue;
            }
            $rows = match ($key) {
                'skills', 'interests', 'languages' => $this->labelRows($groups[$key], $key),
                'achievements' => $this->awards($groups[$key]),
                'certifications' => $this->certificates($groups[$key]),
                'additional' => [['title' => 'Additional Information', 'description' => implode("\n", $groups[$key])]],
                'competitions', 'publications', 'leadership', 'references' => $this->otherEntries($groups[$key], $key),
                default => $this->entries($groups[$key], $key),
            };
            if (count($rows) > 20) {
                $warnings[] = 'Only the first 20 '.$key.' entries can be imported. Review the source text for the remainder.';
            }
            $mapped = array_map(function ($row) use ($allowed) {
                $row = array_intersect_key($row, array_flip($allowed));
                foreach ($row as $field => $value) {
                    $row[$field] = mb_substr(self::clean($value), 0, in_array($field, ['description', 'courses'], true) ? 4000 : 255);
                }

                return $row;
            }, array_slice($rows, 0, 20));
            $document[$key] = array_slice(array_merge($document[$key] ?? [], $mapped), 0, 20);
        }
        foreach (['education', 'experience'] as $key) {
            foreach ($document[$key] ?? [] as $index => $row) {
                if (empty($row['title']) || empty($row['subtitle'])) {
                    $warnings[] = ucfirst($key).' entry '.($index + 1).' has an ambiguous institution/employer or qualification/role. Review the original before submitting.';
                }
            }
        }
        if (count($groups) === 1) {
            $warnings[] = 'No recognized CV section headings were found. Use the source text to complete the template manually.';
        }
        $warnings[] = 'Local extraction is format-dependent. Check dates, entry boundaries, links and any unmatched text before applying. Long fields may need manual shortening. No AI is used.';
        $document = ResumeExport::normalizeImportedContacts($fields, $document);

        return ['fields' => $fields, 'document' => $document, 'warnings' => $warnings, 'source_text' => $text];
    }

    private function columns(string $line): array
    {
        return preg_split('/\s{2,}|\t+/u', trim($line), 2);
    }

    private function labelRows(array $lines, string $section): array
    {
        $rows = [];
        foreach ($lines as $line) {
            $parts = $this->columns($line);
            if (count($parts) === 1 && $section === 'skills' && preg_match('/^(Programming|Miscellaneous|Soft Skills|Research Skills|Technical Skills|Professional Skills)\s+(.+)$/iu', $line, $m)) {
                $parts = [$m[1], $m[2]];
            }
            if (count($parts) === 1 && preg_match('/^([^:]{1,60}):\s*(.+)$/u', $line, $m)) {
                $parts = [$m[1], $m[2]];
            }
            if (count($parts) === 2) {
                $rows[] = ['title' => $parts[0], 'description' => $parts[1]];
            } elseif ($section === 'languages' && preg_match('/^(.+?)\s+((?:native|professional|full|limited|elementary|fluent|basic|intermediate|advanced).*)$/i', $line, $m)) {
                $rows[] = ['title' => $m[1], 'description' => $m[2]];
            } elseif ($rows && $section !== 'languages') {
                $rows[array_key_last($rows)]['description'] .= ' '.$line;
            } else {
                $rows[] = ['title' => $section === 'skills' ? 'Skills' : $line, 'description' => $section === 'skills' ? $line : ''];
            }
        }

        return $rows;
    }

    private function awards(array $lines): array
    {
        $rows = [];
        foreach ($lines as $line) {
            if (preg_match('/^(\d{4})\s+(.+)$/u', $line, $m)) {
                $parts = preg_split('/\s{2,}|\t+/u', trim($m[2]));
                $rows[] = ['period' => $m[1], 'title' => $parts[0], 'subtitle' => $parts[1] ?? ''];
            } else {
                $rows[] = ['title' => $line];
            }
        }

        return $rows;
    }

    public static function clean(string $value): string
    {
        return trim(preg_replace('/^(?:(?:[•◦▪●○‣·*\p{Co}\x{FFFD}]|[-–—]\s)\s*)+/mu', '', trim($value)));
    }

    private function isLocation(string $line): bool
    {
        return (bool) preg_match('/^[\p{L}][\p{L} .\x{2019}-]{1,60}(?:\s*,\s*[\p{L}][\p{L} .-]{1,60}){1,2}$/u', $line);
    }

    private function isInstitution(string $line): bool
    {
        return (bool) preg_match('/\b(university|college|school|institute|academy|polytechnic)\b/i', $line) && ! $this->isDegree($line);
    }

    private function isDegree(string $line): bool
    {
        return (bool) preg_match('/\b(bachelor|master|doctorate|phd|diploma|certificate|qualification|secondary|B\.?Sc|M\.?Sc|BBA|MBA|SSC|HSC|BEng|MEng)\b/i', $line) && ! preg_match('/\b(?:school|college|university)\s*$/i', $line);
    }

    private function isRole(string $line): bool
    {
        return mb_strlen($line) < 120 && (bool) preg_match('/\b(engineer|developer|intern|manager|coordinator|analyst|consultant|assistant|officer|researcher|director|designer|lead|attachment|specialist|administrator|teacher)\b/i', $line) && ! preg_match('/^(?:currently|worked|developed|built|led|managed|supported|conducted|completed|learned|responsible|implemented|collaborated)\b/i', $line);
    }

    private function datePart(string $line): ?array
    {
        $month = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
        $date = '(?:'.$month.'\s+)?(?:19|20)\d{2}(?:-\d{2}(?:-\d{2})?)?';
        if (! preg_match('/(?:^|\s|\()('.$date.'(?:\s*(?:[–—-]|to)\s*(?:'.$date.'|present|current|ongoing))?)\s*\)?\s*$/iu', $line, $m, PREG_OFFSET_CAPTURE)) {
            return null;
        }

        return [trim($m[1][0]), trim(substr($line, 0, $m[0][1]), " \t(")];
    }

    private function certificates(array $lines): array
    {
        $rows = [];
        foreach ($lines as $raw) {
            $line = self::clean($raw);
            if ($line === '') {
                continue;
            }
            if ($rows && preg_match('/(?:\b(?:and|or|with|for|of|in)|-)$/i', $rows[array_key_last($rows)]['title']) && ! preg_match('/^[^:]{2,40}:/u', $line)) {
                $rows[array_key_last($rows)]['title'] .= ' '.$line;

                continue;
            }
            if ($rows && preg_match('/^\(([^)]+)\)$/u', $line, $m)) {
                $rows[array_key_last($rows)]['subtitle'] = $m[1];

                continue;
            }
            // Semicolon-separated certificates are independent entries, not one project.
            foreach (preg_split('/;\s*/u', $line) as $part) {
                if ($part === '') {
                    continue;
                }
                if (preg_match('/^([^:]{2,70}):\s*(.+)$/u', $part, $m)) {
                    $rows[] = ['title' => $m[2], 'subtitle' => $m[1]];
                } else {
                    $rows[] = ['title' => $part];
                }
            }
        }

        return $rows;
    }

    private function otherEntries(array $lines, string $section): array
    {
        $rows = [];
        foreach ($lines as $raw) {
            $line = self::clean($raw);
            if ($line === '') {
                continue;
            }
            if ($section === 'references' && $rows && ! preg_match('/^(?:\d+[.)]\s*|(?:Dr|Prof|Mr|Ms|Mrs)\.\s)/i', $line)) {
                $rows[array_key_last($rows)]['description'] = trim(($rows[array_key_last($rows)]['description'] ?? '')."\n".$line);
            } elseif ($section === 'publications' && $rows && ! preg_match('/^(?:\[[A-Za-z]*\.?\d+\]|\d+[.)]\s)/u', $line)) {
                $rows[array_key_last($rows)]['description'] = trim(($rows[array_key_last($rows)]['description'] ?? '').' '.$line);
            } elseif ($section === 'competitions' && $rows && ! preg_match('/^\d+\s*(?:st|nd|rd|th)?\s*\//i', $line)) {
                $last = array_key_last($rows);
                $rows[$last]['description'] = trim(($rows[$last]['description'] ?? '').' '.$line);
            } else {
                $rows[] = ['title' => $line];
            }
        }

        return $rows;
    }

    private function entries(array $lines, string $section): array
    {
        $rows = [];
        $row = [];
        $flush = function () use (&$rows, &$row): void {
            if ($row) {
                $rows[] = $row;
            } $row = [];
        };
        $append = function (string $value) use (&$row): void {
            $row['description'] = trim(($row['description'] ?? '')."\n".$value);
        };
        foreach ($lines as $i => $raw) {
            $bullet = (bool) preg_match('/^(?:[•◦▪●○‣·*]|[-–—]\s)/u', trim($raw));
            $line = self::clean($raw);
            if ($line === '') {
                continue;
            }
            $next = self::clean($lines[$i + 1] ?? '');
            if ($section === 'projects' && preg_match('/^\[?([^\[\]|]{2,150})\s*[\]|]\s*(.+)$/u', $line, $m)) {
                $flush();
                $row = ['title' => trim($m[1]), 'description' => trim($m[2])];

                continue;
            }
            if (preg_match('/^(Courses|Technical Skills|Soft Skills|Team Members?)\s*:\s*(.*)$/iu', $line, $m) && $row) {
                $field = match (strtolower($m[1])) {
                    'courses' => 'courses','technical skills' => 'technical','soft skills' => 'soft',default => 'team'
                };
                $row[$field] = $m[2];

                continue;
            }
            if (preg_match('/^(?:GPA|CGPA|Grade|Total Score|Honou?rs)\s*:/i', $line)) {
                $append($line);

                continue;
            }
            $parts = $this->columns($line);
            $left = $parts[0];
            $right = $parts[1] ?? '';
            $date = $this->datePart($left);
            $rightDate = $this->datePart($right);
            if ($rightDate && $rightDate[1] === '') {
                $date = [$rightDate[0], $left];
            }
            $name = $date ? $date[1] : $left;
            if ($date && $name === '') {
                if (! isset($row['period'])) {
                    $row['period'] = $date[0];
                } else {
                    $append($line);
                }

continue;
            }
            if ($right === '' && $this->isLocation($line) && ! $this->isRole($line) && ! $this->isDegree($line)) {
                if (! isset($row['location'])) {
                    $row['location'] = $line;
                } else {
                    $append($line);
                }

continue;
            }
            $new = $name !== '' && mb_strlen($name) <= 180 && ($section === 'education' ? $this->isInstitution($name) : ($section === 'experience' ? (! $this->isRole($name) && ($this->isRole($next) || ($date && $name !== '') || ($this->datePart($next) && ! $this->isLocation($name)))) : (! $bullet && ($this->isLocation($next) || $this->isLocation($right) || ($this->datePart($next) && ! isset($row['title']))) && $name !== '')));
            if ($new && ! preg_match('/^(?:currently|developed|worked|built|implemented|conducted|completed|learned|supported|led|managed|collaborated)\b/i', $name)) {
                $flush();
                $row = ['title' => $name];
                if ($date) {
                    $row['period'] = $date[0];
                }
                if ($this->isLocation($right)) {
                    $row['location'] = $right;
                }

                continue;
            }
            if (($section === 'education' && $this->isDegree($name)) || ($section === 'experience' && $this->isRole($name))) {
                if (isset($row['subtitle'])) {
                    $flush();
                }
                $row['subtitle'] = $name;
                if ($date) {
                    $row['period'] = $date[0];
                }
                if ($this->isLocation($right)) {
                    $row['location'] = $right;
                }

                continue;
            }
            if (! $row) {
                if (! $bullet && mb_strlen($name) <= 180) {
                    $row = ['title' => $name];
                    if ($date) {
                        $row['period'] = $date[0];
                    } if ($this->isLocation($right)) {
                        $row['location'] = $right;
                    }
                } else {
                    $append($line);
                }

                continue;
            }
            if (! isset($row['title']) && ! $bullet && mb_strlen($name) <= 180) {
                $row['title'] = $name;

                continue;
            }
            if (in_array($section, ['research', 'projects'], true) && ! $bullet && ! isset($row['subtitle']) && ($date || $this->datePart($next))) {
                $row['subtitle'] = $name;
                if ($date) {
                    $row['period'] = $date[0];
                }

continue;
            }
            $append($line);
        }
        $flush();

        return $rows;
    }
}
