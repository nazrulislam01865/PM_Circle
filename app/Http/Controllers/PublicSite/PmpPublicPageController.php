<?php

namespace App\Http\Controllers\PublicSite;

use App\Http\Controllers\Controller;
use App\Support\Admin\PublicPageContent;
use App\Support\Exam\PmpPublicContent;
use App\Services\Exam\PmpExamSettings;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

final class PmpPublicPageController extends Controller
{
    public function catalog(Request $request): Response|RedirectResponse
    {
        if ($request->user()?->is_admin) return to_route('admin.dashboard');
        if ($request->user()) return to_route('exams.pmp.entry');

        return Inertia::render('exam/Browse', ['catalogContent' => PublicPageContent::load('simulator-catalog')]);
    }

    public function details(Request $request, PmpExamSettings $examSettings): Response|RedirectResponse
    {
        // The public marketing page is never the fallback for a signed-in member.
        if ($request->user()?->is_admin) return to_route('admin.dashboard');
        $memberSample = $request->routeIs('exams.pmp.sample');
        if ($request->user() && ! $memberSample) return to_route('exams.pmp.entry');
        $sampleAllowed = ! $request->user() || \App\Domain\Billing\Queries\MemberFeatureAccess::allowsExamSample(app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->code($request->user()));
        abort_if($memberSample && ! $sampleAllowed, 403, 'Sample practice is not included in your membership.');

        $settings = $examSettings->get();
        $sampleIds = $settings['sample_question_ids'];
        if (! $sampleAllowed) $sampleIds = [];
        $questions = empty($sampleIds) ? collect() : DB::table('pmp_exam_questions')
            ->whereIn('id', $sampleIds)->where('is_active', true)->get()->keyBy('id');
        // Preserve the administrator's order. Inactive/deleted entries are never exposed publicly.
        $samples = collect($sampleIds)->map(function ($id) use ($questions) {
            $question = $questions->get($id);
            if (! $question) {
                return null;
            }
            return [
                'id' => (int) $question->id, 'domain' => $question->domain,
                'difficulty' => $question->difficulty, 'prompt' => $question->prompt,
                'options' => json_decode($question->options, true, 512, JSON_THROW_ON_ERROR),
                'correct' => $question->correct_option, 'explanation' => $question->explanation,
                'otherOptions' => $question->other_options, 'takeaway' => $question->takeaway,
                'concepts' => $question->concepts, 'references' => $question->references,
                'code' => $question->code, 'approach' => $question->approach, 'industry' => $question->industry,
            ];
        })->filter()->values()->all();
        $sample = $samples[0] ?? null;
        $content = PmpPublicContent::load();
        // Keep these exact legacy marketing defaults factual without changing editor data.
        $content['hero']['description'] = str_replace('3,000+ scenario-based questions', 'scenario-based questions', $content['hero']['description']);
        foreach ($content['plans']['rows'] as &$row) {
            if (($row['label'] ?? null) === 'Scenario questions') {
                $row['values'] = array_map(static fn ($value) => $value === '3,000+' ? 'Question bank' : $value, $row['values']);
            }
        }
        unset($row);
        if (! $sampleAllowed) $content['sections']['sample'] = false;
        return Inertia::render($memberSample ? 'exam/MemberSample' : 'exam/Public', [
            'content' => $content,
            'sampleQuestion' => $sample,
            'sampleQuestions' => $samples,
            'sampleDurationSeconds' => $settings['sample_duration_seconds'],
            'readinessThresholds' => array_intersect_key($settings, array_flip(['needs_improvement_below', 'target_below', 'above_target_from'])),
        ]);
    }
}
