<?php

namespace App\Jobs;

use App\Domain\AI\Services\PostContentCheckService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;

final class CheckLessonContribution implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;
    public int $timeout = 90;

    public function __construct(public string $kind, public int $id, public string $version) {}

    private function table(): string
    {
        return $this->kind === 'comment' ? 'learning_lesson_comments' : 'learning_lesson_reviews';
    }

    public function handle(PostContentCheckService $checker): void
    {
        $query = DB::table($this->table())->where('id',$this->id)->where('version',$this->version);
        $row = (clone $query)->where('status','pending')->first();
        if (!$row || !(clone $query)->where('status','pending')->update(['status'=>'checking','updated_at'=>now()])) return;
        try {
            $result = $checker->inspect($row->body,null,null);
            $status = $result['violates'] || $result['needs_review'] ? 'restricted' : 'approved';
        } catch (\Throwable) {
            $status = 'error';
        }
        $query->where('status','checking')->update(['status'=>$status,'updated_at'=>now()]);
    }

    public function failed(?\Throwable $exception): void
    {
        DB::table($this->table())->where('id',$this->id)->where('version',$this->version)->whereIn('status',['pending','checking'])->update(['status'=>'error','updated_at'=>now()]);
    }
}
