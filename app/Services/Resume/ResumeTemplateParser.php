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
        'awards & achievements' => 'achievements', 'awards and achievements' => 'achievements', 'skills' => 'skills', 'skills & abilities' => 'skills', 'skills and abilities' => 'skills', 'technical skills' => 'skills', 'achievements' => 'achievements', 'awards' => 'achievements',
        'interests' => 'interests', 'languages' => 'languages', 'certifications' => 'certifications',
        'certifications & courses' => 'certifications', 'certifications and courses' => 'certifications', 'certificates' => 'certifications', 'courses & certifications' => 'certifications',
        'publications and research' => 'publications', 'publications & research' => 'publications', 'publications' => 'publications', 'research publications' => 'publications',
        'research competitions & shared tasks' => 'competitions', 'research competitions and shared tasks' => 'competitions', 'competitions' => 'competitions',
        'leadership & activities' => 'leadership', 'leadership and activities' => 'leadership', 'extracurricular activities' => 'leadership', 'activities' => 'leadership',
        'references' => 'references', 'referees' => 'references', 'professional references' => 'references', 'academic projects' => 'projects', 'personal projects' => 'projects',
        'employment history' => 'experience', 'education & qualifications' => 'education', 'professional certifications' => 'certifications', 'certification' => 'certifications', 'training & certifications' => 'certifications', 'selected publications' => 'publications', 'honors & awards' => 'achievements', 'honours & awards' => 'achievements', 'additional information' => 'additional',
        'career history' => 'experience', 'work history' => 'experience', 'employment' => 'experience', 'employment record' => 'experience', 'professional background' => 'experience', 'career experience' => 'experience', 'relevant experience' => 'experience', 'work experiences' => 'experience', 'internships' => 'experience', 'internship experience' => 'experience',
        'academic background' => 'education', 'academic qualifications' => 'education', 'educational qualifications' => 'education', 'educational background' => 'education', 'education and training' => 'education', 'academics' => 'education', 'qualifications' => 'education',
        'core skills' => 'skills', 'key skills' => 'skills', 'core competencies' => 'skills', 'key competencies' => 'skills', 'competencies' => 'skills', 'expertise' => 'skills', 'areas of expertise' => 'skills', 'technical expertise' => 'skills', 'technical proficiencies' => 'skills', 'skill set' => 'skills',
        'training and certifications' => 'certifications', 'training and certification' => 'certifications', 'licenses and certifications' => 'certifications', 'licences and certifications' => 'certifications', 'certificates and training' => 'certifications', 'professional development' => 'certifications',
        'profile' => 'summary', 'career profile' => 'summary', 'career summary' => 'summary', 'executive summary' => 'summary', 'professional profile' => 'summary', 'objective' => 'summary', 'career objective' => 'summary',
        'key projects' => 'projects', 'selected projects' => 'projects',
        'accomplishments' => 'achievements', 'key achievements and awards' => 'achievements',
    ];

    /** A standalone line made only of these words is a CV heading, even when the website has no such section. */
    private const HEADING_WORDS = [
        'academic', 'additional', 'and', 'awards', 'career', 'certificates', 'certifications', 'competitions', 'conference', 'conferences',
        'declaration', 'education', 'educational', 'employment', 'exam', 'experience', 'experiences', 'extracurricular', 'fellowships', 'grants',
        'history', 'hobbies', 'honors', 'honours', 'industry', 'interests', 'internship', 'internships', 'invited', 'journal', 'key', 'languages',
        'leadership', 'licenses', 'memberships', 'affiliations', 'objective', 'of', 'other', 'patents', 'personal', 'presentations', 'professional',
        'projects', 'publications', 'qualifications', 'references', 'relevant', 'research', 'scholarships', 'scores', 'selected', 'seminars',
        'service', 'services', 'skills', 'soft', 'statement', 'talks', 'teaching', 'technical', 'test', 'training', 'trainings', 'volunteer',
        'volunteering', 'work', 'workshops',
    ];

    private const HEADING_NOUNS = '/\b(?:awards|certificates|certifications|competitions|declaration|education|experiences?|fellowships|grants|hobbies|honou?rs|interests|internships?|languages|licenses|memberships|affiliations|objective|patents|presentations|projects|publications|qualifications|references|scholarships|scores|seminars|services?|skills|talks|trainings?|volunteering|workshops|history)$/';

    /** Shared heading aliases for resume content and catalog template imports. */
    public static function sectionForHeading(string $heading): ?string
    {
        $heading = strtolower(trim($heading, " \t:"));
        $heading = preg_replace('/\s+/u', ' ', $heading);

        return self::HEADINGS[$heading] ?? null;
    }

    /**
     * Resolve a CV heading to a website section. Returns 'ignored' for a heading the website does not list,
     * so its content is left out instead of leaking into the previous section, and null for ordinary text.
     */
    public static function resolveHeading(string $line): ?string
    {
        $line = self::clean($line);
        if (($known = self::sectionForHeading($line)) !== null) {
            return $known;
        }
        $heading = strtolower(trim($line, " \t:"));
        $words = preg_split('/[\s&\/,]+/u', $heading, -1, PREG_SPLIT_NO_EMPTY);
        if (! $words || count($words) > 6 || ! preg_match('/^[A-Z]/', $line) || array_diff($words, self::HEADING_WORDS) || ! preg_match(self::HEADING_NOUNS, $heading)) {
            return null;
        }
        // The first matching rule wins, so "Volunteer Experience" is not mistaken for paid work.
        foreach ([
            'volunteer|service|training|workshop|seminar|membership|affiliation|patent|presentation|talks|scholarship|fellowship|grant|scores|declaration' => 'ignored',
            'publications' => 'publications', 'interests|hobbies' => 'interests', 'competitions' => 'competitions',
            'certificates|certifications|licenses' => 'certifications', 'skills' => 'skills', 'objective' => 'summary',
            'research' => 'research', 'projects' => 'projects', 'leadership' => 'leadership', 'languages' => 'languages',
            'education|qualifications' => 'education', 'awards|honou?rs' => 'achievements', 'references' => 'references',
            'experience|employment|internship|work' => 'experience',
        ] as $pattern => $section) {
            if (preg_match('/'.$pattern.'/', $heading)) {
                return $section;
            }
        }

        return 'ignored';
    }

    public function parse(string $text): array
    {
        $groups = ['header' => []];
        $section = 'header';
        $layout = [];
        $ignored = [];
        $source = array_map(
            fn ($line) => rtrim(preg_replace('/[\p{Co}\x{FFFD}\x{FEFF}]/u', '', str_replace("\xC2\xA0", ' ', $line))),
            preg_split('/\R/u', $text),
        );
        foreach ($source as $position => $raw) {
            $line = trim($raw);
            if ($line === '' || preg_match('/^(?:[A-Z]{3,9},?\s+\d{4}\s+)?\d{1,3}$/u', $line)) {
                continue;
            }
            // Layout extraction may place a legend beside the heading.
            $heading = self::resolveHeading(preg_replace('/\s+c\s*=\s*conference.*$/i', '', $line));
            // "Soft Skills" inside Skills is a category label, not a new section.
            if ($heading === 'skills' && $section === 'skills') {
                $heading = null;
            }
            if ($heading === null && $section !== 'header' && $this->isUnlistedCapsHeading($line, $source, $position)) {
                $heading = 'ignored';
            }
            if ($heading !== null) {
                $section = $heading;
                if ($heading === 'ignored') {
                    $ignored[] = rtrim(self::clean($line), ':');
                }

                continue;
            }
            // A two-column block can share its first row with the heading, for example "References    2. Dr. Name".
            $parts = $this->columns($line);
            if (count($parts) === 2 && ($beside = self::sectionForHeading(self::clean($parts[0]))) !== null && ($section !== 'skills' || in_array($beside, ['experience', 'education', 'projects', 'publications', 'certifications'], true))) {
                $section = $beside;
                $offset = mb_strpos($raw, $parts[1], mb_strpos($raw, $parts[0]) + mb_strlen($parts[0]));
                $raw = str_repeat(' ', $offset).$parts[1];
                $line = $parts[1];
            }
            $groups[$section][] = $line;
            $layout[$section][] = $raw;
        }
        unset($groups['ignored']);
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
            } elseif (! isset($document['headline']) && ! $this->datePart($line) && preg_match('/\b(engineer|developer|manager|coordinator|student|researcher|analyst|consultant|designer|intern|specialist|architect|lead|graduate)\b/i', $line) && ! preg_match('/@|https?:|\d{5}|github|linkedin|portfolio/i', $line)) {
                $document['headline'] = mb_substr($line, 0, 180);
                $fields['role'] = mb_substr(trim(explode('|', $line)[0]), 0, 80);
            }
        }
        foreach ($header as $line) {
            foreach (preg_split('/\s*\|\s*/u', $line) as $part) {
                if (! isset($fields['location']) && $part !== ($fields['name'] ?? '') && $this->isLocation($part)) {
                    $fields['location'] = mb_substr($part, 0, 241);
                }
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
        if ($ignored) {
            $warnings[] = 'These headings have no matching résumé section here, so they were not imported: '.mb_substr(implode(', ', array_unique($ignored)), 0, 300).'.';
        }
        if (isset($groups['summary'])) {
            // "Research Interests: ..." belongs in the website's Interests section, not the summary.
            $summary = implode("\n", $groups['summary']);
            if (preg_match('/^(?:research )?interests\s*:\s*(.+)$/imsu', $summary, $match, PREG_OFFSET_CAPTURE)) {
                $document['interests'] = [['title' => 'Research Interests', 'description' => mb_substr(preg_replace('/\s+/u', ' ', trim($match[1][0])), 0, 4000)]];
                $summary = trim(substr($summary, 0, $match[0][1]));
            }
            $fields['summary'] = mb_substr(preg_replace('/^(?:career )?objective\s*:\s*/iu', '', $summary), 0, 2000);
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
                'publications' => $this->publications($groups[$key]),
                'references' => $this->otherEntries($this->readingOrder($layout[$key]), $key),
                'competitions', 'leadership' => $this->otherEntries($groups[$key], $key),
                'projects' => $this->sideLabelEntries($layout[$key]) ?? $this->entries($this->joinWrappedBullets($layout[$key]), $key),
                default => $this->entries($this->arrangeEntryLines($this->joinWrappedBullets($layout[$key]), $key), $key),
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
        foreach ($document['experience'] ?? [] as $row) {
            if (! isset($fields['role']) && ! empty($row['subtitle']) && preg_match('/\b(?:present|current|ongoing)\b/i', $row['period'] ?? '')) {
                $fields['role'] = mb_substr($row['subtitle'], 0, 80);
            }
        }
        foreach (['education', 'experience'] as $key) {
            foreach ($document[$key] ?? [] as $index => $row) {
                if (empty($row['title']) || empty($row['subtitle'])) {
                    $warnings[] = ucfirst($key).' entry '.($index + 1).' has an ambiguous institution/employer or qualification/role. Review the original before submitting.';
                }
            }
        }
        if (count($groups) > 1 && ! array_intersect_key($document, array_flip(['experience', 'education', 'skills', 'research', 'projects']))) {
            $warnings[] = 'This layout could not be read reliably. Compare every section with your CV, or use AI import if it is available.';
        }
        if (count($groups) === 1) {
            $warnings[] = 'No recognized CV section headings were found. Use the source text to complete the template manually.';
        }
        $warnings[] = 'Local extraction is format-dependent. Check dates, entry boundaries, links and any unmatched text before applying. Long fields may need manual shortening. No AI is used.';
        $document = ResumeExport::normalizeImportedContacts($fields, $document);

        return ['fields' => $fields, 'document' => $document, 'warnings' => $warnings, 'source_text' => $text];
    }

    /** Capitalised headings outside the known vocabulary, but not employers, schools or job titles. */
    private function isUnlistedCapsHeading(string $line, array $source, int $position): bool
    {
        $line = self::clean($line);
        if (! preg_match('/^[A-Z]{3,}(?:[ &\/]+[A-Z]{2,}){1,5}:?$/D', $line) || $this->isInstitution($line) || $this->isRole($line) || $this->isDegree($line)
            || preg_match('/\b(?:LLC|LTD|LIMITED|INC|PLC|GMBH|COMPANY|GROUP|BANK|LAB|LABS)\b/', $line)) {
            return false;
        }
        for ($next = $position + 1; isset($source[$next]) && trim($source[$next]) === ''; $next++);
        $following = self::clean($source[$next] ?? '');

        // An employer in capitals is followed by its role, dates or location.
        return ! $this->isRole($following) && ! $this->datePart($following) && ! $this->isLocation($following);
    }

    private function joinWrapped(string $before, string $after): string
    {
        // Undo end-of-line hyphenation ("Adver-" + "sarial"), but keep real compounds such as "graph-based".
        if (preg_match('/\p{Ll}-$/u', $before) && preg_match('/^\p{Ll}/u', $after)) {
            return (preg_match('/^(?:based|level|time|driven|aware|end|of|to|in|the|and|scale|quality)\b/u', $after) ? $before : mb_substr($before, 0, -1)).$after;
        }

        if (preg_match('/\p{Ll}-$/u', $before) && preg_match('/^\p{Lu}/u', $after)) {
            return $before.$after;
        }

        return trim($before.' '.$after);
    }

    /** Rejoin bullet text that the PDF wrapped onto indented lines, so each bullet stays one detail. */
    private function joinWrappedBullets(array $lines): array
    {
        $joined = [];
        $textColumn = null;
        $wide = 0.6 * max(array_map(mb_strlen(...), $lines ?: ['']));
        $full = false;
        foreach ($lines as $raw) {
            $line = trim($raw);
            $indent = mb_strlen($raw) - mb_strlen(ltrim($raw));
            if (preg_match('/^(?:[•◦▪●○‣·*]|[-–—]\s)\s*/u', $line, $marker)) {
                $textColumn = $indent + mb_strlen($marker[0]);
                $joined[] = $line;
            } elseif ($full && $textColumn !== null && $indent > 0 && $indent >= $textColumn - 1 && count($this->columns($line)) === 1) {
                $joined[array_key_last($joined)] = $this->joinWrapped($joined[array_key_last($joined)], $line);
            } else {
                $textColumn = null;
                $joined[] = $line;
            }
            // Text only wraps from a line that filled the page width and has no date or location column.
            $full = mb_strlen($raw) >= $wide && count($this->columns($line)) === 1;
        }

        return $joined;
    }

    /** Rewrite other common entry layouts into "organisation   dates" followed by "role or degree   place". */
    private function arrangeEntryLines(array $lines, string $section): array
    {
        if (! in_array($section, ['experience', 'education'], true)) {
            return $lines;
        }
        $month = '(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+|\d{1,2}[\/.])?';
        $range = $month.'(?:19|20)\d{2}\s*(?:[–—-]|to)\s*(?:'.$month.'(?:19|20)\d{2}|present|current|ongoing)';
        $out = [];
        foreach ($lines as $line) {
            if (preg_match('/^('.$range.')[\s|:]{2,}(\S.*)$/iu', $line, $m)) {
                $line = $m[2].'    '.$m[1];
            }
            if (preg_match('/^(?:[•◦▪●○‣·*]|[-–—]\s)/u', $line) || mb_strlen($line) > 140) {
                $out[] = $line;

                continue;
            }
            $date = $this->datePart($line);
            $name = rtrim($date ? $date[1] : $line, ' ,|(');
            $suffix = $date ? '    '.$date[0] : '';
            $parts = preg_split('/\s*(?:,|\||\s[–—]\s|\s+at\s+|\s+@\s+)\s*/u', $name);
            if (count($parts) >= 2 && count($parts) <= 3 && ! $this->isSentence($name) && ! preg_match('/\s{2,}/', $name)) {
                [$first, $second] = $parts;
                $place = $parts[2] ?? '';
                if ($section === 'education' && ($this->isDegree($first) || preg_match('/^(?:BA|BS|BSS|LLB|MA|MS|MSS)\b/', $first)) && ($this->isInstitution($second) || preg_match('/^[A-Z]{3,8}$/', $second))) {
                    array_push($out, $second.$suffix, $first.($place !== '' ? '    '.$place : ''));

                    continue;
                }
                if ($section === 'experience' && $this->isRole($first) && ! $this->isRole($second) && ! preg_match('/^(?:remote|hybrid|on-?site|full-?time|part-?time|contract)\b/i', $second)) {
                    array_push($out, $second.$suffix, $first.($place !== '' ? '    '.$place : ''));

                    continue;
                }
            }
            $out[] = $line;
        }
        // "Role / Company / dates" becomes "Company / Role / dates".
        for ($i = 0; $section === 'experience' && isset($out[$i + 2]); $i++) {
            [$role, $company, $when] = [$out[$i], $out[$i + 1], $this->datePart($out[$i + 2])];
            if ($when && $when[1] === '' && $this->isRole($role) && ! $this->datePart($role) && ! $this->isRole($company) && ! $this->datePart($company)
                && ! $this->isSentence($company) && ! $this->isLocation($company) && ! preg_match('/^[•◦▪●○‣·*-]/u', $company)) {
                [$out[$i], $out[$i + 1]] = [$company, $role];
                $i += 2;
            }
        }

        return $out;
    }

    /** Projects laid out as a table: title in a left column, wrapped description in the right one. */
    private function sideLabelEntries(array $lines): ?array
    {
        $first = $this->columns(self::clean($lines[0] ?? ''));
        if (count($first) !== 2 || mb_strlen($first[1]) < 30 || $this->datePart($first[1])) {
            return null;
        }
        $rows = [];
        $sinceTitle = 0;
        foreach ($lines as $line) {
            $parts = $this->columns(self::clean($line));
            $last = array_key_last($rows);
            $sinceTitle++;
            if (count($parts) === 2 && mb_strlen($parts[0]) <= 60 && ($last === null || $sinceTitle > 1)) {
                $rows[] = ['title' => $parts[0], 'description' => $parts[1]];
                $sinceTitle = 0;

                continue;
            }
            if (count($parts) === 2 && mb_strlen($parts[0]) <= 60) {
                $rows[$last]['title'] .= ' '.$parts[0];
                $parts = [$parts[1]];
            }
            $rows[$last]['description'] = $this->joinWrapped($rows[$last]['description'], implode(' ', $parts));
        }

        return $rows;
    }

    /** Read side-by-side references down each column instead of across the page. */
    private function readingOrder(array $lines): array
    {
        $person = '(?:\d+[.)]\s*|(?:Dr|Prof|Mr|Ms|Mrs)\.\s)';
        $gutter = null;
        foreach ($lines as $raw) {
            if (preg_match('/^(.*\s{2,})'.$person.'/u', $raw, $match) && mb_strlen($match[1]) >= 20) {
                $gutter = min($gutter ?? PHP_INT_MAX, mb_strlen($match[1]));
            }
        }
        if ($gutter === null) {
            return array_map(trim(...), $lines);
        }
        $left = $right = [];
        foreach ($lines as $raw) {
            $split = mb_strlen($raw);
            if (preg_match_all('/(?:^|\s{2,})\K\S/u', $raw, $starts, PREG_OFFSET_CAPTURE)) {
                foreach ($starts[0] as [, $byte]) {
                    $column = mb_strlen(substr($raw, 0, $byte));
                    if ($column >= $gutter - 3) {
                        $split = $column;
                        break;
                    }
                }
            }
            $left[] = trim(mb_substr($raw, 0, $split));
            $right[] = trim(mb_substr($raw, $split));
        }

        return array_values(array_filter([...$left, ...$right], fn ($line) => $line !== ''));
    }

    private function publications(array $lines): array
    {
        $marker = '/^(?:\[[A-Za-z]*\.?\d+\]|\d+[.)](?=\s|$))\s*/u';
        $lines = array_values(array_filter(array_map(self::clean(...), $lines), fn ($line) => $line !== ''));
        // A label with no text means the label column was printed out of step with wrapped titles.
        $misaligned = (bool) array_filter($lines, fn ($line) => preg_match($marker, $line) && preg_replace($marker, '', $line) === '');
        $papers = [];
        foreach ($lines as $line) {
            $marked = (bool) preg_match($marker, $line);
            $body = $marked ? preg_replace($marker, '', $line) : $line;
            if ($body === '') {
                continue;
            }
            $last = array_key_last($papers);
            $previous = $last === null ? '' : $papers[$last]['text'];
            $unfinished = $previous !== '' && (preg_match('/(?:\p{L}-|,|\b(?:a|an|and|at|by|for|from|in|of|on|the|to|using|via|with))$/iu', $previous) || preg_match('/^\p{Ll}/u', $body));
            $complete = (bool) preg_match('/[.!?]["”’)]?$/u', $previous);
            $new = $previous === '' || (! $unfinished && ($misaligned ? $complete : $marked));
            if ($new) {
                $papers[] = ['text' => $body];
            } else {
                $papers[$last]['text'] = $this->joinWrapped($previous, $body);
            }
        }

        return array_map(function (array $paper): array {
            $paper['text'] = preg_replace('/\s+/u', ' ', $paper['text']);
            // Authors (year). Title. Venue
            if (preg_match('/^(?:\(([^()\d]{3,30})\)\s*)?([^()]{3,250}?)\s*\(((?:19|20)\d{2})\)[.,:]?\s*(.{5,240}?[^.\s])\.(?:\s+(.+))?$/u', $paper['text'], $match)) {
                return ['title' => $match[4], 'subtitle' => $match[2], 'period' => $match[3],
                    'description' => implode("\n", array_filter([$match[5] ?? '', $match[1]]))];
            }
            $text = $paper['text'];
            if (mb_strlen($text) <= 255) {
                return ['title' => $text];
            }
            $cut = mb_strrpos(mb_substr($text, 0, 255), '. ') ?: mb_strrpos(mb_substr($text, 0, 255), ' ') ?: 254;

            return ['title' => trim(mb_substr($text, 0, $cut + 1)), 'description' => trim(mb_substr($text, $cut + 1))];
        }, $papers);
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
        return (preg_match('/\b(bachelor|master|doctorate|phd|diploma|certificate|qualification|secondary|B\.?Sc|M\.?Sc|BBA|MBA|SSC|HSC|BEng|MEng)\b/i', $line) || preg_match('/^(?:BA|BS|BSS|LLB|MA|MS|MSS)\b/', $line)) && ! preg_match('/\b(?:school|college|university)\s*$/i', $line);
    }

    private function isRole(string $line): bool
    {
        return mb_strlen($line) < 120 && (bool) preg_match('/\b(engineer|developer|intern|manager|coordinator|analyst|consultant|assistant|officer|researcher|director|designer|lead|attachment|specialist|administrator|teacher|writer|editor|executive|accountant|supervisor|associate|technician|representative|nurse|lecturer)\b/i', $line) && ! preg_match('/^(?:currently|worked|developed|built|led|managed|supported|conducted|completed|learned|responsible|implemented|collaborated)\b/i', $line);
    }

    private function isSentence(string $line): bool
    {
        return (bool) preg_match('/[.;:]$|^[^:]{2,30}:\s|^\p{Ll}/u', $line)
            || (bool) preg_match('/^(?:currently|working|conducting|developed|developing|worked|built|implemented|conducted|completed|learned|supported|led|managed|collaborated|designed|created|achieved)\b/i', $line);
    }

    private function datePart(string $line): ?array
    {
        $month = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
        $date = '(?:'.$month.'\.?\s+|\d{1,2}[\/.])?(?:19|20)\d{2}(?:-\d{2}(?:-\d{2})?)?';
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
                $rows[array_key_last($rows)]['title'] = $this->joinWrapped($rows[array_key_last($rows)]['title'], $line);

                continue;
            }
            if ($rows && preg_match('/^\(([^)]+)\)$/u', $line, $m)) {
                $last = array_key_last($rows);
                // A trailing "(Issuer)" shows that an earlier "X:" was part of the course name.
                if (isset($rows[$last]['prefixed'])) {
                    $rows[$last]['title'] = $rows[$last]['prefixed'];
                }
                $rows[$last]['subtitle'] = $m[1];

                continue;
            }
            // Semicolon-separated certificates are independent entries, not one project.
            foreach (preg_split('/;\s*/u', $line) as $part) {
                if ($part === '') {
                    continue;
                }
                if (preg_match('/^([^:]{2,70}):\s*(.+)$/u', $part, $m)) {
                    $rows[] = ['title' => $m[2], 'subtitle' => $m[1], 'prefixed' => $part];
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
            } elseif ($section === 'competitions' && $rows && ! preg_match('/^\d+\s*(?:st|nd|rd|th)?\s*\//i', $line)) {
                $last = array_key_last($rows);
                $rows[$last]['description'] = trim(($rows[$last]['description'] ?? '').' '.$line);
            } elseif ($section === 'leadership' && ($date = $this->datePart($line)) && $date[1] !== '') {
                $rows[] = ['title' => rtrim($date[1], ' ,('), 'period' => $date[0]];
            } else {
                $rows[] = ['title' => $section === 'references' ? preg_replace('/^\d+[.)]\s*/', '', $line) : $line];
            }
        }

        return $rows;
    }

    private function entries(array $lines, string $section): array
    {
        $rows = [];
        $row = [];
        $flush = function () use (&$rows, &$row): void {
            // A stray date or location beside a section heading is not an entry.
            if (array_diff_key($row, ['period' => 1, 'location' => 1])) {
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
            // Research and project entries read "Organisation or title   dates", then "Role   location".
            if (in_array($section, ['research', 'projects'], true) && mb_strlen($name) <= 180 && ! $this->isSentence($name) && ! isset($row['description'])) {
                if (isset($row['title'], $row['period']) && ! isset($row['subtitle']) && ! $date && ! $bullet && ($right === '' || $this->isLocation($right))) {
                    $row['subtitle'] = $name;
                    if ($right !== '') {
                        $row['location'] = $right;
                    }

                    continue;
                }
            }
            if (in_array($section, ['research', 'projects'], true) && $date && $name !== '' && mb_strlen($name) <= 180 && ! $this->isSentence($name)
                && (! $row || isset($row['period']) || isset($row['description']))) {
                $flush();
                $row = ['title' => $name, 'period' => $date[0]];

                continue;
            }
            $new = $name !== '' && mb_strlen($name) <= 180 && ($section === 'education' ? $this->isInstitution($name) : ($section === 'experience' ? (! $this->isRole($name) && ($this->isRole($next) || ($date && $name !== '') || ($this->datePart($next) && ! $this->isLocation($name)))) : (! $bullet && ($this->isLocation($next) || $this->isLocation($right) || ($this->datePart($next) && ! isset($row['title']))) && $name !== '')));
            if ($new && ! ($bullet && $this->isSentence($name)) && ! preg_match('/^(?:currently|developed|worked|built|implemented|conducted|completed|learned|supported|led|managed|collaborated)\b/i', $name)) {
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
