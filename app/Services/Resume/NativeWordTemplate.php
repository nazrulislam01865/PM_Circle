<?php

namespace App\Services\Resume;

use App\Domain\Identity\Services\ResumeDocument;
use App\Domain\Identity\Services\ResumeExport;
use DOMDocument;
use DOMElement;
use DOMXPath;
use InvalidArgumentException;
use ZipArchive;

/** Native Word flow layouts. Unknown source content must never become member content. */
final class NativeWordTemplate
{
    private const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

    private const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

    private const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';

    private const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';

    private const PIC = 'http://schemas.openxmlformats.org/drawingml/2006/picture';

    private const BASIC = ['name', 'email', 'role', 'location', 'summary', ...ResumeDocument::CONTACT];

    private const MARKER = '/\{\{\s*([a-z_]+(?:\.[a-z_]+)?)\s*\}\}/';

    public function analyze(string $source, string $name): array
    {
        $sourceHash = hash_file('sha256', $source);
        if (! is_string($sourceHash)) {
            throw new InvalidArgumentException('Unable to verify the uploaded Word file.');
        }
        $parts = $this->read($source);
        $xml = $this->xml($parts['word/document.xml']);
        $xp = $this->xpath($xml);
        $paragraphs = iterator_to_array($xp->query('//w:body//w:p'));
        $text = implode("\n", array_map(fn ($p) => $this->text($p), $paragraphs));
        if ($xp->query('//w:t[not(ancestor::w:body) or not(parent::w:r[parent::w:p])] | //w:trHeight[@w:hRule="exact"] | //w:vanish | //w:webHidden | //w:txbxContent | //w:pict | //w:object | //w:sdt | //w:altChunk | //w:ins | //w:del | //w:fldSimple | //w:fldChar | //w:instrText | //w:hyperlink | //w:commentRangeStart | //w:footnoteReference | //w:endnoteReference')->length) {
            throw new InvalidArgumentException('This Word file contains floating objects, images, fields or tracked content that the native flow renderer cannot safely bind. No replacement layout was created. Use a flow-based Word document (paragraphs or tables).');
        }
        $explicit = str_contains($text, '{{');
        if (! $explicit) {
            $this->infer($paragraphs);
        }
        $sections = [];
        $basics = [];
        $sectionFields = [];
        $mappings = [];
        foreach ($paragraphs as $index => $p) {
            $line = $this->text($p);
            preg_match_all(self::MARKER, $line, $matches);
            if (! $matches[1]) {
                if (trim($line) !== '' && ! $this->heading($line)) {
                    throw new InvalidArgumentException('Some source text could not be mapped safely. Use a résumé-only document with clearly labelled fields or the Word sample. Nothing was published.');
                }

                continue;
            }
            $remainder = preg_replace(self::MARKER, '', $line);
            // Static words on a marker line must be labels, never example candidate data.
            $remainder = preg_replace('/\b(?:name|full name|email|phone|location|current role|role|job title|professional headline|headline|linkedin|github|portfolio|website|technical skills|soft skills|team members|courses|company|institution|degree|date|period|summary)\s*:/i', '', $remainder);
            if (preg_match('/[\p{L}\p{N}{}]/u', $remainder)) {
                throw new InvalidArgumentException('A variable line includes unmapped text. Remove example text or use a supported field label.');
            }
            $rowSections = [];
            foreach ($matches[1] as $key) {
                if (in_array($key, self::BASIC, true)) {
                    $basics[$key] = true;
                    $mappings[] = ['source_key' => $key, 'target' => $key, 'confidence' => $explicit ? 1.0 : 0.95, 'anchor' => 'body/p/'.$index];

                    continue;
                }
                [$section, $field] = array_pad(explode('.', $key, 2), 2, null);
                if (! isset(ResumeDocument::SECTIONS[$section]) || ! in_array($field, ResumeDocument::SECTIONS[$section], true)) {
                    throw new InvalidArgumentException('Unsupported Word field: '.$key);
                }
                if (isset($sectionFields[$section][$field])) {
                    throw new InvalidArgumentException('Repeated sample entries are ambiguous. Use one reusable entry block for '.$section.'.');
                }
                $sections[$section] = true;
                $sectionFields[$section][$field] = true;
                $rowSections[$section] = true;
                $mappings[] = ['source_key' => $key, 'target' => $key, 'confidence' => $explicit ? 1.0 : 0.9, 'anchor' => 'body/p/'.$index];
            }
            if (count($rowSections) > 1 || ($rowSections && array_intersect($matches[1], self::BASIC))) {
                throw new InvalidArgumentException('Keep each repeating section in a separate paragraph or table row.');
            }
        }
        if (! isset($basics['name']) || ! $sections) {
            throw new InvalidArgumentException('The document must contain a name and at least one supported repeating résumé section.');
        }
        $hidden = [];
        foreach ($sections as $section => $_) {
            $required = in_array($section, ['experience', 'education'], true) ? ['title', 'subtitle'] : ['title'];
            if (array_diff($required, array_keys($sectionFields[$section]))) {
                throw new InvalidArgumentException('Missing required entry fields in '.$section.'.');
            }
            $hidden[$section] = array_values(array_diff(ResumeDocument::SECTIONS[$section], array_keys($sectionFields[$section])));
        }
        // Validate repeat block structure before publication, including contiguous table rows.
        $this->groups($xml);
        $parts['word/document.xml'] = $xml->saveXML();
        $name = trim(preg_replace('/[<>\x00-\x1f]/', '', $name));
        $name = mb_substr($name ?: 'Word template', 0, 75);
        $report = ['schema_version' => 1, 'source_sha256' => $sourceHash, 'package_parts' => array_keys($parts), 'paragraphs' => count($paragraphs), 'tables' => $xp->query('//w:body//w:tbl')->length, 'table_rows' => $xp->query('//w:body//w:tbl//w:tr')->length, 'repeat_sections' => array_keys($sections), 'fields' => array_keys($basics), 'warnings' => []];
        $templateId = 'custom-'.bin2hex(random_bytes(12));
        $manifest = ['schema_version' => 1, 'template_id' => $templateId, 'template_version' => 1, 'source' => ['sha256' => $sourceHash], 'mappings' => $mappings, 'repeat_rules' => array_map(fn ($section) => ['section' => $section, 'type' => 'structural-block', 'policy' => 'clone-original-block'], array_keys($sections)), 'compatibility' => ['status' => $explicit ? 'approved' : 'review_required', 'warnings' => []]];

        return ['parts' => $parts, 'source_sha256' => $sourceHash, 'report' => $report, 'manifest' => $manifest, 'definition' => ['id' => $templateId, 'name' => $name, 'category' => 'Professional', 'description' => 'Native Word document', 'style' => 'native-word', 'sections' => array_keys($sections), 'hiddenFields' => (object) $hidden, 'basicFields' => array_keys($basics)], 'mode' => $explicit ? 'native-variables' : 'native-detected'];
    }

    /** Infer field markers from labels, structural context, or positional patterns. Never guess a candidate name. */
    private function infer(array $paragraphs): void
    {
        $section = null;
        $contactSection = false;
        $basic = ['name' => 'name', 'full name' => 'name', 'email' => 'email', 'phone' => 'phone', 'location' => 'location', 'job title' => 'role', 'current role' => 'role', 'role' => 'role', 'professional headline' => 'headline', 'headline' => 'headline', 'linkedin' => 'linkedin', 'github' => 'github', 'portfolio' => 'portfolio', 'website' => 'portfolio', 'summary' => 'summary'];
        $fields = ['company' => 'title', 'employer' => 'title', 'institution' => 'title', 'organization' => 'title', 'project name' => 'title', 'skill' => 'title', 'language' => 'title', 'title' => 'title', 'certification' => 'title', 'award' => 'title', 'interest' => 'title', 'publication' => 'title', 'job title' => 'subtitle', 'role' => 'subtitle', 'degree' => 'subtitle', 'qualification' => 'subtitle', 'location' => 'location', 'period' => 'period', 'date' => 'period', 'description' => 'description', 'responsibilities' => 'description', 'achievements' => 'description', 'proficiency' => 'description', 'technical skills' => 'technical', 'soft skills' => 'soft', 'courses' => 'courses', 'team members' => 'team'];
        $nameMapped = false;
        $roleMapped = false;
        $contactMapped = [];
        $sectionFirstEntry = [];
        $entryFields = [];
        $flatSections = ['skills', 'interests', 'languages', 'achievements', 'additional'];
        foreach ($paragraphs as $p) {
            $line = trim($this->text($p));
            if ($line === '') {
                if ($section !== null && ! empty($entryFields[$section]) && ! in_array($section, $flatSections, true)) {
                    $sectionFirstEntry[$section] = true;
                }

                continue;
            }
            if ($heading = $this->heading($line)) {
                if ($section !== null && ! empty($entryFields[$section])) {
                    $sectionFirstEntry[$section] = true;
                }
                $contactSection = $heading === 'contact';
                $section = $contactSection ? null : $heading;

                continue;
            }
            if (preg_match('/^([^:]{1,45}):\s*.+$/u', $line, $m)) {
                $label = strtolower(trim($m[1]));
                $key = isset(ResumeDocument::SECTIONS[$section ?? '']) && isset($fields[$label]) ? $section.'.'.$fields[$label] : ($basic[$label] ?? null);
                if ($key) {
                    $this->replaceParagraph($p, '{{'.$key.'}}');

                    continue;
                }
            }
            if ($section === 'summary') {
                $this->replaceParagraph($p, '{{summary}}');
                $section = null;

                continue;
            }
            if ($section === null && ! $contactSection) {
                if (! $nameMapped) {
                    $this->replaceParagraph($p, '{{name}}');
                    $nameMapped = true;

                    continue;
                }
                if (! $roleMapped) {
                    $this->replaceParagraph($p, '{{role}}');
                    $roleMapped = true;

                    continue;
                }
                throw new InvalidArgumentException('Automatic field detection is ambiguous. No layout was changed. Use a clearly labelled Word résumé or the downloadable Word sample.');
            }
            if ($contactSection) {
                if (! isset($contactMapped['email']) && preg_match('/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i', $line)) {
                    $this->replaceParagraph($p, '{{email}}');
                    $contactMapped['email'] = true;
                } elseif (! isset($contactMapped['phone']) && preg_match('/(?<!\d)\+?\d[\d .()-]{6,18}\d/', $line)) {
                    $this->replaceParagraph($p, '{{phone}}');
                    $contactMapped['phone'] = true;
                } elseif (! isset($contactMapped['location'])) {
                    $this->replaceParagraph($p, '{{location}}');
                    $contactMapped['location'] = true;
                } else {
                    $this->replaceParagraph($p, '');
                }

                continue;
            }
            if ($section !== null && isset(ResumeDocument::SECTIONS[$section])) {
                if (in_array($section, $flatSections, true)) {
                    if (! isset($sectionFirstEntry[$section])) {
                        $this->replaceParagraph($p, '{{'.$section.'.title}}');
                        $sectionFirstEntry[$section] = true;
                    } else {
                        $this->replaceParagraph($p, '');
                    }

                    continue;
                }
                if (! isset($sectionFirstEntry[$section])) {
                    if (! isset($entryFields[$section])) {
                        $entryFields[$section] = [];
                    }
                    if (str_contains($line, ' | ') && isset($entryFields[$section]['title'])) {
                        $sectionFirstEntry[$section] = true;
                        $this->replaceParagraph($p, '');

                        continue;
                    }
                    $mapped = $this->inferEntryField($line, $section, $entryFields[$section]);
                    if ($mapped) {
                        $this->replaceParagraph($p, $mapped);
                        preg_match_all(self::MARKER, $mapped, $mm);
                        foreach ($mm[1] as $k) {
                            $entryFields[$section][explode('.', $k, 2)[1]] = true;
                        }
                    } else {
                        $this->replaceParagraph($p, '');
                    }
                } else {
                    $this->replaceParagraph($p, '');
                }

                continue;
            }
            throw new InvalidArgumentException('Automatic field detection is ambiguous. No layout was changed. Use a clearly labelled Word résumé or the downloadable Word sample.');
        }
    }

    private function inferEntryField(string $line, string $section, array $mapped): ?string
    {
        if (str_contains($line, ' | ') && ! isset($mapped['title'])) {
            if (in_array($section, ['experience', 'research'], true)) {
                return '{{'.$section.'.subtitle}} | {{'.$section.'.title}}';
            }

            return '{{'.$section.'.title}} | {{'.$section.'.subtitle}}';
        }
        if (! isset($mapped['period']) && in_array('period', ResumeDocument::SECTIONS[$section], true) && $this->isDateLine($line)) {
            return '{{'.$section.'.period}}';
        }
        if (! isset($mapped['description']) && in_array('description', ResumeDocument::SECTIONS[$section], true)) {
            return '{{'.$section.'.description}}';
        }

        return null;
    }

    private function isDateLine(string $line): bool
    {
        $m = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
        $y = '(?:(?:19|20)(?:\\d{2}|XX|xx))';

        return (bool) preg_match('/(?:'.$m.'\\s+)?'.$y.'\\s*(?:[–—-]|\\bto\\b)\\s*(?:'.$m.'\\s+)?(?:'.$y.'|present|current|ongoing)/iu', $line);
    }

    private function heading(string $line): ?string
    {
        $line = strtolower(trim($line, " \t\r\n:"));

        return ResumeTemplateParser::sectionForHeading($line) ?? match ($line) {
            'contact', 'contact info', 'contact information', 'contact details', 'personal information', 'personal details', 'contacto' => 'contact',
            'profile summary', 'resume objective', 'résumé objective', 'objective' => 'summary',
            default => null,
        };
    }

    /** Each section repeats a contiguous group of paragraphs or table rows, preserving original styles. */
    private function groups(DOMDocument $xml): array
    {
        $xp = $this->xpath($xml);
        $groups = [];
        if ($xp->query('//w:tbl//w:tbl')->length) {
            throw new InvalidArgumentException('Nested tables are not supported.');
        }
        $singleCell = [];
        foreach ($xp->query('//w:body//w:p') as $scan) {
            preg_match_all(self::MARKER, $this->text($scan), $sm);
            foreach (array_filter($sm[1], fn ($k) => str_contains($k, '.')) as $k) {
                $s = explode('.', $k)[0];
                $cell = $xp->query('ancestor::w:tc[1]', $scan)->item(0);
                $singleCell[$s][$cell ? spl_object_id($cell) : 0] = true;
            }
        }
        foreach ($singleCell as $s => $cells) {
            $singleCell[$s] = count($cells) === 1 && ! isset($cells[0]);
        }
        foreach ($xp->query('//w:body//w:p') as $p) {
            preg_match_all(self::MARKER, $this->text($p), $matches);
            $keys = array_values(array_filter($matches[1], fn ($key) => str_contains($key, '.')));
            if (! $keys) {
                continue;
            }
            $section = explode('.', $keys[0])[0];
            $row = $xp->query('ancestor::w:tr[1]', $p)->item(0);
            $unit = ($row && ! ($singleCell[$section] ?? false)) ? $row : $p;
            if (isset($groups[$section])) {
                $last = end($groups[$section]);
                if ($last->isSameNode($unit)) {
                    continue;
                }
                $next = $last->nextSibling;
                while ($next && ! $next instanceof DOMElement) {
                    $next = $next->nextSibling;
                }
                if (! $next || ! $next->isSameNode($unit)) {
                    throw new InvalidArgumentException('Repeating fields must form one contiguous block per section.');
                }
            }
            foreach ($groups as $other => $units) {
                foreach ($units as $existing) {
                    if ($other !== $section && $existing->isSameNode($unit)) {
                        throw new InvalidArgumentException('Different repeatable sections cannot share a table row.');
                    }
                }
            }
            $groups[$section][] = $unit;
        }
        // Repeating drawings would duplicate drawing IDs and could reproduce decorative assets.
        foreach ($groups as $units) {
            foreach ($units as $unit) {
                if ($xp->query('.//w:drawing', $unit)->length) {
                    throw new InvalidArgumentException('Move decorative images outside repeating resume entries.');
                }
            }
        }
        // A repeated row cannot contain basic data or unrelated static text.
        foreach ($groups as $section => $units) {
            foreach ($units as $unit) {
                $ps = $unit->localName === 'p' ? [$unit] : iterator_to_array($xp->query('.//w:p', $unit));
                foreach ($ps as $p) {
                    preg_match_all(self::MARKER, $this->text($p), $matches);
                    foreach ($matches[1] as $key) {
                        if (! str_starts_with($key, $section.'.')) {
                            throw new InvalidArgumentException('A repeated block contains unrelated fields.');
                        }
                    }
                }
            }
        }

        return $groups;
    }

    public function fill(array $parts, array $fields, array $document): array
    {
        $xml = $this->xml($parts['word/document.xml']);
        $xp = $this->xpath($xml);
        $groups = $this->groups($xml);
        $values = array_merge(array_intersect_key($document, array_flip(ResumeDocument::CONTACT)), $fields);
        $basicParagraphs = [];
        $markers = [];
        foreach ($xp->query('//w:body//w:p') as $p) {
            preg_match_all(self::MARKER, $this->text($p), $matches);
            if ($matches[1] && ! array_filter($matches[1], fn ($key) => str_contains($key, '.'))) {
                $basicParagraphs[] = $p;
                foreach ($matches[1] as $key) {
                    $markers[$key] = true;
                }
            }
        }
        if (isset($markers['headline']) !== isset($markers['role'])) {
            // Keep both lines in templates that provide a single title placeholder.
            $slot = isset($markers['headline']) ? 'headline' : 'role';
            $titles = ResumeExport::titleLines($fields, $document);
            $values[$slot] = implode("\n", array_filter([$titles['Headline'], $titles['Role']], fn ($value) => $value !== ''));
        }
        foreach ($basicParagraphs as $p) {
            $this->bind($p, fn ($key) => (string) ($values[$key] ?? ''));
        }
        foreach ($groups as $section => $units) {
            $rows = array_values(array_filter($document[$section] ?? [], fn ($row) => count(array_filter($row, fn ($v) => trim((string) $v) !== ''))));
            $parent = $units[0]->parentNode;
            $anchor = $units[0];
            if (! $rows && $anchor->localName === 'tr') {
                $rows = [[]];
            }
            foreach ($rows as $row) {
                foreach ($units as $unit) {
                    $copy = $unit->cloneNode(true);
                    $parent->insertBefore($copy, $anchor);
                    $ps = $copy->localName === 'p' ? [$copy] : iterator_to_array($xp->query('.//w:p', $copy));
                    foreach ($ps as $p) {
                        $this->bind($p, fn ($key) => (string) ($row[explode('.', $key, 2)[1] ?? ''] ?? ''));
                    }
                }
            }
            foreach ($units as $unit) {
                $parent->removeChild($unit);
            }
        }
        // DOCX may not contain actual placeholder data from the source after binding.
        $parts['word/document.xml'] = $xml->saveXML();

        return $parts;
    }

    /** Resolve every manifest anchor against the exact working template before filling it. */
    public function validateManifest(array $parts, array $manifest, ?string $expectedSourceHash = null): void
    {
        $sourceHash = $manifest['source']['sha256'] ?? null;
        if (($manifest['schema_version'] ?? null) !== 1 || ! is_string($sourceHash) || ! preg_match('/^[a-f0-9]{64}$/D', $sourceHash) || ! is_array($manifest['mappings'] ?? null) || ! is_array($manifest['repeat_rules'] ?? null) || ($expectedSourceHash !== null && ! hash_equals($expectedSourceHash, $sourceHash))) {
            throw new InvalidArgumentException('The published template manifest is invalid.');
        }
        $xml = $parts['word/document.xml'] ?? null;
        if (! is_string($xml)) {
            throw new InvalidArgumentException('The published template document is invalid.');
        }
        foreach ($manifest['mappings'] ?? [] as $mapping) {
            $key = $mapping['source_key'] ?? null;
            if (! is_string($key) || ! preg_match('/\{\{\s*'.preg_quote($key, '/').'\s*\}\}/', $xml)) {
                throw new InvalidArgumentException('A published template field anchor could not be resolved. Create a new template version.');
            }
        }
        foreach ($manifest['repeat_rules'] ?? [] as $rule) {
            $section = $rule['section'] ?? null;
            if (! is_string($section) || ! preg_match('/\{\{\s*'.preg_quote($section, '/').'\.[a-z_]+\s*\}\}/', $xml)) {
                throw new InvalidArgumentException('A published repeat-block anchor could not be resolved. Create a new template version.');
            }
        }
    }

    private function bind(DOMElement $p, callable $value): void
    {
        $text = $this->text($p);
        if (! preg_match(self::MARKER, $text)) {
            return;
        }
        // Preserve run formatting even when Word splits a marker across runs.
        $nodes = iterator_to_array($this->xpath($p->ownerDocument)->query('./w:r/w:t', $p));
        preg_match_all(self::MARKER, $text, $matches, PREG_OFFSET_CAPTURE);
        foreach (array_reverse($matches[0], true) as $i => [$marker, $start]) {
            $end = $start + strlen($marker);
            $offset = 0;
            $inserted = false;
            foreach ($nodes as $node) {
                $old = $node->textContent;
                $next = $offset + strlen($old);
                if ($offset < $end && $next > $start) {
                    $before = substr($old, 0, max(0, $start - $offset));
                    $after = substr($old, max(0, $end - $offset));
                    $replacement = $inserted ? '' : preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', $value($matches[1][$i][0]));
                    $inserted = true;
                    $node->textContent = $before.$replacement.$after;
                    $node->setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
                }
                $offset = $next;
            }
        }
        // Newlines are real Word line breaks, not raw XML whitespace.
        foreach ($nodes as $node) {
            $lines = preg_split('/\R/u', $node->textContent);
            if (count($lines) < 2) {
                continue;
            }
            $node->textContent = array_shift($lines);
            $run = $node->parentNode;
            $next = $node->nextSibling;
            foreach ($lines as $line) {
                $run->insertBefore($p->ownerDocument->createElementNS(self::W, 'w:br'), $next);
                $t = $p->ownerDocument->createElementNS(self::W, 'w:t');
                $t->textContent = $line;
                $t->setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
                $run->insertBefore($t, $next);
            }
        }
    }

    private function replaceParagraph(DOMElement $p, string $text): void
    {
        $nodes = iterator_to_array($this->xpath($p->ownerDocument)->query('./w:r/w:t', $p));
        if (! $nodes) {
            throw new InvalidArgumentException('Unsupported paragraph structure.');
        }
        foreach ($nodes as $i => $node) {
            $node->textContent = $i === 0 ? $text : '';
        }
    }

    private function text(DOMElement $p): string
    {
        return implode('', array_map(fn ($n) => $n->textContent, iterator_to_array($this->xpath($p->ownerDocument)->query('./w:r/w:t | ./w:hyperlink/w:r/w:t', $p))));
    }

    private function xpath(DOMDocument $xml): DOMXPath
    {
        $xp = new DOMXPath($xml);
        $xp->registerNamespace('w', self::W);

        return $xp;
    }

    private function xml(string $bytes): DOMDocument
    {
        if (preg_match('/<!DOCTYPE|<!ENTITY/i', $bytes)) {
            throw new InvalidArgumentException('Unsafe XML in Word package.');
        }
        $xml = new DOMDocument;
        if (! @$xml->loadXML($bytes, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING) || $xml->doctype) {
            throw new InvalidArgumentException('Invalid Word XML.');
        }

        return $xml;
    }

    /**
     * Read and sanitize a bounded OOXML package, without following external resources.
     * Only explicitly decorative inline raster pictures are supported: a sample portrait
     * is not a member photo, and must not become a reusable candidate asset.
     */
    public function read(string $path): array
    {
        if (! class_exists(ZipArchive::class) || ! class_exists(DOMDocument::class)) {
            throw new \RuntimeException('Native Word processing requires PHP zip and DOM.');
        }
        $zip = new ZipArchive;
        if ($zip->open($path, ZipArchive::RDONLY) !== true) {
            throw new InvalidArgumentException('Invalid DOCX file.');
        }
        $raw = [];
        $seen = [];
        $total = 0;
        try {
            if ($zip->numFiles > 150) {
                throw new InvalidArgumentException('Word package has too many parts.');
            }
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $stat = $zip->statIndex($i);
                $name = $stat['name'];
                $size = (int) $stat['size'];
                $compressed = (int) ($stat['comp_size'] ?? 0);
                $total += $size;
                if ($total > 20 * 1024 * 1024 || $size > 5 * 1024 * 1024 || ($compressed > 0 && $size > 1024 * 1024 && $size / $compressed > 250) || isset($seen[$name]) || str_contains($name, '..') || str_contains($name, '\\') || str_starts_with($name, '/')) {
                    throw new InvalidArgumentException('Unsafe or oversized Word package.');
                }
                $seen[$name] = true;
                if (str_ends_with($name, '/') || str_starts_with($name, 'docProps/') || str_starts_with($name, 'customXml/') || str_starts_with($name, 'docMetadata/')) {
                    continue;
                }
                $bytes = $zip->getFromIndex($i);
                if (! is_string($bytes)) {
                    throw new InvalidArgumentException('Unreadable Word package.');
                }
                $raw[$name] = $bytes;
            }
        } finally {
            $zip->close();
        }
        foreach (['[Content_Types].xml', '_rels/.rels', 'word/document.xml'] as $key) {
            if (! isset($raw[$key])) {
                throw new InvalidArgumentException('Invalid Word package.');
            }
        }
        $document = $this->xml($raw['word/document.xml']);
        $xp = $this->xpath($document);
        if ($xp->query('//w:body//w:p')->length > 5000 || $xp->query('//w:body//w:tbl')->length > 500 || $xp->query('//w:body//w:r')->length > 30000) {
            throw new InvalidArgumentException('Word package structure exceeds the supported document limits.');
        }
        $xp->registerNamespace('r', self::R);
        $xp->registerNamespace('wp', self::WP);
        $xp->registerNamespace('a', self::A);
        $xp->registerNamespace('pic', self::PIC);
        $issues = [];
        if ($xp->query('//w:txbxContent | //wp:anchor | //w:pict')->length) {
            $issues[] = 'Floating text boxes, anchored pictures or VML shapes: automatic field binding and overflow-safe positioning are not supported.';
        }
        $bodyText = implode("\n", array_map(fn ($p) => $this->text($p), iterator_to_array($xp->query('//w:body//w:p'))));
        if (preg_match('/(?:^|\n)\s*(?:Dear Job Seeker|Discover more resume templates)/iu', $bodyText)) {
            $issues[] = 'Additional non-resume instruction pages were detected. Upload a resume-only document.';
        }
        $external = [];
        $embedded = [];
        $parts = [];
        $media = [];
        // Process relationships independently of archive entry order.
        foreach ($raw as $name => $bytes) {
            if (! str_ends_with($name, '.rels')) {
                continue;
            }
            if (! in_array($name, ['_rels/.rels', 'word/_rels/document.xml.rels'], true)) {
                $issues[] = 'Unsupported Word relationship part.';

                continue;
            }
            $rels = $this->xml($bytes);
            $ids = [];
            foreach (iterator_to_array($rels->getElementsByTagName('Relationship')) as $rel) {
                $target = $rel->getAttribute('Target');
                $id = $rel->getAttribute('Id');
                $type = $rel->getAttribute('Type');
                if ($id === '' || isset($ids[$id])) {
                    throw new InvalidArgumentException('Invalid or duplicate Word relationship identifier.');
                }
                $ids[$id] = true;
                if (strcasecmp($rel->getAttribute('TargetMode'), 'External') === 0) {
                    if ($name === 'word/_rels/document.xml.rels' && in_array($type, [self::R.'/hyperlink', self::R.'/image'], true)) {
                        $external[$id] = $type;
                        $rel->parentNode->removeChild($rel);

                        continue;
                    }
                    $issues[] = 'Unsupported external resource (linked file, attached template or other object).';

                    continue;
                }
                if (preg_match('~(?:^|/)(?:docProps|customXml|docMetadata)/~', $target)) {
                    $rel->parentNode->removeChild($rel);

                    continue;
                }
                $target = $this->internalTarget($name, $target);
                $rel->setAttribute('Target', $target);
                if ($name === 'word/_rels/document.xml.rels' && $type === self::R.'/image') {
                    if (! preg_match('~^media/[A-Za-z0-9_.-]+\.(?:png|jpe?g)$~iD', $target) || ! isset($raw['word/'.$target])) {
                        $issues[] = 'Unsupported or missing embedded picture (only PNG and JPEG are supported).';

                        continue;
                    }
                    $embedded[$id] = 'word/'.$target;
                }
            }
            $parts[$name] = $rels->saveXML();
        }
        foreach (iterator_to_array($xp->query('//w:hyperlink[@r:id]')) as $link) {
            if (($external[$link->getAttributeNS(self::R, 'id')] ?? null) !== self::R.'/hyperlink') {
                continue;
            }
            $parent = $link->parentNode;
            while ($link->firstChild) {
                $parent->insertBefore($link->firstChild, $link);
            }
            $parent->removeChild($link);
        }
        // A linked picture may already have an embedded fallback. Retain the local
        // copy and remove only the external reference; never download a URL.
        foreach (iterator_to_array($xp->query('//@r:*')) as $reference) {
            $type = $external[$reference->value] ?? null;
            if (! $type) {
                continue;
            }
            $node = $reference->ownerElement;
            if ($type === self::R.'/image' && $node->namespaceURI === self::A && $node->localName === 'blip' && $reference->localName === 'link' && isset($embedded[$node->getAttributeNS(self::R, 'embed')])) {
                $node->removeAttributeNode($reference);

                continue;
            }
            if ($type === self::R.'/image' && $node->namespaceURI === 'urn:schemas-microsoft-com:vml' && $node->localName === 'imagedata' && $reference->localName === 'href' && isset($embedded[$node->getAttributeNS(self::R, 'id')])) {
                $node->removeAttributeNode($reference);

                continue;
            }
            $issues[] = $type === self::R.'/image' ? 'A linked online image has no supported embedded fallback; no external picture is downloaded.' : 'A removed hyperlink is referenced by an unsupported Word object.';
        }
        // Even an unused linked image is safe to discard, but an active unbound
        // reference is never passed to the renderer.
        foreach ($xp->query('//w:drawing') as $drawing) {
            $inline = $xp->query('./wp:inline', $drawing)->item(0);
            $properties = $inline ? $xp->query('./wp:docPr', $inline)->item(0) : null;
            $decorative = $properties && (strtolower(trim($properties->getAttribute('descr'))) === 'decorative' || $xp->query('.//*[local-name()="decorative" and namespace-uri()="http://schemas.microsoft.com/office/drawing/2017/decorative" and @val="1"]', $properties)->length);
            $pictures = $xp->query('./wp:inline/a:graphic/a:graphicData/pic:pic', $drawing);
            $blips = $xp->query('.//a:blip', $drawing);
            if ($drawing->parentNode?->localName !== 'r' || ! $inline || ! $decorative || $pictures->length !== 1 || $blips->length !== 1 || $xp->query('.//w:txbxContent | .//*[local-name()="svgBlip"]', $drawing)->length) {
                $issues[] = 'Pictures must be inline decorative PNG/JPEG graphics (mark them decorative in Word). Candidate portraits and complex drawings are not supported.';

                continue;
            }
            $blip = $blips->item(0);
            $id = $blip->getAttributeNS(self::R, 'embed');
            if (! isset($embedded[$id]) || $blip->hasAttributeNS(self::R, 'link')) {
                $issues[] = 'A picture has no safe embedded raster image.';

                continue;
            }
            $media[$embedded[$id]] = true;
        }
        // Report all layout problems in one pass rather than a different failure
        // each time the administrator removes a resource from the same file.
        foreach ($raw as $name => $bytes) {
            if (isset($parts[$name]) || str_ends_with($name, '.rels')) {
                continue;
            }
            if (str_starts_with($name, 'word/media/')) {
                if (! isset($media[$name])) {
                    continue;
                } // unreferenced/unsupported media must not leak into published templates
                $image = @getimagesizefromstring($bytes);
                $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));
                $expected = $extension === 'png' ? IMAGETYPE_PNG : IMAGETYPE_JPEG;
                if (! $image || $image[2] !== $expected || $image[0] < 1 || $image[1] < 1 || $image[0] * $image[1] > 4000000) {
                    throw new InvalidArgumentException('Invalid or oversized decorative raster image.');
                }
                $parts[$name] = $bytes;

                continue;
            }
            if (! preg_match('~^(?:\[Content_Types\]\.xml|word/(?:document|styles|stylesWithEffects|settings|webSettings|fontTable|numbering|footnotes|endnotes)\.xml|word/theme/theme\d+\.xml|word/(?:header|footer)\d+\.xml)$~D', $name)) {
                $issues[] = 'Unsupported Word package part (attachment or advanced layout).';

                continue;
            }
            $xml = $name === 'word/document.xml' ? $document : $this->xml($bytes);
            if ($name === '[Content_Types].xml') {
                foreach (iterator_to_array($xml->getElementsByTagName('Override')) as $override) {
                    if (preg_match('/macroEnabled|vba/i', $override->getAttribute('ContentType'))) {
                        throw new InvalidArgumentException('Macro-enabled Word files are not supported.');
                    }
                    if (preg_match('~^/(?:docProps|customXml|docMetadata)/~', $override->getAttribute('PartName')) || (str_starts_with($override->getAttribute('PartName'), '/word/media/') && ! isset($media[ltrim($override->getAttribute('PartName'), '/')]))) {
                        $override->parentNode->removeChild($override);
                    }
                }
            }
            if (preg_match('~word/(?:header|footer|footnotes|endnotes)~', $name) && $this->xpath($xml)->query('//w:t[normalize-space(.) != ""] | //w:drawing | //w:pict | //w:object')->length) {
                $issues[] = 'Unmapped text or graphics in Word headers, footers or notes are not supported.';
            }
            $parts[$name] = $xml->saveXML();
        }
        // Never leave a relationship to a removed raster/unsupported media part.
        if (isset($parts['word/_rels/document.xml.rels'])) {
            $rels = $this->xml($parts['word/_rels/document.xml.rels']);
            foreach (iterator_to_array($rels->getElementsByTagName('Relationship')) as $rel) {
                if ($rel->getAttribute('Type') === self::R.'/image' && ! isset($media['word/'.$rel->getAttribute('Target')])) {
                    $id = $rel->getAttribute('Id');
                    foreach ($xp->query('//@r:*') as $ref) {
                        if ($ref->value === $id) {
                            $issues[] = 'A drawing references unsupported image content.';
                        }
                    }
                    $rel->parentNode->removeChild($rel);
                } elseif ($rel->getAttribute('Type') !== self::R.'/image' && str_starts_with($rel->getAttribute('Target'), 'media/')) {
                    $issues[] = 'Unsupported media relationship (such as SVG or HD photo).';
                }
            }
            $parts['word/_rels/document.xml.rels'] = $rels->saveXML();
        }
        if ($issues) {
            throw new InvalidArgumentException("This template cannot be published yet:\n- ".implode("\n- ", array_unique($issues))."\nNo replacement layout was created or published.");
        }

        return $parts;
    }

    /** Resolve package references without following a filesystem path or external URL. */
    private function internalTarget(string $relationshipPart, string $target): string
    {
        $message = 'Word contains an invalid reference to an embedded document resource. Open the original in Microsoft Word, use Save As to create a new .docx file, and upload that copy. If this continues, check linked images and attached files in the document.';
        if ($target === '' || preg_match('~[\\\\\\x00-\\x20%?#:]|^//~', $target)) {
            throw new InvalidArgumentException($message);
        }
        $base = $relationshipPart === '_rels/.rels' ? [] : ['word'];
        $segments = str_starts_with($target, '/') ? [] : $base;
        foreach (explode('/', ltrim($target, '/')) as $segment) {
            if ($segment === '.' || $segment === '') {
                continue;
            }
            if ($segment === '..') {
                if (! $segments) {
                    throw new InvalidArgumentException($message);
                }
                array_pop($segments);
            } else {
                $segments[] = $segment;
            }
        }
        if (! $segments || ($base && $segments[0] !== 'word')) {
            throw new InvalidArgumentException($message);
        }

        return implode('/', $base ? array_slice($segments, 1) : $segments);
    }

    public function write(array $parts, string $path): void
    {
        $zip = new ZipArchive;
        if ($zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            throw new \RuntimeException('Unable to create Word document.');
        }
        try {
            foreach ($parts as $name => $bytes) {
                if (! $zip->addFromString($name, $bytes)) {
                    throw new \RuntimeException('Unable to write Word document.');
                }
            }
        } finally {
            if (! $zip->close()) {
                throw new \RuntimeException('Unable to finish Word document.');
            }
        }
    }
}
