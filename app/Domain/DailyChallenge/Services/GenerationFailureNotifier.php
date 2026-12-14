<?php

namespace App\Domain\DailyChallenge\Services;

use App\Domain\AI\Support\AiFailureMessage;
use App\Jobs\BroadcastNotificationUpdate;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

final class GenerationFailureNotifier
{
    /** No raw upstream errors, secrets, or prompts. One alert per terminal attempt and recipient. */
    public static function send(int $draftId, int $requestId): void
    {
        try {
            $draft = DB::table('ai_editorial_drafts')->where('id', $draftId)->where('feature', 'scenario_generate')->first(['status','request_id','generation_attempts']);
            if (! $draft || $draft->status !== 'failed' || (int) $draft->request_id !== $requestId) return;
            $request = DB::table('ai_requests')->where('id', $requestId)->first(['error_code','generation_diagnostics']);
            if (! $request) return;
            $message = 'Draft #'.$draftId.' failed after '.$draft->generation_attempts.' attempt(s). '.AiFailureMessage::describe($request->error_code, $request->generation_diagnostics);
            self::notify('daily-challenge-failed:'.$requestId, $message);
        } catch (Throwable $e) { report($e); }
    }

    public static function admission(string $date, string $code): void
    {
        if (! preg_match('/^[A-Z][A-Z0-9_]{1,79}$/D',$code)) return;
        try { self::notify('daily-challenge-admission:'.$date.':'.$code, 'Generation for '.$date.' could not start. '.AiFailureMessage::describe($code)); } catch (Throwable $e) { report($e); }
    }

    private static function notify(string $event, string $message): void
    {
        $settings = app(DailyChallengeSettings::class)->get();
        if (WorkspaceRules::get($settings)['notify'] === 'Disabled') return;
        // A scheduler can encounter the same blocked admission every minute.
        if (str_starts_with($event,'daily-challenge-admission:') && DB::table('notifications')->where('event_key',$event)->exists()) return;
        User::query()->where('is_admin', true)->where(fn ($query) => $query->whereNull('admin_role_id')->orWhereHas('adminRole', fn ($role) => $role->where('is_system', true)))->where('status', 'active')->whereNotNull('email_verified_at')->select('id')->chunkById(100, function ($admins) use ($event, $message): void {
                foreach ($admins as $admin) {
                    $inserted = DB::table('notifications')->insertOrIgnore(['id'=>(string) Str::uuid(),'type'=>'daily_challenge_failed','notifiable_type'=>User::class,'notifiable_id'=>$admin->id,'event_key'=>$event,'data'=>json_encode(['title'=>'Daily Challenge generation failed','message'=>$message,'url'=>'/admin/ai/daily-challenge/workspace?section=challenges&list=failed'], JSON_THROW_ON_ERROR),'in_app'=>true,'read_at'=>null,'created_at'=>now(),'updated_at'=>now()]);
                    if ($inserted) BroadcastNotificationUpdate::dispatch($admin->id)->onQueue('default');
                }
        });
    }
}
