<?php

namespace App\Services\Resume;

use App\Models\ProfileResume;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Symfony\Component\Process\Process;
use ZipArchive;

class ResumeTextExtractor
{
    public function extract(ProfileResume $resume): string
    {
        $disk = Storage::disk('local');
        if (! $disk->exists($resume->storage_path)) {
            throw new RuntimeException('The uploaded document is no longer available.');
        }

        $path = $disk->path($resume->storage_path);
        $extension = strtolower(pathinfo($resume->original_name, PATHINFO_EXTENSION));

        $text = $this->readText($path, $extension);

        $text = preg_replace('/[ \t]+/u', ' ', str_replace("\r", '', $text));
        $text = trim(preg_replace('/\n{3,}/', "\n\n", $text));

        if (mb_strlen($text) < 40) {
            throw new RuntimeException('No readable text was found. Please upload a text-based PDF or DOCX (scanned images are not supported).');
        }

        return mb_substr($text, 0, 30000);
    }

    /** Keep layout spacing for the approved CV parser. Temporary uploads are never persisted. */
    public function extractTemplate(string $path, string $extension): string
    {
        // Require bounded archive reads for this new endpoint; do not use the legacy unzip fallback.
        if ($extension === 'docx' && ! class_exists(ZipArchive::class)) {
            throw new RuntimeException('Word extraction requires PHP ZipArchive on the server.');
        }
        if ($extension === 'txt') {
            // Plain UTF-8 text is accepted for the reviewed import only, not the legacy AI reader.
            $raw = file_get_contents($path, false, null, 0, 120001);
            if ($raw === false || strlen($raw) > 120000 || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', $raw)) {
                throw new RuntimeException('Choose plain UTF-8 text with at most 30,000 characters.');
            }
            $text = trim(str_starts_with($raw, "\xEF\xBB\xBF") ? substr($raw, 3) : $raw);
        } else {
            $text = trim($extension === 'docx' ? $this->readDocx($path, true) : $this->readText($path, $extension));
        }
        if (! mb_check_encoding($text, 'UTF-8') || mb_strlen($text) < 40) {
            throw new RuntimeException('No readable text was found. Choose a text-based PDF, DOCX or UTF-8 text file with at least 40 characters.');
        }
        if (mb_strlen($text) > 30000) {
            throw new RuntimeException('The document contains too much text. Choose a shorter CV.');
        }
        return $text;
    }

    /** Identify the supported amber-sidebar design from bounded Word shape metadata. */
    public function detectTemplateStyle(string $path): string
    {
        if (! class_exists(ZipArchive::class)) return 'classic';
        $archive = new ZipArchive();
        if ($archive->open($path) !== true) return 'classic';
        try {
            $stat = $archive->statName('word/document.xml');
            if (! $stat || $stat['size'] > 3 * 1024 * 1024) return 'classic';
            $xml = $archive->getFromName('word/document.xml');
            return is_string($xml) ? self::styleFromWordXml($xml) : 'classic';
        } finally {
            $archive->close();
        }
    }

    public static function styleFromWordXml(string $xml): string
    {
        // Match the known layout family, not arbitrary executable or imported styling.
        return preg_match('/<v:rect\b[^>]*fillcolor="\#fcb11c(?:\s[^"]*)?"/i', $xml) && preg_match('/<w:txbxContent\b/i', $xml)
            ? 'amber-sidebar' : 'classic';
    }

    /** Extract text runs only; drawing coordinates and shape metadata are not text. */
    public static function templateTextFromWordXml(string $xml): string
    {
        preg_match_all('~<w:t(?:\s[^>]*)?>(.*?)</w:t>|<w:(?:p|tr|br|tab)\b[^>]*>~s', $xml, $matches, PREG_SET_ORDER);
        $text = '';
        foreach ($matches as $match) {
            $text .= isset($match[1]) ? html_entity_decode($match[1], ENT_QUOTES | ENT_XML1, 'UTF-8') : "\n";
        }
        return $text;
    }

    private function readText(string $path, string $extension): string
    {
        return match ($extension) {
            'pdf' => $this->readPdf($path),
            'docx' => $this->readDocx($path),
            default => throw new RuntimeException('Only PDF and DOCX documents can be analysed.'),
        };
    }

    private function readPdf(string $path): string
    {
        // Xpdf's -layout can print one column a line early; -simple keeps the order. Poppler rejects it, so fall back.
        $text = $this->runPdfText($path, '-simple');
        if ($text !== null) {
            $table = $this->runPdfText($path, '-table');

            return $table === null ? $text : self::restoreColumnGaps($text, $table);
        }

        return $this->runPdfText($path, '-layout')
            ?? throw new RuntimeException('This PDF could not be read. Please upload a valid text-based PDF.');
    }

    private function runPdfText(string $path, string $mode): ?string
    {
        $process = new Process([config('pmwaypoint.pdftotext_path', 'pdftotext'), '-f', '1', '-l', '10', $mode, '-nopgbrk', '-enc', 'UTF-8', $path, '-']);
        $process->setTimeout(25);
        try {
            $process->run();
        } catch (\Throwable) {
            throw new RuntimeException('PDF extraction is unavailable. Install Poppler (pdftotext) on the application server.');
        }

        return $process->isSuccessful() ? $process->getOutput() : null;
    }

    /** -simple can leave one space between side-by-side columns. Widen only the gaps that -table confirms. */
    public static function restoreColumnGaps(string $text, string $table): string
    {
        $cells = [];
        foreach (preg_split('/\R/u', $table) ?: [] as $line) {
            if (preg_match('/^\s*([^\s•◦▪●○‣·*\[(].{1,39}?)\s{3,}(\S.{14,})$/u', rtrim($line), $match)) {
                $cells[preg_replace('/\s+/u', '', $match[1].$match[2])] = $match[1];
            }
        }

        return implode("\n", array_map(function (string $line) use ($cells): string {
            $left = $cells[preg_replace('/\s+/u', '', $line)] ?? null;
            if ($left !== null && ! preg_match('/\S\s{2,}\S/u', $line) && preg_match('/^(\s*'.preg_quote($left, '/').') +(?=\S)/u', $line, $match)) {
                return $match[1].'    '.substr($line, strlen($match[0]));
            }

            return $line;
        }, preg_split('/\R/u', $text) ?: []));
    }

    private function readDocx(string $path, bool $templateOnly = false): string
    {
        $relationships = [];
        if (class_exists(ZipArchive::class)) {
            $archive = new ZipArchive();
            if ($archive->open($path) !== true) {
                throw new RuntimeException('This Word document could not be opened.');
            }
            try {
                $stat = $archive->statName('word/document.xml');
                if (! $stat || $stat['size'] > 3 * 1024 * 1024) {
                    throw new RuntimeException('The Word document text is too large to analyse safely.');
                }
                $xml = $archive->getFromName('word/document.xml');
                $rel = $archive->statName('word/_rels/document.xml.rels');
                if ($rel && $rel['size'] <= 262144 && class_exists(\DOMDocument::class)) {
                    $rels = new \DOMDocument();
                    $bytes = $archive->getFromName('word/_rels/document.xml.rels');
                    if (is_string($bytes) && !str_contains($bytes, '<!DOCTYPE') && @$rels->loadXML($bytes, LIBXML_NONET)) {
                        foreach ($rels->getElementsByTagNameNS('*', 'Relationship') as $item) {
                            $url = $item->getAttribute('Target');
                            if ($item->getAttribute('TargetMode') === 'External' && str_ends_with($item->getAttribute('Type'), '/hyperlink') && preg_match('~^https?://[^\s<>]+$~iD', $url) && strlen($url) <= 2048) $relationships[$item->getAttribute('Id')] = $url;
                        }
                    }
                }
            } finally {
                $archive->close();
            }
        } else {
            // This fallback supports hosts without ext-zip, without adding a Composer dependency.
            $process = new Process(['unzip', '-p', $path, 'word/document.xml']);
            $process->setTimeout(25);
            try {
                $process->run();
            } catch (\Throwable) {
                throw new RuntimeException('DOCX extraction requires PHP ZipArchive or the unzip utility.');
            }
            $xml = $process->isSuccessful() ? $process->getOutput() : false;
        }

        if (! is_string($xml) || $xml === '' || strlen($xml) > 3 * 1024 * 1024) {
            throw new RuntimeException('The Word document does not contain readable document text.');
        }

        if ($templateOnly) return self::templateTextFromWordXml($xml);

        // Preserve hyperlink targets alongside their visible label; never open or fetch them.
        if ($relationships) $xml = preg_replace_callback('~<w:hyperlink\b([^>]*)>(.*?)</w:hyperlink>~s', static function ($m) use ($relationships) {
            if (!preg_match('/\br:id="([^"]+)"/', $m[1], $id) || !isset($relationships[$id[1]])) return $m[0];
            $url = $relationships[$id[1]];
            return $m[2].(str_contains(html_entity_decode(strip_tags($m[2]), ENT_QUOTES | ENT_XML1, 'UTF-8'), $url) ? '' : ' '.htmlspecialchars($url, ENT_XML1 | ENT_QUOTES, 'UTF-8').' ');
        }, $xml);
        // Preserve paragraph and table boundaries without executing document macros or external links.
        $xml = preg_replace('/<w:(?:p|tr)\b[^>]*>/i', "\n", $xml);
        $xml = preg_replace('/<w:tab\s*\/>/i', "\t", $xml);
        $xml = preg_replace('/<w:br\s*\/>/i', "\n", $xml);
        return html_entity_decode(strip_tags($xml), ENT_QUOTES | ENT_XML1, 'UTF-8');
    }
}
