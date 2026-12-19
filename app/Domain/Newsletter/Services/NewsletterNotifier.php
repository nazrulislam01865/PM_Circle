<?php

namespace App\Domain\Newsletter\Services;

use App\Jobs\BroadcastNotificationUpdate;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

/** In-app alerts for unrestricted administrators. Never sends email. */
final class NewsletterNotifier
{
    public static function send(string $event, string $title, string $message, string $url = '/admin/newsletter/logs'): void
    {
        try {
            User::query()->where('is_admin', true)->where(fn ($query) => $query->whereNull('admin_role_id')->orWhereHas('adminRole', fn ($role) => $role->where('is_system', true)))
                ->where('status', 'active')->whereNotNull('email_verified_at')->select('id')->chunkById(100, function ($admins) use ($event, $title, $message, $url): void {
                    foreach ($admins as $admin) {
                        $inserted = DB::table('notifications')->insertOrIgnore(['id' => (string) Str::uuid(), 'type' => 'newsletter_alert', 'notifiable_type' => User::class, 'notifiable_id' => $admin->id,
                            'event_key' => 'newsletter:'.$event, 'data' => json_encode(['title' => $title, 'message' => $message, 'url' => $url], JSON_THROW_ON_ERROR), 'in_app' => true, 'read_at' => null, 'created_at' => now(), 'updated_at' => now()]);
                        if ($inserted) {
                            BroadcastNotificationUpdate::dispatch($admin->id)->onQueue('default');
                        }
                    }
                });
        } catch (Throwable $failure) {
            report($failure);
        }
    }
}
