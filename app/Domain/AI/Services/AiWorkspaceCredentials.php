<?php

namespace App\Domain\AI\Services;

use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class AiWorkspaceCredentials
{
    public function rows(?array $providerProfiles = null, string|array|null $slotFilter = null): array
    {
        $assignments = DB::table('ai_workspace_slots')->when($slotFilter, fn ($query) => $query->whereIn('slot', (array) $slotFilter))->pluck('credential_id', 'slot');
        $routes = DB::table('ai_workspace_feature_routes')->whereNotNull('primary_credential_id')->orWhereNotNull('backup_credential_id')->get(['feature_code', 'primary_credential_id', 'backup_credential_id']);
        $imageCredential = $slotFilter !== null && ! in_array(EditorialImageConnection::SLOT, (array) $slotFilter, true)
            ? DB::table('ai_workspace_slots')->where('slot', EditorialImageConnection::SLOT)->value('credential_id')
            : $assignments->get(EditorialImageConnection::SLOT);
        $primaries = $routes->whereNotNull('primary_credential_id')->groupBy('primary_credential_id');
        $backups = $routes->whereNotNull('backup_credential_id')->groupBy('backup_credential_id');
        $featureNames = [];
        foreach (AiGuidedConnection::MODULES as $module) {
            foreach ($module['operations'] as $code) {
                $featureNames[$code] = match ($code) {
                    'resume_extract' => 'Resume document extraction',
                    'resume_analyze', 'resume_rewrite' => 'Resume analysis and writing',
                    default => $module['label'],
                };
            }
        }
        $labels = fn ($rows) => $rows?->map(fn ($route) => $featureNames[$route->feature_code] ?? ucwords(str_replace('_', ' ', $route->feature_code)))->unique()->values()->all() ?? [];
        $profiles = $providerProfiles === null ? DB::table('ai_workspace_providers')->get(['id', 'name', 'adapter', 'status', 'is_default']) : collect($providerProfiles)->map(fn ($profile) => (object) $profile);
        $defaults = $profiles->where('is_default', true)->keyBy('adapter');
        $byId = $profiles->keyBy('id');
        $rows = DB::table('ai_workspace_credentials')->whereIn('slot', array_keys(AiRuntimeSettings::slots()))->when($slotFilter, fn ($query) => $query->whereIn('slot', (array) $slotFilter))->orderBy('slot')->orderBy('priority')->orderBy('id')->get([
            'id', 'name', 'slot', 'suffix', 'enabled', 'health_code', 'checked_at', 'provider_id', 'priority', 'daily_budget_usd', 'pool_label',
        ])->map(fn ($row) => [...(array) $row, 'id' => (string) $row->id,
            'status' => ! $row->enabled ? 'Disabled' : ((int) $assignments->get($row->slot) === (int) $row->id || (int) $imageCredential === (int) $row->id || $primaries->has($row->id) ? 'Active' : 'Standby'),
            'primary_features' => [...$labels($primaries->get($row->id)), ...((int) $imageCredential === (int) $row->id ? ['Editorial cover images'] : [])], 'backup_features' => $labels($backups->get($row->id)),
            'provider_name' => $byId->get($row->provider_id)?->name, 'provider_status' => $byId->get($row->provider_id)?->status,
            'provider_adapter' => $byId->get($row->provider_id)?->adapter,
            'image_assigned' => (int) $imageCredential === (int) $row->id,
            'legacy_image_only' => $row->slot !== EditorialImageConnection::SLOT && (int) $imageCredential === (int) $row->id && ! $assignments->except(EditorialImageConnection::SLOT)->contains($row->id) && ! $primaries->has($row->id) && ! $backups->has($row->id),
            'slot_active' => (int) $assignments->get($row->slot) === (int) $row->id, 'source' => 'registry', 'provider' => AiRuntimeSettings::slots()[$row->slot]['provider'],
            'pool' => $row->pool_label ?? AiRuntimeSettings::slots()[$row->slot]['pool'], 'routing_target' => AiRuntimeSettings::slots()[$row->slot]['name']])->all();
        foreach (AiRuntimeSettings::slots() as $slot => $metadata) {
            if ($slotFilter !== null && ! in_array($slot, (array) $slotFilter, true)) continue;
            $environmentKey = config('pm-ai.'.$slot);
            $configured = is_string($environmentKey) && $environmentKey !== '';
            $default = $defaults->get($metadata['provider']);
            $rows[] = [...$metadata, 'provider_id' => $default?->id, 'provider_name' => $default?->name, 'provider_status' => $default?->status, 'id' => 'env:'.$slot, 'slot' => $slot, 'suffix' => $configured && strlen($environmentKey) >= 12 ? substr($environmentKey, -4) : null, 'priority' => null, 'daily_budget_usd' => null,
                'enabled' => $configured, 'status' => ! $configured ? 'Not configured' : ($assignments->get($slot) || $default?->status !== 'Active' ? 'Standby' : 'Active'),
                'slot_active' => $configured && ! $assignments->get($slot) && $default?->status === 'Active', 'source' => 'environment', 'routing_target' => $metadata['name'], ...($configured ? Cache::get($this->environmentCacheKey($slot), ['health_code' => null, 'checked_at' => null]) : ['health_code' => null, 'checked_at' => null])];
        }
        return $rows;
    }

    /** Configuration eligibility is independent of the last provider diagnostic. */
    public static function selectionIssue(array $row, string $feature): ?string
    {
        if (! $row['enabled']) return 'Credential disabled';
        if (! isset($row['provider_adapter'])) return 'Provider profile missing';
        if ($row['provider_status'] !== 'Active') return 'Provider profile not active';
        if ($row['provider_adapter'] !== $row['provider']) return 'Provider and routing pool mismatch';
        if (! empty($row['legacy_image_only']) || $row['slot'] === EditorialImageConnection::SLOT) return 'Image-only credential';
        if (! AiFeatureRouting::supportsAdapter($feature, $row['provider'])) return 'Provider not supported for this operation';
        if (! in_array($row['slot'], AiRuntimeSettings::explicitCredentialSlots(AiFeatureRouting::slot($feature, $row['provider'])), true)) {
            return $row['slot'] === 'resume_extract_api_key' ? 'Private resume extraction only' : 'Different routing pool';
        }
        return null;
    }

    /** Safe health metadata for the effective route, independent of feature diagnostics. */
    public function healthFor(?array $account, string $slot): array
    {
        $ref = $account['ref'] ?? null;
        if ($ref === 'credential:env:'.$slot) {
            $health = Cache::get($this->environmentCacheKey($slot), []);
        } elseif (is_string($ref) && preg_match('/^credential:([0-9]+)$/D', $ref, $match)) {
            $health = (array) DB::table('ai_workspace_credentials')->where('id', (int) $match[1])->first(['health_code', 'checked_at']);
        } else {
            $health = [];
        }
        return ['credential_health_code' => $health['health_code'] ?? null, 'credential_checked_at' => isset($health['checked_at']) ? \Illuminate\Support\Carbon::parse($health['checked_at'])->toIso8601String() : null];
    }

    /** Test the actual operation with the supplied credential; no model-list permission is required. */
    public function probe(string $slot, #[\SensitiveParameter] string $secret, ?array $account = null, ?array $target = null): string
    {
        return app(AiCredentialDiagnostic::class)->run($slot, $secret, $account ?? ['ref' => 'credential:rotation:'.$slot, 'limit' => null], $target);
    }

    private function environmentCacheKey(string $slot): string
    {
        return 'pm:ai-workspace:env:'.hash_hmac('sha256', json_encode([$slot, config('pm-ai.'.$slot)]), (string) config('app.key'));
    }

    public function recordEnvironmentHealth(string $slot, string $code): void
    {
        if (array_key_exists($slot, AiRuntimeSettings::slots())) Cache::put($this->environmentCacheKey($slot), ['health_code' => $code, 'checked_at' => now()->toIso8601String()], now()->addMinutes(15));
    }

    public function recordEnvironmentRecovery(string $slot): void
    {
        if (! array_key_exists($slot, AiRuntimeSettings::slots())) return;
        if (data_get(Cache::get($this->environmentCacheKey($slot)), 'health_code') !== 'OPERATION_VERIFIED') {
            $this->recordEnvironmentHealth($slot, 'RUNTIME_RECOVERED');
        }
    }

    public function testEnvironment(string $slot, int $actor, AiAdminAccess $access, ?array $target = null): string
    {
        $secret = config('pm-ai.'.$slot);
        abort_unless(is_string($secret) && $secret !== '', 422, 'No environment credential is configured.');
        abort_unless(DB::table('ai_workspace_providers')->where('adapter', AiRuntimeSettings::slots()[$slot]['provider'])->where('is_default', true)->where('status', '!=', 'Disabled')->exists(), 422, 'Provider is disabled.');
        $code = $this->probe($slot, $secret, ['ref' => 'credential:env:'.$slot, 'limit' => null], $target);
        if (in_array($code, ['TEST_PENDING', 'LOCAL_AI_CAPACITY_BUSY', 'LOCAL_AI_ADMISSION_UNAVAILABLE'], true)) return $code;
        if ($code === 'OPERATION_VERIFIED') Cache::forget('pm:ai-credential-backoff:'.hash('sha256', 'credential:env:'.$slot));
        Cache::put($this->environmentCacheKey($slot), ['health_code' => $code, 'checked_at' => now()->toIso8601String()], now()->addMinutes(15));
        $access->audit($actor, 'credential.test', 'ai_workspace_credentials', 0, null, ['slot' => $slot, 'code' => $code], 'Environment credential '.$slot.': '.$code);
        return $code;
    }

    public function save(#[\SensitiveParameter] array $data, ?int $id, int $actor, AiAdminAccess $access, bool $verified = false): int
    {
        $savedId = DB::transaction(function () use ($data, $id, $actor, $access, $verified): int {
            abort_unless(isset(AiRuntimeSettings::slots()[$data['slot']]), 422, 'Unknown credential slot.');
            DB::table('ai_workspace_slots')->insertOrIgnore(['slot' => $data['slot']]);
            $slot = DB::table('ai_workspace_slots')->where('slot', $data['slot'])->lockForUpdate()->first();
            $before = $id ? DB::table('ai_workspace_credentials')->where('id', $id)->lockForUpdate()->first() : null;
            if ($id && (! $before || $before->slot !== $data['slot'])) abort(404);
            if ($id && ! $data['enabled'] && (DB::table('ai_workspace_slots')->where('credential_id',$id)->exists() || DB::table('ai_workspace_feature_routes')->where('primary_credential_id', $id)->orWhere('backup_credential_id', $id)->exists())) {
                throw ValidationException::withMessages(['enabled' => 'Reassign all primary and backup routes before disabling this credential.']);
            }
            if (DB::table('ai_workspace_credentials')->where('slot', $data['slot'])->where('name', $data['name'])->when($id, fn ($query) => $query->where('id', '!=', $id))->exists()) {
                throw ValidationException::withMessages(['name' => 'This credential name already exists in the pool.']);
            }
            $adapter = AiRuntimeSettings::slots()[$data['slot']]['provider'];
            $profile = DB::table('ai_workspace_providers')->where('adapter', $adapter)
                ->when(isset($data['provider_id']) || $before, fn ($query) => $query->where('id', $data['provider_id'] ?? $before->provider_id), fn ($query) => $query->where('is_default', true))
                ->lockForUpdate()->first();
            if (! $profile || (! $before && $profile->status === 'Disabled') || ($before && (int) $before->provider_id !== (int) $profile->id)) {
                throw ValidationException::withMessages(['provider_id' => 'Select a compatible provider. Existing credential providers cannot be changed.']);
            }
            $values = ['name' => $data['name'], 'enabled' => $data['enabled'], 'provider_id' => $profile->id, 'updated_at' => now()];
            if (array_key_exists('pool_label', $data)) $values['pool_label'] = $data['pool_label'];
            if (array_key_exists('priority', $data)) $values['priority'] = $data['priority'];
            if (array_key_exists('daily_budget_usd', $data)) {
                $values['daily_budget_usd'] = $data['daily_budget_usd'];
            }
            if (! $id) {
                $values += ['slot' => $data['slot'], 'secret_encrypted' => Crypt::encryptString($data['secret']),
                    'suffix' => substr($data['secret'], -4), 'created_at' => now()];
                if ($verified) $values += ['health_code' => 'OPERATION_VERIFIED', 'checked_at' => now()];
                $id = DB::table('ai_workspace_credentials')->insertGetId($values);
            } else DB::table('ai_workspace_credentials')->where('id', $id)->update($values);
            $access->audit($actor, $verified ? 'credential.rotate' : ($before ? 'credential.update' : 'credential.add'), 'ai_workspace_credentials', $id, null,
                ['slot' => $data['slot'], 'pool_label' => $values['pool_label'] ?? $before?->pool_label, 'provider_id' => $profile->id, 'enabled' => $data['enabled'], 'priority' => $values['priority'] ?? $before?->priority ?? 1, 'daily_budget_usd' => array_key_exists('daily_budget_usd', $values) ? $values['daily_budget_usd'] : $before?->daily_budget_usd], $verified ? 'Replacement operation verified; saved as standby; secret omitted' : 'Credential metadata saved; secret omitted');
            return (int) $id;
        }, 3);
        app(AiRuntimeSettings::class)->forget();
        return $savedId;
    }

    /** An explicit image-only move must never detach a text default or feature route. */
    public function hasTextAssignment(int $id): bool
    {
        return DB::table('ai_workspace_slots')->where('slot', '!=', EditorialImageConnection::SLOT)->where('credential_id', $id)->exists()
            || DB::table('ai_workspace_feature_routes')->where(fn ($q) => $q->where('primary_credential_id', $id)->orWhere('backup_credential_id', $id))->exists();
    }

    public function assertCanMoveToImage(object $row): void
    {
        abort_if($this->hasTextAssignment((int) $row->id), 422, 'This key is assigned to a text feature or default. Keep it shared or create a dedicated image key.');
        abort_if(DB::table('ai_workspace_credentials')->where('slot', EditorialImageConnection::SLOT)->where('name', $row->name)->where('id', '!=', $row->id)->exists(), 422, 'An image key with this name already exists. Rename the legacy key first.');
        $unresolved = DB::table('ai_requests')->whereIn('status', ['queued', 'running', 'provider_status_unknown'])->where(fn ($q) => $q->where('credential_ref', 'credential:'.$row->id)->orWhereNotNull('routing_snapshot'))->select('credential_ref', 'routing_snapshot')->cursor();
        foreach ($unresolved as $request) {
            abort_if($request->credential_ref === 'credential:'.$row->id, 422, 'This key has unresolved AI requests. Resolve them before moving it.');
            foreach (json_decode((string) $request->routing_snapshot, true) ?: [] as $route) abort_if((int) ($route['id'] ?? 0) === (int) $row->id, 422, 'This key has queued or unresolved AI requests. Resolve them before moving it.');
        }
    }

    private function guardLegacyImageOnly(object $row): void
    {
        if ($row->slot !== EditorialImageConnection::SLOT && DB::table('ai_workspace_slots')->where('slot', EditorialImageConnection::SLOT)->where('credential_id', $row->id)->exists() && ! $this->hasTextAssignment((int) $row->id)) {
            throw ValidationException::withMessages(['credential' => 'This key is assigned only to editorial images. Open Image setup and move it to the image-only pool before testing or rotating it.']);
        }
    }

    public function test(int $id, int $actor, AiAdminAccess $access, ?array $target = null): string
    {
        $row = DB::table('ai_workspace_credentials')->where('id', $id)->first();
        abort_unless($row && isset(AiRuntimeSettings::slots()[$row->slot]) && $row->enabled && DB::table('ai_workspace_providers')->where('id', $row->provider_id)->where('status', '!=', 'Disabled')->exists(), 422, 'Select an enabled credential on a non-disabled provider.');
        $this->guardLegacyImageOnly($row);
        $code = $this->probe($row->slot, Crypt::decryptString($row->secret_encrypted), $this->account($row), $target);
        if (in_array($code, ['TEST_PENDING', 'LOCAL_AI_CAPACITY_BUSY', 'LOCAL_AI_ADMISSION_UNAVAILABLE'], true)) return $code;
        if ($code === 'OPERATION_VERIFIED') Cache::forget('pm:ai-credential-backoff:'.hash('sha256', 'credential:'.$id));
        DB::transaction(function () use ($row, $code, $actor, $access): void {
            abort_unless(DB::table('ai_workspace_credentials')->where('id', $row->id)->where('revision', $row->revision)
                ->update(['health_code' => $code, 'checked_at' => now()]), 409, 'Credential changed; test again.');
            $access->audit($actor, 'credential.test', 'ai_workspace_credentials', $row->id, null, ['code' => $code], 'Credential diagnostic: '.$code);
        });
        return $code;
    }

    private function account(object $row): array
    {
        return ['ref' => 'credential:'.$row->id, 'limit' => $row->daily_budget_usd === null ? null : (float) $row->daily_budget_usd];
    }

    public function rotate(int $id, #[\SensitiveParameter] string $secret, int $actor, AiAdminAccess $access): void
    {
        $row = DB::table('ai_workspace_credentials')->where('id', $id)->first();
        abort_unless($row && isset(AiRuntimeSettings::slots()[$row->slot]), 404);
        abort_unless(DB::table('ai_workspace_providers')->where('id', $row->provider_id)->where('status', '!=', 'Disabled')->exists(), 422, 'Provider is disabled.');
        $this->guardLegacyImageOnly($row);
        $imageSlot = DB::table('ai_workspace_slots')->where('slot', EditorialImageConnection::SLOT)->first();
        $imageAssigned = (int) ($imageSlot?->credential_id ?? 0) === (int) $row->id;
        $imageModel = $imageSlot?->model ?? config('pm-ai.daily_cover_model');
        $imageSize = $imageSlot?->image_size ?? EditorialImageConnection::SIZES[0];
        $imageTarget = ['scenario_generate', $imageModel, $imageSize];
        $code = $this->probe($row->slot, $secret, $this->account($row), $row->slot === EditorialImageConnection::SLOT ? $imageTarget : null);
        if ($code !== 'OPERATION_VERIFIED') throw ValidationException::withMessages(['secret' => 'Replacement not activated: '.AiCredentialDiagnostic::message($code)]);
        if ($imageAssigned && $row->slot !== EditorialImageConnection::SLOT) {
            $code = $this->probe(EditorialImageConnection::SLOT, $secret, $this->account($row), $imageTarget);
            if ($code !== 'OPERATION_VERIFIED') throw ValidationException::withMessages(['secret' => 'Replacement failed the image operation. The original key is unchanged. '.AiCredentialDiagnostic::message($code)]);
        }
        DB::transaction(function () use ($row, $secret, $actor, $access, $imageSlot, $imageAssigned): void {
            $currentImage = DB::table('ai_workspace_slots')->where('slot', EditorialImageConnection::SLOT)->lockForUpdate()->first();
            abort_unless((int) ($currentImage?->credential_id ?? 0) !== (int) $row->id || (($imageAssigned || $row->slot === EditorialImageConnection::SLOT) && $currentImage->model === $imageSlot?->model && $currentImage->image_size === $imageSlot?->image_size), 409, 'Image assignment changed during rotation. Test again.');
            if ($row->slot === EditorialImageConnection::SLOT) abort_unless($currentImage?->model === $imageSlot?->model && $currentImage?->image_size === $imageSlot?->image_size, 409, 'Image model or size changed during rotation. Test again.');
            DB::table('ai_workspace_slots')->where('slot', $row->slot)->lockForUpdate()->first();
            abort_unless(DB::table('ai_workspace_credentials')->where('id', $row->id)->where('revision', $row->revision)->update([
                'secret_encrypted' => Crypt::encryptString($secret), 'suffix' => substr($secret, -4), 'revision' => $row->revision + 1,
                'health_code' => 'OPERATION_VERIFIED', 'checked_at' => now(), 'updated_at' => now(),
            ]), 409, 'Credential changed; reload before rotating.');
            $access->audit($actor, 'credential.rotate', 'ai_workspace_credentials', $row->id, null, null, 'Replacement operation verified; secret omitted');
        }, 3);
        Cache::forget('pm:ai-credential-backoff:'.hash('sha256', 'credential:'.$id));
        app(AiRuntimeSettings::class)->forget();
    }

    public function testAndActivate(string $slot, int $id, int $actor, AiAdminAccess $access): void
    {
        abort_if($slot === EditorialImageConnection::SLOT, 422, 'Use Editorial image connection to test the exact image model and size before assigning a key.');
        $row = DB::table('ai_workspace_credentials')->where('id', $id)->where('slot', $slot)->first();
        abort_unless($row && $row->enabled && DB::table('ai_workspace_providers')->where('id', $row->provider_id)->where('status', 'Active')->exists(), 422, 'Choose an enabled credential on an active provider.');
        $this->guardLegacyImageOnly($row);
        if ($row->health_code !== 'OPERATION_VERIFIED' || ! $row->checked_at || ! \Illuminate\Support\Carbon::parse($row->checked_at)->gt(now()->subMinutes(15))) {
            $code = $this->test($id, $actor, $access);
            if ($code !== 'OPERATION_VERIFIED') {
                $message = AiCredentialDiagnostic::message($code);
                if ($code === 'PROVIDER_PERMISSION_DENIED' && in_array($slot, ['daily_challenge_api_key', 'api_key'], true)) {
                    $message = 'OpenAI denied the text-generation test (POST /v1/responses). For a text key, check Responses Write access and project model permissions. For an image-only key, use Editorial image connection to test and assign the image operation instead. The current default is unchanged.';
                }
                throw ValidationException::withMessages(['credential' => $message]);
            }
        }
        $this->activate($slot, $id, $actor, $access);
    }

    public function delete(int $id, int $actor, AiAdminAccess $access): void
    {
        DB::transaction(function () use ($id,$actor,$access): void {
            $row = DB::table('ai_workspace_credentials')->where('id',$id)->lockForUpdate()->first();
            abort_unless($row,404);
            abort_if(DB::table('ai_workspace_slots')->where('credential_id',$id)->exists() || DB::table('ai_workspace_feature_routes')->where(fn ($q)=>$q->where('primary_credential_id',$id)->orWhere('backup_credential_id',$id))->exists(),422,'Reassign this credential before deleting it.');
            $unresolved = DB::table('ai_requests')->whereIn('status',['queued','running','provider_status_unknown'])->where(fn ($q)=>$q->where('credential_ref','credential:'.$id)->orWhereNotNull('routing_snapshot'))->select('credential_ref','routing_snapshot')->cursor();
            foreach ($unresolved as $request) {
                abort_if($request->credential_ref === 'credential:'.$id,422,'This credential has unresolved AI requests.');
                foreach (json_decode((string) $request->routing_snapshot,true) ?: [] as $route) abort_if((int) ($route['id'] ?? 0) === $id,422,'This credential has queued or unresolved AI requests.');
            }
            DB::table('ai_workspace_credentials')->where('id',$id)->delete();
            $access->audit($actor,'credential.delete','ai_workspace_credentials',$id,['name'=>$row->name,'slot'=>$row->slot],null,'Unused managed API credential deleted');
        },3);
        app(AiRuntimeSettings::class)->forget();
    }

    public function activate(string $slot, ?int $id, int $actor, AiAdminAccess $access): void
    {
        abort_if($slot === EditorialImageConnection::SLOT && $id !== null, 422, 'Use Editorial image connection to test the exact image model and size before assigning a key.');
        DB::transaction(function () use ($slot, $id, $actor, $access): void {
            DB::table('ai_workspace_slots')->where('slot', $slot)->lockForUpdate()->first();
            if ($id) {
                $row = DB::table('ai_workspace_credentials')->where('id', $id)->where('slot', $slot)->lockForUpdate()->first();
                if ($row) $this->guardLegacyImageOnly($row);
                abort_unless($row && DB::table('ai_workspace_providers')->where('id', $row->provider_id)->where('status', 'Active')->lockForUpdate()->first() && $row->enabled && $row->health_code === 'OPERATION_VERIFIED' && $row->checked_at
                    && \Illuminate\Support\Carbon::parse($row->checked_at)->gt(now()->subMinutes(15)), 422, 'Test this compatible credential successfully within 15 minutes before activating.');
            } else abort_unless(filled(config('pm-ai.'.$slot)), 422, 'No environment credential is configured.');
            DB::table('ai_workspace_slots')->where('slot', $slot)->update(['credential_id' => $id]);
            $access->audit($actor, 'credential.activate', 'ai_workspace_credentials', $id ?? 0, null, ['slot' => $slot], 'Active credential changed for '.$slot);
        }, 3);
        app(AiRuntimeSettings::class)->forget();
    }
}
