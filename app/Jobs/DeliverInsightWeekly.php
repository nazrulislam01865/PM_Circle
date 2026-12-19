<?php

namespace App\Jobs;

use App\Domain\Trends\TrendReports;
use App\Mail\InsightWeekly;
use App\Models\User;
use App\Services\Email\EmailService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Carbon;
use Throwable;

final class DeliverInsightWeekly implements ShouldQueue, ShouldBeUnique
{
    use Dispatchable, Queueable;
    public int $tries = 1;
    public int $timeout = 45;
    public int $uniqueFor = 3600;
    public function __construct(public int $userId, public string $week) {}
    public function uniqueId(): string { return $this->userId.':'.$this->week; }
    public function handle(EmailService $mail): void
    {
        if (! config('insights.enabled')) return;
        $user = User::query()->whereKey($this->userId)->where('status','active')->whereNotNull('email_verified_at')->first();
        if (! $user || ! DB::table('trend_subscribers')->where('user_id',$this->userId)->exists()) return;
        $plan = app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->code($user);
        $access = app(\App\Domain\Billing\Queries\ModuleAccess::class)->published();
        if ($access !== null && \App\Domain\Billing\Queries\ModuleAccess::value($plan,'trends',false) !== true) return;
        $end = Carbon::parse($this->week,'Asia/Dhaka')->startOfDay()->utc();
        $articles = TrendReports::listing()->where('published_at','>=',$end->copy()->subWeek())->where('published_at','<',$end)->orderByDesc('published_at')->limit(8)->get(['slug','title','summary']);
        if ($articles->isEmpty()) return;
        $key = ['user_id'=>$this->userId,'week'=>$this->week];
        if (! DB::table('trend_digest_deliveries')->insertOrIgnore($key+['status'=>'claimed','created_at'=>now(),'updated_at'=>now()])) return;
        try {
            if (! app()->environment('testing') && config('transactional-mail.provider') === 'laravel' && in_array(config('mail.default'),['log','array'],true)) throw new \RuntimeException('Mail not configured.');
            $items = $articles->map(fn ($a)=>['title'=>$a->title,'summary'=>$a->summary,'url'=>route('pm-trends.show',['slug'=>$a->slug])])->all();
            $mail->send($user->email,new InsightWeekly($items,$items[0]['url'].'#insight-newsletter'));
            DB::table('trend_digest_deliveries')->where($key)->update(['status'=>'sent','updated_at'=>now()]);
        } catch (Throwable $e) {
            DB::table('trend_digest_deliveries')->where($key)->update(['status'=>'unknown','updated_at'=>now()]);
            Log::warning('Insight weekly delivery could not be confirmed.',['exception_type'=>$e::class]);
        }
    }
}
