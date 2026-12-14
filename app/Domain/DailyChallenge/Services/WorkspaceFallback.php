<?php

namespace App\Domain\DailyChallenge\Services;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiEditorialService;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Only a confirmed failed or absent slot may consume an approved, unused backup. */
final class WorkspaceFallback
{
    public function select(string $date, bool $admissionFailed = false): bool
    {
        return DB::transaction(function () use ($date, $admissionFailed): bool {
            $settings = DB::table('daily_challenge_settings')->where('id', 1)->lockForUpdate()->firstOrFail();
            $rules = WorkspaceRules::get($settings);
            if (! $settings->enabled || $rules['fallback'] !== 'backup' || trim((string) $rules['keywords']) !== '' || ! WorkspaceRules::eligibleDay($settings, $date)
                || $date !== now('Asia/Dhaka')->toDateString() || DB::table('scenarios')->where('daily_slot', $date)->exists()) return false;
            $slot = 'daily-scenario:'.$date;
            $drafts = DB::table('ai_editorial_drafts')->where('feature', 'scenario_generate');
            $failed = (clone $drafts)->where('slot_key', $slot)->lockForUpdate()->first();
            if ($failed) {
                if ($failed->status !== 'failed') return false;
                $request = DB::table('ai_requests')->where('id', $failed->request_id)->first(['status', 'error_code']);
                // Only a confirmed exhausted correction may bypass the legacy retry threshold.
                $exhausted = $request && str_ends_with((string) $request->error_code, ':GENERATION_RETRY_EXHAUSTED');
                if (! $request || $request->status !== 'failed'
                    || (! $exhausted && ($failed->generation_attempts < 1 + (int) $rules['retries'] || ! in_array($request->error_code, AiEditorialService::SCENARIO_RETRYABLE_ERRORS, true)))
                    || DB::table('ai_requests')->where('feature_code', 'scenario_generate')->where('subject_type', 'editorial_draft')->where('subject_id', $failed->id)->whereNotIn('status', ['failed', 'cancelled'])->exists()) return false;
            } elseif (! $admissionFailed) return false;
            $recentTopics = DB::table('scenarios')->whereNotNull('daily_slot')->where('daily_slot', '>=', Carbon::parse($date)->subDays((int) $rules['cooldown'])->toDateString())->where('daily_slot', '<', $date)->pluck('focus')->map(fn ($value) => mb_strtolower(trim((string) $value)))->all();
            $allowedTopics = array_map(fn ($value) => mb_strtolower(trim($value)), WorkspaceRules::topics($settings, $rules));
            if (! $allowedTopics) return false;
            $backups = (clone $drafts)->where('slot_key', 'like', 'daily-backup:%')->where('status', 'approved')->whereNotNull('reviewed_by')->whereNotNull('payload_encrypted')->orderBy('id')->limit(30)->lockForUpdate()->get();
            foreach ($backups as $backup) {
                try { $content = json_decode(Crypt::decryptString($backup->payload_encrypted), true, 512, JSON_THROW_ON_ERROR); }
                catch (\Throwable) { continue; }
                $topic = mb_strtolower(trim((string) ($content['focus'] ?? '')));
                if (! $topic || in_array($topic, $recentTopics, true) || ($allowedTopics && ! in_array($topic, $allowedTopics, true))) continue;
                if (KeywordCooldown::conflicts($content, $date, $rules, (int) $backup->id)) continue;
                if ($backup->request_id && DB::table('ai_requests')->where('id', $backup->request_id)->value('status') !== 'completed') continue;
                // Preserve the original failed draft and every associated provider request.
                if ($failed) (clone $drafts)->where('id', $failed->id)->update(['slot_key'=>'daily-failed:'.$date.':'.$failed->id,'updated_at'=>now()]);
                (clone $drafts)->where('id', $backup->id)->update(['slot_key'=>$slot,'publication_at'=>Carbon::parse($date.' '.$settings->publish_time,'Asia/Dhaka')->utc(),'updated_at'=>now()]);
                app(AiAdminAccess::class)->audit(null,'daily_challenge.fallback.selected','ai_editorial_drafts',$backup->id,null,['slot'=>$slot,'failed_draft'=>$failed?->id],'Approved unused backup selected for '.$date);
                return true;
            }
            return false;
        }, 3);
    }

    /** Record a missed slot once and notify the existing active, verified administrator accounts. */
    public function missed(string $date): void
    {
        DB::transaction(function () use ($date): void {
            $settings = DB::table('daily_challenge_settings')->where('id', 1)->lockForUpdate()->firstOrFail();
            if (! $settings->enabled || ! WorkspaceRules::eligibleDay($settings, $date) || DB::table('scenarios')->where('daily_slot', $date)->exists()) return;
            $reason = 'Publication slot not released: '.$date;
            if (DB::table('ai_audit_events')->where('action','daily_challenge.slot.missed')->where('reason',$reason)->exists()) return;
            app(AiAdminAccess::class)->audit(null,'daily_challenge.slot.missed','daily_challenge_settings',1,null,['date'=>$date],$reason);
            if (WorkspaceRules::get($settings)['notify'] === 'Disabled') return;
            User::query()->where('is_admin',true)->where(fn ($query) => $query->whereNull('admin_role_id')->orWhereHas('adminRole', fn ($role) => $role->where('is_system', true)))->where('status','active')->whereNotNull('email_verified_at')->select('id')->chunkById(100,function ($users) use ($date,$reason): void {
                $rows = $users->map(fn ($user) => ['id'=>(string) Str::uuid(),'type'=>'daily_challenge_missed','notifiable_type'=>User::class,'notifiable_id'=>$user->id,'event_key'=>'daily-challenge-missed:'.$date,'data'=>json_encode(['title'=>'Daily Challenge publication missed','message'=>$reason,'url'=>'/admin/ai/daily-challenge/workspace?section=setup&tab=history'],JSON_THROW_ON_ERROR),'in_app'=>true,'read_at'=>null,'created_at'=>now(),'updated_at'=>now()])->all();
                DB::table('notifications')->insertOrIgnore($rows);
            });
        },3);
    }
}
