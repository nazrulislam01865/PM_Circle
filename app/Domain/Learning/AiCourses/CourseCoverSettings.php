<?php

namespace App\Domain\Learning\AiCourses;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiCredentialDiagnostic;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\AiRuntimeSettings;
use App\Domain\AI\Services\EditorialImageConnection;
use App\Domain\AI\Support\AiHttp;
use App\Models\AiCourseSettings;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Per-course-module route into central image credentials/prices; never changes the editorial image slot. */
final class CourseCoverSettings
{
    public const TEST_SUBJECT = AiCredentialDiagnostic::COURSE_IMAGE_TEST;

    private function keys(): Builder
    {
        $slot = EditorialImageConnection::SLOT;
        return DB::table('ai_workspace_credentials as c')->join('ai_workspace_providers as p', 'p.id', '=', 'c.provider_id')
            ->whereIn('c.slot', AiRuntimeSettings::explicitCredentialSlots($slot))->where('c.enabled', true)
            ->where('p.status', 'Active')->where('p.adapter', AiRuntimeSettings::slots()[$slot]['provider']);
    }

    public static function fingerprint(string $model, string $size, int $id, int $revision): string
    {
        $adapter = AiRuntimeSettings::slots()[EditorialImageConnection::SLOT]['provider'];
        $path = EditorialImageConnection::directIdentifier($model) ? '/images/generations' : '/responses';
        return hash('sha256', json_encode([self::TEST_SUBJECT, $model, $size, $id, $revision, AiHttp::endpoint($adapter, $model, $path)], JSON_THROW_ON_ERROR));
    }

    private function receipt(string $model, string $size, int $id, int $revision): ?object
    {
        return DB::table('ai_requests')->whereNull('user_id')->where('feature_code', AiFeatureCatalog::COURSE_OUTLINE)
            ->where('subject_type', self::TEST_SUBJECT)->where('model', $model)->where('credential_ref', 'credential:'.$id)
            ->where('client_key', self::fingerprint($model, $size, $id, $revision))->latest('id')->first(['status', 'updated_at']);
    }

    /** Safe for workspace and job consumption: references and settings only, no secrets. */
    public function configuration(?AiCourseSettings $settings = null): array
    {
        $settings ??= AiCourseSettings::current();
        $enabled = (bool) $settings->cover_enabled;
        $model = (string) $settings->cover_model;
        $size = (string) ($settings->cover_size ?: EditorialImageConnection::SIZES[0]);
        $id = $settings->cover_credential_id === null ? null : (int) $settings->cover_credential_id;
        $key = $id ? $this->keys()->where('c.id', $id)->first(['c.revision']) : null;
        $last = $key ? $this->receipt($model, $size, $id, (int) $key->revision) : null;
        $verified = $last?->status === 'completed';
        $status = match (true) {
            ! $enabled => 'Off',
            ! $key || $model === '' => 'Image connection required',
            ! EditorialImageConnection::priced($model) => 'Approved image model and price required',
            (bool) EditorialImageConnection::sizeError($size, $model) => 'Invalid image dimensions',
            ! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled') => 'AI gateway or editorial AI is off',
            (float) config('pm-ai.daily_cover_budget_hold_usd') <= 0 => 'Image spending limit required',
            ! $verified => 'Test this image connection',
            default => 'Configured',
        };
        return ['enabled' => $enabled, 'model' => $model, 'size' => $size, 'credential_id' => $id, 'guidance' => (string) $settings->cover_guidance,
            'configured' => $status === 'Configured', 'status' => $status, 'verified' => $verified, 'testedAt' => $last?->updated_at];
    }

    public function props(AiCourseSettings $settings): array
    {
        $keys = $this->keys()->orderBy('p.name')->orderBy('c.name')->get(['c.id', 'c.name', 'p.name as provider']);
        return [...$this->configuration($settings), 'models' => EditorialImageConnection::options(), 'sizes' => EditorialImageConnection::SIZES,
            'credentials' => $keys->map(fn ($key) => ['value' => (string) $key->id, 'label' => $key->provider.' · '.$key->name])->all()];
    }

    private function validateRoute(string $model, string $size, int $id): object
    {
        if (! EditorialImageConnection::priced($model)) throw ValidationException::withMessages(['cover_model' => 'Choose an active image model with approved pricing in AI Management.']);
        if ($error = EditorialImageConnection::sizeError($size, $model)) throw ValidationException::withMessages(['cover_size' => $error]);
        return $this->keys()->where('c.id', $id)->first(['c.id', 'c.revision'])
            ?? throw ValidationException::withMessages(['cover_credential_id' => 'Choose an enabled, compatible saved image credential.']);
    }

    public function test(array $data, int $actor, AiAdminAccess $access): void
    {
        $model = $data['cover_model']; $size = $data['cover_size']; $id = (int) $data['cover_credential_id'];
        $key = $this->validateRoute($model, $size, $id);
        if (! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) throw ValidationException::withMessages(['cover_model' => 'Enable the AI gateway and editorial AI before testing.']);
        // An isolated selection can never replace the shared image key for this request or a later job.
        $runtime = new AiRuntimeSettings();
        $slot = EditorialImageConnection::SLOT;
        if (! $runtime->selectCredential($slot, $id)) throw ValidationException::withMessages(['cover_credential_id' => 'The selected credential is no longer available.']);
        $code = app(AiCredentialDiagnostic::class)->run($slot, $runtime->credential($slot), $runtime->credentialAccounting($slot),
            [AiFeatureCatalog::COURSE_OUTLINE, $model, $size], self::fingerprint($model, $size, $id, (int) $key->revision));
        $access->audit($actor, 'course_cover.connection.test', 'ai_workspace_credentials', $id, null, ['model' => $model, 'size' => $size, 'code' => $code], 'Tested the exact course-cover connection');
        if ($code !== 'OPERATION_VERIFIED') throw ValidationException::withMessages(['cover_model' => AiCredentialDiagnostic::message($code)]);
    }

    public function save(array $data, int $actor, AiAdminAccess $access): void
    {
        AiCourseSettings::current();
        DB::transaction(function () use ($data, $actor, $access) {
            $settings = AiCourseSettings::query()->lockForUpdate()->findOrFail(1);
            $changed = ['cover_enabled' => (bool) $data['cover_enabled']];
            // Switching off is always possible, including after a key has been disabled or removed.
            if ($changed['cover_enabled']) {
                $model = (string) ($data['cover_model'] ?? ''); $size = (string) ($data['cover_size'] ?? ''); $id = (int) ($data['cover_credential_id'] ?? 0);
                $key = $this->validateRoute($model, $size, $id);
                $receipt = $this->receipt($model, $size, $id, (int) $key->revision);
                $same = $settings->cover_enabled && $settings->cover_model === $model && $settings->cover_size === $size && (int) $settings->cover_credential_id === $id;
                if ($receipt?->status !== 'completed' || (! $same && now()->subMinutes(15)->gt($receipt->updated_at))) {
                    throw ValidationException::withMessages(['cover_model' => 'Test this exact image credential, model and size before enabling or changing the connection.']);
                }
                $changed += ['cover_model' => $model, 'cover_size' => $size, 'cover_credential_id' => $id, 'cover_guidance' => trim((string) ($data['cover_guidance'] ?? ''))];
            }
            $before = $settings->only(array_keys($changed));
            $settings->forceFill([...$changed, 'updated_by' => $actor])->save();
            $access->audit($actor, 'course_cover.settings.update', 'ai_course_settings', (int) $settings->id, $before, $changed, 'Saved independent course-cover settings');
        }, 3);
    }
}
