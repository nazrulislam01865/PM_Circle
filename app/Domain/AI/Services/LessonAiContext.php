<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CourseAccess;
use App\Services\Learning\CourseLessonProgress;

/** Resolve only published, entitled lesson content; never include private notes or quiz answer keys. */
final class LessonAiContext
{
    public function __construct(
        private readonly CourseAccess $access,
        private readonly CourseLessonProgress $progress,
        private readonly CurrentMemberPlan $plans,
    ) {}

    public static function isLesson(?string $type): bool
    {
        return str_starts_with($type ?? '', 'lesson:') || str_starts_with($type ?? '', 'lprac:');
    }

    public function authorized(User $user, array $subject): array
    {
        $key = (string) ($subject['lesson_key'] ?? '');
        if (! preg_match('/^[a-f0-9]{64}$/D', $key)) {
            throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
        }
        $course = LearningCourse::query()->where('slug', $subject['course_slug'] ?? '')->where('is_published', true)->first();
        if (! $course || ! $this->access->canReadMember($user, $course, $this->plans)) {
            throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
        }
        $lesson = collect(AiReferenceCache::lessons($course, $this->progress))->firstWhere('key', $key);
        if (! $lesson) {
            throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
        }
        // Lossless base64url encoding fits the existing 50-character subject_type column.
        if (($subject['focus'] ?? null) === 'practice_review' && (empty($lesson['practice_scenario']['question']) || empty($lesson['practice_scenario']['answer']))) {
            throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
        }
        $scope = (($subject['focus'] ?? null) === 'practice_review' ? 'lprac:' : 'lesson:').rtrim(strtr(base64_encode(hex2bin($key)), '+/', '-_'), '=');
        return [$course, $lesson, $scope];
    }

    /** Settings are pinned at admission so queued work cannot expand its reserved budget. */
    public static function limits(object $feature): array
    {
        return ['bytes' => max(6000, min(18000, (int) ($feature->lesson_context_bytes ?? 12000))),
            'history' => max(0, min(12, (int) ($feature->lesson_history_messages ?? 6))),
            'history_bytes' => max(600, min(1200, (int) ($feature->lesson_history_message_bytes ?? 1200)))];
    }

    public function resolve(User $user, array $subject, string $message, array $limits = []): array
    {
        [$course, $lesson, $scope] = $this->authorized($user, $subject);
        $limits = self::limits((object) ['lesson_context_bytes' => $limits['bytes'] ?? null, 'lesson_history_messages' => $limits['history'] ?? null,
            // Requests admitted before this change reserved for 600 bytes per message.
            'lesson_history_message_bytes' => $limits['history_bytes'] ?? 600]);
        $context = self::build((string) $course->title, $lesson, $subject, $message, $limits['bytes']);
        if (($subject['focus'] ?? null) === 'practice_review') $limits['history'] = 0;
        // Reserve against the maximum serialized lesson and history, including Unicode/JSON escaping.
        $context['estimated_input_chars'] = $limits['bytes'] * 2 + $limits['history'] * $limits['history_bytes'] * 2 + strlen(json_encode($message, JSON_THROW_ON_ERROR)) + 4000;
        return ['subject_type' => $scope, 'subject_id' => (int) $course->id, 'context' => $context,
            'lesson_limits' => $limits, 'message' => $message];
    }

    /** Pure, bounded selector: no database, provider, embeddings, or user-supplied lesson text. */
    public static function build(string $courseTitle, array $lesson, array $subject, string $message, int $budget): array
    {
        $budget = max(6000, min(18000, $budget));
        $clip = static fn ($text, int $size): string => trim(mb_strcut((string) $text, 0, $size, 'UTF-8'));
        $size = static fn (array $value): int => strlen(json_encode($value, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
        $context = [
            'course_title' => $clip($courseTitle, 240), 'module_title' => $clip($lesson['section_title'] ?? '', 240),
            'lesson_title' => $clip($lesson['title'] ?? '', 240),
            'learning_outcome' => $clip($lesson['learning_outcome'] ?? '', 600),
            'key_takeaways' => isset($lesson['takeaway_rows'])
                ? array_map(fn ($row) => ['type'=>$row['type'], 'topic'=>$clip($row['topic'] ?? '', 120), 'remember'=>$clip($row['remember'], 230)], array_slice($lesson['takeaway_rows'], 0, 4))
                : array_map(fn ($text) => $clip($text, 350), array_intersect_key($lesson, array_flip(['takeaway', 'when_to_apply', 'example', 'application']))),
            'requested_language' => $subject['language'] ?? null,
            'reading_sections' => [], 'reading_headings' => [], 'cue_cards' => [],
        ];
        if (($subject['focus'] ?? null) === 'practice_review') {
            $scenario = $lesson['practice_scenario'] ?? [];
            if (empty($scenario['question']) || empty($scenario['answer'])) throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
            // Do not grade against a truncated reference answer. No unrelated reading or history.
            $context['focus'] = 'practice_review';
            $context['practice_scenario'] = ['question' => $scenario['question'], 'sample_answer' => $scenario['answer']];
            if ($size($context) > $budget) throw new AiFailure('PRACTICE_REFERENCE_TOO_LONG', 422);
            return $context;
        }
        $reading = array_values($lesson['reading_sections'] ?? []);
        $active = (int) ($subject['reading_section'] ?? 0);
        if ($active && ! isset($reading[$active - 1])) throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
        $focus = $subject['focus'] ?? null;
        if ($active) $context['active_reading_section'] = $active;
        if ($focus) $context['focus'] = $focus;
        if ($focus === 'practice' && empty($lesson['practice_scenario']['question'])) throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
        if (isset($subject['selection_start'], $subject['selection_length'])) {
            $start = (int) $subject['selection_start']; $length = (int) $subject['selection_length'];
            $body = (string) ($lesson['body'] ?? '');
            if ($start < 0 || $length < 1 || $length > 2000 || $start + $length > mb_strlen($body)) throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
            $context['selected_passage'] = $clip(mb_substr($body, max(0, $start - 80), $length + 160), 1600);
        }
        // Locale-aware literal terms; no extra model call. Ignore common English filler words.
        $terms = preg_split('/[^\p{L}\p{M}\p{N}]+/u', mb_strtolower($message), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $terms = array_values(array_unique(array_filter($terms, fn ($term) => mb_strlen($term) >= 3 && ! in_array($term, ['the','and','this','that','what','how','why','can','you','explain','lesson','about','give','with','please','does','for','are','from','into'], true))));
        $terms = array_slice($terms, 0, 32);
        $score = static function (string $title, string $body) use ($terms): int {
            $title = mb_strtolower($title); $body = mb_strtolower($body); $total = 0;
            foreach ($terms as $term) $total += (str_contains($title, $term) ? 5 : 0) + (str_contains($body, $term) ? 2 : 0);
            return $total;
        };
        $overview = ! $terms || in_array($focus, ['overview', 'revision'], true) || preg_match('/explain in simple|summari[sz]e|revise|overview/i', $message);
        $practice = $focus === 'practice' || preg_match('/practice|scenario|sample answer/i', $message);
        $example = $focus === 'example' || preg_match('/example/i', $message);
        $candidates = [];
        foreach ($reading as $i => $part) {
            $heading = $clip($part['heading'] ?? '', 240); $body = (string) ($part['body'] ?? '');
            if ($body === '') continue;
            $rank = $score($heading, $body) + ($active === $i + 1 ? 1000 : 0) + ($example && preg_match('/worked example/i', $heading) ? 100 : 0);
            $candidates[] = ['kind' => 'reading', 'rank' => $rank, 'order' => $i + 1, 'heading' => $heading, 'body' => $body];
        }
        if (! $reading && ! empty($lesson['body'])) $candidates[] = ['kind' => 'legacy', 'rank' => 1, 'order' => 0, 'body' => $lesson['body']];
        foreach ($lesson['cue_cards'] ?? [] as $i => $card) {
            $q = $clip($card['question'] ?? '', 500); $a = $clip($card['answer'] ?? '', 700);
            if ($q && $a) $candidates[] = ['kind'=>'cue', 'rank'=>$score($q, $a) + ($focus === 'revision' ? 100 : 0), 'order'=>$i, 'question'=>$q, 'answer'=>$a];
        }
        $scenario = $lesson['practice_scenario'] ?? [];
        if (! empty($scenario['question'])) $candidates[] = ['kind'=>'practice', 'rank'=>$score($scenario['question'], $scenario['answer'] ?? '') + ($practice ? 1000 : 0), 'order'=>0, 'question'=>$clip($scenario['question'], 1800), 'answer'=>$clip($scenario['answer'] ?? '', 1800)];
        if (! empty($lesson['transcript'])) $candidates[] = ['kind'=>'transcript', 'rank'=>$score('', $lesson['transcript']), 'order'=>0, 'body'=>$lesson['transcript']];
        if (! empty($lesson['references'])) $candidates[] = ['kind'=>'references', 'rank'=>1, 'order'=>0, 'body'=>$clip($lesson['references'], 1200)];
        $append = static function (array $base, array $part): array {
            switch ($part['kind']) {
                case 'reading':
                    $base['reading_sections'][] = ['section_order'=>$part['order'], 'heading'=>$part['heading'], 'body'=>$part['body']];
                    $base['reading_headings'][] = $part['heading']; break;
                case 'legacy': $base['reading'] = $part['body']; break;
                case 'cue': $base['cue_cards'][] = ['question'=>$part['question'], 'answer'=>$part['answer']]; break;
                case 'practice': $base['practice_scenario'] = ['question'=>$part['question']]; break;
                default: $base[$part['kind']] = $part['body'];
            }
            return $base;
        };
        // No literal match (including cross-language queries): distribute the reading budget rather than selecting only the first passage.
        if (! $active && ! $practice && ! $example && ! array_filter($candidates, fn ($part) => $part['rank'] > 1)) $overview = true;
        $full = [...$context, 'context_mode'=>'full'];
        foreach ($candidates as $part) {
            $full = $append($full, $part);
            if ($size($full) > $budget) break;
        }
        if ($size($full) <= $budget) return $full;
        // Large lessons: preserve all high priority context, then fit other sections. Overview gives reading sections a balanced share.
        usort($candidates, fn ($a,$b) => ($b['rank'] <=> $a['rank']) ?: (($a['kind'] === 'reading' ? 0 : 1) <=> ($b['kind'] === 'reading' ? 0 : 1)) ?: ($a['order'] <=> $b['order']));
        $context['context_mode'] = 'selected';
        $readingCount = max(1, count($reading));
        foreach ($candidates as $part) {
            if (isset($part['body'])) {
                $cap = $overview && $part['kind'] === 'reading' ? max(400, intdiv($budget - $size($context), max(1, $readingCount--))) : 4500;
                // If a long section matches only deep in the text, use a window around the match.
                if (! $overview && strlen($part['body']) > $cap && $part['kind'] !== 'references') {
                    foreach ($terms as $term) {
                        $position = mb_stripos($part['body'], $term);
                        if ($position !== false && $position > 100) {
                            $part['body'] = mb_substr($part['body'], max(0, $position - 120));
                            break;
                        }
                    }
                }
                $part['body'] = $clip($part['body'], $cap);
            }
            $next = $append($context, $part);
            if ($size($next) <= $budget) { $context = $next; continue; }
            if ($part['kind'] === 'practice' || $part['kind'] === 'cue') {
                $room = $budget - $size($context) - 150;
                if ($room >= 600) {
                    $part['question'] = $clip($part['question'], intdiv($room, 2));
                    $part['answer'] = $clip($part['answer'], intdiv($room, 2));
                    $next = $append($context, $part);
                    if ($size($next) <= $budget) $context = $next;
                }
            }
            if (isset($part['body'])) {
                $room = $budget - $size($context) - 500;
                if ($room >= 240) {
                    $part['body'] = $clip($part['body'], $room);
                    $next = $append($context, $part);
                    if ($size($next) <= $budget) $context = $next;
                }
            }
        }
        usort($context['reading_sections'], fn ($a,$b) => $a['section_order'] <=> $b['section_order']);
        $context['reading_headings'] = array_column($context['reading_sections'], 'heading');
        return $context;
    }

    public static function validateReferences(array $result, array $context): array
    {
        $sections = array_column($context['reading_sections'] ?? [], 'heading', 'section_order');
        $result['references'] = array_slice(array_values(array_unique(array_filter($result['references'] ?? [], fn ($order) => is_int($order) && isset($sections[$order])))), 0, 3);
        $result['nextStep'] = in_array($result['nextStep'] ?? '', $sections, true) ? $result['nextStep'] : 'None';
        $result['suggested_followups'] = array_slice(array_values(array_unique(array_filter($result['suggested_followups'] ?? [], fn ($text) => is_string($text) && trim($text) !== '' && mb_strlen($text) <= 180))), 0, 3);
        return $result;
    }
}
