<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private function renameText(string $text): string
    {
        // Preserve embedded URLs, email addresses and rich-text markup.
        $brand = '\bPM(?:[ -]?Way[ -]?point|[ -]Circle)\b';

        return preg_replace_callback(
            '~(?:https?://|mailto:)[^\s<>"\']+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|<[^>]*>|'.$brand.'~i',
            static fn (array $match): string => preg_match('~^'.$brand.'$~iD', $match[0]) ? 'PMwaypoint' : $match[0],
            $text,
        ) ?? $text;
    }

    private function renameJson(mixed $value): mixed
    {
        if (is_string($value)) {
            if (preg_match('#^(https?://|mailto:|/|storage/|\#)#i', $value)) {
                return $value;
            }

            return $this->renameText($value);
        }
        if (is_array($value)) {
            foreach ($value as $key => $item) {
                // Do not modify route targets, asset references, identifiers or credentials.
                if (is_string($key) && preg_match('/(?:^|_)(?:href|url|slug|path|image|logo|icon|key|token|secret|password|credential|code|id|model)$|(?:Href|Url|Path|Image|Logo|Icon|Key|Token|Secret|Password|Credential|Code|Id)$|(?:^|_)(?:secret|password|token|credential)(?:_|$)/', $key)) {
                    continue;
                }
                $value[$key] = $this->renameJson($item);
            }
        }

        return $value;
    }

    public function up(): void
    {
        // Only platform-managed content. Do not rewrite members' posts, answers, accounts or histories.
        DB::table('home_page_contents')->where('key', '!=', 'site_branding')->select('id', 'content', 'revision')->chunkById(100, function ($rows): void {
            foreach ($rows as $row) {
                $old = json_decode($row->content, true, 512, JSON_THROW_ON_ERROR);
                $new = $this->renameJson($old);
                if ($old !== $new) {
                    DB::table('home_page_contents')->where('id', $row->id)->update(['content' => json_encode($new, JSON_THROW_ON_ERROR), 'revision' => $row->revision + 1, 'updated_at' => now()]);
                }
            }
        });

        foreach (['career_trend_settings' => ['settings'], 'daily_challenge_settings' => ['workspace_rules']] as $table => $fields) {
            DB::table($table)->select(['id', ...$fields])->chunkById(100, function ($rows) use ($table, $fields): void {
                foreach ($rows as $row) {
                    $changes = [];
                    foreach ($fields as $field) {
                        if ($row->$field === null) continue;
                        $old = json_decode($row->$field, true, 512, JSON_THROW_ON_ERROR);
                        $new = $this->renameJson($old);
                        if ($old !== $new) $changes[$field] = json_encode($new, JSON_THROW_ON_ERROR);
                    }
                    if ($changes) DB::table($table)->where('id', $row->id)->update($changes + ['updated_at' => now()]);
                }
            });
        }

        // Keep the projection and the fields being rewritten in sync.
        $textFields = ['title', 'summary', 'overview'];
        $jsonFields = ['presentation', 'objectives', 'outline', 'lessons'];
        DB::table('learning_courses')->select(['id', ...$textFields, ...$jsonFields])->chunkById(100, function ($rows) use ($textFields, $jsonFields): void {
            foreach ($rows as $row) {
                $changes = [];
                foreach ($textFields as $field) {
                    if ($row->$field === null) continue;
                    $next = $this->renameText($row->$field);
                    if ($next !== $row->$field) $changes[$field] = $next;
                }
                foreach ($jsonFields as $field) {
                    if ($row->$field === null) continue;
                    $old = json_decode($row->$field, true, 512, JSON_THROW_ON_ERROR);
                    $new = $this->renameJson($old);
                    if ($old !== $new) $changes[$field] = json_encode($new, JSON_THROW_ON_ERROR);
                }
                if ($changes) DB::table('learning_courses')->where('id', $row->id)->update($changes + ['updated_at' => now()]);
            }
        });

        // Preserve immutable published terms, but issue a new version when only the product name changes.
        foreach (DB::table('legal_pages')->get() as $page) {
            $changes = [];
            $draft = json_decode($page->draft, true, 512, JSON_THROW_ON_ERROR);
            $nextDraft = $this->renameJson($draft);
            if ($draft !== $nextDraft) $changes['draft'] = json_encode($nextDraft, JSON_THROW_ON_ERROR);
            if ($page->published_version_id) {
                $old = DB::table('legal_page_versions')->where('id', $page->published_version_id)->where('document', $page->document)->first();
                if ($old) {
                    $content = json_decode($old->content, true, 512, JSON_THROW_ON_ERROR);
                    $next = $this->renameJson($content);
                    if ($content !== $next) {
                        $changes['published_version_id'] = DB::table('legal_page_versions')->insertGetId([
                            'document' => $page->document, 'content' => json_encode($next, JSON_THROW_ON_ERROR),
                            'published_by' => null, 'published_at' => now(),
                        ]);
                    }
                }
            }
            if ($changes) DB::table('legal_pages')->where('document', $page->document)->update($changes + ['revision' => $page->revision + 1, 'updated_at' => now()]);
        }

        // Keep historical prompt versions and request provenance; rebrand only the active instructions.
        foreach (DB::table('ai_features')->select('code', 'prompt_version')->get() as $feature) {
            $prompt = DB::table('ai_prompt_versions')->where('feature_code', $feature->code)->where('version', $feature->prompt_version)->whereNotNull('published_at')->first();
            if (! $prompt) continue;
            $template = $this->renameText($prompt->template);
            $reference = $prompt->evaluation_reference;
            if ($template === $prompt->template && $reference === $prompt->evaluation_reference) continue;
            $version = (int) DB::table('ai_prompt_versions')->where('feature_code', $feature->code)->max('version') + 1;
            DB::table('ai_prompt_versions')->insert([
                'feature_code' => $feature->code, 'version' => $version, 'template' => $template,
                'evaluation_reference' => $reference, 'output_schema' => $prompt->output_schema, 'schema_version' => $prompt->schema_version,
                'approved_by' => null, 'published_at' => now(), 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('ai_features')->where('code', $feature->code)->update(['prompt_version' => $version, 'updated_at' => now()]);
        }
    }

    public function down(): void
    {
        // Forward-only brand spelling update: reverting would overwrite subsequent edits and audit history.
        // Restore the pre-deployment database backup if a full rollback is required.
    }
};
