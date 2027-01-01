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
use App\Domain\Newsletter\Services\NewsletterCoverPrompt;
use App\Domain\Newsletter\Services\NewsletterPictures;
use App\Domain\Newsletter\Services\NewsletterReview;
use App\Domain\Newsletter\Services\NewsletterSettings;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

/** One metered 16:9 hero image per issue. Any failure falls back to a bundled cover when that setting is on. */
final class GenerateNewsletterCover implements ShouldQueue
{
    use Queueable;

    public const STYLES = [
        'monochrome' => 'Editorial monochrome photograph-style composition with a single restrained cyan accent.',
        'minimal' => 'Minimal editorial composition: clean visual structure, generous empty space, soft daylight, muted neutral palette. Let the article determine the subject.',
        'abstract' => 'Abstract editorial visualisation on a deep navy ground; translate the subject into an appropriate visual metaphor, rather than automatically using network nodes or telemetry.',
    ];

    public int $tries = 1;

    public int $timeout = 120;

    public function __construct(public readonly int $issueId) {}

    public function handle(AiDirectUsage $meter, AiRuntimeSettings $runtime, EditorialImageConnection $connection, NewsletterReview $review): void
    {
        $issue = DB::table('newsletter_issues')->where('id', $this->issueId);
        if (! $review->cover($this->issueId, ['queued'], ['status' => 'running', 'error' => null])) {
            return;
        }
        $slot = EditorialImageConnection::SLOT;
        $request = null;
        $sent = $settled = false;
        $path = null;
        try {
            $runtime->clearCredentialSelection($slot);
            if (! config('newsletter.enabled') || ! $connection->ready()) {
                throw new AiFailure('IMAGE_PROVIDER_NOT_CONFIGURED', 503);
            }
            ['model' => $model, 'size' => $shared] = $connection->configuration();
            // Other modules share this connection, so the cover asks for its own 16:9 size.
            $size = EditorialImageConnection::widescreen($model, $shared)
                ?? throw new AiFailure('IMAGE_RATIO_NOT_SUPPORTED', 422);
            $key = $runtime->credential($slot);
            $account = $runtime->credentialAccounting($slot);
            $price = EditorialImageConnection::price($model);
            if (! $key || ! $account || ! $price) {
                throw new AiFailure('IMAGE_PROVIDER_NOT_CONFIGURED', 503);
            }
            $row = NewsletterReview::draft((clone $issue)->first());
            // Style and content come from the saved issue, including any waiting editor revision.
            // A 'varied' issue resolves to a concrete style keyed by issue id, so retries stay stable.
            $style = NewsletterSettings::heroStyleFor($row->hero_style, $this->issueId);
            $settings = app(NewsletterSettings::class)->get();
            $imageRules = $settings['image_rules'];
            $prompt = NewsletterCoverPrompt::build($row, $this->issueId, $imageRules ? ImageRules::style($imageRules, $this->issueId) : self::STYLES[$style], $size);
            if ($imageRules) {
                $prompt .= ImageRules::prompt($imageRules, $this->issueId, (string) $settings['image_instructions']);
            }
            [$endpoint, $payload] = EditorialImageConnection::request($model, $prompt, $size);
            $request = $meter->begin(NewsletterAi::WRITE, $model, $price, (float) config('pm-ai.daily_cover_budget_hold_usd'), $account, subjectType: 'newsletter_image', subjectId: $this->issueId);
            (clone $issue)->update(['cover_request_id' => $request]);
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
            [$bytes, $input, $output, $cached, $tool] = EditorialImageConnection::result($model, $response->json());
            $error = EditorialImageConnection::validImage($bytes, $size) ? null : 'INVALID_COVER_IMAGE';
            // Never attach an exact repeat as a new generated cover; account for
            // this provider response normally, and do not automatically retry.
            if ($error === null) {
                $error = EditorialCoverFingerprint::errorFor($bytes, $request);
            }
            $meter->settle($request, $input, $output, $cached, $error, $tool);
            $settled = true;
            if ($error) {
                throw new AiFailure($error, 503);
            }
            $path = 'newsletters/'.Str::uuid().'.webp';
            if (! Storage::disk('local')->put($path, $bytes)) {
                throw new AiFailure('IMAGE_STORAGE_FAILED', 503);
            }
            // The issue may have been published with the fallback while this image was slow.
            if (! $review->cover($this->issueId, ['running'], ['status' => 'ready', 'path' => $path, 'error' => null])) {
                Storage::disk('local')->delete($path);
            }
        } catch (Throwable $failure) {
            $unknown = $sent && ! $settled;
            if ($request && ! $settled) {
                $unknown ? $meter->unknown($request) : $meter->reject($request, 'IMAGE_PROCESSING_FAILED');
            }
            if ($path) {
                Storage::disk('local')->delete($path);
            }
            if (! $failure instanceof AiFailure) {
                report($failure);
            }
            $this->release($unknown ? 'IMAGE_PROVIDER_STATUS_UNKNOWN' : ($failure instanceof AiFailure ? $failure->safeCode : 'IMAGE_PROCESSING_FAILED'));
        } finally {
            $runtime->clearCredentialSelection($slot);
            // Pictures inside the article follow the cover, so they start once it is settled.
            rescue(fn () => NewsletterPictures::start($this->issueId));
        }
    }

    private function release(string $code): void
    {
        app(NewsletterReview::class)->coverFailed($this->issueId, $code, app(NewsletterSettings::class)->get()['cover_fallback']);
    }

    public function failed(?Throwable $failure): void
    {
        $request = DB::table('newsletter_issues')->where('id', $this->issueId)->value('cover_request_id');
        if ($request) {
            app(AiDirectUsage::class)->unknown((int) $request);
        }
        $this->release('IMAGE_PROVIDER_STATUS_UNKNOWN');
        NewsletterPictures::start($this->issueId);
    }
}
