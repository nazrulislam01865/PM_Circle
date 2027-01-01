<?php

namespace App\Domain\Newsletter\Jobs;

use App\Domain\AI\Services\AiDirectUsage;
use App\Domain\AI\Services\AiRuntimeSettings;
use App\Domain\AI\Services\EditorialCoverFingerprint;
use App\Domain\AI\Services\EditorialImageConnection;
use App\Domain\AI\Services\ImageRules;
use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\AiHttp;
use App\Domain\Newsletter\Services\NewsletterAi;
use App\Domain\Newsletter\Services\NewsletterPicturePrompt;
use App\Domain\Newsletter\Services\NewsletterPictures;
use App\Domain\Newsletter\Services\NewsletterReview;
use App\Domain\Newsletter\Services\NewsletterSettings;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

/** One metered picture inside an article, on the same connection, size and budget as the cover it follows. */
final class GenerateNewsletterPicture implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 120;

    public bool $failOnTimeout = true;

    public function __construct(public readonly int $pictureId) {}

    public function handle(AiDirectUsage $meter, AiRuntimeSettings $runtime, EditorialImageConnection $connection): void
    {
        $record = DB::table('newsletter_pictures')->where('id', $this->pictureId);
        if (! (clone $record)->where('status', 'queued')->update(['status' => 'running', 'updated_at' => now()])) {
            return;
        }
        $slot = EditorialImageConnection::SLOT;
        $disk = Storage::disk('local');
        $request = $path = null;
        $sent = $settled = false;
        try {
            $picture = (clone $record)->first();
            $issue = DB::table('newsletter_issues')->where('id', $picture->issue_id)->first();
            $runtime->clearCredentialSelection($slot);
            if (! $issue || ! config('newsletter.enabled') || ! $connection->ready()) {
                throw new AiFailure('IMAGE_PROVIDER_NOT_CONFIGURED', 503);
            }
            ['model' => $model, 'size' => $shared] = $connection->configuration();
            $size = EditorialImageConnection::widescreen($model, $shared)
                ?? throw new AiFailure('IMAGE_RATIO_NOT_SUPPORTED', 422);
            $key = $runtime->credential($slot);
            $account = $runtime->credentialAccounting($slot);
            $price = EditorialImageConnection::price($model);
            if (! $key || ! $account || ! $price) {
                throw new AiFailure('IMAGE_PROVIDER_NOT_CONFIGURED', 503);
            }
            $article = NewsletterReview::draft($issue);
            $reference = NewsletterPictures::reference($article);
            $edited = $picture->source_id ? NewsletterPictures::file((int) $issue->id, (int) $picture->source_id) : null;
            if ($picture->source_id && ! $edited) {
                throw new AiFailure('IMAGE_PROCESSING_FAILED', 503);
            }
            // The first picture of an article without a cover can be its own reference; an edit then needs no second image.
            if ($reference && $reference['key'] === $edited) {
                $reference = null;
            }
            $match = $reference['cover'] ?? null;
            if ($edited) {
                $prompt = NewsletterPicturePrompt::edit($article, $picture->description, (string) $picture->change_request, $size, $match);
            } else {
                // The same style words as the cover job, for an article without a cover and for the admin's image rules.
                $settings = app(NewsletterSettings::class)->get();
                $rules = $settings['image_rules'];
                $style = $rules ? ImageRules::style($rules, (int) $issue->id) : GenerateNewsletterCover::STYLES[NewsletterSettings::heroStyleFor($article->hero_style, (int) $issue->id)];
                $prompt = NewsletterPicturePrompt::build($article, $picture->description, $style, $size, $match);
                if ($rules) {
                    $prompt .= ImageRules::prompt($rules, (int) $issue->id, (string) $settings['image_instructions']);
                }
            }
            $attached = array_map(static fn (string $file): string => (string) $disk->get($file), array_values(array_filter([$edited, $reference['key'] ?? null])));
            [$endpoint, $payload] = EditorialImageConnection::request($model, $prompt, $size, $attached, $edited !== null);
            $request = $meter->begin(NewsletterAi::WRITE, $model, $price, (float) config('pm-ai.daily_cover_budget_hold_usd'), $account, subjectType: 'newsletter_picture', subjectId: $this->pictureId);
            (clone $record)->update(['request_id' => $request]);
            $sent = true;
            $response = AiHttp::client(feature: NewsletterAi::WRITE, operation: 'image', requestId: $request)->withToken($key)->acceptJson()->withoutRedirecting()->connectTimeout(5)->timeout(90)->post(config('pm-ai.endpoint').$endpoint, $payload);
            if (! $response->successful()) {
                if (! in_array($response->status(), [400, 401, 402, 403, 404, 422, 429], true)) {
                    throw new AiFailure('IMAGE_PROVIDER_STATUS_UNKNOWN', 503);
                }
                $code = EditorialImageConnection::rejection($response, $model, $endpoint);
                $meter->reject($request, $code);
                $settled = true;
                throw new AiFailure($code, 503);
            }
            [$bytes, $input, $output, $cached, $tool] = EditorialImageConnection::result($model, $response->json() ?? []);
            $error = EditorialImageConnection::validImage($bytes, $size) ? EditorialCoverFingerprint::errorFor($bytes, $request) : 'INVALID_COVER_IMAGE';
            $meter->settle($request, $input, $output, $cached, $error, $tool);
            $settled = true;
            if ($error) {
                throw new AiFailure($error, 503);
            }
            $path = 'newsletters/'.Str::uuid().'.webp';
            if (! $disk->put($path, $bytes)) {
                throw new AiFailure('IMAGE_STORAGE_FAILED', 503);
            }
            if ((clone $record)->where('status', 'running')->update(['status' => 'ready', 'path' => $path, 'style_key' => $match ? $reference['key'] : null, 'error_code' => null, 'updated_at' => now()])) {
                $path = null;
            }
        } catch (Throwable $failure) {
            $unknown = $sent && ! $settled;
            if ($request && ! $settled) {
                $unknown ? $meter->unknown($request) : $meter->reject($request, 'IMAGE_PROCESSING_FAILED');
            }
            if (! $failure instanceof AiFailure) {
                report($failure);
            }
            (clone $record)->where('status', 'running')->update(['status' => $unknown ? 'unknown' : 'failed', 'updated_at' => now(),
                'error_code' => $unknown ? 'IMAGE_PROVIDER_STATUS_UNKNOWN' : mb_substr($failure instanceof AiFailure ? $failure->safeCode : 'IMAGE_PROCESSING_FAILED', 0, 64)]);
        } finally {
            $runtime->clearCredentialSelection($slot);
            if ($path) {
                $disk->delete($path);
            }
        }
    }

    public function failed(?Throwable $failure): void
    {
        $record = DB::table('newsletter_pictures')->where('id', $this->pictureId)->whereIn('status', ['queued', 'running']);
        $row = (clone $record)->first(['request_id']);
        if (! $row) {
            return;
        }
        if ($row->request_id) {
            app(AiDirectUsage::class)->unknown((int) $row->request_id);
        }
        $record->update(['status' => $row->request_id ? 'unknown' : 'failed', 'error_code' => 'IMAGE_PROVIDER_STATUS_UNKNOWN', 'updated_at' => now()]);
    }
}
