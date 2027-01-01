<?php

namespace App\Domain\Newsletter\Services;

use App\Domain\AI\Services\GenerationUsage;
use App\Domain\Newsletter\Jobs\GenerateNewsletterPicture;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Pictures inside an article. The text holds a short block naming one made version:
 *
 *     > [!PICTURE] 12
 *     > What the picture shows
 *     > Optional caption
 *
 * A finished job only changes its own row, never the text, so it cannot overwrite what an editor is typing, and a
 * published article keeps its picture until the edited text that names another version is approved.
 */
final class NewsletterPictures
{
    public const MAX = 2;

    public const DESCRIPTION = 300;

    public const CAPTION = 200;

    private const BLOCK = '/^[ ]{0,3}>[ \t]*\[!PICTURE\][ \t]*(\d{1,18})?[^\r\n]*(?:\R|\z)((?:[ ]{0,3}>[^\r\n]*(?:\R|\z))*)/mi';

    public const INSTRUCTIONS = <<<'PROMPT'
Article pictures: enrichment.pictures is the most pictures this article may have inside its body. When it is 0 or missing, write none. Otherwise suggest a picture only where a scene, object, place or physical situation is easier to see than to describe, and use none when the text and the other visuals are enough. A picture never replaces the table, chart, diagram or checklist that enrichment.visuals asks for, and never shows figures, steps or comparisons: those belong in the structured visuals. Write it as its own block between two paragraphs, next to the passage it belongs to, never first and never directly beside another visual, in exactly this form: one line "> [!PICTURE]", then one quoted line describing a concrete scene in 12 to 40 plain words, then one quoted line with a caption of at most 20 words that says why it matters here. Use another scene than hero_alt. No words, letters, numbers, labels, logos, screens with readable text, or real, named or recognisable people, places or events. The site draws the picture in the style of the article cover; never write a web address or image link.
Chart and list titles: "> [!BAR]", "> [!LINE]", "> [!PIE]", "> [!MAP]", "> [!FLOW]" and "> [!CHECKLIST]" may carry a short specific title on the marker line, such as "> [!BAR] Delivery delays by cause". Give one whenever it tells the reader what to look at, at most 80 characters.
PROMPT;

    /** The code must keep working before the migration has run. */
    public static function available(): bool
    {
        return Schema::hasTable('newsletter_pictures');
    }

    /** How many pictures AI may suggest with these settings. Pictures are qualitative, so only the "always" visual mode has them. */
    public static function limit(array $settings): int
    {
        return ($settings['visuals'] ?? '') === 'always' && self::available() ? max(0, min(self::MAX, (int) ($settings['pictures'] ?? 0))) : 0;
    }

    /** @return list<array{raw: string, id: ?int, description: string, caption: string}> */
    public static function blocks(string $markdown): array
    {
        preg_match_all(self::BLOCK, $markdown, $found, PREG_SET_ORDER);

        return array_map(self::read(...), $found);
    }

    private static function read(array $match): array
    {
        $lines = array_values(array_filter(array_map(
            static fn (string $line): string => trim(preg_replace('/[\s\p{Cc}]+/u', ' ', preg_replace('/^[ ]{0,3}>[ \t]?/', '', $line) ?? '') ?? ''),
            preg_split('/\R/u', rtrim($match[2])) ?: [],
        ), static fn (string $line): bool => $line !== ''));

        return ['raw' => $match[0], 'id' => ($match[1] ?? '') !== '' ? (int) $match[1] : null,
            'description' => mb_substr($lines[0] ?? '', 0, self::DESCRIPTION), 'caption' => mb_substr($lines[1] ?? '', 0, self::CAPTION)];
    }

    private static function write(?int $id, string $description, string $caption): string
    {
        return '> [!PICTURE]'.($id ? ' '.$id : '')."\n> ".$description.($caption !== '' ? "\n> ".$caption : '');
    }

    /** @param callable(array): string $with */
    private static function replace(string $markdown, callable $with): string
    {
        return preg_replace_callback(self::BLOCK, static fn (array $match): string => $with(self::read($match)), $markdown) ?? $markdown;
    }

    /** The prose without its pictures, for word counts and prompts. */
    public static function strip(string $markdown): string
    {
        return self::replace($markdown, static fn (): string => "\n");
    }

    /** What the writer suggested, held to the limit. A number the model wrote never selects an existing picture. */
    public static function suggested(string $markdown, int $limit): string
    {
        $kept = 0;
        $body = self::replace($markdown, static function (array $block) use (&$kept, $limit): string {
            if ($block['description'] === '' || $kept >= $limit) {
                return "\n";
            }
            $kept++;

            return "\n".self::write(null, $block['description'], $block['caption'])."\n\n";
        });

        return $body === $markdown ? $markdown : trim(preg_replace('/\n{3,}/', "\n\n", $body) ?? $body);
    }

    /** Give each picture block without a number its own row, to be made once the cover is there. */
    public static function assign(int $issue, string $markdown): string
    {
        if (! self::available()) {
            return $markdown;
        }

        return self::replace($markdown, static function (array $block) use ($issue): string {
            if ($block['id'] !== null || $block['description'] === '') {
                return $block['raw'];
            }

            return self::write(self::insert($issue, 'waiting', $block['description']), $block['description'], $block['caption'])."\n";
        });
    }

    private static function insert(int $issue, string $status, string $description, array $more = []): int
    {
        return DB::table('newsletter_pictures')->insertGetId(['issue_id' => $issue, 'slot' => (string) Str::uuid(), 'status' => $status, 'description' => $description, 'created_at' => now(), 'updated_at' => now(), ...$more]);
    }

    /**
     * Ask for a new picture, a new version of one, or an AI change to one. The article text is not touched.
     */
    public static function request(object $issue, string $description, ?int $from, ?string $change): int
    {
        $source = $from ? DB::table('newsletter_pictures')->where('issue_id', $issue->id)->where('id', $from)->first() : null;
        abort_if($from && ! $source, 404);
        abort_if($source && in_array($source->status, ['queued', 'running'], true), 409, 'This picture is already being made.');
        abort_if($change !== null && ! ($source?->path && $source->status === 'ready'), 409, 'Make the picture first, then ask for a change.');
        // A picture follows the cover, so it waits for one that is on its way.
        $waits = in_array(NewsletterReview::draft($issue)->cover_progress, ['queued', 'running'], true);
        $id = self::insert((int) $issue->id, $waits ? 'waiting' : 'queued', $description, [
            ...($source ? ['slot' => $source->slot] : []), ...($change !== null ? ['source_id' => $source->id, 'change_request' => $change] : []),
        ]);
        if (! $waits) {
            self::dispatch($id);
        }

        return $id;
    }

    /** Make the pictures that waited for the cover. Without a cover to match they keep waiting, and the editor decides. */
    public static function start(int $issueId): void
    {
        if (! self::available()) {
            return;
        }
        $issue = DB::table('newsletter_issues')->where('id', $issueId)->first();
        if (! $issue) {
            return;
        }
        $draft = NewsletterReview::draft($issue);
        if (in_array($draft->cover_progress, ['queued', 'running'], true) || ($draft->cover_status !== 'none' && self::cover($draft) === null)) {
            return;
        }
        foreach (DB::table('newsletter_pictures')->where('issue_id', $issueId)->where('status', 'waiting')->orderBy('id')->pluck('id') as $id) {
            if (DB::table('newsletter_pictures')->where('id', $id)->where('status', 'waiting')->update(['status' => 'queued', 'updated_at' => now()])) {
                self::dispatch((int) $id);
            }
        }
    }

    private static function dispatch(int $id): void
    {
        GenerateNewsletterPicture::dispatch($id)->onQueue(config('pm-ai.editorial_queue'))->afterCommit();
    }

    /** The stored cover file the reader or editor sees now, or null for no cover and for the bundled fallback. */
    private static function cover(object $draft): ?string
    {
        return in_array($draft->cover_status, ['ready', 'queued', 'running'], true) && $draft->cover_path && Storage::disk('local')->exists($draft->cover_path) ? $draft->cover_path : null;
    }

    /**
     * The one image every picture of an article follows: its cover, or its first finished picture when it has no cover.
     *
     * @return array{key: string, cover: bool}|null
     */
    public static function reference(object $draft): ?array
    {
        if ($path = self::cover($draft)) {
            return ['key' => $path, 'cover' => true];
        }
        $shown = array_filter(array_column(self::blocks($draft->body_markdown), 'id'));
        $path = $shown ? DB::table('newsletter_pictures')->where('issue_id', $draft->id)->whereIn('id', $shown)->where('status', 'ready')->whereNotNull('path')->orderBy('id')->value('path') : null;

        return $path && Storage::disk('local')->exists($path) ? ['key' => $path, 'cover' => false] : null;
    }

    /** Status of each picture the text names, in reading order. */
    private static function shown(int $issue, string $markdown): array
    {
        $ids = array_values(array_unique(array_filter(array_column(self::blocks($markdown), 'id'))));
        if (! $ids || ! self::available()) {
            return [];
        }

        return DB::table('newsletter_pictures')->where('issue_id', $issue)->whereIn('id', $ids)->get(['id', 'status', 'updated_at'])->all();
    }

    /** A scheduled article waits this short time for pictures on their way, as it does for its cover. */
    public static function holds(object $issue, int $minutes): bool
    {
        $making = $issue->cover_status === 'none' || self::cover($issue) !== null ? ['waiting', 'queued', 'running'] : ['queued', 'running'];
        $since = now()->subMinutes($minutes)->toDateTimeString();

        return collect(self::shown((int) $issue->id, $issue->body_markdown))->contains(fn (object $row): bool => in_array($row->status, $making, true) && (string) $row->updated_at > $since);
    }

    /** @return array{blocking: list<string>, warnings: list<string>} */
    public static function problems(object $draft): array
    {
        $blocks = count(self::blocks($draft->body_markdown));
        if ($blocks === 0) {
            return ['blocking' => [], 'warnings' => []];
        }
        $states = array_count_values(array_column(self::shown((int) $draft->id, $draft->body_markdown), 'status'));
        $making = ($states['queued'] ?? 0) + ($states['running'] ?? 0);

        return ['blocking' => $making ? ['A picture in the article is still being made.'] : [],
            'warnings' => $blocks - $making - ($states['ready'] ?? 0) > 0 ? ['A picture in the article was not made. Readers will not see it: make it again or delete it.'] : []];
    }

    /** @return array<int, string> web address of each finished picture */
    public static function sources(int $issue, callable $url): array
    {
        return self::available() ? DB::table('newsletter_pictures')->where('issue_id', $issue)->where('status', 'ready')->whereNotNull('path')->pluck('id')
            ->mapWithKeys(static fn ($id): array => [(int) $id => $url((int) $id)])->all() : [];
    }

    public static function file(int $issue, int $picture): ?string
    {
        $path = self::available() ? DB::table('newsletter_pictures')->where('issue_id', $issue)->where('id', $picture)->where('status', 'ready')->value('path') : null;

        return $path && Storage::disk('local')->exists($path) ? $path : null;
    }

    /** Every version of every picture, for the editor. */
    public static function view(object $draft, callable $url): array
    {
        if (! self::available()) {
            return [];
        }
        $rows = DB::table('newsletter_pictures')->where('issue_id', $draft->id)->orderBy('id')->get();
        $usage = GenerationUsage::forSubjects(['newsletter_picture'], $rows->pluck('id'));
        $cover = self::cover($draft);

        return $rows->map(static fn (object $row): array => ['id' => (int) $row->id, 'slot' => $row->slot, 'status' => $row->status, 'description' => $row->description,
            'url' => $row->status === 'ready' && $row->path ? $url((int) $row->id) : null, 'changed' => $row->change_request,
            // Only a cover that replaced the one this picture was made for counts as a mismatch.
            'matches' => $row->status !== 'ready' || $cover === null || $row->style_key === $cover,
            'message' => match (true) {
                $row->error_code === 'IMAGE_FINGERPRINT_UNAVAILABLE', $row->error_code === 'DUPLICATE_COVER_IMAGE' => 'The image service returned a picture that was already used. Make it again.',
                in_array($row->status, ['failed', 'unknown'], true) => NewsletterMessages::describe($row->error_code) ?: 'The picture could not be made.',
                default => null,
            },
            'usage' => $usage[$row->id] ?? null, 'created_at' => $row->created_at])->all();
    }

    /**
     * Swap picture blocks for markers that survive Markdown, so the figure below is written only by the server.
     *
     * @param  array<int, string>  $sources
     * @return array{string, array<string, string>}
     */
    public static function mark(string $markdown, array $sources): array
    {
        if (stripos($markdown, '[!PICTURE]') === false) {
            return [$markdown, []];
        }
        $figures = [];
        $key = 'nlpicture'.Str::lower(Str::random(20)).'n';
        $markdown = self::replace($markdown, static function (array $block) use (&$figures, $key, $sources): string {
            $marker = $key.count($figures).'e';
            $src = $sources[$block['id'] ?? 0] ?? null;
            // A picture that is not finished is left out; readers never see an empty frame.
            $figures[$marker] = $src === null || $block['description'] === '' ? ''
                : '<figure class="article-picture"><img src="'.e($src).'" alt="'.e($block['description']).'" width="1536" height="864" loading="lazy" decoding="async">'
                    .'<figcaption>'.($block['caption'] !== '' ? '<span>'.e($block['caption']).'</span> ' : '').'<small>AI-generated illustration</small></figcaption></figure>';

            return "\n\n".$marker."\n\n";
        });

        return [$markdown, $figures];
    }

    /** @param array<string, string> $figures */
    public static function place(string $html, array $figures): string
    {
        foreach ($figures as $marker => $figure) {
            $html = str_replace($marker, '', str_replace('<p>'.$marker.'</p>', $figure, $html));
        }

        return $html;
    }
}
