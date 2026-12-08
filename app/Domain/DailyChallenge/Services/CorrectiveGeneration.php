<?php

namespace App\Domain\DailyChallenge\Services;

use App\Domain\AI\Services\AiBudgetService;
use App\Domain\AI\Services\AiGateway;
use App\Domain\AI\Support\AiFailure;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

/** A correction is a separately admitted, metered queue request, not a replay of a provider call. */
final class CorrectiveGeneration
{
    public const DIRECTIONS = [
        'INVALID_AI_RESPONSE' => 'Return a complete JSON object with every required schema field and no extra fields.',
        'INCOMPLETE_AI_RESPONSE' => 'Return a complete response; avoid unnecessary prose and leave room for the entire JSON object.',
        'OUTPUT_TRUNCATED' => 'Fit the entire JSON response in the output allowance. Prioritize required content and concise wording.',
        'TEMPLATE_MISMATCH' => 'Recheck applicable mandatory requirements in every mapped template field, including explicit language requirements, hard lengths and required structure. Do not treat optional writing preferences as violations.',
        'TOPIC_MISMATCH' => 'Use the exact assigned focus and center the actual situation and decision on that topic.',
        'DIFFICULTY_MISMATCH' => 'Use the exact assigned difficulty and match the complexity of the scenario to it.',
        'TITLE_MISMATCH' => 'Honor the explicit exact title.',
        'INVALID_TITLE' => 'Return a nonempty title of at most 180 characters meeting the title instructions.',
        'INVALID_TAKEAWAY' => 'Return a separate nonempty takeaway of at most 1500 characters meeting the summary instructions.',
        'INVALID_SCENARIO' => 'Return a nonempty scenario of at most 6000 characters meeting the scenario instructions.',
        'INVALID_DECISION_QUESTION' => 'Return a nonempty decision question of at most 1500 characters, distinct from the scenario.',
        'INVALID_KEY_FACTS' => 'Return 2–8 nonempty factual statements, each at most 1000 characters.',
        'INVALID_TAGS' => 'Return 1–5 distinct tags from the approved list only; follow the saved tag instructions.',
        'KEYWORD_VIOLATION' => 'Remove all excluded keywords from every generated field; do not change the assigned focus.',
        'INVALID_ASSESSMENT_CRITERIA' => 'Return 2–5 criteria with unique lowercase snake_case keys, descriptions of at most 500 characters and positive integer points totaling exactly 10.',
        'INVALID_FIELD_LENGTH' => 'Limit focus to 80 characters, difficulty to 32 characters and each key fact to 1000 characters.',
        'SIMILARITY_VIOLATION' => 'Change the title pattern, situation, workplace problem and decision substantially; do not paraphrase a prior challenge. Keep the assigned topic and difficulty.',
        'REPEATED_CONTENT' => 'Create a substantively different decision, constraints and educational takeaway from recent content.',
    ];

    public static function instructions(array $issues): string
    {
        // Never feed arbitrary provider text back into the instruction hierarchy.
        $directions = array_intersect_key(self::DIRECTIONS, array_flip($issues));
        return "\nCorrective generation: the previous attempt failed these checks. Generate a fresh complete challenge using the SAME saved template and assigned brief. Correct all of the following:\n".implode("\n", $directions);
    }

    public static function applies(object $request, array $context): bool
    {
        return $request->feature_code === 'scenario_generate' && $request->subject_type === 'editorial_draft'
            && ! $request->user_id && (int) $request->schema_version >= GenerationTemplate::SCHEMA_VERSION
            && isset($context['context']['editorial_brief']['corrective_retry_limit']);
    }

    public static function canCorrect(AiFailure $failure): bool
    {
        return isset(self::DIRECTIONS[$failure->safeCode])
            && ! in_array($failure->details['stage'] ?? null, ['input', 'output'], true);
    }

    public static function limit(array $brief): int
    {
        return 1 + min(5, max(0, (int) ($brief['corrective_retry_limit'] ?? 0)));
    }

    public static function diagnostics(array $issues = [], ?string $stage = null, ?string $stop = null): string
    {
        $data = ['issues' => array_values(array_unique(array_intersect($issues, array_keys(self::DIRECTIONS))))];
        if (in_array($stage, ['input', 'generation', 'output', 'validation', 'publication'], true)) $data['stage'] = $stage;
        if (is_string($stop) && preg_match('/^[A-Z][A-Z0-9_]{1,79}$/D', $stop)) $data['stop'] = $stop;
        return json_encode($data, JSON_THROW_ON_ERROR);
    }

    /** Only previously completed, screened corrective candidates are eligible for private review. */
    public static function previousCandidate(object $draft, object $row): ?object
    {
        if ((int) $row->schema_version < GenerationTemplate::SCHEMA_VERSION) return null;
        return DB::table('ai_requests')->where('subject_type', 'editorial_draft')
            ->where('subject_id', $draft->id)->where('feature_code', 'scenario_generate')
            ->where('schema_version', '>=', GenerationTemplate::SCHEMA_VERSION)
            ->where('status', 'completed')->whereNotNull('error_code')->whereNotNull('result_encrypted')
            ->whereNotNull('generation_diagnostics')->whereRaw('CAST(generation_diagnostics AS TEXT) NOT LIKE ?', ['%KEYWORD_VIOLATION%'])->where('id', '<', $row->id)
            ->orderByDesc('id')->first(['id', 'result_encrypted']);
    }

    /** Finalize the paid attempt exactly once; only then reserve the next attempt, if eligible. */
    public function settle(object $request, array $context, array $issues, array $usage, string $cost, ?array $candidate, string $stage = 'validation'): void
    {
        $issues = array_values(array_unique(array_intersect($issues, array_keys(self::DIRECTIONS))));
        // Prefer a specific field violation to the generic template verdict.
        $specific = array_values(array_diff($issues, ['TEMPLATE_MISMATCH']));
        $code = $specific[0] ?? 'TEMPLATE_MISMATCH';
        DB::transaction(function () use ($request, $context, $issues, $code, $usage, $cost, $candidate, $stage): void {
            // Match the editorial service's draft-first lock order.
            $draft = DB::table('ai_editorial_drafts')->where('id', $request->subject_id)->lockForUpdate()->first();
            $row = DB::table('ai_requests')->where('id', $request->id)->lockForUpdate()->first();
            if ($row?->status !== 'running') return;
            app(AiBudgetService::class)->finish($row->id, $cost);
            $encrypted = $candidate === null ? null : Crypt::encryptString(json_encode($candidate, JSON_THROW_ON_ERROR));
            DB::table('ai_requests')->where('id', $row->id)->update([
                'status' => $candidate === null ? 'failed' : 'completed', 'error_code' => $code,
                'generation_diagnostics' => self::diagnostics($issues, $stage),
                'result_encrypted' => $encrypted, 'provider_request_id' => isset($usage['id']) ? mb_substr($usage['id'], 0, 120) : null,
                'input_tokens' => $usage['input_tokens'], 'cached_tokens' => $usage['cached_tokens'],
                'output_tokens' => $usage['output_tokens'], 'cost_usd' => $cost,
                'completed_at' => now(), 'lease_until' => null, 'updated_at' => now(),
            ]);
            if (! $draft || $draft->status !== 'queued' || (int) $draft->request_id !== (int) $row->id) return;
            $input = $context['context'];
            $limit = self::limit($input['editorial_brief']);
            $stop = 'GENERATION_RETRY_EXHAUSTED';
            if ((int) $draft->generation_attempts < $limit) {
                // A nested transaction rolls back a rejected new hold without undoing the paid attempt.
                try {
                    DB::transaction(function () use ($draft, $row, $input, $issues): void {
                        $input['corrective_generation'] = ['previous_request_id' => $row->id,
                            'attempt' => (int) $draft->generation_attempts + 1, 'issues' => $issues,
                            'retry_at' => now()->addSeconds(30)->toIso8601String(),
                            'max_output_tokens' => (int) $row->max_output_tokens];
                        app(AiGateway::class)->submitEditorial('scenario_generate', $draft->id, $input);
                        DB::table('ai_editorial_drafts')->where('id', $draft->id)->increment('generation_attempts');
                    });
                    return;
                } catch (AiFailure $failure) {
                    $stop = $failure->safeCode;
                }
            }
            // Do not discard a safe, structurally valid earlier attempt when the final correction fails.
            // Keep it private and point publication checks at its actual completed request.
            $review = $encrypted === null ? self::previousCandidate($draft, $row) : null;
            DB::table('ai_editorial_drafts')->where('id', $draft->id)->update([
                'status' => $encrypted !== null || $review ? 'pending_review' : 'failed',
                'payload_encrypted' => $encrypted ?? $review?->result_encrypted,
                'request_id' => $review?->id ?? $row->id, 'updated_at' => now(),
            ]);
            // Retain both the specific violation and terminal reason in the run history (80-char column).
            DB::table('ai_requests')->where('id', $row->id)->update([
                'error_code' => mb_substr($code.':'.$stop, 0, 80),
                'generation_diagnostics' => self::diagnostics($issues, $stage, $stop),
            ]);
            DB::afterCommit(fn () => GenerationFailureNotifier::send((int) $draft->id, (int) $row->id));
        }, 3);
    }
}
