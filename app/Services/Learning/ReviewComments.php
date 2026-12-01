<?php

namespace App\Services\Learning;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** A bounded comment collection on a single rating, shared by course and lesson reviews. */
final class ReviewComments
{
    public const LIMIT = 5;

    public static function items(?string $json, ?string $legacy): array
    {
        if ($json !== null) {
            return json_decode($json, true, 512, JSON_THROW_ON_ERROR);
        }

        return filled($legacy) ? [['id' => 'legacy', 'body' => $legacy]] : [];
    }

    public static function rules(): array
    {
        return [
            'rating' => ['nullable', 'integer', 'between:1,5'],
            'body' => ['nullable', 'string', 'max:2000'],
            'operation' => ['nullable', 'in:add,edit,remove'],
            'comment_id' => ['nullable', 'string', 'max:36'],
        ];
    }

    public function write(string $table, array $scope, array $data, array $publication): void
    {
        DB::transaction(function () use ($table, $scope, $data, $publication): void {
            $query = DB::table($table)->where($scope);
            $operation = $data['operation'] ?? 'add';
            $body = trim($data['body'] ?? '');
            // A unique identity already exists on both tables. Insert-or-ignore also
            // serializes simultaneous first submissions without creating extra ratings.
            $created = 0;
            $initialPublication = $body === '' && array_key_exists('is_published', $publication) ? ['is_published' => true] : $publication;
            if ($operation === 'add' && isset($data['rating'])) {
                $created = DB::table($table)->insertOrIgnore([
                    ...$scope, ...$initialPublication, 'rating' => $data['rating'], 'body' => '',
                    'comments' => '[]', 'created_at' => now(), 'updated_at' => now(),
                ]);
            }
            $row = (clone $query)->lockForUpdate()->first();
            if (! $row) {
                throw ValidationException::withMessages(['rating' => 'Select a rating first.']);
            }
            $comments = self::items($row->comments, $row->body);
            if ($operation === 'add') {
                if ($body === '') {
                    if ($created || (isset($data['rating']) && (int) $data['rating'] === (int) $row->rating)) return;
                    throw ValidationException::withMessages(['body' => 'Write a comment before submitting.']);
                }
                // Repeated identical requests do not add duplicate comments.
                if (in_array($body, array_column($comments, 'body'), true)) return;
                if (count($comments) >= self::LIMIT) {
                    throw ValidationException::withMessages(['body' => 'You can add up to five comments.']);
                }
                $comments[] = ['id' => (string) Str::uuid(), 'body' => $body];
            } else {
                $index = array_search($data['comment_id'] ?? '', array_column($comments, 'id'), true);
                if ($index === false) abort(404);
                if ($operation === 'remove') {
                    array_splice($comments, $index, 1);
                } else {
                    if ($body === '') throw ValidationException::withMessages(['body' => 'Write a comment before saving.']);
                    $comments[$index]['body'] = $body;
                }
            }
            // Immediate publication is the default for new course reviews. Preserve
            // an explicit administrative hide on subsequent member edits.
            if (! $created && ($publication['is_published'] ?? null) === true) {
                unset($publication['is_published']);
            } elseif ($comments === [] && array_key_exists('is_published', $publication)) {
                $publication['is_published'] = true;
            }
            $query->update([
                ...$publication, 'comments' => json_encode($comments, JSON_THROW_ON_ERROR),
                // Keep the existing admin review management and legacy readers compatible.
                'body' => implode("\n\n", array_column($comments, 'body')), 'updated_at' => now(),
            ]);
        });
    }
}
