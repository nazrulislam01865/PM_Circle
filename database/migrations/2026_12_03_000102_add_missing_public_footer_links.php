<?php

use App\Support\Admin\SiteFooterContent;
use App\Support\Exam\PmpPublicContent;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function (): void {
            $record = DB::table('home_page_contents')
                ->where('key', PmpPublicContent::KEY)->lockForUpdate()->first();
            if (! $record) {
                return;
            }

            $content = json_decode($record->content, true, 512, JSON_THROW_ON_ERROR);
            $footer = $content[SiteFooterContent::KEY] ?? null;
            // Legacy/default installations already receive the new links from fromLegacy().
            if (! is_array($footer)) {
                return;
            }

            $updated = SiteFooterContent::addMissingPublicLinks($footer);
            if ($updated !== $footer) {
                $content[SiteFooterContent::KEY] = $updated;
                DB::table('home_page_contents')->where('id', $record->id)->update([
                    'content' => json_encode($content, JSON_THROW_ON_ERROR),
                    'revision' => $record->revision + 1,
                    'updated_at' => now(),
                ]);
            }
        });

        PmpPublicContent::clearCache();
    }

    public function down(): void
    {
        // Keep subsequent administrator edits; links remain removable in Footer control.
    }
};
