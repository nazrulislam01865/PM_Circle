<?php

namespace App\Http\Controllers\Admin\DailyChallenge;

use App\Domain\AI\Services\GenerationUsage;
use App\Domain\AI\Services\ImageRules;
use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiEditorialService;
use App\Domain\AI\Services\AiFeatureRouting;
use App\Domain\AI\Services\AiGateway;
use App\Domain\AI\Services\FeatureConnectionStatus;
use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\AiFailureMessage;
use App\Domain\DailyChallenge\Services\DailyChallengeGenerationBrief;
use App\Domain\DailyChallenge\Services\DailyChallengeCoverWorkflow;
use App\Domain\DailyChallenge\Services\DailyChallengeSettings;
use App\Domain\DailyChallenge\Services\WorkspaceRules;
use App\Domain\DailyChallenge\Services\KeywordCooldown;
use App\Http\Controllers\Controller;
use App\Support\Admin\DailyChallengeMasterData;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

final class WorkspaceController extends Controller
{
    private function drafts()
    {
        return DB::table('ai_editorial_drafts')->where('feature', 'scenario_generate');
    }

    private function content(object $row): ?array
    {
        if (! $row->payload_encrypted) return null;
        try {
            return json_decode(Crypt::decryptString($row->payload_encrypted), true, 512, JSON_THROW_ON_ERROR);
        } catch (\Throwable) {
            return null;
        }
    }

    public function index(Request $request, AiAdminAccess $access, DailyChallengeSettings $policy)
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $section = $request->query('section', 'challenges');
        if (in_array($section, ['analytics', 'moderation'], true)) {
            return redirect()->route('admin.ai.daily-challenge.workspace', ['section' => 'challenges']);
        }
        abort_unless(in_array($section, ['challenges', 'setup'], true), 404);
        $tab = $request->query('tab', 'schedule');
        abort_unless(in_array($tab, ['schedule', 'content', 'ai', 'history'], true), 404);
        $settings = $policy->get();
        $props = ['section' => $section, 'tab' => $tab, 'today' => now('Asia/Dhaka')->toDateString(),
            'settings' => ['enabled' => (bool) $settings->enabled, 'auto_publish' => (bool) $settings->auto_publish,
                'auto_review' => (bool) $settings->auto_review, 'publish_time' => $settings->publish_time,
                'generate_time' => $settings->generate_time ?? Carbon::createFromFormat('H:i', $settings->publish_time)->subHour()->format('H:i'),
                'frequency' => $settings->frequency ?? 'daily', 'weekly_day' => (string) WorkspaceRules::get($settings)['weekly_day'], 'expiry_hours' => (int) $settings->expiry_hours,
                'max_reviews_per_user_daily' => (int) $settings->max_reviews_per_user_daily],
            'notice' => session('daily_generation_notice') ?? session('status'), 'rules' => WorkspaceRules::get($settings),
            'serverNow' => now()->toIso8601String(), 'coverModel' => app(\App\Domain\AI\Services\EditorialImageConnection::class)->model(), 'retryableErrors' => AiEditorialService::SCENARIO_RETRYABLE_ERRORS];
        if ($section === 'setup' && $tab === 'schedule') {
            $master = DailyChallengeMasterData::options();
            $props['frequencyOptions'] = $master['daily_challenge_frequency'];
            $props['weekdayOptions'] = $master['daily_challenge_weekday'];
        }
        if ($section === 'setup' && $tab === 'content') $props['coverSize'] = app(\App\Domain\AI\Services\EditorialImageConnection::class)->configuration()['size'] ?? null;
        if ($section === 'setup' && in_array($tab, ['ai', 'content'], true)) $props['coverConnection'] = app(\App\Domain\AI\Services\EditorialImageConnection::class)->status();
        if ($section === 'challenges') {
            $localNow = now('Asia/Dhaka');
            $next = null;
            if ($settings->enabled) {
                for ($day = 0; $day < 400; $day++) {
                    $candidate = Carbon::parse($localNow->copy()->addDays($day)->toDateString().' '.$props['settings']['generate_time'], 'Asia/Dhaka');
                    if (WorkspaceRules::eligibleDay($settings, $candidate->toDateString()) && $candidate->isFuture()) { $next = $candidate; break; }
                }
            }
            $props['nextGenerationAt'] = $next?->toIso8601String();
            $status = $request->query('status', 'all');
            abort_unless(in_array($status, ['all','draft','pending_approval','approved','scheduled','published','closed','failed','queued','backup','test'], true), 404);
            $list = $request->query('list', in_array($status, ['published','closed'], true) ? 'published' : ($status === 'failed' ? 'failed' : 'drafts'));
            abort_unless(in_array($list, ['drafts','published','failed'], true), 404);
            if ($list === 'published' && ! in_array($status, ['all','published','closed'], true)) $status = 'all';
            if ($list === 'drafts' && in_array($status, ['published','closed','failed'], true)) $status = 'all';
            if ($list === 'failed') $status = 'failed';
            $props['challengeList'] = $list;
            $reviewDraft = $request->query('draft');
            abort_unless($reviewDraft === null || (is_string($reviewDraft) && ctype_digit($reviewDraft) && (int) $reviewDraft > 0 && $list !== 'published'), 404);
            $reviewId = $reviewDraft === null ? null : (int) $reviewDraft;
            if ($reviewId !== null) {
                $props['reviewDraftId'] = $reviewId;
                $props['reviewReturnPage'] = max(1, $request->integer('draft_page', 1));
            }
            // Query only the active tab; each list has independent pagination.
            $drafts = $this->drafts()->leftJoin('ai_requests as r','r.id','=','ai_editorial_drafts.request_id')->whereNotIn('ai_editorial_drafts.status', ['published', 'deleted']);
            // The test filter is a run history: retain failures so an accepted test never disappears.
            if ($reviewId === null && $list === 'drafts' && $status !== 'test') $drafts->where('ai_editorial_drafts.status', '!=', 'failed');
            $published = DB::table('scenarios')->whereNotNull('daily_slot')->whereIn('status', ['published', 'closed']);
            if ($reviewId !== null) $drafts->where('ai_editorial_drafts.id', $reviewId);
            elseif ($status === 'pending_approval') $drafts->whereNotNull('ai_editorial_drafts.payload_encrypted')->whereIn('ai_editorial_drafts.status', $settings->auto_publish ? ['pending_review'] : ['pending_review','scheduled']);
            elseif ($status === 'draft') $drafts->whereIn('ai_editorial_drafts.status', ['pending_review','scheduled']);
            elseif ($status === 'scheduled') $drafts->where(fn ($q) => $q->where('ai_editorial_drafts.status', 'scheduled')->orWhere(fn ($q) => $q->where('ai_editorial_drafts.status', 'approved')->whereNotNull('publication_at')));
            elseif ($status === 'backup') $drafts->where('slot_key', 'like', 'daily-backup:%');
            elseif ($status === 'test') $drafts->where('slot_key', 'like', 'daily-test:%');
            elseif ($status !== 'all') $drafts->where('ai_editorial_drafts.status', $status);
            $props['drafts'] = $list === 'published' ? null : $drafts->orderByDesc('ai_editorial_drafts.id')->paginate(10, ['ai_editorial_drafts.id','slot_key','ai_editorial_drafts.created_by_ai','ai_editorial_drafts.status','ai_editorial_drafts.payload_encrypted','publication_at','reviewed_by','archive_recovery','ai_editorial_drafts.created_at','generation_attempts','request_id','cover_status','cover_image_path','cover_error_code','r.error_code','r.generation_diagnostics','r.status as request_status','r.payload_encrypted as request_payload','r.created_at as request_created_at','r.updated_at as request_updated_at','r.completed_at as request_completed_at','r.lease_until','ai_editorial_drafts.updated_at as draft_updated_at'], 'draft_page', $reviewId !== null ? 1 : null)->withQueryString()->through(function ($row) use ($settings, $reviewId) {
                $content = $this->content($row);
                $brief = [];
                $context = [];
                try {
                    if ($row->request_payload) $context = json_decode(Crypt::decryptString($row->request_payload), true, 512, JSON_THROW_ON_ERROR)['context']['context'] ?? [];
                    $brief = $context['editorial_brief'] ?? [];
                } catch (\Throwable) { /* Display only safe metadata. */ }
                $canRetry = $row->status === 'failed' && $row->request_status === 'failed'
                    && AiEditorialService::manualRetryable($row->error_code)
                    && $row->generation_attempts < 6
                    && (str_starts_with($row->slot_key, 'daily-test:') || str_starts_with($row->slot_key, 'daily-scenario:') || str_starts_with($row->slot_key, 'daily-backup:'));
                $retryAt = $canRetry ? AiEditorialService::retryAt((object) ['completed_at'=>$row->request_completed_at,'updated_at'=>$row->request_updated_at], (int) $row->generation_attempts)->toIso8601String() : null;
                $iso = static fn ($value) => $value ? Carbon::parse($value, 'UTC')->toIso8601String() : null;
                // Read-only publication readiness. The scheduler remains the authority for release.
                $publication = $row->publication_at ? Carbon::parse($row->publication_at, 'UTC') : null;
                $publicationBlock = null;
                $publicationExpiresAt = null;
                if ($publication && preg_match('/^daily-scenario:(\d{4}-\d{2}-\d{2})$/D', $row->slot_key, $slotDate)) {
                    $day = $slotDate[1];
                    if (! $row->archive_recovery) {
                        // Normal scheduled publication is only eligible on its local slot date.
                        $windowEnd = $publication->copy()->addHours((int) $settings->expiry_hours);
                        $dayEnd = Carbon::parse($day, 'Asia/Dhaka')->addDay()->startOfDay();
                        $publicationExpiresAt = $windowEnd->lessThan($dayEnd) ? $windowEnd : $dayEnd;
                    }
                    $publicationBlock = match (true) {
                        ! $settings->enabled || ! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled') => 'Publishing automation is disabled.',
                        ! WorkspaceRules::eligibleDay($settings, $day) => 'This date is outside the current publishing schedule.',
                        ! $content || ($row->request_id && $row->request_status !== 'completed') => 'Generation must finish first.',
                        $row->status === 'pending_review' || (! $settings->auto_publish && ($row->status !== 'approved' || ! $row->reviewed_by)) => 'Administrator approval required.',
                        WorkspaceRules::get($settings)['cover_enabled'] && ($row->cover_status !== 'ready' || ! $row->cover_image_path) => 'Waiting for the cover image.',
                        ! in_array($row->status, ['scheduled','approved'], true) => 'Draft is not ready for release.',
                        default => null,
                    };
                }
                return ['id'=>$row->id,'created_by_ai'=>(bool) $row->created_by_ai,'title'=>$content['title'] ?? ($brief['manual_seed']['title'] ?? null) ?? ($row->created_by_ai ? 'Generation request' : 'Manual draft'),'topic'=>$content['focus'] ?? $brief['primary_topic'] ?? ($content['topics'][0] ?? '—'),
                    'difficulty'=>$content['difficulty'] ?? $brief['difficulty'] ?? '—','status'=>$row->status,'slot_key'=>$row->slot_key,'publication_at'=>$iso($row->publication_at),'publication_block'=>$publicationBlock,
                    'publication_expires_at'=>$publicationExpiresAt?->toIso8601String(),
                    'created_at'=>$iso($row->created_at),'draft_updated_at'=>$iso($row->draft_updated_at),
                    'request_created_at'=>$iso($row->request_created_at),'request_updated_at'=>$iso($row->request_updated_at),
                    'generated_at'=>$content && $row->request_status === 'completed' ? $iso($row->request_completed_at) : null,
                    'completed_at'=>$iso($row->request_completed_at),'lease_until'=>$iso($row->lease_until),
                    'retry_at'=>$retryAt,'can_retry'=>$canRetry,'correction_at'=>$context['corrective_generation']['retry_at'] ?? null,'keywords'=>$brief['keywords'] ?? [],
                    'timeout_seconds'=>(int) ($brief['timeout_seconds'] ?? WorkspaceRules::get($settings)['timeout']),
                    'has_payload'=>(bool) $content,'generation_attempts'=>$row->generation_attempts,'error_code'=>$row->error_code,'generation_diagnostics'=>$row->generation_diagnostics,'request_status'=>$row->request_status,'cover_status'=>$row->cover_status,'cover_ready'=>$row->cover_status === 'ready' && (bool) $row->cover_image_path,'cover_error_code'=>$row->cover_error_code] + ($reviewId !== null ? ['review_content' => $content] : []);
            });
            if ($reviewId !== null) abort_unless($props['drafts']->getCollection()->isNotEmpty(), 404);
            if ($props['drafts']) {
                // One bounded query for the current page, including attempts no longer referenced by request_id.
                $attempts = DB::table('ai_requests')->where('feature_code','scenario_generate')->where('subject_type','editorial_draft')
                    ->whereIn('subject_id', $props['drafts']->getCollection()->pluck('id'))->orderBy('id')
                    ->get(['id','subject_id','status','model','error_code','generation_diagnostics','created_at','completed_at'])->groupBy('subject_id');
                $usage = GenerationUsage::forSubjects(['editorial_draft', 'daily_challenge_image'], $props['drafts']->getCollection()->pluck('id'));
                $props['drafts']->through(function ($draft) use ($attempts, $usage) {
                    $draft['usage'] = $usage[$draft['id']] ?? null;
                    $draft['attempt_history'] = $attempts->get($draft['id'], collect())->values()->all();
                    return $draft;
                });
            }
            $props['published'] = $list === 'published' ? function () use ($published, $status) {
                $page = $published->when($status !== 'all', fn ($q) => $q->where('status',$status))->orderByDesc('daily_slot')->orderByDesc('id')->paginate(10, ['id','title','focus','difficulty','status','daily_slot','expires_at','slug','published_at','ai_generated','cover_image_path'], 'published_page')->withQueryString();
                // Resolve only missing covers on this page; verify the exact original slug, not just its numeric suffix.
                $ids = $page->getCollection()->filter(fn ($row) => ! $row->cover_image_path)->map(function ($row) {
                    return preg_match('/-(\d+)$/D', $row->slug, $match) ? (int) $match[1] : null;
                })->filter()->unique();
                $drafts = $ids->isEmpty() ? collect() : $this->drafts()->where('status', 'published')->whereIn('id', $ids)->get(['id','feature','status','payload_encrypted','cover_status','cover_error_code'])->keyBy('id');
                $usage = GenerationUsage::forSubjects(['editorial_draft', 'daily_challenge_image'], $drafts->keys());
                return $page->through(function ($row) use ($drafts, $usage) {
                    $row->cover_ready = (bool) $row->cover_image_path;
                    $draft = preg_match('/-(\d+)$/D', $row->slug, $match) ? $drafts->get((int) $match[1]) : null;
                    $verified = $draft && DailyChallengeCoverWorkflow::targetMatches($draft, $row);
                    $row->cover_draft_id = $verified ? $draft->id : null;
                    $row->usage = $verified ? ($usage[$draft->id] ?? null) : null;
                    $row->cover_status = $row->cover_ready ? 'ready' : ($verified ? $draft->cover_status : null);
                    $row->cover_error_code = $verified ? $draft->cover_error_code : null;
                    unset($row->cover_image_path);
                    return $row;
                });
            } : null;
            $props['status'] = $status;
        }
        if ($section === 'setup' && $tab === 'content') {
            $props['rules']['topics'] = implode("\n", WorkspaceRules::topics($settings, $props['rules']));
        }
        if ($section === 'setup' && $tab === 'ai') {
            $feature = DB::table('ai_features')->where('code','scenario_generate')->first();
            $props['connection'] = app(FeatureConnectionStatus::class)->status('daily-challenge', $feature?->model, (bool) $feature?->enabled);
            // Resolve safe display metadata from the same primary assignment used by the AI worker.
            // Never send an environment value, encrypted secret or API key to the browser.
            $account = app(AiFeatureRouting::class)->primaryAccounting('scenario_generate', 'daily_challenge_api_key');
            $ref = $account['ref'] ?? null;
            if (is_string($ref) && preg_match('/^credential:([0-9]+)$/D', $ref, $match)) {
                $props['connection']['provider_name'] = DB::table('ai_workspace_credentials as c')
                    ->join('ai_workspace_providers as p', 'p.id', '=', 'c.provider_id')
                    ->where('c.id', (int) $match[1])->value('p.name');
            } elseif ($ref === 'credential:env:daily_challenge_api_key') {
                $props['connection']['provider_name'] = DB::table('ai_workspace_providers')
                    ->where('adapter', $props['connection']['provider'])->where('is_default', true)->value('name');
            }
            $review = DB::table('ai_features')->where('code','daily_challenge_review')->first(['model','enabled']);
            $props['reviewConnection'] = app(FeatureConnectionStatus::class)->status('daily-challenge-review', $review?->model, (bool) $review?->enabled);
            $props['timeout'] = (int) $props['rules']['timeout'];
        }
        if ($section === 'setup' && $tab === 'history') {
            // Load only the selected history view. Pagination and filters are independent.
            $view = $request->query('history_view', 'runs');
            abort_unless(in_array($view, ['runs','reviews','publications','audit'], true), 404);
            $runStatus = $request->query('run_status', 'all');
            abort_unless(in_array($runStatus, ['all','completed','failed','queued','running','provider_status_unknown'], true), 404);
            $props['historyView'] = $view;
            $props['runStatus'] = $runStatus;
            if ($view === 'runs') $props['runs'] = DB::table('ai_requests as r')->leftJoin('ai_editorial_drafts as d', function ($join) {
                $join->on('d.id','=','r.subject_id')->where('r.subject_type','editorial_draft');
            })->whereIn('r.feature_code',['scenario_generate','daily_challenge_review'])->whereIn('r.subject_type',['editorial_draft','feature_connection_test'])
                ->when($runStatus !== 'all', fn ($q) => $q->where('r.status', $runStatus))
                ->orderByDesc('r.id')->simplePaginate(10, ['r.id','r.subject_id','r.subject_type','r.feature_code','d.slot_key','r.status','r.model','r.provider','r.created_at','r.completed_at','r.updated_at','r.error_code','r.generation_diagnostics','d.status as request_status'], 'runs_page')->withQueryString();
            if ($view === 'reviews') {
                $reviews = DB::table('scenario_responses as r')->join('scenarios as s','s.id','=','r.scenario_id')
                    ->whereNotNull('s.daily_slot')->whereNull('r.parent_id')->whereNull('r.deleted_at')->orderByDesc('r.id')
                    ->simplePaginate(10, ['r.id','r.user_id','s.title','r.ai_review_status','r.ai_score','r.ai_review_error_code','r.created_at'], 'reviews_page')->withQueryString();
                $rows = $reviews->getCollection();
                $latest = collect();
                if ($rows->isNotEmpty()) {
                    // Only inspect requests for this page, using the existing user index.
                    $latestIds = DB::table('ai_requests')->where('feature_code','daily_challenge_review')
                        ->where('subject_type','scenario_response')->whereIn('subject_id',$rows->pluck('id'))
                        ->whereIn('user_id',$rows->pluck('user_id'))->groupBy('subject_id')->selectRaw('MAX(id)');
                    $latest = DB::table('ai_requests')->whereIn('id',$latestIds)
                        ->get(['id','subject_id','status','model','error_code'])->keyBy('subject_id');
                }
                $props['reviews'] = $reviews->through(function ($row) use ($latest) {
                    $run = $latest->get($row->id);
                    $row->request_id = $run?->id;
                    $row->request_status = $run?->status;
                    $row->model = $run?->model;
                    $row->ai_review_error_code ??= $run?->error_code;
                    if ($row->ai_review_error_code !== null && ! preg_match('/^[A-Z][A-Z0-9_]{0,79}$/D', $row->ai_review_error_code)) $row->ai_review_error_code = 'UNKNOWN_CAUSE';
                    unset($row->user_id);
                    return $row;
                });
            }
            if ($view === 'publications') $props['publications'] = DB::table('scenarios')->whereNotNull('daily_slot')->orderByDesc('published_at')->orderByDesc('id')->simplePaginate(10, ['id','title','daily_slot','status','published_at'], 'publications_page')->withQueryString();
            if ($view === 'audit') $props['audit'] = DB::table('ai_audit_events as a')->leftJoin('users as u','u.id','=','a.actor_id')->where(fn ($q) => $q->where('a.action','like','daily_challenge.%')->orWhere('a.subject_type','daily_challenge_settings')->orWhere(fn ($q) => $q->where('a.subject_type','scenarios')->whereIn('a.subject_id',DB::table('scenarios')->whereNotNull('daily_slot')->select('id')))->orWhere(fn ($q) => $q->where('a.subject_type','ai_editorial_drafts')->whereIn('a.subject_id',$this->drafts()->select('id'))))->orderByDesc('a.id')->simplePaginate(10, ['a.id','a.action','a.reason','a.created_at','u.name'], 'audit_page')->withQueryString();
        }
        return Inertia::render('admin/DailyChallenge', $props);
    }

    public function settings(Request $request, AiAdminAccess $access, DailyChallengeSettings $policy)
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $tab = $request->validate(['tab'=>['required',Rule::in(['schedule','content','template','assessment','ai','review','image'])]])['tab'];
        $rules = match ($tab) {
            'schedule' => ['enabled'=>'required|boolean','auto_publish'=>'required|boolean','frequency'=>['required', Rule::in(['daily','weekdays','weekly','custom','dates']), Rule::when(in_array($request->input('frequency'), ['daily','weekdays','weekly'], true), [Rule::exists('master_data_options', 'value')->where('category', 'daily_challenge_frequency')->where('is_active', true)])], 'start_date'=>['sometimes','nullable','date_format:Y-m-d'], 'publish_days'=>['exclude_unless:frequency,custom','required','array','min:1'], 'publish_days.*'=>['integer','between:1,7','distinct'], 'publish_dates'=>['exclude_unless:frequency,dates','required','array','min:1','max:60'], 'publish_dates.*'=>['date_format:Y-m-d','distinct'], 'weekly_day'=>['exclude_unless:frequency,weekly','required',Rule::in(['1','2','3','4','5','6','7']),Rule::exists('master_data_options','value')->where('category','daily_challenge_weekday')->where('is_active',true)],'generate_time'=>'required|date_format:H:i','publish_time'=>'required|date_format:H:i|after:generate_time','expiry_hours'=>'required|integer|between:1,168'],
            'content' => ['keywords'=>'sometimes|nullable|string|max:6000','topics'=>'required_without:keywords|nullable|string|max:6000','cooldown'=>'required|integer|between:0,30','similarity'=>'required|integer|between:50,100','beginner'=>'required|integer|between:0,100','intermediate'=>'required|integer|between:0,100','advanced'=>'required|integer|between:0,100','tone'=>'required|string|max:6000','guidance'=>'required|string|max:6000'],
            'template' => array_fill_keys(['tags','title','situation','question','takeaway','facts','tag_instruction'], 'required|string|max:6000') + ['criteria'=>'sometimes|required|string|max:6000'],
            'assessment' => ['criteria'=>'required|string|max:6000','fixed_rubric'=>'present|array|max:5','fixed_rubric.*'=>'required|array:key,description,max_points','fixed_rubric.*.key'=>'required|string|distinct|max:60|regex:/^[a-z][a-z0-9_]*$/','fixed_rubric.*.description'=>'required|string|max:500','fixed_rubric.*.max_points'=>'required|integer|between:1,10'],
            'ai' => ['cover_enabled'=>'sometimes|boolean','cover_prompt'=>'sometimes|nullable|string|max:4000','timeout'=>'required|integer|between:8,45','retries'=>'required|integer|between:0,5','fallback'=>'required|in:hold,backup','notify'=>'required|in:Editorial team,Disabled','auto_review'=>'sometimes|boolean','max_reviews_per_user_daily'=>'sometimes|integer|between:1,50'],
            'image' => ['cover_enabled'=>'required|boolean','cover_prompt'=>'nullable|string|max:4000'] + ImageRules::validation('image_rules'),
            'review' => ['auto_review'=>'required|boolean','max_reviews_per_user_daily'=>'required|integer|between:1,50'],
        };
        $data = $request->validate($rules);
        if (array_key_exists('cover_prompt', $data)) $data['cover_prompt'] = trim((string) $data['cover_prompt']);
        if (array_key_exists('cover_enabled', $data)) $data['cover_enabled'] = (bool) $data['cover_enabled'];
        if ($tab === 'content') {
            $topics = WorkspaceRules::list((string) ($data['topics'] ?? ''), '/\R/');
            if (array_key_exists('keywords', $data)) {
                $keywords = WorkspaceRules::list((string) $data['keywords'], '/[,\r\n]+/');
                if (collect($keywords)->contains(fn ($keyword) => mb_strlen($keyword) > 80)) {
                    throw ValidationException::withMessages(['keywords' => 'Each keyword must be at most 80 characters.']);
                }
                $data['keywords'] = implode(', ', $keywords);
            }
            if ((! $topics && empty($data['keywords'])) || collect($topics)->contains(fn ($topic) => mb_strlen($topic) > 80)) {
                throw ValidationException::withMessages(['topics' => 'Enter keywords or at least one topic, with at most 80 characters per topic.']);
            }
            $data['topics'] = implode("\n", $topics);
            if ((int) $data['beginner'] + (int) $data['intermediate'] + (int) $data['advanced'] !== 100) {
                throw ValidationException::withMessages(['advanced' => 'Difficulty percentages must total 100.']);
            }
        }
        if ($tab === 'template') {
            $tags = WorkspaceRules::list($data['tags'], '/,/');
            if (! $tags || count($tags) > 40 || collect($tags)->contains(fn ($tag) => mb_strlen($tag) > 80)) {
                throw ValidationException::withMessages(['tags' => 'Enter 1–40 comma-separated tags, each at most 80 characters.']);
            }
            $data['tags'] = implode(', ', $tags);
        }
        if ($tab === 'assessment' && $data['fixed_rubric']) {
            if (! array_is_list($data['fixed_rubric']) || count($data['fixed_rubric']) < 2 || array_sum(array_column($data['fixed_rubric'], 'max_points')) !== 10) {
                throw ValidationException::withMessages(['fixed_rubric'=>'Use two to five criteria totaling exactly 10 points.']);
            }
            $data['fixed_rubric'] = array_map(static fn ($criterion) => ['key'=>$criterion['key'],'description'=>trim($criterion['description']),'max_points'=>(int) $criterion['max_points']], $data['fixed_rubric']);
            if (collect($data['fixed_rubric'])->contains(fn ($criterion) => $criterion['description'] === '')) {
                throw ValidationException::withMessages(['fixed_rubric'=>'Enter a description for every criterion.']);
            }
        }
        if ($tab === 'schedule' && $data['enabled'] && ! $policy->isReady()) throw ValidationException::withMessages(['enabled'=>'Configure the Daily Challenge AI connection before enabling automation.']);
        DB::transaction(function () use ($tab,$data,$access,$request) {
            $before = DB::table('daily_challenge_settings')->where('id',1)->lockForUpdate()->firstOrFail();
            $days = array_intersect_key($data, array_flip(['weekly_day','publish_days','publish_dates','start_date']));
            $values = $tab === 'schedule' ? array_diff_key($data, $days) : [];
            if ($tab === 'schedule' && $days) {
                if (isset($days['weekly_day'])) $days['weekly_day'] = (string) $days['weekly_day'];
                if (isset($days['publish_days'])) { $days['publish_days'] = array_map('intval', $days['publish_days']); sort($days['publish_days']); }
                if (isset($days['publish_dates'])) sort($days['publish_dates']);
                if (array_key_exists('start_date', $days)) $days['start_date'] = (string) $days['start_date'];
                $values['workspace_rules'] = json_encode(array_replace(WorkspaceRules::get($before), $days), JSON_THROW_ON_ERROR);
            }
            if ($tab === 'review') {
                $values = $data;
                if ($data['auto_review']) {
                    $review = DB::table('ai_features')->where('code','daily_challenge_review')->lockForUpdate()->first();
                    if (! $review || ! DB::table('ai_prompt_versions')->where('feature_code','daily_challenge_review')->where('version',$review->prompt_version)->whereNotNull('published_at')->exists()) {
                        throw ValidationException::withMessages(['auto_review'=>'Initialize the published Daily Challenge review prompt first.']);
                    }
                    if (! $review->enabled) DB::table('ai_features')->where('id',$review->id)->update(['enabled'=>true,'updated_at'=>now()]);
                }
            } elseif ($tab !== 'schedule') {
                $config = WorkspaceRules::get($before);
                $values['workspace_rules'] = json_encode(array_replace($config, array_diff_key($data,array_flip(['auto_review','max_reviews_per_user_daily']))),JSON_THROW_ON_ERROR);
                if ($tab === 'ai') $values += array_intersect_key($data,array_flip(['auto_review','max_reviews_per_user_daily']));
            }
            DB::table('daily_challenge_settings')->where('id',1)->update($values + ['updated_at'=>now()]);
            if ($tab === 'schedule' && $before->publish_time !== $data['publish_time']) {
                $rows = $this->drafts()->whereIn('status',['queued','scheduled','pending_review','approved'])->where('slot_key','like','daily-scenario:%')->get(['id','slot_key']);
                foreach ($rows as $row) {
                    $date = substr($row->slot_key,15);
                    if (preg_match('/^\d{4}-\d{2}-\d{2}$/',$date)) DB::table('ai_editorial_drafts')->where('id',$row->id)->update(['publication_at'=>Carbon::parse($date.' '.$data['publish_time'],'Asia/Dhaka')->utc(),'updated_at'=>now()]);
                }
            }
            $access->audit($request->user()->id,'daily_challenge.settings.'.$tab,'daily_challenge_settings',1,(array) $before,$values,'Administrator saved '.$tab.' settings');
        },3);
        return back()->with('status','Settings saved.');
    }

    public function create(Request $request, AiAdminAccess $access, AiGateway $gateway, DailyChallengeSettings $policy)
    {
        $access->authorize($request->user(),'ai.manage_editorial');
        $data = $request->validate(['mode'=>'required|in:manual,test','key'=>'required|uuid','count'=>'sometimes|integer|between:1,5','content'=>'required_if:mode,manual|array:title,focus,difficulty,situation,learner_prompt,summary','content.title'=>'nullable|string|max:180','content.focus'=>'required_if:mode,manual|string|max:80','content.difficulty'=>'required_if:mode,manual|in:Beginner,Intermediate,Advanced','content.situation'=>'required_if:mode,manual|string|max:6000','content.learner_prompt'=>'nullable|string|max:1500','content.summary'=>'nullable|string|max:1500']);
        $mode = $data['mode'];
        $count = $mode === 'test' ? (int) ($data['count'] ?? 1) : 1;
        $prefix = ($mode === 'test' ? 'daily-test:' : 'daily-backup:').$data['key'];
        try {
            $firstDraftId = DB::transaction(function () use ($mode,$prefix,$count,$gateway,$policy,$access,$request,$data) {
                // Serialize admission with settings saves and scheduled generation. Replay the same batch safely.
                DB::table('daily_challenge_settings')->where('id',1)->lockForUpdate()->firstOrFail();
                $firstSlot = $mode === 'test' ? $prefix.':1' : $prefix;
                if ($existingId = $this->drafts()->where('slot_key', $firstSlot)->value('id')) return (int) $existingId;
                if (! $policy->isReady()) throw new AiFailure('FEATURE_DISABLED',503);
                if (! (app()->environment('local') && config('pm-ai.daily_challenge_skip_generation_moderation',false)) && ! filled(app(\App\Domain\AI\Services\AiFeatureRouting::class)->dailyChallengeModerationSecret())) throw new AiFailure('MODERATION_NOT_CONFIGURED',503);
                $date = now('Asia/Dhaka')->toDateString();
                $briefs = $mode === 'test' ? app(DailyChallengeGenerationBrief::class)->forTests($date, $count) : [app(DailyChallengeGenerationBrief::class)->forManual($data['content'])];
                $history = $mode === 'test' ? app(\App\Domain\AI\Services\EditorialHistory::class)->scenarios(includeTests: true) : [];
                $firstId = null;
                for ($index = 0; $index < $count; $index++) {
                    $slot = $mode === 'test' ? $prefix.':'.($index + 1) : $prefix;
                    $id = DB::table('ai_editorial_drafts')->insertGetId(['feature'=>'scenario_generate','slot_key'=>$slot,'status'=>'queued','created_by_ai'=>$mode === 'test','created_at'=>now(),'updated_at'=>now()]);
                    $firstId ??= $id;
                    $gateway->submitEditorial('scenario_generate', $id, [
                            'local_publication_date' => $date,
                            ...$history,
                            'editorial_brief' => $briefs[$index],
                            ...($mode === 'test' ? ['test_sample' => ['number' => $index + 1, 'total' => $count]] : []),
                        ]);
                    $this->drafts()->where('id', $id)->update(['generation_attempts' => 1]);
                    $access->audit($request->user()->id,'daily_challenge.draft.'.$mode,'ai_editorial_drafts',$id,null,['slot'=>$slot],'Administrator created draft');
                }
                return (int) $firstId;
            },3);
        } catch (AiFailure $e) {
            throw ValidationException::withMessages(['action' => match ($e->safeCode) {
                'TOPIC_POOL_EMPTY' => 'Add at least one enabled topic before testing generation.',
                'TOPIC_COOLDOWN' => 'Not enough distinct topics or keywords outside cooldown for this batch. Reduce the batch or add eligible topics.',
                'KEYWORD_VIOLATION' => 'The fixed assessment rubric contains an excluded keyword. Use general assessment wording or adjust the configured keyword pool before generating.',
                'FEATURE_DISABLED', 'EDITORIAL_NOT_CONFIGURED', 'PROVIDER_NOT_CONFIGURED' => 'Enable and configure Daily Challenge generation in AI Workspace.',
                'MODERATION_NOT_CONFIGURED' => 'Configure the Daily Challenge AI safety connection in AI Workspace.',
                'DAILY_AI_BUDGET_REACHED', 'MONTHLY_AI_BUDGET_REACHED', 'FEATURE_AI_BUDGET_REACHED', 'BUDGET_NOT_CONFIGURED' => 'The AI budget cannot cover this batch. Reduce the number of test challenges or review the AI budget.',
                default => AiFailureMessage::describe($e->safeCode),
            }]);
        }
        $destination = \App\Support\ApplicationPath::url('/admin/ai/daily-challenge/workspace?section=challenges'.($mode === 'test' ? '&list=drafts&status=test' : ''));
        if ($mode === 'test' && $request->expectsJson()) {
            return response()->json([
                'draft_id' => $firstDraftId,
                'message' => 'Test draft #'.$firstDraftId.' submitted. Check its status below.',
                'redirect_url' => $destination,
            ], 202);
        }
        return redirect($destination)->with('status',$mode === 'test' ? 'Test generation queued. Review and approve drafts before release.' : 'Manual draft saved. AI generation queued; review the completed draft before release.');
    }

    /** Retry a private test on its original draft; never create a second draft or replay an unknown call. */
    public function retry(Request $request, int $draft, AiAdminAccess $access, AiGateway $gateway, DailyChallengeSettings $policy)
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        try {
            DB::transaction(function () use ($draft, $gateway, $policy, $access, $request) {
                DB::table('daily_challenge_settings')->where('id', 1)->lockForUpdate()->firstOrFail();
                $row = $this->drafts()->where('id', $draft)->lockForUpdate()->firstOrFail();
                if ((! str_starts_with($row->slot_key, 'daily-test:') && ! str_starts_with($row->slot_key, 'daily-backup:')) || $row->status !== 'failed') throw new AiFailure('DRAFT_NOT_RETRYABLE', 409);
                $requests = DB::table('ai_requests')->where('feature_code', 'scenario_generate')->where('subject_type', 'editorial_draft')->where('subject_id', $draft);
                $last = (clone $requests)->orderByDesc('id')->first();
                $attempts = max((int) $row->generation_attempts, (clone $requests)->count());
                if (! $last || (int) $last->id !== (int) $row->request_id || $last->status !== 'failed'
                    || ! AiEditorialService::manualRetryable($last->error_code)
                    || (clone $requests)->whereNotIn('status', ['failed','cancelled'])->exists()
                    || $attempts >= 6) throw new AiFailure('DRAFT_NOT_RETRYABLE', 409);
                if (AiEditorialService::retryAt($last, $attempts)->isFuture()) throw new AiFailure('RETRY_WAITING', 409);
                if (! $policy->isReady()) throw new AiFailure('FEATURE_DISABLED', 503);
                if (! (app()->environment('local') && config('pm-ai.daily_challenge_skip_generation_moderation', false)) && ! filled(app(AiFeatureRouting::class)->dailyChallengeModerationSecret())) throw new AiFailure('MODERATION_NOT_CONFIGURED', 503);
                $date = now('Asia/Dhaka')->toDateString();
                $previous = json_decode(Crypt::decryptString($last->payload_encrypted), true, 512, JSON_THROW_ON_ERROR)['context']['context']['editorial_brief'] ?? [];
                $brief = isset($previous['manual_seed'])
                    ? $previous
                    : app(DailyChallengeGenerationBrief::class)->forDate($date, null, true, $draft);
                $this->drafts()->where('id', $draft)->update(['status'=>'queued','request_id'=>null,'payload_encrypted'=>null,'generation_attempts'=>$attempts + 1,'updated_at'=>now()]);
                $gateway->submitEditorial('scenario_generate', $draft, [
                    'local_publication_date'=>$date,
                    ...(isset($brief['manual_seed']) ? [] : app(\App\Domain\AI\Services\EditorialHistory::class)->scenarios(includeTests: true)),
                    'editorial_brief'=>$brief,
                ]);
                $access->audit($request->user()->id, 'daily_challenge.draft.retry', 'ai_editorial_drafts', $draft,
                    ['request_id'=>$last->id], ['attempt'=>$attempts + 1], 'Administrator retried private draft');
            }, 3);
        } catch (AiFailure $e) {
            throw ValidationException::withMessages(['action'=>AiFailureMessage::describe($e->safeCode)]);
        }
        return back()->with('status', 'Retry queued on the same draft.');
    }

    /** Retain the slot, versions and provider accounting, but remove the draft from all challenge lists. */
    public function destroyDraft(Request $request, int $draft, AiAdminAccess $access): \Illuminate\Http\RedirectResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        DB::transaction(function () use ($request, $draft, $access): void {
            DB::table('daily_challenge_settings')->where('id', 1)->lockForUpdate()->firstOrFail();
            $row = $this->drafts()->where('id', $draft)->lockForUpdate()->first();
            abort_unless($row, 404);
            if ($row->status === 'deleted') return;
            abort_unless(in_array($row->status, ['queued', 'failed', 'cancelled', 'pending_review', 'scheduled', 'approved'], true), 409, 'Published challenges must be removed from the Published tab.');
            $active = DB::table('ai_requests')->where('feature_code', 'scenario_generate')
                ->where('subject_type', 'editorial_draft')->where('subject_id', $draft)
                ->whereNotIn('status', ['completed', 'failed', 'cancelled', 'provider_status_unknown'])->exists();
            abort_if($active || in_array($row->cover_status, ['queued', 'running'], true), 409, 'Wait for active AI generation to finish before deleting this draft.');
            $this->drafts()->where('id', $draft)->update(['status' => 'deleted', 'updated_at' => now()]);
            $access->audit($request->user()->id, 'daily_challenge.draft.delete', 'ai_editorial_drafts', $draft,
                ['status' => $row->status], ['status' => 'deleted'], 'Administrator removed a Daily Challenge draft; provider usage and reservations retained');
        }, 3);

        return back()->with('status', 'Daily Challenge draft deleted.');
    }

    /** Like Insights, remove publication without cascading through member responses or AI records. */
    public function destroyPublished(Request $request, int $scenario, AiAdminAccess $access): \Illuminate\Http\RedirectResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        DB::transaction(function () use ($request, $scenario, $access): void {
            DB::table('daily_challenge_settings')->where('id', 1)->lockForUpdate()->firstOrFail();
            $candidate = DB::table('scenarios')->whereNotNull('daily_slot')->where('id', $scenario)->first();
            abort_unless($candidate, 404);
            // Follow the cover worker's lock order (draft, then scenario).
            $draft = preg_match('/-(\d+)$/D', $candidate->slug, $match)
                ? $this->drafts()->where('id', (int) $match[1])->lockForUpdate()->first() : null;
            $row = DB::table('scenarios')->whereNotNull('daily_slot')->where('id', $scenario)->lockForUpdate()->first();
            abort_unless($row, 404);
            if ($row->status === 'deleted') return;
            abort_unless(in_array($row->status, ['published', 'closed'], true), 409, 'Only published or closed Daily Challenges can be removed here.');
            if ($draft && DailyChallengeCoverWorkflow::targetMatches($draft, $row)) {
                abort_if(in_array($draft->cover_status, ['queued', 'running'], true), 409, 'Wait for active cover generation to finish before deleting this challenge.');
                // Preserve the published source draft and its history; it cannot be published again.
            }
            DB::table('scenarios')->where('id', $scenario)->update(['status' => 'deleted', 'updated_at' => now()]);
            $access->audit($request->user()->id, 'daily_challenge.publication.delete', 'scenarios', $scenario,
                ['status' => $row->status], ['status' => 'deleted'], 'Administrator removed a published Daily Challenge; responses and history retained');
        }, 3);

        return back()->with('status', 'Published Daily Challenge deleted.');
    }

    public function show(Request $request, int $draft, AiAdminAccess $access)
    {
        $access->authorize($request->user(),'ai.manage_editorial');
        $row = $this->drafts()->where('id',$draft)->where('status', '!=', 'deleted')->firstOrFail();
        return response()->json(['content'=>$this->content($row),'status'=>$row->status]);
    }

    public function coverPreview(Request $request, int $draft, AiAdminAccess $access): \Symfony\Component\HttpFoundation\Response
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $path = $this->drafts()->where('id', $draft)->where('status', '!=', 'deleted')->where('cover_status', 'ready')->value('cover_image_path');
        abort_unless(is_string($path) && str_starts_with($path, 'daily-challenges/'), 404);
        $disk = \Illuminate\Support\Facades\Storage::disk('local');
        abort_unless($disk->exists($path), 404);
        $mime = $disk->mimeType($path);
        abort_unless(in_array($mime, ['image/png', 'image/jpeg', 'image/webp'], true), 404);
        return $disk->response($path, null, ['Content-Type' => $mime, 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function edit(Request $request, int $draft, AiAdminAccess $access, AiEditorialService $editorial)
    {
        $access->authorize($request->user(),'ai.manage_editorial');
        $row = $this->drafts()->where('id',$draft)->where('status', '!=', 'deleted')->firstOrFail();
        $existing = $this->content($row);
        $fixed = WorkspaceRules::get(app(DailyChallengeSettings::class)->get())['fixed_rubric'];
        if (! $existing && ! $fixed) {
            throw ValidationException::withMessages(['action'=>'Configure fixed assessment criteria in Topics & content before authoring a manual draft.']);
        }
        // The rubric is configured centrally or generated with the challenge; do not accept per-draft overrides.
        $expectedRubric = $fixed ?: ($existing['rubric_criteria'] ?? []);
        $submittedContent = $request->input('content');
        if (is_array($submittedContent) && isset($submittedContent['rubric_criteria']) && $submittedContent['rubric_criteria'] != $expectedRubric) {
            throw ValidationException::withMessages(['content.rubric_criteria'=>'Assessment criteria are managed in Topics & content. Reopen the draft to use the current criteria.']);
        }
        if (is_array($submittedContent)) $request->merge(['content'=>array_replace($submittedContent, ['rubric_criteria'=>$expectedRubric])]);
        $data = $request->validate([
            'approve'=>'sometimes|boolean',
            'content'=>'required|array:title,summary,situation,learner_prompt,known_facts,topics,difficulty,focus,rubric_criteria',
            'content.title'=>'required|string|max:180','content.summary'=>'required|string|max:1500',
            'content.situation'=>'required|string|max:6000','content.learner_prompt'=>'required|string|max:1500',
            'content.difficulty'=>'required|string|max:32','content.focus'=>'required|string|max:80',
            'content.known_facts'=>'required|array|min:2|max:8','content.known_facts.*'=>'required|string|max:1000',
            'content.topics'=>'required|array|min:1|max:5','content.topics.*'=>'required|string|max:80',
            'content.rubric_criteria'=>'required|array|min:2|max:5','content.rubric_criteria.*'=>'required|array:key,description,max_points',
            'content.rubric_criteria.*.key'=>'required|string|distinct|max:60|regex:/^[a-z][a-z0-9_]*$/',
            'content.rubric_criteria.*.description'=>'required|string|max:500','content.rubric_criteria.*.max_points'=>'required|integer|between:1,10',
        ]);
        foreach ($data['content']['rubric_criteria'] as &$criterion) $criterion['max_points'] = (int) $criterion['max_points'];
        unset($criterion);
        if (array_sum(array_column($data['content']['rubric_criteria'], 'max_points')) !== 10) {
            throw ValidationException::withMessages(['content.rubric_criteria' => 'Assessment criteria must total exactly 10 points.']);
        }
        try {
            DB::transaction(function () use ($request, $draft, $data, $editorial) {
                $editorial->edit($request->user(), $draft, $data['content'], 'Daily Challenge draft edited', manualReview: true);
                if ($data['approve'] ?? false) {
                    $editorial->approve($request->user(), $draft, 'Daily Challenge editor approval', allowPrivateTestReview: true);
                }
            }, 3);
        }
        catch (AiFailure $e) { throw ValidationException::withMessages(['action'=>AiFailureMessage::describe($e->safeCode)]); }
        return back()->with('status', ($data['approve'] ?? false) ? 'Draft saved and approved. Release when the required cover is ready.' : 'Draft saved.');
    }

    public function approve(Request $request, int $draft, AiAdminAccess $access, AiEditorialService $editorial)
    {
        $access->authorize($request->user(),'ai.manage_editorial');
        $row = $this->drafts()->where('id',$draft)->where('status', '!=', 'deleted')->firstOrFail();
        try { $editorial->approve($request->user(),$draft,'Daily Challenge editor approval', allowPrivateTestReview: true); }
        catch (AiFailure $e) { throw ValidationException::withMessages(['action'=>AiFailureMessage::describe($e->safeCode)]); }
        return back()->with('status', str_starts_with($row->slot_key, 'daily-test:') ? 'Test draft approved. Release when the required cover is ready.' : 'Draft approved.');
    }

    public function cover(Request $request, int $draft, AiAdminAccess $access, DailyChallengeCoverWorkflow $covers)
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $data = $request->validate(['scenario_id' => 'sometimes|required|integer|min:1', 'retry' => 'sometimes|boolean']);
        try {
            $covers->queue($draft, isset($data['scenario_id']) ? (int) $data['scenario_id'] : null, (bool) ($data['retry'] ?? false));
        } catch (AiFailure $e) {
            throw ValidationException::withMessages(['action' => AiFailureMessage::describe($e->safeCode)]);
        }
        $access->audit($request->user()->id, 'daily_challenge.cover.request', 'ai_editorial_drafts', $draft, null, ['scenario_id' => $data['scenario_id'] ?? null], 'Administrator requested cover generation or recovery');
        return back()->with('status', 'Cover request accepted. Check the cover status.');
    }

    public function release(Request $request, int $draft, AiAdminAccess $access, AiEditorialService $editorial)
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        try {
            $editorial->releaseScenario($request->user(), $draft);
        } catch (AiFailure $e) {
            throw ValidationException::withMessages(['action' => AiFailureMessage::describe($e->safeCode)]);
        }
        return redirect()->route('admin.ai.daily-challenge.workspace', ['section' => 'challenges', 'list' => 'published'])->with('status', 'Challenge published.');
    }

    public function assign(Request $request, int $draft, AiAdminAccess $access, DailyChallengeSettings $policy, AiEditorialService $editorial)
    {
        $access->authorize($request->user(),'ai.manage_editorial');
        $data = $request->validate(['date'=>'required|date_format:Y-m-d|after_or_equal:'.now('Asia/Dhaka')->toDateString(), 'publish_now'=>'sometimes|boolean']);
        $date = $data['date'];
        $publishNow = (bool) ($data['publish_now'] ?? false);
        try {
            DB::transaction(function () use ($draft,$date,$publishNow,$request,$access,$policy,$editorial) {
                $settings = DB::table('daily_challenge_settings')->where('id',1)->lockForUpdate()->firstOrFail();
                if (! WorkspaceRules::eligibleDay($settings,$date)) throw ValidationException::withMessages(['date'=>'Choose an eligible publishing day.']);
                $row = $this->drafts()->where('id',$draft)->lockForUpdate()->firstOrFail();
                $slot = 'daily-scenario:'.$date;
                $isTest = str_starts_with($row->slot_key, 'daily-test:');
                if ($row->status !== 'approved' || ! $row->reviewed_by || (! $isTest && ! str_starts_with($row->slot_key,'daily-backup:')) || ! $row->payload_encrypted) throw ValidationException::withMessages(['date'=>'Approve an unused draft first.']);
                if ($this->drafts()->where('slot_key',$slot)->exists() || DB::table('scenarios')->where('daily_slot',$date)->exists()) throw ValidationException::withMessages(['date'=>'This date already has a challenge or generation request.']);
                if ($row->request_id && ! DB::table('ai_requests')->where('id',$row->request_id)->where('status','completed')->exists()) throw new AiFailure('GENERATION_NOT_COMPLETED',409);
                $content = $this->content($row) ?? [];
                $rules = WorkspaceRules::get($settings);
                if ($isTest) {
                    $issues = \App\Domain\DailyChallenge\Services\GenerationTemplate::mandatoryIssues($content, $rules);
                    if ($issues) throw new AiFailure($issues[0],422);
                }
                KeywordCooldown::assertAvailable($content, $date, $rules, $draft);
                $publish = Carbon::parse($date.' '.$settings->publish_time,'Asia/Dhaka')->utc();
                if ($publish->copy()->addHours((int) $settings->expiry_hours)->isPast()) throw ValidationException::withMessages(['date'=>'This publication window has closed.']);
                if ($publishNow && (! $settings->enabled || $publish->isFuture() || ($rules['cover_enabled'] && $row->cover_status !== 'ready'))) throw ValidationException::withMessages(['date'=>'Not ready for immediate publication. Schedule this draft instead.']);
                $this->drafts()->where('id',$draft)->update(['slot_key'=>$slot,'publication_at'=>$publish,'updated_at'=>now()]);
                $access->audit($request->user()->id,'daily_challenge.draft.assign','ai_editorial_drafts',$draft,['slot'=>$row->slot_key],['slot'=>$slot],'Administrator released approved draft');
                if ($publishNow && ! $editorial->publishAutomatedScenario($draft, $request->user()->id)) throw new AiFailure('DRAFT_NOT_READY',409);
            },3);
        } catch (AiFailure $e) {
            throw ValidationException::withMessages(['date'=>AiFailureMessage::describe($e->safeCode)]);
        }
        return redirect()->route('admin.ai.daily-challenge.workspace', ['section'=>'challenges','list'=>$publishNow ? 'published' : 'drafts'])->with('status',$publishNow ? 'Challenge published.' : 'Approved draft scheduled.');
    }
}
