<?php

namespace App\Domain\Identity\Services;

use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Throwable;

/** Private, encrypted copies of what a member saved in the Resume Builder. */
final class ResumeHistory
{
    public const KEEP = 20;
    private const FIELDS = ['name' => 'Full name', 'role' => 'Current role', 'location' => 'Location', 'summary' => 'Summary'];
    private const CONTACT = ['headline' => 'Professional headline', 'phone' => 'Phone', 'portfolio' => 'Portfolio', 'github' => 'GitHub', 'linkedin' => 'LinkedIn'];
    private const SECTIONS = [
        'education' => 'Education', 'experience' => 'Work experience', 'research' => 'Research work', 'projects' => 'Projects',
        'skills' => 'Skills', 'achievements' => 'Awards & achievements', 'interests' => 'Interests', 'languages' => 'Languages',
        'certifications' => 'Certifications', 'publications' => 'Publications', 'competitions' => 'Competitions',
        'leadership' => 'Leadership & activities', 'references' => 'References', 'additional' => 'Additional information',
    ];

    public function record(int $userId, string $kind, array $data): void
    {
        if (! is_array($data['document'] ?? null)) {
            return;
        }
        $content = [
            'fields' => array_map(fn ($value) => (string) $value, array_intersect_key($data, self::FIELDS)),
            'document' => $data['document'],
            'template_id' => $data['template_id'] ?? null,
        ];
        DB::transaction(function () use ($userId, $kind, $content): void {
            DB::table('users')->where('id', $userId)->lockForUpdate()->first(['id']);
            $latest = DB::table('resume_versions')->where('user_id', $userId)->orderByDesc('id')->first();
            // Saving without a change adds nothing to compare, unless the draft became the profile.
            if ($latest && $latest->kind === $kind && $this->changes($this->open($latest), $content) === []) {
                return;
            }
            DB::table('resume_versions')->insert(['user_id' => $userId, 'kind' => $kind,
                'payload' => Crypt::encryptString(json_encode($content, JSON_THROW_ON_ERROR)), 'created_at' => now()]);
            $expired = DB::table('resume_versions')->where('user_id', $userId)->orderByDesc('id')->skip(self::KEEP)->take(100)->pluck('id');
            if ($expired->isNotEmpty()) {
                DB::table('resume_versions')->whereIn('id', $expired)->delete();
            }
        });
    }

    /** Newest first. Each item holds what the version contains and what changed since the save before it. */
    public function list(int $userId): array
    {
        $rows = DB::table('resume_versions')->where('user_id', $userId)->orderByDesc('id')->limit(self::KEEP)->get()->values();
        $contents = $rows->map(fn ($row) => $this->open($row));

        return $rows->map(fn ($row, $index) => [
            'id' => (int) $row->id,
            'kind' => $row->kind,
            'saved_at' => \Illuminate\Support\Carbon::parse($row->created_at)->toIso8601String(),
            'first' => ! isset($contents[$index + 1]),
            'readable' => $contents[$index] !== null,
            'changes' => isset($contents[$index + 1]) && $contents[$index] !== null
                ? $this->changes($contents[$index + 1], $contents[$index]) : [],
            'content' => collect($this->readable($contents[$index] ?? []))->filter(fn ($text) => $text !== '')
                ->map(fn ($text, $label) => ['label' => $label, 'text' => $text])->values()->all(),
        ])->all();
    }

    public function find(int $userId, int $id): ?array
    {
        $row = DB::table('resume_versions')->where('user_id', $userId)->where('id', $id)->first();

        return $row ? $this->open($row) : null;
    }

    public function clear(int $userId): void
    {
        DB::table('resume_versions')->where('user_id', $userId)->delete();
    }

    private function open(object $row): ?array
    {
        try {
            return json_decode(Crypt::decryptString($row->payload), true, flags: JSON_THROW_ON_ERROR);
        } catch (Throwable) {
            return null;
        }
    }

    /** @return list<array{label: string, before: string, after: string}> */
    private function changes(?array $before, array $after): array
    {
        $old = $this->readable($before ?? []);
        $changes = [];
        foreach ($this->readable($after) as $label => $text) {
            if (($old[$label] ?? '') !== $text) {
                $changes[] = ['label' => $label, 'before' => $old[$label] ?? '', 'after' => $text];
            }
        }

        return $changes;
    }

    /** @return array<string, string> */
    private function readable(array $content): array
    {
        $result = [];
        foreach (self::FIELDS as $key => $label) {
            $result[$label] = trim((string) ($content['fields'][$key] ?? ''));
        }
        foreach (self::CONTACT as $key => $label) {
            $result[$label] = trim((string) ($content['document'][$key] ?? ''));
        }
        foreach (self::SECTIONS as $key => $label) {
            $entries = array_map(fn ($row) => implode("\n", array_filter(array_map(
                fn ($field) => trim((string) ($row[$field] ?? '')), ResumeDocument::SECTIONS[$key]))), $content['document'][$key] ?? []);
            $result[$label] = implode("\n\n", array_filter($entries));
        }
        $template = $content['template_id'] ?? null;
        $result['Template'] = $template ? (string) (ResumeBuilderTemplates::get($template)['name'] ?? $template) : '';

        return $result;
    }
}
