<?php

namespace App\Domain\Translation;

use App\Domain\AI\Support\AiFailure;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Domain\Events\EventPageContent;
use App\Domain\Interview\PracticeSettings;
use App\Support\Admin\PublicPageContent;
use App\Support\Admin\SiteNavigation;
use App\Support\Exam\PmpPublicContent;
use App\Support\Home\HomepagePresentation;

/**
 * Fixed website text, translated once and kept in resources/js/i18n/{locale}.json. Visitors never cause an AI
 * request: the browser reads this file, and text that is missing from it is simply shown in English.
 */
final class StaticDictionary
{
    /** Settings that are not text, and sample résumé lines, which stay in English like every résumé. */
    private const NOT_TEXT = '/(?:^|_)(?:id|key|slug|type|kind|icon|photo|href|url|src|image|color|colour|tone|layout|variant|status|code|email|phone|date|value|format|theme|align|position)$|^(?:original|rewrite)$|(?:Url|Href|Image|Icon|Id|Key|Slug|Color|Path)$/';

    public function __construct(private readonly TranslationAi $ai) {}

    /** @return array<string, string> English text => where it is shown */
    public function messages(): array
    {
        $messages = [];
        foreach ($this->read(config('translation.files.messages')) as $text => $where) {
            $messages[(string) $text] = (string) $where;
        }

        return [...$this->pageContent(), ...$messages];
    }

    /** @return array<string, string> English text => translation */
    public function translations(string $locale): array
    {
        return $this->read($this->path($locale));
    }

    /** @return array{total: int, translated: int} */
    public function coverage(string $locale): array
    {
        $messages = $this->messages();

        return ['total' => count($messages), 'translated' => count(array_intersect_key($this->translations($locale), $messages))];
    }

    /**
     * Translate what is missing and save after every batch, so a stopped run continues where it ended.
     *
     * @param  callable(int $done, int $total): void  $progress
     * @return array{translated: int, rejected: array<string, string>, stopped: ?string}
     */
    public function translateMissing(string $locale, ?int $limit, callable $progress): array
    {
        $dictionary = $this->translations($locale);
        $missing = array_diff_key($this->messages(), $dictionary);
        // Names, codes and protected words are the same in every language.
        foreach ($missing as $text => $where) {
            if (! TranslationValidator::hasWords((string) $text) || preg_match('/^\p{Lu}{1,2}$/u', (string) $text)) {
                unset($missing[$text]);
                $dictionary[$text] = (string) $text;
            }
        }
        $missing = $limit === null ? $missing : array_slice($missing, 0, $limit, true);
        $total = count($missing);
        $done = 0;
        $rejected = [];
        $translated = 0;
        $stopped = null;
        // A second pass gives rejected and skipped texts one more chance, a few at a time.
        foreach ([config('translation.batch.items'), 5] as $size) {
            $queue = $size === 5 ? array_intersect_key($missing, $rejected) : $missing;
            foreach ($this->batches($queue, $size) as $batch) {
                $items = [];
                foreach (array_keys($batch) as $index => $text) {
                    $items[] = ['id' => (string) ($index + 1), 'text' => (string) $text, 'where' => $batch[$text]];
                }
                try {
                    $answers = $this->ai->translate($items, $locale);
                } catch (AiFailure $failure) {
                    foreach ($items as $item) {
                        $rejected[$item['text']] = TranslationAi::describe($failure->safeCode);
                    }
                    // Only a bad answer is worth another request. A setup or budget problem stops the run.
                    if (! in_array($failure->safeCode, ['INVALID_AI_RESPONSE', 'INVALID_PROVIDER_RESPONSE', 'INCOMPLETE_AI_RESPONSE', 'OUTPUT_TRUNCATED'], true)) {
                        $stopped = TranslationAi::describe($failure->safeCode);
                        break 2;
                    }

                    continue;
                }
                foreach ($items as $item) {
                    // Numbers filled in later are written 0-9, so all numbers on a page look the same.
                    $value = strtr(trim($answers[$item['id']] ?? ''), ['০' => '0', '১' => '1', '২' => '2', '৩' => '3', '৪' => '4', '৫' => '5', '৬' => '6', '৭' => '7', '৮' => '8', '৯' => '9']);
                    $problems = TranslationValidator::problems($item['text'], $value, $locale);
                    if ($problems) {
                        $rejected[$item['text']] = implode(' ', $problems);

                        continue;
                    }
                    unset($rejected[$item['text']]);
                    $dictionary[$item['text']] = $value;
                    $translated++;
                }
                $this->save($locale, $dictionary);
                $progress($done = min($total, $done + count($items)), $total);
            }
        }
        $this->save($locale, $dictionary);

        return ['translated' => $translated, 'rejected' => $rejected, 'stopped' => $stopped];
    }

    /** Text an administrator can edit on the fixed public pages, as it is shown now. */
    private function pageContent(): array
    {
        $found = [];
        // The retired Insights page has no content of its own.
        foreach (array_diff(PublicPageContent::editorPages(), ['insights']) as $page) {
            $this->collect(PublicPageContent::load($page), $page.' page', $found);
        }
        // The plan table fills some cells from the current plan settings.
        $this->collect(PublicPageContent::membershipComparison(), 'plan comparison table', $found);
        $this->collect(array_map(fn (array $feature) => ['label' => $feature['name'] ?? '', 'text' => $feature['options'] ?? []], array_values(ModuleAccess::definitions())), 'plan comparison table', $found);
        $this->collect(config('translation.extra'), 'plan comparison table', $found, 'text');
        $this->collect(HomepagePresentation::load(false)['presentation'], 'home page', $found);
        $this->collect(SiteNavigation::links(), 'menu', $found);
        $this->collect(EventPageContent::load(), 'events page', $found);
        // Only the headings: the practice question on this screen is interview content.
        $this->collect(array_intersect_key(PracticeSettings::load(), ['hero_title' => true, 'hero_description' => true]), 'interview page', $found);
        $this->collect(PmpPublicContent::load()['footer'] ?? [], 'footer', $found);

        return $found;
    }

    private function collect(mixed $value, string $where, array &$found, string $key = ''): void
    {
        if (is_array($value)) {
            foreach ($value as $name => $child) {
                $this->collect($child, $where, $found, is_int($name) ? $key : (string) $name);
            }

            return;
        }
        if (! is_string($value) || preg_match(self::NOT_TEXT, $key)) {
            return;
        }
        $text = self::normalize($value);
        // Addresses, file names, codes and lower-case option values are not shown as text.
        if (! preg_match('/[A-Za-z]{2}/', $text) || preg_match('~^(?:[/#.]|https?:|mailto:)|^[a-z0-9_./:-]+$~', $text)) {
            return;
        }
        $found[$text] ??= $key === '' ? $where : "$key, $where";
    }

    /** The same rule as normalize() in resources/js/lib/i18n.ts. */
    public static function normalize(string $text): string
    {
        return trim((string) preg_replace('/\s+/u', ' ', $text));
    }

    /** @return iterable<array<string, string>> */
    private function batches(array $messages, int $size): iterable
    {
        $batch = [];
        $characters = 0;
        foreach ($messages as $text => $where) {
            $length = mb_strlen((string) $text);
            if ($batch && (count($batch) >= $size || $characters + $length > config('translation.batch.characters'))) {
                yield $batch;
                $batch = [];
                $characters = 0;
            }
            $batch[$text] = $where;
            $characters += $length;
        }
        if ($batch) {
            yield $batch;
        }
    }

    private function path(string $locale): string
    {
        return config('translation.files.dictionary').DIRECTORY_SEPARATOR.$locale.'.json';
    }

    private function read(string $path): array
    {
        return is_file($path) ? json_decode((string) file_get_contents($path), true, 8, JSON_THROW_ON_ERROR) : [];
    }

    private function save(string $locale, array $dictionary): void
    {
        ksort($dictionary, SORT_STRING);
        $path = $this->path($locale);
        file_put_contents($path.'.tmp', json_encode((object) $dictionary, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)."\n");
        rename($path.'.tmp', $path);
    }
}
